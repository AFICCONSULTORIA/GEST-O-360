import { checkRateLimitAsync, isPayloadTooLarge, resolveAllowedOrigin, verifySupabaseAuthHeader } from '../_utils/security.js';
import {
  getGoogleDriveAccessToken,
  isValidDriveId,
  moveDriveItem,
  patchDriveItemMetadata,
  resolveTenantRootFolder,
  trashDriveItem,
} from '../_utils/googleDrive.js';
import {
  FALLBACK_CATEGORY,
  FolderRow,
  SupabaseRestContext,
  ensureChainDriveIds,
  fetchFolder,
  fetchFolderChain,
  isDefaultRootFolder,
  isFolderEmpty,
  isUuid,
  seedDefaultRootFolders,
  syncSubtreeCategory,
} from '../_utils/driveFolders.js';

interface NodeRequest {
  method?: string;
  headers?: Record<string, string | undefined>;
  query?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
}

interface NodeResponse {
  setHeader: (name: string, value: string) => NodeResponse;
  status: (code: number) => NodeResponse;
  json: (payload: unknown) => NodeResponse;
  send: (payload: Buffer) => NodeResponse;
  end: () => NodeResponse;
}

export const config = {
  maxDuration: 60,
};

interface DriveFileItem {
  id: string;
  name: string;
  mimeType?: string;
  size?: string;
  webViewLink?: string;
  webContentLink?: string;
  createdTime?: string;
}

interface HandlerContext {
  req: NodeRequest;
  res: NodeResponse;
  userId: string;
  accessToken: string;
  rest: SupabaseRestContext;
}

function restHeaders(ctx: HandlerContext, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: ctx.rest.anonKey, Authorization: ctx.rest.userAuthHeader, ...extra };
}

function bodyString(req: NodeRequest, key: string, fallback: string, maxLength: number): string {
  const raw = req.body?.[key];
  return (typeof raw === 'string' ? raw.trim() : '').slice(0, maxLength) || fallback;
}

function cleanTagList(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw
        .map((t) => String(t || '').trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 10)
    : [];
}

/**
 * Resolve o destino de um arquivo/pasta na árvore única: pasta do Drive e
 * nome da pasta raiz (usado como folder_category por compatibilidade).
 * `folderId` nulo = raiz do Banco de Arquivos ("Meu Drive").
 */
async function resolveDestination(
  ctx: HandlerContext,
  folderId: string | null,
  institutionName: string
): Promise<{ driveFolderId: string; category: string } | null> {
  if (!folderId) {
    return {
      driveFolderId: await resolveTenantRootFolder(ctx.accessToken, institutionName),
      category: FALLBACK_CATEGORY,
    };
  }
  const chain = await fetchFolderChain(ctx.rest, folderId);
  if (!chain || chain.length === 0) return null;
  const driveFolderId = await ensureChainDriveIds(ctx.rest, ctx.accessToken, institutionName, chain);
  return { driveFolderId, category: chain[0].name };
}

