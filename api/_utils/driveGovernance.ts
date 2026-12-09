/**
 * Governança na nuvem para o Arquivo Municipal:
 * - Trilha de auditoria imutável (`institutional_drive_audit_logs`)
 * - Substituição do binário de arquivo no Google Drive (nova versão preservando revisões)
 * - Limpeza automática de sessões temporárias expiradas do Google Docs / Planilhas
 */
import { isValidDriveId, trashDriveItem } from './googleDrive.js';
import { isUuid } from './driveFolders.js';
import {
  bodyString,
  canAccessDriveFile,
  HandlerContext,
  isDriveAdminUser,
  isSecretDriveFile,
  restHeaders,
} from './driveHandlerContext.js';

const MAX_REPLACE_BYTES = 4 * 1024 * 1024; // 4 MB por requisição direta serverless

export interface ServerAuditLogRow {
  id: string;
  institution_id: string;
  file_id?: string | null;
  actor_id?: string | null;
  actor_name: string;
  actor_dept: string;
  action: string;
  file_name: string;
  protocol?: string | null;
  detail: string;
  origin: string;
  is_denied?: boolean;
  created_at: string;
}

/** Lista os logs recentes de auditoria do tenant (fallback [] se migração ainda não aplicada). */
export async function fetchAuditLogs(
  ctx: HandlerContext,
  institutionId: string
): Promise<ServerAuditLogRow[]> {
  try {
    const url = new URL(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_audit_logs`);
    url.searchParams.set('select', '*');
    url.searchParams.set('institution_id', `eq.${institutionId}`);
    url.searchParams.set('order', 'created_at.desc');
    url.searchParams.set('limit', '300');
    const resp = await fetch(url.toString(), { headers: restHeaders(ctx) });
    if (!resp.ok) return [];
    const rows = await resp.json().catch(() => []);
    return Array.isArray(rows) ? (rows as ServerAuditLogRow[]) : [];
  } catch {
    return [];
  }
}

/** Grava um evento imutável na trilha de auditoria do Arquivo Municipal. */
export async function handleAuditLogPost(ctx: HandlerContext) {
  const { req, res } = ctx;
  const institutionId = bodyString(req, 'institutionId', 'inst_1', 120);
  const fileId = isUuid(req.body?.fileId) ? String(req.body?.fileId).trim() : null;
  const actorName = bodyString(req, 'who', 'Servidor Público', 120);
  const actorDept = bodyString(req, 'dept', 'Servidor Municipal', 120);
  const action = bodyString(req, 'auditAction', 'Visualizou', 40);
  const fileName = bodyString(req, 'file', 'Documento', 240);
  const protocol = bodyString(req, 'protocol', '', 80);
  const detail = bodyString(req, 'detail', '', 500);
  const origin = bodyString(req, 'origin', 'Web · Gestão 360', 80);
  const isDenied = Boolean(req.body?.isDenied);

  try {
    const resp = await fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_audit_logs`, {
      method: 'POST',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify({
        institution_id: institutionId,
        file_id: fileId,
        actor_id: ctx.userId,
        actor_name: actorName,
        actor_dept: actorDept,
        action,
        file_name: fileName,
        protocol: protocol || null,
        detail,
        origin,
        is_denied: isDenied,
      }),
    });

    if (!resp.ok) {
      // Se a tabela ainda não foi criada no Supabase, não quebra o fluxo do usuário
      return res.status(200).json({ saved: false });
    }
    const rows = await resp.json().catch(() => []);
    const row = Array.isArray(rows) ? rows[0] : rows;
    return res.status(200).json({ saved: true, log: row || null });
  } catch {
    return res.status(200).json({ saved: false });
  }
}

/**
 * Substitui o conteúdo binário de um arquivo existente no Google Drive mantendo o
 * mesmo ID (e preservando o histórico nativo de revisões do Drive).
 */
