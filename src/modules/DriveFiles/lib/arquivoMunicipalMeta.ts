import { DriveAuditLogRecord, DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
import { safeStorageSet } from '../../../lib/safeStorage';

export type AccessLevel = 'Público' | 'Restrito' | 'Sigiloso';
export type DocumentStatus = 'Rascunho' | 'Em edição' | 'Em revisão' | 'Publicado' | 'Assinado';
export type ArquivoScreen = 'explorer' | 'edit' | 'upload' | 'audit';
export type SidebarFilter = 'home' | 'recent' | 'starred' | 'shared' | 'editing' | 'trash';

export type AuditActionType =
  | 'Criou'
  | 'Visualizou'
  | 'Baixou'
  | 'Bloqueou'
  | 'Editou'
  | 'Excluiu'
  | 'Compartilhou'
  | 'Acesso negado';

export interface FileVersionEntry {
  version: number;
  author: string;
  createdAt: string;
  reason: string;
}

export interface FileExtendedMeta {
  protocol: string;
  doctype: string;
  access: AccessLevel;
  hasLgpd: boolean;
  retention: string;
  status: DocumentStatus;
  version: number;
  linkedProcess: string;
  keywords: string;
  lockedBy: string | null;
  lockedAt: string | null;
  draftNote?: string;
  versions: FileVersionEntry[];
}

export interface AuditLogEntry {
  id: string;
  when: string;
  timestamp: number;
  who: string;
  dept: string;
  action: AuditActionType;
  fileId?: string;
  file: string;
  protocol: string;
  detail: string;
  origin: string;
  isDenied?: boolean;
}

export const DOCTYPE_OPTIONS: Array<{ label: string; retention: string }> = [
  { label: 'Termo de referência', retention: '5 anos após encerramento (tabela de temporalidade)' },
  { label: 'Edital de licitação', retention: '5 anos após encerramento' },
  { label: 'Contrato administrativo', retention: '10 anos' },
  { label: 'Parecer jurídico', retention: 'Permanente' },
  { label: 'Planilha orçamentária', retention: '5 anos' },
  { label: 'Ata de reunião', retention: 'Permanente' },
  { label: 'Laudo técnico', retention: 'Permanente' },
  { label: 'Cronograma de obra', retention: '5 anos' },
  { label: 'Ofício / Memorando', retention: '5 anos' },
  { label: 'Documento administrativo', retention: '5 anos' },
];

export const STATUS_COLORS: Record<DocumentStatus, { bg: string; fg: string }> = {
  'Em edição': { bg: '#FDF1DC', fg: '#6B3F00' },
  Publicado: { bg: '#DDF0E5', fg: '#14532D' },
  Assinado: { bg: '#DCE7F7', fg: '#163A75' },
  Rascunho: { bg: '#ECEFF2', fg: '#3A4652' },
  'Em revisão': { bg: '#EDE4F7', fg: '#4C2A85' },
};

export const AUDIT_ACTION_COLORS: Record<AuditActionType, { bg: string; fg: string }> = {
  Editou: { bg: '#DCE7F7', fg: '#163A75' },
  Visualizou: { bg: '#ECEFF2', fg: '#3A4652' },
  Baixou: { bg: '#E4EEF0', fg: '#1E4D55' },
  Criou: { bg: '#DDF0E5', fg: '#14532D' },
  Excluiu: { bg: '#FBE3E1', fg: '#7A1E14' },
  Compartilhou: { bg: '#EDE4F7', fg: '#4C2A85' },
  'Acesso negado': { bg: '#FBE3E1', fg: '#7A1E14' },
  Bloqueou: { bg: '#FDF1DC', fg: '#6B3F00' },
};

const META_STORAGE_PREFIX = 'g360_arquivo_meta_v1:';
const AUDIT_STORAGE_PREFIX = 'g360_arquivo_audit_v1:';
const TRASH_STORAGE_PREFIX = 'g360_arquivo_trash_v1:';

function readJsonMap<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getRetentionForDocType(doctype: string): string {
  const found = DOCTYPE_OPTIONS.find((item) => item.label === doctype);
  return found?.retention || '5 anos';
}

export function deriveShortExt(fileName: string, mimeType?: string | null): { label: string; bg: string } {
  const lower = (fileName || '').toLowerCase();
  if (mimeType === 'application/vnd.google-apps.document') return { label: 'DOCS', bg: '#1A73E8' };
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return { label: 'SHEETS', bg: '#188038' };
  if (lower.endsWith('.pdf') || mimeType?.includes('pdf')) return { label: 'PDF', bg: '#B42318' };
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv') || mimeType?.includes('spreadsheet')) {
    return { label: 'XLSX', bg: '#1C7A4A' };
  }
  if (lower.endsWith('.docx') || lower.endsWith('.doc') || mimeType?.includes('wordprocessingml')) {
    return { label: 'DOCX', bg: '#1F4E9C' };
  }
  if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || mimeType?.startsWith('image/')) {
    return { label: 'IMG', bg: '#6D28D9' };
  }
  const dot = lower.lastIndexOf('.');
  const ext = dot >= 0 ? lower.slice(dot + 1, dot + 5).toUpperCase() : 'ARQ';
  return { label: ext || 'ARQ', bg: '#3A4652' };
}

