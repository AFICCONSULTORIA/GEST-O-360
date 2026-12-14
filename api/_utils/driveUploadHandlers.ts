/**
 * Envio de arquivos do Banco de Arquivos ao Google Drive:
 * - `upload` (multipart, até 3 MB em uma requisição);
 * - `upload_init` + `upload_chunk` (sessão resumable em partes, até 50 MB).
 */
import { isPayloadTooLarge } from './security.js';
import { isValidDriveId, trashDriveItem } from './googleDrive.js';
import { FALLBACK_CATEGORY, fetchFolderChain, isUuid } from './driveFolders.js';
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_CHUNK_BYTES,
  isDriveUploadSessionUrl,
  isValidUploadChunk,
} from './driveTransfer.js';
import {
  DriveFileItem,
  HandlerContext,
  bodyString,
  cleanTagList,
  resolveDestination,
  restHeaders,
} from './driveHandlerContext.js';

const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  'html',
  'htm',
  'xhtml',
  'svg',
  'svgz',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'tsx',
  'php',
  'phtml',
  'asp',
  'aspx',
  'jsp',
  'exe',
  'dll',
  'msi',
  'bat',
  'cmd',
  'sh',
  'bash',
  'ps1',
  'vbs',
  'vbe',
  'wsf',
  'scr',
  'com',
  'jar',
  'hta',
  'cpl',
  'reg',
]);

const BLOCKED_UPLOAD_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
  'application/x-php',
  'text/x-php',
  'application/x-msdownload',
  'application/x-dosexec',
  'application/x-sh',
  'application/x-csh',
  'application/x-bat',
  'application/java-archive',
]);

export function sanitizeMimeType(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t\x00-\x1f\x7f]/g, '').trim().toLowerCase();
  if (!cleaned || !/^[a-z0-9.+-]+\/[a-z0-9.+_-]+$/.test(cleaned)) {
    return 'application/octet-stream';
  }
  return cleaned;
}

export function isBlockedUploadFile(fileName: string, mimeType: string): boolean {
  const cleanMime = sanitizeMimeType(mimeType);
  if (BLOCKED_UPLOAD_MIME_TYPES.has(cleanMime)) return true;

  const trimmed = fileName.trim().toLowerCase();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot >= 0 && lastDot < trimmed.length - 1) {
    const ext = trimmed.slice(lastDot + 1);
    if (BLOCKED_UPLOAD_EXTENSIONS.has(ext)) return true;
  }
  return false;
}

export async function handleUpload(ctx: HandlerContext) {
  const { req, res } = ctx;
  const institutionId = bodyString(req, 'institutionId', 'inst_1', 120);
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);
  const targetFolderUuid = isUuid(req.body?.folderId) ? req.body.folderId : null;
  const tags = cleanTagList(req.body?.tags);
  const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
  const mimeType = sanitizeMimeType(bodyString(req, 'mimeType', 'application/octet-stream', 160));
  const base64Data = req.body?.base64Data;
  const description = typeof req.body?.description === 'string' ? req.body.description.slice(0, 500) : '';
  const uploadedByName = bodyString(req, 'uploadedByName', 'Servidor Público', 120);

  if (!fileName || typeof base64Data !== 'string' || !base64Data) {
    return res.status(400).json({ error: 'Nome do arquivo e conteúdo em Base64 são obrigatórios.' });
  }

  if (isBlockedUploadFile(fileName, mimeType)) {
    return res.status(400).json({
      error: 'Tipo de arquivo não permitido por segurança (arquivos executáveis, scripts ou HTML/SVG ativos são bloqueados).',
    });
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

// ---------------------------------------------------------------------------
// POST action=upload_init / upload_chunk : upload resumable em partes (até 50 MB)
// ---------------------------------------------------------------------------
export async function handleUploadInit(ctx: HandlerContext) {
  const { req, res } = ctx;
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);
  const folderId = isUuid(req.body?.folderId) ? req.body.folderId : null;
  const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 200) : '';
  const mimeType = sanitizeMimeType(bodyString(req, 'mimeType', 'application/octet-stream', 160));
  const description = typeof req.body?.description === 'string' ? req.body.description.slice(0, 500) : '';
  const size = Number(req.body?.size);

  if (!fileName) {
    return res.status(400).json({ error: 'Nome do arquivo é obrigatório.' });
  }
  if (isBlockedUploadFile(fileName, mimeType)) {
    return res.status(400).json({
      error: 'Tipo de arquivo não permitido por segurança (arquivos executáveis, scripts ou HTML/SVG ativos são bloqueados).',
    });
  }
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
    return res.status(413).json({ error: 'O arquivo excede o limite de 50 MB por envio.' });
  }

  const destination = await resolveDestination(ctx, folderId, institutionName);
  if (!destination) {
    return res.status(404).json({ error: 'Pasta de destino não encontrada.' });
  }

  const sessionResp = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,parents,webViewLink,webContentLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ctx.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify({ name: fileName, parents: [destination.driveFolderId], description }),
    }
  );
  const uploadUrl = sessionResp.headers.get('location');
  if (!sessionResp.ok || !isDriveUploadSessionUrl(uploadUrl)) {
    console.error('[drive/files] Falha ao iniciar upload resumable:', sessionResp.status);
    return res.status(502).json({ error: 'Falha ao iniciar o envio ao Google Drive.' });
  }
  return res.status(200).json({ uploadUrl, chunkSize: UPLOAD_CHUNK_BYTES });
}