// ---------------------------------------------------------------------------
// GET: lista (com cota) ou download/preview via proxy autenticado
// ---------------------------------------------------------------------------
async function handleGet(ctx: HandlerContext) {
  const { req, res, accessToken } = ctx;
  const { supabaseUrl } = ctx.rest;

  // Download ou Preview inline via proxy autenticado (?downloadId=...)
  const downloadId = String(req.query?.downloadId || '').trim();
  if (downloadId) {
    if (!isValidDriveId(downloadId)) {
      return res.status(400).json({ error: 'ID de arquivo inválido.' });
    }
    // Verifica no Supabase (com o JWT do usuário, respeitando RLS!) se o arquivo pertence ao tenant
    const checkResp = await fetch(
      `${supabaseUrl}/rest/v1/institutional_drive_files?drive_file_id=eq.${encodeURIComponent(downloadId)}&select=id,file_name,mime_type&limit=1`,
      { headers: restHeaders(ctx) }
    );
    const rows = (await checkResp.json().catch(() => [])) as Array<{ file_name?: string; mime_type?: string }>;
    if (!checkResp.ok || !Array.isArray(rows) || rows.length === 0) {
      return res.status(403).json({ error: 'Arquivo não encontrado ou sem permissão para esta instituição.' });
    }

    const fileResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(downloadId)}?alt=media`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!fileResp.ok) {
      return res.status(fileResp.status).json({ error: 'Não foi possível baixar o arquivo do Google Drive.' });
    }

    const arrayBuf = await fileResp.arrayBuffer();
    const safeName = (rows[0].file_name || 'arquivo').replace(/[^\w.\-() ]+/g, '_');
    const isInline = String(req.query?.inline || '') === '1';
    res.setHeader('Content-Type', rows[0].mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${isInline ? 'inline' : 'attachment'}; filename="${safeName}"`);
    return res.status(200).send(Buffer.from(arrayBuf));
  }

  const institutionId = String(req.query?.institutionId || 'inst_1').trim() || 'inst_1';

  // 1. Cota e conta conectada do Drive (About API)
  let quota: {
    limitBytes: number;
    usageBytes: number;
    usageInDriveBytes: number;
    usageInDriveTrashBytes: number;
  } | null = null;
  let driveAccount: { email: string; displayName: string } | null = null;
  try {
    const aboutResp = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=storageQuota,user(displayName,emailAddress)',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (aboutResp.ok) {
      const aboutJson = (await aboutResp.json()) as {
        storageQuota?: { limit?: string; usage?: string; usageInDrive?: string; usageInDriveTrash?: string };
        user?: { displayName?: string; emailAddress?: string };
      };
      if (aboutJson.storageQuota) {
        quota = {
          limitBytes: Number(aboutJson.storageQuota.limit || 0),
          usageBytes: Number(aboutJson.storageQuota.usage || 0),
          usageInDriveBytes: Number(aboutJson.storageQuota.usageInDrive || 0),
          usageInDriveTrashBytes: Number(aboutJson.storageQuota.usageInDriveTrash || 0),
        };
      }
      if (aboutJson.user?.emailAddress || aboutJson.user?.displayName) {
        driveAccount = {
          email: aboutJson.user.emailAddress || '',
          displayName: aboutJson.user.displayName || '',
        };
      }
    }
  } catch (aboutErr: unknown) {
    // Segue sem cota se falhar
    console.warn('[drive/files] cota indisponível:', aboutErr instanceof Error ? aboutErr.name : 'UnknownError');
  }

  // 2. Metadados dos arquivos (RLS garante isolamento estrito do tenant)
  const listUrl = new URL(`${supabaseUrl}/rest/v1/institutional_drive_files`);
  listUrl.searchParams.set('select', '*');
  listUrl.searchParams.set('institution_id', `eq.${institutionId}`);
  listUrl.searchParams.set('order', 'created_at.desc');
  listUrl.searchParams.set('limit', '2000');

  const listResp = await fetch(listUrl.toString(), { headers: restHeaders(ctx) });
  const listPayload = await listResp.json().catch(() => []);
  let dbTableMissing = false;
  let dbError: string | null = null;
  if (!listResp.ok) {
    const errCode = String(listPayload?.code || '');
    const errMsg = String(listPayload?.message || '');
    if (errCode === '42P01' || errCode === 'PGRST205' || errMsg.includes('institutional_drive_files')) {
      dbTableMissing = true;
      dbError = 'A tabela institutional_drive_files ainda não foi criada no Supabase. Execute a migração SQL correspondente.';
    } else {
      dbError = errMsg || `Erro ao consultar índice de arquivos (${listResp.status}).`;
    }
  }

  // 3. Árvore de pastas (cria as pastas raiz padrão para tenants sem nenhuma pasta)
  let folders: unknown[] = [];
  let foldersTableMissing = false;
  try {
    const foldersUrl = new URL(`${supabaseUrl}/rest/v1/institutional_drive_folders`);
    foldersUrl.searchParams.set('select', '*');
    foldersUrl.searchParams.set('institution_id', `eq.${institutionId}`);
    foldersUrl.searchParams.set('order', 'name.asc');
    foldersUrl.searchParams.set('limit', '2000');
    const foldersResp = await fetch(foldersUrl.toString(), { headers: restHeaders(ctx) });
    if (foldersResp.ok) {
      const foldersPayload = await foldersResp.json().catch(() => []);
      folders = Array.isArray(foldersPayload) ? foldersPayload : [];
      if (folders.length === 0) {
        folders = await seedDefaultRootFolders(ctx.rest, institutionId);
      }
    } else {
      const errPayload = await foldersResp.json().catch(() => ({}));
      const errCode = String(errPayload?.code || '');
      const errMsg = String(errPayload?.message || '');
      if (errCode === '42P01' || errCode === 'PGRST205' || errMsg.includes('institutional_drive_folders')) {
        foldersTableMissing = true;
      }
    }
  } catch (foldersErr: unknown) {
    console.warn('[drive/files] falha ao listar pastas:', foldersErr instanceof Error ? foldersErr.name : 'UnknownError');
  }

  return res.status(200).json({
    configured: true,
    quota,
    driveAccount,
    dbTableMissing,
    dbError,
    foldersTableMissing,
    folders,
    files: Array.isArray(listPayload) ? listPayload : [],
  });
}