export function generateProtocolNumber(seed?: string, folderName?: string): string {
  const year = new Date().getFullYear();
  const cleanFolder = (folderName || 'ARQ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 3);
  const prefix = cleanFolder.length >= 2 ? cleanFolder : 'ARQ';
  let hash = 100;
  const source = seed || `${Date.now()}-${Math.random()}`;
  for (let i = 0; i < source.length; i++) {
    hash = (hash * 31 + source.charCodeAt(i)) % 99000;
  }
  const seq = String(Math.max(1, hash)).padStart(5, '0');
  return `${prefix}-${year}/${seq}`;
}

export function formatShortDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const hhmm = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Hoje, ${hhmm}`;
  const ddmm = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${ddmm}, ${hhmm}`;
}

export function formatAuditTimestamp(ts: number): string {
  const d = new Date(ts);
  const ddmm = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return `${ddmm} ${time}`;
}

function parseMetaFromTags(tags?: string[] | null): Partial<FileExtendedMeta> {
  const parsed: Partial<FileExtendedMeta> = {};
  const keywords: string[] = [];
  for (const tag of tags || []) {
    if (tag.startsWith('proto:')) parsed.protocol = tag.slice(6);
    else if (tag.startsWith('tipo:')) parsed.doctype = tag.slice(5);
    else if (tag.startsWith('acesso:')) {
      const val = tag.slice(7);
      if (val === 'Público' || val === 'Restrito' || val === 'Sigiloso') parsed.access = val;
    } else if (tag.startsWith('status:')) {
      const val = tag.slice(7) as DocumentStatus;
      if (val in STATUS_COLORS) parsed.status = val;
    } else if (tag.startsWith('lgpd:')) parsed.hasLgpd = tag.slice(5) === 'sim';
    else if (tag.startsWith('v:')) parsed.version = Math.max(1, Number.parseInt(tag.slice(2), 10) || 1);
    else if (tag.startsWith('proc:')) parsed.linkedProcess = tag.slice(5);
    else if (tag.startsWith('guarda:')) parsed.retention = tag.slice(7);
    else keywords.push(tag);
  }
  if (keywords.length > 0) parsed.keywords = keywords.join(', ');
  return parsed;
}

export function buildTagsFromMeta(meta: Partial<FileExtendedMeta>, extraKeywords?: string): string[] {
  const tags: string[] = [];
  if (meta.protocol) tags.push(`proto:${meta.protocol}`);
  if (meta.doctype) tags.push(`tipo:${meta.doctype}`);
  if (meta.access) tags.push(`acesso:${meta.access}`);
  if (meta.status) tags.push(`status:${meta.status}`);
  if (meta.version) tags.push(`v:${meta.version}`);
  if (meta.hasLgpd !== undefined) tags.push(`lgpd:${meta.hasLgpd ? 'sim' : 'nao'}`);
  if (meta.linkedProcess) tags.push(`proc:${meta.linkedProcess}`);
  if (meta.retention) tags.push(`guarda:${meta.retention}`);
  const kwSource = extraKeywords ?? meta.keywords ?? '';
  for (const kw of kwSource.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (!tags.includes(kw)) tags.push(kw);
  }
  return tags;
}

export function getAllStoredFileMeta(institutionId: string): Record<string, FileExtendedMeta> {
  return readJsonMap<Record<string, FileExtendedMeta>>(`${META_STORAGE_PREFIX}${institutionId}`, {});
}

const LOCK_TTL_MS = 4 * 60 * 60 * 1000;

