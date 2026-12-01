/**
 * Regras puras da árvore única de pastas do Banco de Arquivos (estilo Google Drive).
 * Sem efeitos colaterais: usadas pelos hooks/componentes e cobertas por testes.
 */
import type { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';

/**
 * Pastas raiz padrão (secretarias). Mantenha em sincronia com
 * api/_utils/driveFolders.ts e com a migration 20261201010000_drive_single_folder_tree.sql.
 */
export const DEFAULT_ROOT_FOLDERS: readonly string[] = [
  'Geral',
  'Frotas & Abastecimento',
  'Educação',
  'Saúde',
  'Contabilidade & Finanças',
  'Licitações & Contratos',
  'Leis & Decretos',
  'RH & Servidores'
];

const MAX_DEPTH = 64;

export type FolderIndex = Map<string, DriveFolderRecord>;

export function buildFolderIndex(folders: DriveFolderRecord[]): FolderIndex {
  return new Map(folders.map((f) => [f.id, f]));
}

export function sortFoldersByName(folders: DriveFolderRecord[]): DriveFolderRecord[] {
  return [...folders].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function isDefaultRootFolder(folder: Pick<DriveFolderRecord, 'name' | 'parent_id'>): boolean {
  if (folder.parent_id) return false;
  const normalized = folder.name.trim().toLowerCase();
  return DEFAULT_ROOT_FOLDERS.some((name) => name.toLowerCase() === normalized);
}

/** Cadeia da raiz até a pasta (inclusive). Protegida contra ciclos. */
export function getFolderPath(folderId: string | null | undefined, index: FolderIndex): DriveFolderRecord[] {
  const chain: DriveFolderRecord[] = [];
  const seen = new Set<string>();
  let current = folderId ? index.get(folderId) : undefined;
  while (current && !seen.has(current.id) && chain.length < MAX_DEPTH) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.parent_id ? index.get(current.parent_id) : undefined;
  }
  return chain;
}

/** Nome da pasta raiz da pasta (compatibilidade com folder_category). */
export function getRootCategoryName(folderId: string | null | undefined, index: FolderIndex): string {
  const path = getFolderPath(folderId, index);
  return path.length > 0 ? path[0].name : 'Geral';
}

/** Caminho curto para exibição: "Saúde › … › Exames". */
export function formatShortPath(folderId: string | null | undefined, index: FolderIndex, maxSegments = 3): string {
  const names = getFolderPath(folderId, index).map((f) => f.name);
  if (names.length === 0) return 'Meu Drive';
  if (names.length <= maxSegments) return names.join(' › ');
  return [names[0], '…', ...names.slice(names.length - (maxSegments - 1))].join(' › ');
}

/** true se `candidateId` é a própria pasta `ancestorId` ou uma descendente dela. */
export function isSelfOrDescendant(candidateId: string, ancestorId: string, index: FolderIndex): boolean {
  return getFolderPath(candidateId, index).some((f) => f.id === ancestorId);
}

/** `reason` vem vazio quando `ok` é true. */
export interface MoveCheck {
  ok: boolean;
  reason: string;
}

const MOVE_OK: MoveCheck = { ok: true, reason: '' };

/** Valida mover a pasta `folderId` para dentro de `targetParentId` (null = raiz). */
export function canMoveFolder(folderId: string, targetParentId: string | null, index: FolderIndex): MoveCheck {
  const folder = index.get(folderId);
  if (!folder) return { ok: false, reason: 'Pasta não encontrada.' };
  if ((folder.parent_id || null) === targetParentId) {
    return { ok: false, reason: 'A pasta já está neste local.' };
  }
  if (isDefaultRootFolder(folder)) {
    return { ok: false, reason: 'As pastas das secretarias ficam sempre na raiz.' };
  }
  if (targetParentId && isSelfOrDescendant(targetParentId, folderId, index)) {
    return { ok: false, reason: 'Não é possível mover uma pasta para dentro dela mesma ou de uma subpasta.' };
  }
  return MOVE_OK;
}

/** Valida mover um arquivo para `targetFolderId` (null = raiz). */
export function canMoveFile(file: Pick<DriveFileRecord, 'folder_id'>, targetFolderId: string | null): MoveCheck {
  if ((file.folder_id || null) === targetFolderId) {
    return { ok: false, reason: 'O arquivo já está nesta pasta.' };
  }
  return MOVE_OK;
}

export interface FolderView {
  folders: DriveFolderRecord[];
  files: DriveFileRecord[];
}

/** Raiz ("Meu Drive"): apenas pastas raiz + arquivos SEM pasta. */
export function getRootView(folders: DriveFolderRecord[], files: DriveFileRecord[]): FolderView {
  return {
    folders: sortFoldersByName(folders.filter((f) => !f.parent_id)),
    files: files.filter((f) => !f.folder_id)
  };
}

/** Dentro de uma pasta: subpastas (ordenadas) e os arquivos daquela pasta. */
export function getFolderView(folderId: string, folders: DriveFolderRecord[], files: DriveFileRecord[]): FolderView {
  return {
    folders: sortFoldersByName(folders.filter((f) => f.parent_id === folderId)),
    files: files.filter((f) => f.folder_id === folderId)
  };
}

export function getChildFolders(parentId: string | null, folders: DriveFolderRecord[]): DriveFolderRecord[] {
  return sortFoldersByName(folders.filter((f) => (f.parent_id || null) === parentId));
}

/** Quantidade de arquivos diretamente em cada pasta. */
export function countFilesByFolder(files: DriveFileRecord[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const f of files) {
    if (f.folder_id) counts.set(f.folder_id, (counts.get(f.folder_id) || 0) + 1);
  }
  return counts;
}

/** Pasta vazia = sem subpastas e sem arquivos (regra para exclusão). */
export function isFolderEmpty(folderId: string, folders: DriveFolderRecord[], files: DriveFileRecord[]): boolean {
  return !folders.some((f) => f.parent_id === folderId) && !files.some((f) => f.folder_id === folderId);
}
