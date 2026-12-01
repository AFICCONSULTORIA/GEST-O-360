/**
 * Utilitários da integração com a API REST do Google Drive v3 usados pelo
 * Banco de Arquivos (api/drive/files.ts). Nenhuma função aqui registra tokens
 * ou devolve detalhes internos do Google ao cliente.
 */

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

export interface DriveTokenResult {
  token?: string;
  missingConfig?: boolean;
  error?: string;
}

const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,120}$/;

export function isValidDriveId(value: unknown): value is string {
  return typeof value === 'string' && DRIVE_ID_PATTERN.test(value);
}

/** Remove caracteres inválidos para nomes de pasta e limita o tamanho. */
export function sanitizeDriveName(name: string, maxLength: number, fallback: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, maxLength) || fallback;
}

// Cache do access token em memória (instância quente da função). Nunca é registrado em log.
let cachedToken: { value: string; expiresAt: number } | null = null;
const TOKEN_SAFETY_MARGIN_MS = 60_000;

/** Somente para testes: descarta o token em cache. */
export function resetDriveTokenCacheForTests(): void {
  cachedToken = null;
}

export async function getGoogleDriveAccessToken(): Promise<DriveTokenResult> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    return {
      missingConfig: true,
      error:
        'Credenciais OAuth do Google Drive não configuradas no servidor (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_DRIVE_REFRESH_TOKEN).',
    };
  }

  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return { token: cachedToken.value };
  }

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const json = (await resp.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!resp.ok || !json.access_token) {
    cachedToken = null;
    // Registra apenas o código de erro do Google (ex.: invalid_grant) — nunca o token nem a descrição.
    console.error('[drive] falha ao renovar token OAuth do Google:', typeof json.error === 'string' ? json.error : resp.status);
    return { error: 'Falha na autenticação com o Google Drive. Verifique as credenciais OAuth no servidor.' };
  }

  const ttlMs = Math.max(0, Number(json.expires_in || 0) * 1000 - TOKEN_SAFETY_MARGIN_MS);
  cachedToken = ttlMs > 0 ? { value: json.access_token, expiresAt: Date.now() + ttlMs } : null;
  return { token: json.access_token };
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/** Localiza (ou cria) uma pasta pelo nome dentro de `parentId` no Google Drive. */
export async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const cleanName = folderName.trim() || 'Geral';
  const parentFilter = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : '';
  const q = `mimeType = 'application/vnd.google-apps.folder' and trashed = false and name = '${escapeDriveQueryValue(cleanName)}'${parentFilter}`;

  const searchUrl = new URL(DRIVE_FILES_URL);
  searchUrl.searchParams.set('q', q);
  searchUrl.searchParams.set('fields', 'files(id, name)');
  searchUrl.searchParams.set('pageSize', '1');

  const searchResp = await fetch(searchUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (searchResp.ok) {
    const searchJson = (await searchResp.json()) as { files?: Array<{ id: string }> };
    if (searchJson.files && searchJson.files.length > 0) {
      return searchJson.files[0].id;
    }
  }

  const createResp = await fetch(`${DRIVE_FILES_URL}?fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: cleanName,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });

  if (!createResp.ok) {
    throw new Error(`Google Drive recusou a criação de pasta (${createResp.status}).`);
  }

  const created = (await createResp.json()) as { id: string };
  return created.id;
}

/** Pasta do tenant no Drive: GESTAO_360_ARQUIVOS (ou raiz configurada) / <Prefeitura>. */
export async function resolveTenantRootFolder(accessToken: string, institutionName: string): Promise<string> {
  const configuredRootId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim();
  const rootFolderId = configuredRootId || (await ensureDriveFolder(accessToken, 'GESTAO_360_ARQUIVOS'));
  return ensureDriveFolder(accessToken, sanitizeDriveName(institutionName, 80, 'Prefeitura'), rootFolderId);
}

/**
 * Move um item (arquivo ou pasta) para `newParentId` no Google Drive, removendo
 * todos os pais atuais. Best-effort: falhas são registradas sem detalhes sensíveis.
 */
export async function moveDriveItem(accessToken: string, driveItemId: string, newParentId: string): Promise<boolean> {
  if (!isValidDriveId(driveItemId) || !isValidDriveId(newParentId)) return false;
  try {
    const metaResp = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(driveItemId)}?fields=parents`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const meta = (await metaResp.json().catch(() => ({}))) as { parents?: string[] };
    const currentParents = Array.isArray(meta.parents) ? meta.parents : [];
    if (currentParents.length === 1 && currentParents[0] === newParentId) return true;

    const patchUrl = new URL(`${DRIVE_FILES_URL}/${encodeURIComponent(driveItemId)}`);
    patchUrl.searchParams.set('addParents', newParentId);
    const toRemove = currentParents.filter((p) => p !== newParentId);
    if (toRemove.length > 0) patchUrl.searchParams.set('removeParents', toRemove.join(','));
    patchUrl.searchParams.set('fields', 'id');

    const patchResp = await fetch(patchUrl.toString(), {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!patchResp.ok) {
      console.warn('[drive] best-effort mover item no Drive falhou:', patchResp.status);
      return false;
    }
    return true;
  } catch (moveErr: unknown) {
    console.warn('[drive] best-effort mover item no Drive:', moveErr instanceof Error ? moveErr.name : 'UnknownError');
    return false;
  }
}

/** Atualiza metadados (nome/descrição) de um item no Drive. Best-effort. */
export async function patchDriveItemMetadata(
  accessToken: string,
  driveItemId: string,
  metadata: Record<string, unknown>
): Promise<void> {
  if (!isValidDriveId(driveItemId) || Object.keys(metadata).length === 0) return;
  try {
    const resp = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(driveItemId)}?fields=id`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    });
    if (!resp.ok) console.warn('[drive] best-effort metadados no Drive falhou:', resp.status);
  } catch (syncErr: unknown) {
    console.warn('[drive] best-effort metadados no Drive:', syncErr instanceof Error ? syncErr.name : 'UnknownError');
  }
}

/** Envia um item para a lixeira do Drive. Best-effort. */
export async function trashDriveItem(accessToken: string, driveItemId: string): Promise<void> {
  await patchDriveItemMetadata(accessToken, driveItemId, { trashed: true });
}
