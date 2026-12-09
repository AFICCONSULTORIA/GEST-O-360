import { getApiAuthHeaders } from '../supabase';
import { fetchDriveFileBlob, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, ProgressCallback, uploadDriveFileInChunks } from './driveTransfer';

export { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from './driveTransfer';

export interface DriveFolderRecord {
  id: string;
  institution_id: string;
  name: string;
  parent_id?: string | null;
  color: string;
  drive_folder_id?: string | null;
  created_by_id?: string | null;
  created_by_name: string;
  created_at: string;
  updated_at?: string;
}

export interface DriveFileRecord {
  id: string;
  institution_id: string;
  drive_file_id: string;
  drive_folder_id?: string | null;
  folder_id?: string | null;
  file_name: string;
  mime_type?: string | null;
  size_bytes: number;
  folder_category: string;
  description?: string | null;
  is_starred?: boolean;
  tags?: string[] | null;
  web_view_link?: string | null;
  web_content_link?: string | null;
  uploaded_by_id?: string | null;
  uploaded_by_name: string;
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
  deleted_by_id?: string | null;
  deleted_by_name?: string | null;
  locked_by_id?: string | null;
  locked_by_name?: string | null;
  locked_at?: string | null;
  meta_json?: Record<string, unknown> | null;
}

export interface DriveAuditLogRecord {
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

export interface DriveQuotaInfo {
  limitBytes: number;
  usageBytes: number;
  usageInDriveBytes?: number;
  usageInDriveTrashBytes?: number;
}

export interface DriveAccountInfo {
  email: string;
  displayName: string;
}

export interface DriveListResponse {
  configured: boolean;
  quota?: DriveQuotaInfo | null;
  driveAccount?: DriveAccountInfo | null;
  dbTableMissing?: boolean;
  dbError?: string | null;
  foldersTableMissing?: boolean;
  folders: DriveFolderRecord[];
  files: DriveFileRecord[];
  hasMore?: boolean;
  nextOffset?: number;
  auditLogs?: DriveAuditLogRecord[];
  message?: string;
}

/** Até este tamanho o envio é feito em uma única requisição (multipart). */
export const MAX_DIRECT_UPLOAD_MB = 3;
export const MAX_DIRECT_UPLOAD_BYTES = MAX_DIRECT_UPLOAD_MB * 1024 * 1024;

export async function listDriveFiles(params: {
  institutionId: string;
  limit?: number;
  offset?: number;
}): Promise<DriveListResponse> {
  const url = new URL('/api/drive/files', window.location.origin);
  url.searchParams.set('institutionId', params.institutionId || 'inst_1');
  if (params.limit) url.searchParams.set('limit', String(params.limit));
  if (params.offset && params.offset > 0) url.searchParams.set('offset', String(params.offset));

  const headers = await getApiAuthHeaders();
  const resp = await fetch(url.toString(), { method: 'GET', headers });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(json?.error || `Falha ao listar arquivos do Drive (${resp.status}).`);
  }
  return {
    configured: Boolean(json?.configured),
    quota: json?.quota || null,
    driveAccount: json?.driveAccount || null,
    dbTableMissing: Boolean(json?.dbTableMissing),
    dbError: json?.dbError || null,
    foldersTableMissing: Boolean(json?.foldersTableMissing),
    folders: Array.isArray(json?.folders) ? json.folders : [],
    files: Array.isArray(json?.files) ? json.files : [],
    hasMore: Boolean(json?.hasMore),
    nextOffset: Number(json?.nextOffset || 0),
    auditLogs: Array.isArray(json?.auditLogs) ? json.auditLogs : [],
    message: json?.message,
  };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadDriveFile(params: {
  file: File;
  institutionId: string;
  institutionName: string;
  /** Pasta de destino (null = raiz). folder_category é derivado no servidor. */
  folderId?: string | null;
  tags?: string[];
  description?: string;
  uploadedByName?: string;
  onProgress?: ProgressCallback;
}): Promise<DriveFileRecord> {
  if (params.file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`O arquivo "${params.file.name}" excede o limite de ${MAX_UPLOAD_MB} MB por envio.`);
  }

  // Arquivos maiores: envio em partes (sessão resumable do Google Drive)
  if (params.file.size > MAX_DIRECT_UPLOAD_BYTES) {
    return uploadDriveFileInChunks<DriveFileRecord>({
      file: params.file,
      onProgress: params.onProgress,
      metadata: {
        institutionId: params.institutionId || 'inst_1',
        institutionName: params.institutionName || 'Prefeitura Municipal',
        folderId: params.folderId || null,
        tags: params.tags || [],
        description: params.description || '',
        uploadedByName: params.uploadedByName || 'Servidor Público'
      }
    });
  }

  const base64Data = await fileToBase64(params.file);
  const headers = await getApiAuthHeaders();

  const resp = await fetch('/api/drive/files', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'upload',
      institutionId: params.institutionId || 'inst_1',
      institutionName: params.institutionName || 'Prefeitura Municipal',
      folderId: params.folderId || null,
      tags: params.tags || [],
      fileName: params.file.name,
      mimeType: params.file.type || 'application/octet-stream',
      base64Data,
      description: params.description || '',
      uploadedByName: params.uploadedByName || 'Servidor Público',
    }),
  });

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.file) {
    throw new Error(json?.error || `Falha ao enviar arquivo ao Google Drive (${resp.status}).`);
  }
  params.onProgress?.(params.file.size, params.file.size);
  return json.file as DriveFileRecord;
}