export async function handleReplaceFileContent(ctx: HandlerContext) {
  const { req, res } = ctx;
  const id = String(req.body?.id || '').trim();
  const base64Raw = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
  const mimeType = bodyString(req, 'mimeType', 'application/octet-stream', 140);

  if (!isUuid(id)) {
    return res.status(400).json({ error: 'Identificador do arquivo inválido.' });
  }
  if (!base64Raw) {
    return res.status(400).json({ error: 'Conteúdo do arquivo revisado não informado.' });
  }

  const base64Clean = base64Raw.includes(',') ? base64Raw.slice(base64Raw.indexOf(',') + 1) : base64Raw;
  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.byteLength === 0) {
    return res.status(400).json({ error: 'O arquivo revisado está vazio.' });
  }
  if (buffer.byteLength > MAX_REPLACE_BYTES) {
    return res.status(413).json({
      error: 'O arquivo revisado excede 4 MB para substituição direta. Use "Salvar como novo arquivo derivado" para arquivos maiores.',
    });
  }

  // Confirma permissão via RLS no Supabase e obtém o drive_file_id
  const checkResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}&select=id,drive_file_id,mime_type,tags,uploaded_by_id&limit=1`,
    { headers: restHeaders(ctx) }
  );
  const rows = (await checkResp.json().catch(() => [])) as Array<{
    id?: string;
    drive_file_id?: string;
    mime_type?: string | null;
    tags?: string[] | null;
    uploaded_by_id?: string | null;
  }>;
  if (!checkResp.ok || !Array.isArray(rows) || rows.length === 0 || !isValidDriveId(rows[0].drive_file_id)) {
    return res.status(403).json({ error: 'Arquivo não encontrado ou sem permissão para atualização.' });
  }
  if (isSecretDriveFile(rows[0])) {
    const isAdmin = await isDriveAdminUser(ctx);
    if (!canAccessDriveFile(ctx, rows[0], isAdmin)) {
      return res.status(403).json({
        error: 'Documento sigiloso: apenas o responsável ou administradores podem atualizar este arquivo.',
      });
    }
  }
  const driveFileId = rows[0].drive_file_id!;

  // Atualiza conteúdo no Google Drive (mantém revisões anteriores no Drive)
  const driveResp = await fetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(driveFileId)}?uploadType=media&fields=id,size,mimeType,modifiedTime`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ctx.accessToken}`,
        'Content-Type': mimeType,
      },
      body: buffer,
    }
  );
  const driveJson = (await driveResp.json().catch(() => ({}))) as {
    id?: string;
    size?: string;
    mimeType?: string;
  };
  if (!driveResp.ok || !driveJson.id) {
    console.error('[drive/files] Falha ao substituir conteúdo no Drive:', driveResp.status);
    return res.status(502).json({ error: 'Não foi possível enviar a nova versão para o Google Drive.' });
  }

  const updateResp = await fetch(
    `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: JSON.stringify({
        size_bytes: Number(driveJson.size || buffer.byteLength),
        mime_type: driveJson.mimeType || mimeType,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  const updated = await updateResp.json().catch(() => []);
  const file = Array.isArray(updated) ? updated[0] : updated;

  return res.status(200).json({ success: true, file });
}

/**
 * Revoga no Google Drive qualquer sessão temporária de edição expirada (> 4h)
 * que eventualmente ficou aberta por fechamento abrupto de navegador.
 */
export async function cleanupExpiredEditSessions(
  ctx: HandlerContext,
  institutionId: string
): Promise<void> {
  try {
    const nowIso = new Date().toISOString();
    const url = new URL(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_edit_sessions`);
    url.searchParams.set('select', 'id,drive_file_id,permission_id');
    url.searchParams.set('institution_id', `eq.${institutionId}`);
    url.searchParams.set('revoked_at', 'is.null');
    url.searchParams.set('expires_at', `lt.${nowIso}`);
    url.searchParams.set('limit', '20');

    const resp = await fetch(url.toString(), { headers: restHeaders(ctx) });
    if (!resp.ok) return;
    const expired = (await resp.json().catch(() => [])) as Array<{
      id: string;
      drive_file_id: string;
      permission_id: string;
    }>;
    if (!Array.isArray(expired) || expired.length === 0) return;

    for (const sess of expired) {
      if (isValidDriveId(sess.drive_file_id) && /^[a-zA-Z0-9_-]{4,80}$/.test(sess.permission_id)) {
        await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(sess.drive_file_id)}/permissions/${encodeURIComponent(sess.permission_id)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${ctx.accessToken}` },
          }
        ).catch(() => {});
      }
      await fetch(
        `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_edit_sessions?id=eq.${encodeURIComponent(sess.id)}`,
        {
          method: 'PATCH',
          headers: restHeaders(ctx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ revoked_at: nowIso }),
        }
      ).catch(() => {});
    }
  } catch {
    // Melhor esforço — nunca bloqueia o GET principal
  }
}

const TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const PURGE_COOLDOWN_MS = 15 * 60 * 1000;
const lastPurgeByTenant = new Map<string, number>();

/**
 * Remove automaticamente arquivos que estão na Lixeira há mais de 30 dias
 * (executado com cooldown de 15 min por prefeitura para evitar sobrecarga).
 */
export async function purgeExpiredTrashFiles(
  ctx: HandlerContext,
  institutionId: string
): Promise<void> {
  const now = Date.now();
  const lastRun = lastPurgeByTenant.get(institutionId) || 0;
  if (now - lastRun < PURGE_COOLDOWN_MS) return;
  lastPurgeByTenant.set(institutionId, now);

  try {
    const cutoffIso = new Date(now - TRASH_RETENTION_MS).toISOString();
    const url = new URL(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files`);
    url.searchParams.set('select', 'id,drive_file_id,file_name');
    url.searchParams.set('institution_id', `eq.${institutionId}`);
    url.searchParams.set('deleted_at', `lt.${cutoffIso}`);
    url.searchParams.set('limit', '20');

    const resp = await fetch(url.toString(), { headers: restHeaders(ctx) });
    if (!resp.ok) return;
    const expired = (await resp.json().catch(() => [])) as Array<{
      id: string;
      drive_file_id: string;
      file_name: string;
    }>;
    if (!Array.isArray(expired) || expired.length === 0) return;

    for (const item of expired) {
      const delResp = await fetch(
        `${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_files?id=eq.${encodeURIComponent(item.id)}`,
        { method: 'DELETE', headers: restHeaders(ctx) }
      ).catch(() => null);
      if (delResp && delResp.ok) {
        if (isValidDriveId(item.drive_file_id)) {
          await trashDriveItem(ctx.accessToken, item.drive_file_id).catch(() => {});
        }
        await fetch(`${ctx.rest.supabaseUrl}/rest/v1/institutional_drive_audit_logs`, {
          method: 'POST',
          headers: restHeaders(ctx, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            institution_id: institutionId,
            file_id: null,
            actor_id: 'system',
            actor_name: 'Sistema (Retenção 30 dias)',
            actor_dept: 'Governança Automática',
            action: 'Excluiu',
            file_name: item.file_name || 'Arquivo expirado',
            detail: 'Exclusão definitiva automática após 30 dias na lixeira',
            origin: 'Sistema · Gestão 360',
            is_denied: false,
          }),
        }).catch(() => {});
      }
    }
  } catch {
    // Melhor esforço — nunca bloqueia a listagem
  }
}