// ---------------------------------------------------------------------------
// POST: criar pasta OU enviar arquivo em Base64
// ---------------------------------------------------------------------------
async function handleCreateFolder(ctx: HandlerContext) {
  const { req, res } = ctx;
  const institutionId = bodyString(req, 'institutionId', 'inst_1', 120);
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);
  const name = bodyString(req, 'name', '', 80);
  const parentId = isUuid(req.body?.parentId) ? req.body.parentId : null;
  const color = bodyString(req, 'color', 'blue', 24);
  const createdByName = bodyString(req, 'createdByName', 'Servidor Público', 120);

  if (!name) {
    return res.status(400).json({ error: 'Informe um nome válido para a pasta.' });
  }

  let parentChain: FolderRow[] = [];
  if (parentId) {
    const chain = await fetchFolderChain(ctx.rest, parentId);
    if (!chain || chain.length === 0) {
      return res.status(404).json({ error: 'Pasta de destino não encontrada.' });
    }
    parentChain = chain;
  }

  const insertResp = await fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_folders`, {
    method: 'POST',
    headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({
      institution_id: institutionId,
      name,
      parent_id: parentId,
      color,
      drive_folder_id: null,
      created_by_id: ctx.userId,
      created_by_name: createdByName,
    }),
  });

  const inserted = await insertResp.json().catch(() => []);
  if (!insertResp.ok) {
    const errCode = String(inserted?.code || '');
    if (errCode === '23505') {
      return res.status(409).json({ error: 'Já existe uma pasta com este nome neste local.' });
    }
    if (errCode === '42P01' || errCode === 'PGRST205') {
      return res.status(503).json({
        error: 'Execute a migração 20261127010000_drive_folders_and_file_organization.sql no Supabase para habilitar pastas.',
      });
    }
    return res.status(insertResp.status).json({ error: 'Não foi possível criar a pasta no banco de dados.' });
  }

  const folder = (Array.isArray(inserted) ? inserted[0] : inserted) as Record<string, unknown>;
  // Cria a pasta correspondente no Drive (sob a pasta pai) e grava o vínculo
  try {
    folder.drive_folder_id = await ensureChainDriveIds(ctx.rest, ctx.accessToken, institutionName, [
      ...parentChain,
      { id: String(folder.id), institution_id: institutionId, name, parent_id: parentId, drive_folder_id: null },
    ]);
  } catch (driveErr: unknown) {
    // A pasta do Drive será criada sob demanda no primeiro upload
    console.warn('[drive/files] pasta criada sem vínculo no Drive:', driveErr instanceof Error ? driveErr.name : 'UnknownError');
  }

  return res.status(200).json({ configured: true, folder });
}

async function handleUpload(ctx: HandlerContext) {
  const { req, res } = ctx;
  const institutionId = bodyString(req, 'institutionId', 'inst_1', 120);
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);
  const targetFolderUuid = isUuid(req.body?.folderId) ? req.body.folderId : null;
  const tags = cleanTagList(req.body?.tags);
  const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
  const mimeType = bodyString(req, 'mimeType', 'application/octet-stream', 160);
  const base64Data = req.body?.base64Data;
  const description = typeof req.body?.description === 'string' ? req.body.description.slice(0, 500) : '';
  const uploadedByName = bodyString(req, 'uploadedByName', 'Servidor Público', 120);

  if (!fileName || typeof base64Data !== 'string' || !base64Data) {
    return res.status(400).json({ error: 'Nome do arquivo e conteúdo em Base64 são obrigatórios.' });
  }

  if (isPayloadTooLarge(base64Data, 4_400_000)) {
    return res.status(413).json({ error: 'Arquivo excede o limite máximo de envio direto (3 MB por arquivo).' });
  }

  const destination = await resolveDestination(ctx, targetFolderUuid, institutionName);
  if (!destination) {
    return res.status(404).json({ error: 'Pasta de destino não encontrada.' });
  }

  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const fileBuffer = Buffer.from(cleanBase64, 'base64');

  // Multipart upload para Google Drive v3
  const boundary = `-------gestao360_${Date.now()}`;
  const metadataPart = JSON.stringify({
    name: fileName,
    parents: [destination.driveFolderId],
    description,
  });

  const preamble = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf-8'
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--`, 'utf-8');
  const multipartBody = Buffer.concat([preamble, fileBuffer, epilogue]);

  const uploadResp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,webContentLink,createdTime',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ctx.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploadResp.ok) {
    console.error('[drive/files] Falha no upload Google Drive:', uploadResp.status);
    return res.status(502).json({ error: 'Falha ao enviar arquivo ao Google Drive.' });
  }

  const driveFile = (await uploadResp.json()) as DriveFileItem;
  const inserted = await insertFileRecord(ctx, {
    institution_id: institutionId,
    drive_file_id: driveFile.id,
    drive_folder_id: destination.driveFolderId,
    folder_id: targetFolderUuid,
    file_name: driveFile.name || fileName,
    mime_type: driveFile.mimeType || mimeType,
    size_bytes: Number(driveFile.size || fileBuffer.length),
    folder_category: destination.category,
    description: description || null,
    web_view_link: driveFile.webViewLink || null,
    web_content_link: driveFile.webContentLink || null,
    uploaded_by_id: ctx.userId,
    uploaded_by_name: uploadedByName,
    ...(tags.length > 0 ? { tags } : {}),
  });

  if (!inserted) {
    return res.status(502).json({
      error: 'Arquivo enviado ao Drive, mas falhou ao registrar índice no banco (verifique a migração SQL).',
    });
  }
  return res.status(200).json({ configured: true, file: inserted });
}

