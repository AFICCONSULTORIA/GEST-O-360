/**
 * Acesso às tabelas do Banco de Arquivos via PostgREST usando o JWT do próprio
 * usuário (RLS por institution_id garante o isolamento do tenant) e regras da
 * árvore única de pastas.
 */
import { ensureDriveFolder, isValidDriveId, resolveTenantRootFolder, sanitizeDriveName } from './googleDrive.js';

/**
 * Pastas raiz padrão (secretarias). Mantenha em sincronia com
 * DEFAULT_ROOT_FOLDERS em src/modules/DriveFiles/lib/driveTree.ts e com a
 * migration 20261201010000_drive_single_folder_tree.sql (há teste garantindo).
 */
export const DEFAULT_ROOT_FOLDERS: ReadonlyArray<{ name: string; color: string }> = [
  { name: 'Geral', color: 'slate' },
  { name: 'Frotas & Abastecimento', color: 'amber' },
  { name: 'Educação', color: 'violet' },
  { name: 'Saúde', color: 'rose' },
  { name: 'Contabilidade & Finanças', color: 'emerald' },
  { name: 'Licitações & Contratos', color: 'blue' },
  { name: 'Leis & Decretos', color: 'cyan' },
  { name: 'RH & Servidores', color: 'blue' },
];

export const FALLBACK_CATEGORY = 'Geral';
const MAX_FOLDER_DEPTH = 32;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function isDefaultRootFolder(folder: { name: string; parent_id?: string | null }): boolean {
  if (folder.parent_id) return false;
  const normalized = folder.name.trim().toLowerCase();
  return DEFAULT_ROOT_FOLDERS.some((d) => d.name.toLowerCase() === normalized);
}

export interface FolderRow {
  id: string;
  institution_id: string;
  name: string;
  parent_id: string | null;
  drive_folder_id: string | null;
}

export interface SupabaseRestContext {
  supabaseUrl: string;
  anonKey: string;
  userAuthHeader: string;
}

function restHeaders(ctx: SupabaseRestContext, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: ctx.anonKey, Authorization: ctx.userAuthHeader, ...extra };
}

const FOLDER_COLUMNS = 'id,institution_id,name,parent_id,drive_folder_id';

export async function fetchFolder(ctx: SupabaseRestContext, id: string): Promise<FolderRow | null> {
  if (!isUuid(id)) return null;
  const resp = await fetch(
    `${ctx.supabaseUrl}/rest/v1/institutional_drive_folders?id=eq.${encodeURIComponent(id)}&select=${FOLDER_COLUMNS}&limit=1`,
    { headers: restHeaders(ctx) }
  );
  if (!resp.ok) return null;
  const rows = (await resp.json().catch(() => [])) as FolderRow[];
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

/** Cadeia da raiz até a pasta (inclusive). Null se a pasta não é visível via RLS. */
export async function fetchFolderChain(ctx: SupabaseRestContext, id: string): Promise<FolderRow[] | null> {
  const chain: FolderRow[] = [];
  const seen = new Set<string>();
  let currentId: string | null = id;
  while (currentId && chain.length < MAX_FOLDER_DEPTH) {
    if (seen.has(currentId)) break;
    seen.add(currentId);
    const folder = await fetchFolder(ctx, currentId);
    if (!folder) return chain.length === 0 ? null : chain;
    chain.unshift(folder);
    currentId = folder.parent_id;
  }
  return chain;
}

export async function listInstitutionFolders(ctx: SupabaseRestContext, institutionId: string): Promise<FolderRow[]> {
  const resp = await fetch(
    `${ctx.supabaseUrl}/rest/v1/institutional_drive_folders?institution_id=eq.${encodeURIComponent(institutionId)}&select=${FOLDER_COLUMNS}&limit=2000`,
    { headers: restHeaders(ctx) }
  );
  if (!resp.ok) return [];
  const rows = (await resp.json().catch(() => [])) as FolderRow[];
  return Array.isArray(rows) ? rows : [];
}

/** Garante que cada pasta da cadeia tenha uma pasta correspondente no Drive. Retorna o ID da última. */
export async function ensureChainDriveIds(
  ctx: SupabaseRestContext,
  accessToken: string,
  institutionName: string,
  chain: FolderRow[]
): Promise<string> {
  let parentDriveId = await resolveTenantRootFolder(accessToken, institutionName);
  for (const folder of chain) {
    if (isValidDriveId(folder.drive_folder_id)) {
      parentDriveId = folder.drive_folder_id;
      continue;
    }
    const driveId = await ensureDriveFolder(accessToken, sanitizeDriveName(folder.name, 80, 'Pasta'), parentDriveId);
    folder.drive_folder_id = driveId;
    const patchResp = await fetch(
      `${ctx.supabaseUrl}/rest/v1/institutional_drive_folders?id=eq.${encodeURIComponent(folder.id)}`,
      {
        method: 'PATCH',
        headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ drive_folder_id: driveId }),
      }
    );
    if (!patchResp.ok) console.warn('[drive] não foi possível gravar drive_folder_id da pasta:', patchResp.status);
    parentDriveId = driveId;
  }
  return parentDriveId;
}

