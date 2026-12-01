/** Arrastar e soltar interno (arquivos e pastas) entre itens, sidebar e breadcrumb. */
import type React from 'react';
import type { DriveFileRecord } from '../../../lib/api/driveFiles';
import { canMoveFile, canMoveFolder, FolderIndex, isSelfOrDescendant } from './driveTree';
import { ItemKey, parseItemKey } from './selection';

export const DRAG_MIME = 'application/x-gestao360-items';

export function writeDragItems(e: React.DragEvent, keys: ItemKey[]): void {
  e.dataTransfer.setData(DRAG_MIME, JSON.stringify(keys));
  e.dataTransfer.effectAllowed = 'move';
}

export function readDragItems(e: React.DragEvent): ItemKey[] {
  const raw = e.dataTransfer.getData(DRAG_MIME);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((k): k is ItemKey => typeof k === 'string' && /^(folder|file):/.test(k))
      : [];
  } catch (parseErr: unknown) {
    console.warn('[DriveFiles] dados de arraste inválidos:', parseErr instanceof Error ? parseErr.name : 'UnknownError');
    return [];
  }
}

export function isExternalFileDrag(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer.types).includes('Files');
}

/**
 * Um destino é válido se nenhuma pasta arrastada for movida para si mesma/descendente
 * e pelo menos um item realmente mudar de lugar.
 */
export function canDropItems(
  keys: ItemKey[],
  targetFolderId: string | null,
  index: FolderIndex,
  filesById: Map<string, DriveFileRecord>
): boolean {
  if (keys.length === 0) return false;
  let anyMovable = false;
  for (const key of keys) {
    const { kind, id } = parseItemKey(key);
    if (kind === 'folder') {
      if (targetFolderId && isSelfOrDescendant(targetFolderId, id, index)) return false;
      const folder = index.get(id);
      const alreadyThere = (folder?.parent_id || null) === targetFolderId;
      if (canMoveFolder(id, targetFolderId, index).ok) anyMovable = true;
      else if (!alreadyThere) return false; // ex.: secretaria não sai da raiz
    } else {
      const file = filesById.get(id);
      if (file && canMoveFile(file, targetFolderId).ok) anyMovable = true;
    }
  }
  return anyMovable;
}