/** Grava o índice do arquivo no Supabase respeitando a RLS do usuário autenticado. */
async function insertFileRecord(ctx: HandlerContext, record: Record<string, unknown>): Promise<unknown | null> {
  const doInsert = (body: Record<string, unknown>) =>
    fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files`, {
      method: 'POST',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify(body),
    });

  let insertResp = await doInsert(record);
  // Fallback caso a migração 20261127010000 (colunas folder_id/tags) ainda não tenha sido aplicada
  if (!insertResp.ok && (record.folder_id || record.tags)) {
    const legacy = { ...record };
    delete legacy.folder_id;
    delete legacy.tags;
    insertResp = await doInsert(legacy);
  }
  const rows = await insertResp.json().catch(() => []);
  if (!insertResp.ok) return null;
  return Array.isArray(rows) ? rows[0] : rows;
}

// ---------------------------------------------------------------------------
// PATCH: pasta (renomear, cor, mover) ou arquivo (mover, renomear, favorito, tags)
// ---------------------------------------------------------------------------
async function handlePatchFolder(ctx: HandlerContext) {
  const { req, res } = ctx;
  const id = String(req.body?.id || '').trim();
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);
  const current = isUuid(id) ? await fetchFolder(ctx.rest, id) : null;
  if (!current) {
    return res.status(404).json({ error: 'Pasta não encontrada.' });
  }

  const patchBody: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    patchBody.name = req.body.name.trim().slice(0, 80);
  }
  if (typeof req.body?.color === 'string' && req.body.color.trim()) {
    patchBody.color = req.body.color.trim().slice(0, 24);
  }

  let parentChanged = false;
  let newParentChain: Awaited<ReturnType<typeof fetchFolderChain>> = null;
  if (req.body?.parentId !== undefined) {
    const newParentId = isUuid(req.body.parentId) ? req.body.parentId : null;
    if (req.body.parentId && !newParentId) {
      return res.status(400).json({ error: 'Pasta de destino inválida.' });
    }
    if (newParentId !== current.parent_id) {
      if (isDefaultRootFolder(current)) {
        return res.status(400).json({ error: 'As pastas das secretarias ficam sempre na raiz.' });
      }
      if (newParentId) {
        newParentChain = await fetchFolderChain(ctx.rest, newParentId);
        if (!newParentChain || newParentChain.length === 0) {
          return res.status(404).json({ error: 'Pasta de destino não encontrada.' });
        }
        if (newParentChain.some((f) => f.id === current.id)) {
          return res.status(400).json({
            error: 'Não é possível mover uma pasta para dentro dela mesma ou de uma de suas subpastas.',
          });
        }
        if (newParentChain[0].institution_id !== current.institution_id) {
          return res.status(400).json({ error: 'Pasta de destino inválida.' });
        }
      }
      patchBody.parent_id = newParentId;
      parentChanged = true;
    }
  }

  const updateResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_folders?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify(patchBody),
    }
  );

  const updatedRows = await updateResp.json().catch(() => []);
  if (!updateResp.ok || !Array.isArray(updatedRows) || updatedRows.length === 0) {
    const errCode = String(updatedRows?.code || '');
    if (errCode === '23505') {
      return res.status(409).json({ error: 'Já existe uma pasta com este nome neste local.' });
    }
    return res.status(updateResp.ok ? 403 : updateResp.status).json({ error: 'Não foi possível atualizar a pasta.' });
  }

  const updatedFolder = updatedRows[0] as { drive_folder_id?: string | null };
  const driveFolderId = updatedFolder.drive_folder_id;

  if (patchBody.name && isValidDriveId(driveFolderId)) {
    await patchDriveItemMetadata(ctx.accessToken, driveFolderId, { name: patchBody.name });
  }

  if (parentChanged && isValidDriveId(driveFolderId)) {
    try {
      const newParentDriveId = newParentChain
        ? await ensureChainDriveIds(ctx.rest, ctx.accessToken, institutionName, newParentChain)
        : await resolveTenantRootFolder(ctx.accessToken, institutionName);
      await moveDriveItem(ctx.accessToken, driveFolderId, newParentDriveId);
    } catch (moveErr: unknown) {
      console.warn('[drive/files] best-effort mover pasta no Drive:', moveErr instanceof Error ? moveErr.name : 'UnknownError');
    }
  }

  // Compatibilidade: arquivos da subárvore herdam o nome da (nova) pasta raiz
  if (parentChanged || (patchBody.name && !current.parent_id)) {
    await syncSubtreeCategory(ctx.rest, current.institution_id, current.id);
  }

  return res.status(200).json({ success: true, folder: updatedFolder });
}

async function handlePatchFile(ctx: HandlerContext) {
  const { req, res } = ctx;
  const id = String(req.body?.id || '').trim();
  if (!isUuid(id)) {
    return res.status(400).json({ error: 'ID do arquivo é obrigatório.' });
  }
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);

  const patchBody: Record<string, unknown> = {};
  if (typeof req.body?.fileName === 'string' && req.body.fileName.trim()) {
    patchBody.file_name = req.body.fileName.trim().slice(0, 200);
  }
  if (req.body?.description !== undefined) {
    patchBody.description = String(req.body.description || '').trim().slice(0, 500) || null;
  }
  if (typeof req.body?.isStarred === 'boolean') {
    patchBody.is_starred = req.body.isStarred;
  }
  if (Array.isArray(req.body?.tags)) {
    patchBody.tags = cleanTagList(req.body.tags);
  }

  let targetDriveFolderId: string | null = null;
  if (req.body?.folderId !== undefined) {
    const folderId = isUuid(req.body.folderId) ? req.body.folderId : null;
    if (req.body.folderId && !folderId) {
      return res.status(400).json({ error: 'Pasta de destino inválida.' });
    }
    const destination = await resolveDestination(ctx, folderId, institutionName);
    if (!destination) {
      return res.status(404).json({ error: 'Pasta de destino não encontrada.' });
    }
    patchBody.folder_id = folderId;
    patchBody.folder_category = destination.category;
    patchBody.drive_folder_id = destination.driveFolderId;
    targetDriveFolderId = destination.driveFolderId;
  }

  if (Object.keys(patchBody).length === 0) {
    return res.status(400).json({ error: 'Nenhum campo informado para atualização.' });
  }
  patchBody.updated_at = new Date().toISOString();

  const updateResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify(patchBody),
    }
  );

  const updatedRows = await updateResp.json().catch(() => []);
  if (!updateResp.ok || !Array.isArray(updatedRows) || updatedRows.length === 0) {
    return res.status(updateResp.ok ? 403 : updateResp.status).json({
      error: 'Não foi possível atualizar o arquivo. Verifique se a migração 20261127010000 foi aplicada no Supabase.',
    });
  }

  // Sincroniza nome/descrição/pasta no Google Drive (best-effort)
  const updated = updatedRows[0] as { drive_file_id?: string };
  const driveFileId = updated.drive_file_id;
  if (isValidDriveId(driveFileId)) {
    const driveMeta: Record<string, unknown> = {};
    if (patchBody.file_name) driveMeta.name = patchBody.file_name;
    if (req.body?.description !== undefined) driveMeta.description = patchBody.description || '';
    await patchDriveItemMetadata(ctx.accessToken, driveFileId, driveMeta);
    if (targetDriveFolderId) {
      await moveDriveItem(ctx.accessToken, driveFileId, targetDriveFolderId);
    }
  }

  return res.status(200).json({ success: true, file: updated });
}

// ---------------------------------------------------------------------------
// DELETE: pasta (somente vazia e não-secretaria) ou arquivo (lixeira do Drive)
// ---------------------------------------------------------------------------
async function handleDelete(ctx: HandlerContext) {
  const { req, res } = ctx;
  const resource = String(req.query?.resource || 'file').trim();
  const id = String(req.query?.id || '').trim();
  const { supabaseUrl } = ctx.rest;

  if (resource === 'folder') {
    const folder = isUuid(id) ? await fetchFolder(ctx.rest, id) : null;
    if (!folder) {
      return res.status(404).json({ error: 'Pasta não encontrada.' });
    }
    if (isDefaultRootFolder(folder)) {
      return res.status(403).json({ error: 'As pastas das secretarias não podem ser excluídas.' });
    }
    if (!(await isFolderEmpty(ctx.rest, folder.id))) {
      return res.status(409).json({
        error: 'A pasta não está vazia. Mova ou exclua os arquivos e subpastas antes de excluí-la.',
      });
    }
    const delFolderResp = await fetch(
      `${supabaseUrl}/rest/v1/institutional_drive_folders?id=eq.${encodeURIComponent(folder.id)}`,
      { method: 'DELETE', headers: restHeaders(ctx, { Prefer: 'return=representation' }) }
    );
    const deletedFolders = await delFolderResp.json().catch(() => []);
    if (!delFolderResp.ok || !Array.isArray(deletedFolders) || deletedFolders.length === 0) {
      return res.status(403).json({ error: 'Sem permissão ou pasta não localizada para exclusão.' });
    }
    if (isValidDriveId(folder.drive_folder_id)) {
      await trashDriveItem(ctx.accessToken, folder.drive_folder_id);
    }
    return res.status(200).json({ success: true });
  }

  const driveFileId = String(req.query?.driveFileId || '').trim();
  if (!id || !driveFileId) {
    return res.status(400).json({ error: 'Parâmetros id e driveFileId são obrigatórios.' });
  }

  const delDbResp = await fetch(
    `${supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}&drive_file_id=eq.${encodeURIComponent(driveFileId)}`,
    { method: 'DELETE', headers: restHeaders(ctx, { Prefer: 'return=representation' }) }
  );

  const deleted = await delDbResp.json().catch(() => []);
  if (!delDbResp.ok || !Array.isArray(deleted) || deleted.length === 0) {
    return res.status(403).json({ error: 'Sem permissão ou arquivo não localizado para exclusão.' });
  }

  await trashDriveItem(ctx.accessToken, driveFileId);
  return res.status(200).json({ success: true });
}

export default async function handler(req: NodeRequest, res: NodeResponse) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const auth = await verifySupabaseAuthHeader(req.headers?.authorization);
  if (!auth.ok || !auth.userId) {
    return res.status(auth.status || 401).json({ error: auth.error });
  }

  if (!(await checkRateLimitAsync(`drive:${auth.userId}`, 40, 60_000))) {
    return res.status(429).json({ error: 'Limite de requisições ao Drive excedido. Aguarde um minuto.' });
  }

  const tokenRes = await getGoogleDriveAccessToken();
  if (tokenRes.missingConfig) {
    return res.status(200).json({ configured: false, files: [], folders: [], message: tokenRes.error });
  }
  if (!tokenRes.token) {
    return res.status(502).json({ error: tokenRes.error || 'Falha na conexão OAuth com o Google Drive.' });
  }

  const ctx: HandlerContext = {
    req,
    res,
    userId: auth.userId,
    accessToken: tokenRes.token,
    rest: {
      supabaseUrl: (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, ''),
      anonKey: process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
      userAuthHeader: String(req.headers?.authorization),
    },
  };

  try {
    if (req.method === 'GET') return await handleGet(ctx);
    if (req.method === 'POST') {
      const action = String(req.body?.action || 'upload').trim();
      return action === 'create_folder' ? await handleCreateFolder(ctx) : await handleUpload(ctx);
    }
    if (req.method === 'PATCH') {
      const resource = String(req.body?.resource || 'file').trim();
      return resource === 'folder' ? await handlePatchFolder(ctx) : await handlePatchFile(ctx);
    }
    if (req.method === 'DELETE') return await handleDelete(ctx);
    return res.status(405).json({ error: 'Método não permitido.' });
  } catch (internalErr: unknown) {
    console.error('[drive/files] Erro interno:', internalErr instanceof Error ? internalErr.name : 'UnknownError');
    return res.status(500).json({ error: 'Erro interno na integração com o Google Drive.' });
  }
}
