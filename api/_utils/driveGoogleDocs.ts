/**
 * Criação de Google Docs / Planilhas nativos no Google Drive e controle de
 * sessão temporária de edição (Modo 2: libera escrita apenas durante o check-out
 * e revoga automaticamente ao finalizar/descartar).
 */
import { isValidDriveId, sanitizeDriveName } from './googleDrive.js';
import { isUuid } from './driveFolders.js';
import {
  bodyString,
  cleanTagList,
  HandlerContext,
  resolveDestination,
  restHeaders,
} from './driveHandlerContext.js';

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
const GOOGLE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';

export function isGoogleWorkspaceMime(mimeType?: string | null): boolean {
  return mimeType === GOOGLE_DOC_MIME || mimeType === GOOGLE_SHEET_MIME;
}

export function buildGoogleEmbedUrl(driveFileId: string, mimeType?: string | null): string {
  const id = encodeURIComponent(driveFileId);
  const lower = (mimeType || '').toLowerCase();
  if (
    lower === GOOGLE_SHEET_MIME ||
    lower.includes('spreadsheet') ||
    lower.includes('excel')
  ) {
    return `https://docs.google.com/spreadsheets/d/${id}/edit?embedded=true`;
  }
  return `https://docs.google.com/document/d/${id}/edit?embedded=true`;
}