export async function handleUploadChunk(ctx: HandlerContext) {
  const { req, res } = ctx;
  const uploadUrl = req.body?.uploadUrl;
  const offset = Number(req.body?.offset);
  const total = Number(req.body?.total);
  const base64Data = req.body?.base64Data;

  if (!isDriveUploadSessionUrl(uploadUrl) || typeof base64Data !== 'string' || !base64Data) {
    return res.status(400).json({ error: 'Parte de upload inválida.' });
  }
  if (isPayloadTooLarge(base64Data, 4_400_000)) {
    return res.status(413).json({ error: 'Parte de upload acima do limite.' });
  }
  const chunk = Buffer.from(base64Data, 'base64');
  if (!isValidUploadChunk(offset, chunk.length, total)) {
    return res.status(400).json({ error: 'Parte de upload inválida.' });
  }

  const putResp = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${ctx.accessToken}`,
      'Content-Range': `bytes ${offset}-${offset + chunk.length - 1}/${total}`,
    },
    body: chunk,
  });

  if (putResp.status === 308) {
    const rangeHeader = putResp.headers.get('range');
    const lastByte = rangeHeader ? Number(/-(\d+)$/.exec(rangeHeader)?.[1]) : -1;
    return res.status(200).json({ done: false, received: Number.isFinite(lastByte) ? lastByte + 1 : 0 });
  }
  if (!putResp.ok) {
    console.error('[drive/files] Falha ao enviar parte ao Drive:', putResp.status);
    return res.status(502).json({ error: 'Falha ao enviar parte do arquivo ao Google Drive.' });
  }

  // Última parte: o Drive devolve os metadados do arquivo criado. Valida o destino e indexa.
  const driveFile = (await putResp.json()) as DriveFileItem;
  const institutionId = bodyString(req, 'institutionId', 'inst_1', 120);
  const folderId = isUuid(req.body?.folderId) ? req.body.folderId : null;
  const parents = Array.isArray(driveFile.parents) ? driveFile.parents : [];
  let category = FALLBACK_CATEGORY;
  if (folderId) {
    const chain = await fetchFolderChain(ctx.rest, folderId);
    const leaf = chain && chain.length > 0 ? chain[chain.length - 1] : null;
    if (!chain || !leaf || (isValidDriveId(leaf.drive_folder_id) && !parents.includes(leaf.drive_folder_id))) {
      await trashDriveItem(ctx.accessToken, driveFile.id);
      return res.status(400).json({ error: 'Pasta de destino inválida para este envio.' });
    }
    category = chain[0].name;
  }

  const inserted = await insertFileRecord(ctx, {
    institution_id: institutionId,
    drive_file_id: driveFile.id,
    drive_folder_id: parents[0] || null,
    folder_id: folderId,
    file_name: driveFile.name,
    mime_type: driveFile.mimeType || 'application/octet-stream',
    size_bytes: Number(driveFile.size || total),
    folder_category: category,
    description: (typeof req.body?.description === 'string' ? req.body.description.slice(0, 500) : '') || null,
    web_view_link: driveFile.webViewLink || null,
    web_content_link: driveFile.webContentLink || null,
    uploaded_by_id: ctx.userId,
    uploaded_by_name: bodyString(req, 'uploadedByName', 'Servidor Público', 120),
    ...(cleanTagList(req.body?.tags).length > 0 ? { tags: cleanTagList(req.body?.tags) } : {}),
  });
  if (!inserted) {
    return res.status(502).json({
      error: 'Arquivo enviado ao Drive, mas falhou ao registrar índice no banco (verifique a migração SQL).',
    });
  }
  return res.status(200).json({ done: true, file: inserted });
}

/** Grava o índice do arquivo no Supabase respeitando a RLS do usuário autenticado. */
export async function insertFileRecord(ctx: HandlerContext, record: Record<string, unknown>): Promise<unknown | null> {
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

