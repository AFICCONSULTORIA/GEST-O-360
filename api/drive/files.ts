import { checkRateLimitAsync, resolveAllowedOrigin, verifySupabaseAuthHeader } from '../_utils/security.js';
import {
  getGoogleDriveAccessToken,
  isValidDriveId,
  moveDriveItem,
  patchDriveItemMetadata,
  resolveTenantRootFolder,
  trashDriveItem,
} from '../_utils/googleDrive.js';
import {
  FolderRow,
  ensureChainDriveIds,
  fetchFolder,
  fetchFolderChain,
  isDefaultRootFolder,
  isFolderEmpty,
  isUuid,
  seedDefaultRootFolders,
  syncSubtreeCategory,
} from '../_utils/driveFolders.js';
import { parseRequestedRange, readBodyLimited, totalFromContentRange } from '../_utils/driveTransfer.js';
import {
  HandlerContext,
  NodeRequest,
  NodeResponse,
  SecretCheckRow,
  bodyString,
  canAccessDriveFile,
  cleanTagList,
  isDriveAdminUser,
  isSecretDriveFile,
  resolveDestination,
  restHeaders,
} from '../_utils/driveHandlerContext.js';
import { handleUpload, handleUploadChunk, handleUploadInit } from '../_utils/driveUploadHandlers.js';
import {
  handleCreateGoogleFile,
  handleEditSession,
  isGoogleWorkspaceMime,
} from '../_utils/driveGoogleDocs.js';
import {
  cleanupExpiredEditSessions,
  fetchAuditLogs,
  handleAuditLogPost,
  handleReplaceFileContent,
  purgeExpiredTrashFiles,
} from '../_utils/driveGovernance.js';

export const config = {
  maxDuration: 60,
};

// ---------------------------------------------------------------------------
// GET: lista (com cota) ou download/preview via proxy autenticado
// ---------------------------------------------------------------------------
async function handleGet(ctx: HandlerContext) {
  const { req, res, accessToken } = ctx;
  const { supabaseUrl } = ctx.rest;

  const downloadId = String(req.query?.downloadId || '').trim();
  if (downloadId) return handleDownloadChunk(ctx, downloadId);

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

  // 2. Metadados dos arquivos (RLS garante isolamento estrito do tenant + paginação)
  const rawLimit = Number(req.query?.limit || 500);
  const pageLimit = Number.isFinite(rawLimit) ? Math.min(2000, Math.max(20, Math.floor(rawLimit))) : 500;
  const rawOffset = Number(req.query?.offset || 0);
  const pageOffset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

  const listUrl = new URL(`${supabaseUrl}/rest/v1/institutional_drive_files`);
  listUrl.searchParams.set('select', '*');
  listUrl.searchParams.set('institution_id', `eq.${institutionId}`);
  listUrl.searchParams.set('order', 'created_at.desc');
  listUrl.searchParams.set('limit', String(pageLimit + 1));
  if (pageOffset > 0) listUrl.searchParams.set('offset', String(pageOffset));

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
      // Detalhes do banco ficam só no log do servidor
      console.error('[drive/files] falha ao listar índice de arquivos:', errCode || listResp.status);
      dbError = 'Não foi possível consultar o índice de arquivos. Tente novamente em instantes.';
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

  // Filtra documentos Sigilosos: somente Admin/Super Admin ou o próprio criador veem
  const fetchedRows = Array.isArray(listPayload) ? (listPayload as Array<Record<string, unknown>>) : [];
  const hasMore = fetchedRows.length > pageLimit;
  const pageRows = hasMore ? fetchedRows.slice(0, pageLimit) : fetchedRows;
  const hasSecretFiles = pageRows.some((f) => isSecretDriveFile(f as SecretCheckRow));
  const isAdmin = hasSecretFiles ? await isDriveAdminUser(ctx) : false;
  const visibleFiles = hasSecretFiles
    ? pageRows.filter((f) => canAccessDriveFile(ctx, f as SecretCheckRow, isAdmin))
    : pageRows;

  // 4. Auditoria na nuvem + limpeza best-effort de sessões Google Docs expiradas (> 4h) e lixeira (> 30d)
  const [auditLogs] = await Promise.all([
    pageOffset === 0 ? fetchAuditLogs(ctx, institutionId) : Promise.resolve([]),
    pageOffset === 0 ? cleanupExpiredEditSessions(ctx, institutionId) : Promise.resolve(),
    pageOffset === 0 ? purgeExpiredTrashFiles(ctx, institutionId) : Promise.resolve(),
  ]);

  return res.status(200).json({
    configured: true,
    quota,
    driveAccount,
    dbTableMissing,
    dbError,
    foldersTableMissing,
    folders,
    files: visibleFiles,
    hasMore,
    nextOffset: pageOffset + pageRows.length,
    auditLogs,
  });
}

