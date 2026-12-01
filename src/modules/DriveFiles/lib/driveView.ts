/** Conteúdo exibido para cada local de navegação do Banco de Arquivos. */
import type { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
import { applyFileFilters, FileFilters, RECENT_WINDOW_MS } from './driveFilters';
import { getFolderView, getRootView, sortFoldersByName } from './driveTree';

export type DriveLocation =
  | { kind: 'root' }
  | { kind: 'folder'; folderId: string }
  | { kind: 'starred' }
  | { kind: 'recent' };

export const ROOT_LOCATION: DriveLocation = { kind: 'root' };

export function isSameLocation(a: DriveLocation, b: DriveLocation): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind !== 'folder' || (b.kind === 'folder' && a.folderId === b.folderId);
}

export interface LocationView {
  folders: DriveFolderRecord[];
  files: DriveFileRecord[];
  /** true quando a lista mistura arquivos de várias pastas (mostrar caminho). */
  showPaths: boolean;
  /** true na busca global (o termo ignora a pasta atual). */
  isSearch: boolean;
}

/**
 * Regras de navegação:
 * - Raiz: apenas pastas raiz + arquivos SEM folder_id.
 * - Pasta: subpastas primeiro, depois arquivos daquela pasta.
 * - Favoritos / Recentes / Busca: arquivos de todas as pastas, com caminho.
 */
export function getLocationView(
  location: DriveLocation,
  folders: DriveFolderRecord[],
  files: DriveFileRecord[],
  filters: FileFilters,
  now = Date.now()
): LocationView {
  const query = filters.searchTerm.trim().toLowerCase();

  if (query) {
    return {
      folders: sortFoldersByName(folders.filter((f) => f.name.toLowerCase().includes(query))),
      files: applyFileFilters(files, filters, now),
      showPaths: true,
      isSearch: true
    };
  }

  if (location.kind === 'starred') {
    return {
      folders: [],
      files: applyFileFilters(files.filter((f) => f.is_starred), filters, now),
      showPaths: true,
      isSearch: false
    };
  }

  if (location.kind === 'recent') {
    const since = now - RECENT_WINDOW_MS;
    return {
      folders: [],
      files: applyFileFilters(files.filter((f) => new Date(f.created_at).getTime() >= since), filters, now),
      showPaths: true,
      isSearch: false
    };
  }

  const base = location.kind === 'folder' ? getFolderView(location.folderId, folders, files) : getRootView(folders, files);
  return {
    folders: base.folders,
    files: applyFileFilters(base.files, filters, now),
    showPaths: false,
    isSearch: false
  };
}
