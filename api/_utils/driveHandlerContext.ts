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
  accessToken: string;
  rest: SupabaseRestContext;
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

