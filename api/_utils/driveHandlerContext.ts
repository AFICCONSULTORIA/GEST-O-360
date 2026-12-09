/**
 * Contexto compartilhado pelos handlers do Banco de Arquivos (api/drive/files.ts).
 */
import { resolveTenantRootFolder } from './googleDrive.js';
import { FALLBACK_CATEGORY, SupabaseRestContext, ensureChainDriveIds, fetchFolderChain } from './driveFolders.js';

export interface NodeRequest {
  method?: string;
  headers?: Record<string, string | undefined>;
  query?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
}

export interface NodeResponse {
  setHeader: (name: string, value: string) => NodeResponse;
  status: (code: number) => NodeResponse;
  json: (payload: unknown) => NodeResponse;
  send: (payload: Buffer | string) => NodeResponse;
  end: () => NodeResponse;
}

export interface DriveFileItem {
  id: string;
  name: string;
  parents?: string[];
  mimeType?: string;
  size?: string;
  webViewLink?: string;
  webContentLink?: string;
  createdTime?: string;
}

export interface HandlerContext {
  req: NodeRequest;
  res: NodeResponse;
  userId: string;
  userEmail?: string;
  accessToken: string;
  rest: SupabaseRestContext;
}

const ADMIN_ROLES = new Set(['admin', 'super admin', 'super_admin', 'superadmin']);

/**
 * Verifica no servidor (tabela `admin_users`) se o usuário autenticado tem perfil
 * de administrador ativo (`Admin` ou `Super Admin`).
 */
export async function isDriveAdminUser(ctx: HandlerContext): Promise<boolean> {
  const { supabaseUrl } = ctx.rest;
  if (!supabaseUrl) return false;

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const headers: Record<string, string> = serviceRoleKey
    ? { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` }
    : restHeaders(ctx);

  const filters: string[] = [];
  if (ctx.userId) filters.push(`id.eq.${ctx.userId}`);
  const cleanEmail = (ctx.userEmail || '').trim().toLowerCase();
  if (cleanEmail) filters.push(`email.ilike.${cleanEmail}`);
  if (filters.length === 0) return false;

  try {
    const url = new URL(`${supabaseUrl}/rest/v1/admin_users`);
    url.searchParams.set('select', 'role,status');
    url.searchParams.set('or', `(${filters.join(',')})`);
    url.searchParams.set('limit', '5');
    const resp = await fetch(url.toString(), { headers });
    if (!resp.ok) return false;
    const rows = (await resp.json().catch(() => [])) as Array<{ role?: string; status?: string }>;
    if (!Array.isArray(rows)) return false;
    return rows.some((row) => {
      const status = (row.status || 'Ativo').trim().toLowerCase();
      if (status !== 'ativo' && status !== 'active') return false;
      const role = (row.role || '').trim().toLowerCase();
      return ADMIN_ROLES.has(role);
    });
  } catch {
    return false;
  }
}

export interface SecretCheckRow {
  tags?: string[] | null;
  meta_json?: Record<string, unknown> | null;
  uploaded_by_id?: string | null;
}

/** Verifica se o arquivo está classificado como Sigiloso (via tag ou meta_json). */
export function isSecretDriveFile(row: SecretCheckRow): boolean {
  if (Array.isArray(row.tags) && row.tags.includes('acesso:Sigiloso')) return true;
  if (row.meta_json && typeof row.meta_json === 'object' && row.meta_json.access === 'Sigiloso') {
    return true;
  }
  return false;
}

/**
 * Arquivos Sigilosos só podem ser acessados por administradores (`Admin` / `Super Admin`)
 * ou pelo próprio servidor que fez o envio (`uploaded_by_id === ctx.userId`).
 */
export function canAccessDriveFile(
  ctx: HandlerContext,
  row: SecretCheckRow,
  isAdmin: boolean
): boolean {
  if (!isSecretDriveFile(row)) return true;
  if (isAdmin) return true;
  return Boolean(row.uploaded_by_id && row.uploaded_by_id === ctx.userId);
}

export function restHeaders(ctx: HandlerContext, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: ctx.rest.anonKey, Authorization: ctx.rest.userAuthHeader, ...extra };
}

export function bodyString(req: NodeRequest, key: string, fallback: string, maxLength: number): string {
  const raw = req.body?.[key];
  return (typeof raw === 'string' ? raw.trim() : '').slice(0, maxLength) || fallback;
}

export function cleanTagList(raw: unknown): string[] {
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
export async function resolveDestination(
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