export function getFileExtendedMeta(
  institutionId: string,
  file: DriveFileRecord,
  folderName?: string
): FileExtendedMeta {
  const all = getAllStoredFileMeta(institutionId);
  const stored = all[file.id];
  const cloudMeta = (file.meta_json && typeof file.meta_json === 'object'
    ? (file.meta_json as Partial<FileExtendedMeta>)
    : null);
  const fromTags = parseMetaFromTags(file.tags);

  const doctype = cloudMeta?.doctype || stored?.doctype || fromTags.doctype || 'Documento administrativo';
  const version = cloudMeta?.version || stored?.version || fromTags.version || 1;
  const protocol = cloudMeta?.protocol || stored?.protocol || fromTags.protocol || generateProtocolNumber(file.id, folderName);

  // Trava de edição prioriza o estado da nuvem (expira automaticamente após 4h)
  let lockedBy: string | null = null;
  let lockedAt: string | null = null;
  if (file.locked_by_name) {
    const lockTs = file.locked_at ? new Date(file.locked_at).getTime() : Date.now();
    if (!Number.isNaN(lockTs) && Date.now() - lockTs < LOCK_TTL_MS) {
      lockedBy = file.locked_by_name;
      lockedAt = formatShortDateTime(file.locked_at);
    }
  } else if (stored?.lockedBy && file.locked_by_name === undefined) {
    // Fallback local apenas quando o backend ainda não tem a coluna locked_by_name
    lockedBy = stored.lockedBy;
    lockedAt = stored.lockedAt ?? null;
  }

  const status: DocumentStatus = lockedBy
    ? 'Em edição'
    : cloudMeta?.status || stored?.status || fromTags.status || 'Publicado';

  const versions =
    cloudMeta?.versions?.length
      ? cloudMeta.versions
      : stored?.versions?.length
      ? stored.versions
      : [
          {
            version,
            author: file.uploaded_by_name || 'Servidor Público',
            createdAt: formatShortDateTime(file.created_at),
            reason: file.description || 'Envio inicial no Arquivo Municipal',
          },
        ];

  return {
    protocol,
    doctype,
    access: cloudMeta?.access || stored?.access || fromTags.access || 'Restrito',
    hasLgpd: cloudMeta?.hasLgpd ?? stored?.hasLgpd ?? fromTags.hasLgpd ?? false,
    retention: cloudMeta?.retention || stored?.retention || fromTags.retention || getRetentionForDocType(doctype),
    status,
    version,
    linkedProcess: cloudMeta?.linkedProcess || stored?.linkedProcess || fromTags.linkedProcess || '',
    keywords: cloudMeta?.keywords || stored?.keywords || fromTags.keywords || '',
    lockedBy,
    lockedAt,
    draftNote: cloudMeta?.draftNote ?? stored?.draftNote ?? file.description ?? '',
    versions,
  };
}

export function saveFileExtendedMeta(
  institutionId: string,
  fileId: string,
  meta: FileExtendedMeta
): void {
  const all = getAllStoredFileMeta(institutionId);
  all[fileId] = meta;
  safeStorageSet(`${META_STORAGE_PREFIX}${institutionId}`, JSON.stringify(all));
}

export function mapServerAuditLog(row: DriveAuditLogRecord): AuditLogEntry {
  const ts = new Date(row.created_at).getTime() || Date.now();
  const action = (row.action in AUDIT_ACTION_COLORS ? row.action : 'Visualizou') as AuditActionType;
  return {
    id: row.id,
    when: formatAuditTimestamp(ts),
    timestamp: ts,
    who: row.actor_name || 'Servidor Público',
    dept: row.actor_dept || 'Servidor Municipal',
    action,
    fileId: row.file_id || undefined,
    file: row.file_name || 'Documento',
    protocol: row.protocol || '—',
    detail: row.detail || '',
    origin: row.origin || 'Web · Gestão 360',
    isDenied: Boolean(row.is_denied),
  };
}

export function getAuditLogs(institutionId: string): AuditLogEntry[] {
  return readJsonMap<AuditLogEntry[]>(`${AUDIT_STORAGE_PREFIX}${institutionId}`, []);
}

export function appendAuditLog(
  institutionId: string,
  entry: Omit<AuditLogEntry, 'id' | 'when' | 'timestamp'>
): AuditLogEntry[] {
  const now = Date.now();
  const next: AuditLogEntry = {
    ...entry,
    id: `log_${now}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
    when: formatAuditTimestamp(now),
  };
  const current = getAuditLogs(institutionId);
  const updated = [next, ...current].slice(0, 500);
  safeStorageSet(`${AUDIT_STORAGE_PREFIX}${institutionId}`, JSON.stringify(updated));
  return updated;
}

export function getSoftDeletedIds(institutionId: string): Record<string, string> {
  return readJsonMap<Record<string, string>>(`${TRASH_STORAGE_PREFIX}${institutionId}`, {});
}

export function markSoftDeleted(institutionId: string, fileIds: string[]): Record<string, string> {
  const current = getSoftDeletedIds(institutionId);
  const now = new Date().toISOString();
  for (const id of fileIds) {
    current[id] = now;
  }
  safeStorageSet(`${TRASH_STORAGE_PREFIX}${institutionId}`, JSON.stringify(current));
  return current;
}

export function restoreSoftDeleted(institutionId: string, fileId: string): Record<string, string> {
  const current = getSoftDeletedIds(institutionId);
  delete current[fileId];
  safeStorageSet(`${TRASH_STORAGE_PREFIX}${institutionId}`, JSON.stringify(current));
  return current;
}

export function buildFolderBreadcrumb(
  folderId: string | null,
  folders: DriveFolderRecord[]
): DriveFolderRecord[] {
  if (!folderId) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: DriveFolderRecord[] = [];
  let cursor: string | null | undefined = folderId;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const folder = byId.get(cursor);
    if (!folder) break;
    chain.unshift(folder);
    cursor = folder.parent_id;
  }
  return chain;
}

export function exportAuditCsv(rows: AuditLogEntry[]): void {
  const header = ['Data e hora', 'Usuario', 'Lotacao', 'Acao', 'Arquivo', 'Protocolo', 'Detalhe', 'Origem'];
  const escape = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
  const lines = [
    header.join(';'),
    ...rows.map((r) =>
      [r.when, r.who, r.dept, r.action, r.file, r.protocol, r.detail, r.origin].map(escape).join(';')
    ),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `auditoria-arquivo-municipal-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