/** Cria um Google Docs ou Google Planilhas na pasta escolhida do Drive (com suporte a HTML timbrado inicial). */
export async function handleCreateGoogleFile(ctx: HandlerContext) {
  const { req, res } = ctx;
  const docKind = String(req.body?.docKind || 'document').trim();
  const mimeType = docKind === 'spreadsheet' ? GOOGLE_SHEET_MIME : GOOGLE_DOC_MIME;
  const defaultTitle = docKind === 'spreadsheet' ? 'Nova Planilha' : 'Novo Documento';
  const rawName = bodyString(req, 'name', defaultTitle, 140);
  const fileName = sanitizeDriveName(rawName, 140, defaultTitle);
  const institutionId = bodyString(req, 'institutionId', 'inst_1', 80);
  const institutionName = bodyString(req, 'institutionName', 'Prefeitura Municipal', 120);
  const uploadedByName = bodyString(req, 'uploadedByName', 'Servidor Público', 120);
  const description = bodyString(req, 'description', '', 500);
  const tags = cleanTagList(req.body?.tags);
  const htmlContent =
    typeof req.body?.htmlContent === 'string' && req.body.htmlContent.trim().length > 0
      ? req.body.htmlContent.slice(0, 1_500_000)
      : '';
  const docxBase64 =
    typeof req.body?.docxBase64 === 'string' && req.body.docxBase64.trim().length > 0
      ? req.body.docxBase64.trim().slice(0, 3_500_000)
      : '';

  const rawFolderId = typeof req.body?.folderId === 'string' ? req.body.folderId.trim() : '';
  if (rawFolderId && !isUuid(rawFolderId)) {
    return res.status(400).json({ error: 'Identificador de pasta inválido.' });
  }
  const folderId = rawFolderId || null;

  const dest = await resolveDestination(ctx, folderId, institutionName);
  if (!dest) {
    return res.status(404).json({ error: 'Pasta de destino não encontrada.' });
  }

  let createResp: Response;
  if (docxBase64 && mimeType === GOOGLE_DOC_MIME) {
    // Upload multipart DOCX -> Google Docs nativo: preserva Cabeçalho e Rodapé reais em todas as páginas
    const boundary = `g360_docx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const metadataPart = JSON.stringify({
      name: fileName,
      mimeType: GOOGLE_DOC_MIME,
      parents: [dest.driveFolderId],
    });
    const docxBuffer = Buffer.from(docxBase64, 'base64');
    const preamble = Buffer.from(
      [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        metadataPart,
        `--${boundary}`,
        'Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        '',
        '',
      ].join('\r\n'),
      'utf-8'
    );
    const epilogue = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf-8');
    const multipartBody = Buffer.concat([preamble, docxBuffer, epilogue]);

    createResp = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
  } else if (htmlContent && mimeType === GOOGLE_DOC_MIME) {
    // Upload multipart: o Google Drive converte automaticamente o HTML (com papel timbrado)
    // em um documento nativo Google Docs editável.
    const boundary = `g360_doc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const metadataPart = JSON.stringify({
      name: fileName,
      mimeType: GOOGLE_DOC_MIME,
      parents: [dest.driveFolderId],
    });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadataPart,
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      '',
      htmlContent,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    createResp = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,webContentLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
  } else {
    createResp = await fetch(
      'https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink,webContentLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: fileName,
          mimeType,
          parents: [dest.driveFolderId],
        }),
      }
    );
  }

  const driveFile = (await createResp.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    mimeType?: string;
    webViewLink?: string;
    webContentLink?: string;
  };
  if (!createResp.ok || !driveFile.id) {
    console.error('[drive/files] Falha ao criar arquivo Google Docs/Sheets:', createResp.status);
    return res.status(502).json({ error: 'Não foi possível criar o documento no Google Drive.' });
  }

  const insertResp = await fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files`, {
    method: 'POST',
    headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify({
      institution_id: institutionId,
      drive_file_id: driveFile.id,
      drive_folder_id: dest.driveFolderId,
      folder_id: folderId,
      file_name: driveFile.name || fileName,
      mime_type: driveFile.mimeType || mimeType,
      size_bytes: 0,
      folder_category: dest.category,
      description: description || null,
      tags,
      web_view_link: driveFile.webViewLink || buildGoogleEmbedUrl(driveFile.id, mimeType),
      web_content_link: driveFile.webContentLink || null,
      uploaded_by_id: ctx.userId,
      uploaded_by_name: uploadedByName,
    }),
  });

  const inserted = await insertResp.json().catch(() => []);
  if (!insertResp.ok) {
    return res.status(insertResp.status).json({ error: 'Documento criado no Drive, mas falhou ao registrar no banco.' });
  }

  const record = (Array.isArray(inserted) ? inserted[0] : inserted) as Record<string, unknown>;
  return res.status(200).json({ configured: true, file: record });
}

/**
 * Sessão temporária de edição (Modo 2):
 * - `mode: 'start'`: concede permissão temporária de escrita para o editor embutido (bloqueado para arquivos Sigilosos)
 * - `mode: 'end'`: revoga imediatamente a permissão temporária no Google Drive
 */
export async function handleEditSession(ctx: HandlerContext) {
  const { req, res } = ctx;
  const mode = String(req.body?.mode || '').trim();
  const driveFileId = String(req.body?.driveFileId || '').trim();
  if (!isValidDriveId(driveFileId)) {
    return res.status(400).json({ error: 'Identificador do arquivo no Drive inválido.' });
  }

  // Verifica permissão do usuário autenticado via RLS no Supabase antes de alterar permissões no Drive
  const checkResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?drive_file_id=eq.${encodeURIComponent(driveFileId)}&select=id,institution_id,mime_type,tags&limit=1`,
    { headers: restHeaders(ctx) }
  );
  const rows = (await checkResp.json().catch(() => [])) as Array<{
    id?: string;
    institution_id?: string;
    mime_type?: string | null;
    tags?: string[] | null;
  }>;
  if (!checkResp.ok || !Array.isArray(rows) || rows.length === 0) {
    return res.status(403).json({ error: 'Arquivo não encontrado ou sem permissão para esta instituição.' });
  }

  const row = rows[0];

  if (mode === 'start') {
    const isSecret = Array.isArray(row.tags) && row.tags.includes('acesso:Sigiloso');
    if (isSecret) {
      return res.status(403).json({
        error: 'Arquivos classificados como Sigilosos não permitem edição temporária por link embutido.',
      });
    }

    const permResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/permissions?fields=id`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ctx.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'anyone',
          role: 'writer',
          allowFileDiscovery: false,
        }),
      }
    );

    const permJson = (await permResp.json().catch(() => ({}))) as { id?: string };
    if (!permResp.ok || !permJson.id) {
      console.error('[drive/files] Falha ao abrir sessão de edição temporária:', permResp.status);
      return res.status(502).json({ error: 'Não foi possível habilitar a edição embutida no Google Drive.' });
    }

    // Registra sessão ativa no Supabase para revogação automática após 4h caso o usuário feche a aba
    const expiresAt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    await fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_edit_sessions`, {
      method: 'POST',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        institution_id: row.institution_id || 'inst_1',
        drive_file_id: driveFileId,
        permission_id: permJson.id,
        user_id: ctx.userId,
        expires_at: expiresAt,
      }),
    }).catch(() => {});

    return res.status(200).json({
      configured: true,
      permissionId: permJson.id,
      embedUrl: buildGoogleEmbedUrl(driveFileId, row.mime_type),
    });
  }

  if (mode === 'end') {
    const permissionId = String(req.body?.permissionId || 'anyoneWithLink').trim();
    const safePermId = /^[a-zA-Z0-9_-]{4,80}$/.test(permissionId) ? permissionId : 'anyoneWithLink';
    const delResp = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/permissions/${encodeURIComponent(safePermId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ctx.accessToken}` },
      }
    );
    // 204 = revogado; 404 = já não existia
    if (!delResp.ok && delResp.status !== 404) {
      console.warn('[drive/files] Falha ao revogar permissão temporária:', delResp.status);
    }
    // Marca sessão como revogada na tabela de controle (best-effort)
    await fetch(
      `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_edit_sessions?drive_file_id=eq.${encodeURIComponent(driveFileId)}&permission_id=eq.${encodeURIComponent(safePermId)}&revoked_at=is.null`,
      {
        method: 'PATCH',
        headers: restHeaders(ctx, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ revoked_at: new Date().toISOString() }),
      }
    ).catch(() => {});

    return res.status(200).json({ configured: true, revoked: true });
  }

  return res.status(400).json({ error: 'Modo de sessão inválido (use start ou end).' });
}