// ---------------------------------------------------------------------------
// GET ?downloadId=...&range=bytes=a-b : download/preview por partes (206, <= 4 MB)
// ---------------------------------------------------------------------------
async function handleDownloadChunk(ctx: HandlerContext, downloadId: string) {
  const { req, res } = ctx;
  if (!isValidDriveId(downloadId)) {
    return res.status(400).json({ error: 'ID de arquivo inválido.' });
  }
  const range = parseRequestedRange(String(req.query?.range || req.headers?.range || ''));
  if (!range) {
    return res.status(416).json({ error: 'Faixa de bytes inválida.' });
  }

  // Permissão via RLS (JWT do usuário) antes de CADA parte
  const checkResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?drive_file_id=eq.${encodeURIComponent(downloadId)}&select=id,institution_id,file_name,mime_type,size_bytes,tags,uploaded_by_id&limit=1`,
    { headers: restHeaders(ctx) }
  );
  const rows = (await checkResp.json().catch(() => [])) as Array<{
    id?: string;
    institution_id?: string;
    file_name?: string;
    mime_type?: string;
    size_bytes?: number;
    tags?: string[] | null;
    uploaded_by_id?: string | null;
  }>;
  if (!checkResp.ok || !Array.isArray(rows) || rows.length === 0) {
    return res.status(403).json({ error: 'Arquivo não encontrado ou sem permissão para esta instituição.' });
  }
  const row = rows[0];
  if (isSecretDriveFile(row)) {
    const isAdmin = await isDriveAdminUser(ctx);
    if (!canAccessDriveFile(ctx, row, isAdmin)) {
      // Registra tentativa de acesso negado na trilha de auditoria (best-effort)
      await fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_audit_logs`, {
        method: 'POST',
        headers: restHeaders(ctx, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          institution_id: row.institution_id || 'inst_1',
          file_id: row.id || null,
          actor_id: ctx.userId,
          actor_name: ctx.userEmail || 'Servidor',
          actor_dept: 'Acesso Restrito',
          action: 'Acesso negado',
          file_name: row.file_name || 'Documento sigiloso',
          detail: 'Tentativa bloqueada de visualizar/baixar documento Sigiloso',
          origin: 'API · Gestão 360',
          is_denied: true,
        }),
      }).catch(() => {});
      return res.status(403).json({
        error: 'Documento sigiloso: acesso restrito ao responsável pelo envio ou administradores.',
      });
    }
  }

  // Google Docs / Planilhas nativos precisam ser exportados (até 10 MB, fatiado por Range para a Vercel)
  if (isGoogleWorkspaceMime(row.mime_type)) {
    const exportResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(downloadId)}/export?mimeType=application%2Fpdf`,
      { headers: { Authorization: `Bearer ${ctx.accessToken}` } }
    );
    if (!exportResp.ok) {
      return res.status(502).json({ error: 'Não foi possível exportar o documento do Google Drive.' });
    }
    const pdfBuf = await readBodyLimited(exportResp, 10 * 1024 * 1024);
    const safePdfName = `${(row.file_name || 'documento').replace(/[^\w.\-() ]+/g, '_')}.pdf`;
    const isInline = String(req.query?.inline || '') === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${isInline ? 'inline' : 'attachment'}; filename="${safePdfName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges');

    const totalLen = pdfBuf.byteLength;
    if (totalLen === 0 || (range.start === 0 && totalLen <= range.end + 1)) {
      return res.status(200).send(pdfBuf);
    }
    if (range.start >= totalLen) {
      res.setHeader('Content-Range', `bytes */${totalLen}`);
      return res.status(416).json({ error: 'Faixa fora do tamanho do arquivo exportado.' });
    }
    const sliceEnd = Math.min(range.end, totalLen - 1);
    const slice = pdfBuf.subarray(range.start, sliceEnd + 1);
    res.setHeader('Content-Range', `bytes ${range.start}-${sliceEnd}/${totalLen}`);
    return res.status(206).send(slice);
  }

  const fileResp = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(downloadId)}?alt=media`, {
    headers: { Authorization: `Bearer ${ctx.accessToken}`, Range: `bytes=${range.start}-${range.end}` },
  });
  if (fileResp.status === 416) {
    res.setHeader('Content-Range', `bytes */${Number(row.size_bytes) || 0}`);
    return res.status(416).json({ error: 'Faixa fora do tamanho do arquivo.' });
  }
  if (!fileResp.ok) {
    console.error('[drive/files] Falha ao baixar parte do Drive:', fileResp.status);
    return res.status(502).json({ error: 'Não foi possível baixar o arquivo do Google Drive.' });
  }
  if (fileResp.status === 200 && range.start > 0) {
    // O Drive ignorou o Range: não é possível servir a parte pedida com segurança
    await fileResp.body?.cancel();
    return res.status(502).json({ error: 'Não foi possível baixar o arquivo do Google Drive.' });
  }

  const body = await readBodyLimited(fileResp, range.end - range.start + 1);
  const total =
    totalFromContentRange(fileResp.headers.get('content-range')) ??
    (Number(fileResp.headers.get('content-length')) || Number(row.size_bytes) || body.length);

  const safeName = (row.file_name || 'arquivo').replace(/[^\w.\-() ]+/g, '_');
  const requestedInline = String(req.query?.inline || '') === '1';
  const rawMime = String(row.mime_type || 'application/octet-stream').trim().toLowerCase();
  // Allowlist estrita para visualização inline (evita Stored XSS via HTML/SVG/JS no mesmo domínio)
  const isSafeInlineMime =
    rawMime === 'application/pdf' ||
    rawMime === 'image/png' ||
    rawMime === 'image/jpeg' ||
    rawMime === 'image/webp' ||
    rawMime === 'image/gif' ||
    rawMime === 'text/plain' ||
    rawMime.startsWith('audio/') ||
    rawMime.startsWith('video/');
  const effectiveInline = requestedInline && isSafeInlineMime;
  const effectiveContentType = isSafeInlineMime ? rawMime : 'application/octet-stream';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', effectiveContentType);
  res.setHeader('Content-Disposition', `${effectiveInline ? 'inline' : 'attachment'}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges');
  if (total === 0 || body.length === 0) {
    return res.status(200).send(Buffer.alloc(0));
  }
  res.setHeader('Content-Range', `bytes ${range.start}-${range.start + body.length - 1}/${total}`);
  return res.status(206).send(body);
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

  // Valida proteção de documento Sigiloso antes de permitir qualquer edição
  const currentResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}&select=id,tags,uploaded_by_id&limit=1`,
    { headers: restHeaders(ctx) }
  );
  const currentRows = (await currentResp.json().catch(() => [])) as Array<SecretCheckRow>;
  if (currentResp.ok && Array.isArray(currentRows) && currentRows.length > 0 && isSecretDriveFile(currentRows[0])) {
    const isAdmin = await isDriveAdminUser(ctx);
    if (!canAccessDriveFile(ctx, currentRows[0], isAdmin)) {
      return res.status(403).json({
        error: 'Documento sigiloso: apenas o responsável ou administradores podem alterar este arquivo.',
      });
    }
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
  if (req.body?.deletedAt !== undefined) {
    if (!(await isDriveAdminUser(ctx))) {
      return res.status(403).json({ error: 'Apenas administradores podem mover ou restaurar arquivos da lixeira.' });
    }
    patchBody.deleted_at = req.body.deletedAt ? String(req.body.deletedAt).slice(0, 64) : null;
    patchBody.deleted_by_id = req.body.deletedAt ? ctx.userId : null;
    patchBody.deleted_by_name = req.body.deletedAt
      ? bodyString(req, 'deletedByName', 'Administrador', 120)
      : null;
  }
  if (req.body?.lockedByName !== undefined) {
    const lockName = req.body.lockedByName ? String(req.body.lockedByName).trim().slice(0, 120) : null;
    patchBody.locked_by_name = lockName;
    patchBody.locked_by_id = lockName ? ctx.userId : null;
    patchBody.locked_at = lockName ? new Date().toISOString() : null;
  }
  if (req.body?.metaJson && typeof req.body.metaJson === 'object' && !Array.isArray(req.body.metaJson)) {
    patchBody.meta_json = req.body.metaJson;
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

  let updateResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify(patchBody),
    }
  );

  let updatedRows = await updateResp.json().catch(() => []);
  // Retrocompatibilidade: se as novas colunas de governança (20261208010000) ainda não foram aplicadas,
  // reenvia apenas as colunas base para não interromper o uso.
  if (!updateResp.ok && updateResp.status === 400) {
    const fallbackBody = { ...patchBody };
    delete fallbackBody.deleted_at;
    delete fallbackBody.deleted_by_id;
    delete fallbackBody.deleted_by_name;
    delete fallbackBody.locked_by_id;
    delete fallbackBody.locked_by_name;
    delete fallbackBody.locked_at;
    delete fallbackBody.meta_json;
    if (Object.keys(fallbackBody).length > 1) {
      updateResp = await fetch(
        `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
          body: JSON.stringify(fallbackBody),
        }
      );
      updatedRows = await updateResp.json().catch(() => []);
    }
  }

  if (!updateResp.ok || !Array.isArray(updatedRows) || updatedRows.length === 0) {
    return res.status(updateResp.ok ? 403 : updateResp.status).json({
      error: 'Não foi possível atualizar o arquivo. Verifique se as migrações do Arquivo Municipal foram aplicadas no Supabase.',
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
    if (!(await isDriveAdminUser(ctx))) {
      return res.status(403).json({ error: 'Apenas administradores podem excluir pastas.' });
    }
    const folder = isUuid(id) ? await fetchFolder(ctx.rest, id) : null;
    if (!folder) {
      return res.status(404).json({ error: 'Pasta não encontrada.' });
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

  if (!(await isDriveAdminUser(ctx))) {
    return res.status(403).json({ error: 'Apenas administradores podem excluir arquivos.' });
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

  // Partes de download/upload têm limite próprio (um arquivo de 50 MB = ~13-20 partes)
  const action = String(req.body?.action || 'upload').trim();
  const isDownloadChunk = req.method === 'GET' && Boolean(req.query?.downloadId);
  const isUploadChunk = req.method === 'POST' && action === 'upload_chunk';
  const [bucket, limit] = isDownloadChunk ? ['drive-dl', 300] : isUploadChunk ? ['drive-up', 120] : ['drive', 40];
  if (!(await checkRateLimitAsync(`${bucket}:${auth.userId}`, limit, 60_000))) {
    return res.status(429).json({ error: 'Limite de requisições ao Drive excedido. Aguarde um minuto.' });
  }

  const tokenRes = await getGoogleDriveAccessToken();
  if (tokenRes.missingConfig) {
    return res.status(200).json({ configured: false, files: [], folders: [], message: tokenRes.error });
  }
  if (!tokenRes.token) {
    return res.status(502).json({ error: 'Falha na conexão OAuth com o Google Drive.' });
  }

  const ctx: HandlerContext = {
    req,
    res,
    userId: auth.userId,
    userEmail: auth.email,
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
      if (action === 'create_folder') return await handleCreateFolder(ctx);
      if (action === 'create_google_file') return await handleCreateGoogleFile(ctx);
      if (action === 'edit_session') return await handleEditSession(ctx);
      if (action === 'audit_log') return await handleAuditLogPost(ctx);
      if (action === 'replace_file_content') return await handleReplaceFileContent(ctx);
      if (action === 'upload_init') return await handleUploadInit(ctx);
      if (action === 'upload_chunk') return await handleUploadChunk(ctx);
      return await handleUpload(ctx);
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