export async function createDriveFolder(params: {
  institutionId: string;
  institutionName: string;
  name: string;
  parentId?: string | null;
  color?: string;
  createdByName?: string;
}): Promise<DriveFolderRecord> {
  const headers = await getApiAuthHeaders();
  const resp = await fetch('/api/drive/files', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'create_folder',
      institutionId: params.institutionId || 'inst_1',
      institutionName: params.institutionName || 'Prefeitura Municipal',
      name: params.name.trim(),
      parentId: params.parentId || null,
      color: params.color || 'blue',
      createdByName: params.createdByName || 'Servidor Público',
    }),
  });

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.folder) {
    throw new Error(json?.error || `Não foi possível criar a pasta (${resp.status}).`);
  }
  return json.folder as DriveFolderRecord;
}

export async function updateDriveFolder(params: {
  id: string;
  institutionName?: string;
  name?: string;
  color?: string;
  parentId?: string | null;
}): Promise<DriveFolderRecord> {
  const headers = await getApiAuthHeaders();
  const resp = await fetch('/api/drive/files', {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      resource: 'folder',
      id: params.id,
      institutionName: params.institutionName || 'Prefeitura Municipal',
      ...(params.name !== undefined ? { name: params.name } : {}),
      ...(params.color !== undefined ? { color: params.color } : {}),
      ...(params.parentId !== undefined ? { parentId: params.parentId } : {}),
    }),
  });

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.folder) {
    throw new Error(json?.error || `Não foi possível atualizar a pasta (${resp.status}).`);
  }
  return json.folder as DriveFolderRecord;
}

export async function deleteDriveFolder(id: string): Promise<void> {
  const url = new URL('/api/drive/files', window.location.origin);
  url.searchParams.set('resource', 'folder');
  url.searchParams.set('id', id);
  const headers = await getApiAuthHeaders();

  const resp = await fetch(url.toString(), { method: 'DELETE', headers });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(json?.error || 'Não foi possível excluir a pasta.');
  }
}

export async function updateDriveFile(params: {
  id: string;
  institutionName?: string;
  fileName?: string;
  description?: string | null;
  /** Mover para a pasta (null = raiz). O servidor resolve a pasta no Drive. */
  folderId?: string | null;
  isStarred?: boolean;
  tags?: string[];
  deletedAt?: string | null;
  deletedByName?: string | null;
  lockedByName?: string | null;
  metaJson?: Record<string, unknown>;
}): Promise<DriveFileRecord> {
  const headers = await getApiAuthHeaders();
  const resp = await fetch('/api/drive/files', {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      resource: 'file',
      ...params,
    }),
  });

  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.file) {
    throw new Error(json?.error || `Não foi possível atualizar o arquivo (${resp.status}).`);
  }
  return json.file as DriveFileRecord;
}

/** Baixa o conteúdo em partes (Blob) — usado pela pré-visualização e pelo download. */
export function fetchDriveFileContent(
  file: Pick<DriveFileRecord, 'drive_file_id' | 'mime_type'>,
  options: { onProgress?: ProgressCallback; signal?: AbortSignal } = {}
): Promise<Blob> {
  return fetchDriveFileBlob(file.drive_file_id, { mimeType: file.mime_type || undefined, ...options });
}