/** IDs da pasta e de todas as descendentes, a partir da lista completa do tenant. */
export function collectSubtreeIds(rootId: string, folders: FolderRow[]): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const f of folders) {
    if (!f.parent_id) continue;
    const list = childrenByParent.get(f.parent_id) || [];
    list.push(f.id);
    childrenByParent.set(f.parent_id, list);
  }
  const result: string[] = [];
  const stack = [rootId];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    stack.push(...(childrenByParent.get(id) || []));
  }
  return result;
}

/**
 * Compatibilidade: folder_category dos arquivos da subárvore passa a ser o nome
 * da pasta raiz atual. Best-effort (não bloqueia a operação principal).
 */
export async function syncSubtreeCategory(
  ctx: SupabaseRestContext,
  institutionId: string,
  folderId: string
): Promise<void> {
  try {
    const folders = await listInstitutionFolders(ctx, institutionId);
    const byId = new Map(folders.map((f) => [f.id, f]));
    let root = byId.get(folderId);
    let guard = 0;
    while (root?.parent_id && guard < MAX_FOLDER_DEPTH) {
      root = byId.get(root.parent_id);
      guard += 1;
    }
    if (!root) return;
    const ids = collectSubtreeIds(folderId, folders);
    const resp = await fetch(
      `${ctx.supabaseUrl}/rest/v1/institutional_drive_files?folder_id=in.(${ids.map(encodeURIComponent).join(',')})`,
      {
        method: 'PATCH',
        headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify({ folder_category: root.name }),
      }
    );
    if (!resp.ok) console.warn('[drive] best-effort sincronizar folder_category falhou:', resp.status);
  } catch (syncErr: unknown) {
    console.warn('[drive] best-effort sincronizar folder_category:', syncErr instanceof Error ? syncErr.name : 'UnknownError');
  }
}

/** true se a pasta não tem subpastas nem arquivos indexados. */
export async function isFolderEmpty(ctx: SupabaseRestContext, folderId: string): Promise<boolean> {
  const [subResp, filesResp] = await Promise.all([
    fetch(
      `${ctx.supabaseUrl}/rest/v1/institutional_drive_folders?parent_id=eq.${encodeURIComponent(folderId)}&select=id&limit=1`,
      { headers: restHeaders(ctx) }
    ),
    fetch(
      `${ctx.supabaseUrl}/rest/v1/institutional_drive_files?folder_id=eq.${encodeURIComponent(folderId)}&select=id&limit=1`,
      { headers: restHeaders(ctx) }
    ),
  ]);
  if (!subResp.ok || !filesResp.ok) return false;
  const subRows = (await subResp.json().catch(() => [])) as unknown[];
  const fileRows = (await filesResp.json().catch(() => [])) as unknown[];
  return Array.isArray(subRows) && subRows.length === 0 && Array.isArray(fileRows) && fileRows.length === 0;
}

/** Cria as pastas raiz padrão para um tenant que ainda não possui nenhuma pasta. */
export async function seedDefaultRootFolders(ctx: SupabaseRestContext, institutionId: string): Promise<unknown[]> {
  const resp = await fetch(`${ctx.supabaseUrl}/rest/v1/institutional_drive_folders`, {
    method: 'POST',
    headers: restHeaders(ctx, { 'Content-Type': 'application/json', Prefer: 'return=representation' }),
    body: JSON.stringify(
      DEFAULT_ROOT_FOLDERS.map((d) => ({
        institution_id: institutionId,
        name: d.name,
        parent_id: null,
        color: d.color,
        created_by_name: 'Sistema',
      }))
    ),
  });
  if (!resp.ok) {
    console.warn('[drive] não foi possível criar pastas raiz padrão:', resp.status);
    return [];
  }
  const rows = (await resp.json().catch(() => [])) as unknown[];
  return Array.isArray(rows) ? rows : [];
}