export async function downloadDriveFile(
  file: Pick<DriveFileRecord, 'drive_file_id' | 'mime_type' | 'file_name'>,
  onProgress?: ProgressCallback
): Promise<void> {
  const blob = await fetchDriveFileContent(file, { onProgress });
  const baseName = file.file_name || 'arquivo';
  const finalName =
    blob.type === 'application/pdf' && !baseName.toLowerCase().endsWith('.pdf')
      ? `${baseName}.pdf`
      : baseName;
  saveBlobAs(blob, finalName);
}

export function saveBlobAs(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || 'arquivo';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function deleteDriveFile(id: string, driveFileId: string): Promise<void> {
  const url = new URL('/api/drive/files', window.location.origin);
  url.searchParams.set('id', id);
  url.searchParams.set('driveFileId', driveFileId);
  const headers = await getApiAuthHeaders();

  const resp = await fetch(url.toString(), { method: 'DELETE', headers });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(json?.error || 'Não foi possível excluir o arquivo.');
  }
}

export async function createGoogleDriveFile(params: {
  docKind: 'document' | 'spreadsheet';
  name: string;
  institutionId: string;
  institutionName: string;
  folderId?: string | null;
  tags?: string[];
  description?: string;
  uploadedByName?: string;
  htmlContent?: string;
  docxBase64?: string;
}): Promise<DriveFileRecord> {
  const headers = await getApiAuthHeaders();
  const resp = await fetch('/api/drive/files', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'create_google_file',
      docKind: params.docKind,
      name: params.name.trim(),
      institutionId: params.institutionId || 'inst_1',
      institutionName: params.institutionName || 'Prefeitura Municipal',
      folderId: params.folderId || null,
      tags: params.tags || [],
      description: params.description || '',
      uploadedByName: params.uploadedByName || 'Servidor Público',
      ...(params.docxBase64 ? { docxBase64: params.docxBase64 } : {}),
      ...(params.htmlContent ? { htmlContent: params.htmlContent } : {}),
    }),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.file) {
    throw new Error(json?.error || `Não foi possível criar o documento no Google Drive (${resp.status}).`);
  }
  return json.file as DriveFileRecord;
}

export async function manageDriveEditSession(params: {
  mode: 'start' | 'end';
  driveFileId: string;
  permissionId?: string | null;
  keepalive?: boolean;
}): Promise<{ permissionId?: string; embedUrl?: string; revoked?: boolean }> {
  const headers = await getApiAuthHeaders();
  const resp = await fetch('/api/drive/files', {
    method: 'POST',
    headers,
    keepalive: Boolean(params.keepalive),
    body: JSON.stringify({
      action: 'edit_session',
      mode: params.mode,
      driveFileId: params.driveFileId,
      ...(params.permissionId ? { permissionId: params.permissionId } : {}),
    }),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(json?.error || 'Não foi possível gerenciar a sessão de edição no Google Drive.');
  }
  return json as { permissionId?: string; embedUrl?: string; revoked?: boolean };
}

/** Grava evento na trilha imutável de auditoria do Arquivo Municipal na nuvem. */
export async function postDriveAuditLog(params: {
  institutionId: string;
  fileId?: string;
  who: string;
  dept: string;
  auditAction: string;
  file: string;
  protocol: string;
  detail: string;
  origin?: string;
  isDenied?: boolean;
}): Promise<void> {
  try {
    const headers = await getApiAuthHeaders();
    await fetch('/api/drive/files', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'audit_log',
        ...params,
      }),
    });
  } catch {
    // Melhor esforço — mantém cache local se offline
  }
}

/** Substitui o conteúdo binário de um arquivo existente no Drive (nova versão). */
export async function replaceDriveFileContent(params: {
  id: string;
  file: File;
}): Promise<DriveFileRecord> {
  const base64Data = await fileToBase64(params.file);
  const headers = await getApiAuthHeaders();
  const resp = await fetch('/api/drive/files', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      action: 'replace_file_content',
      id: params.id,
      mimeType: params.file.type || 'application/octet-stream',
      base64Data,
    }),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json?.file) {
    throw new Error(json?.error || `Não foi possível enviar a nova versão (${resp.status}).`);
  }
  return json.file as DriveFileRecord;
}
