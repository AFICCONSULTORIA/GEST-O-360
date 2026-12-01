import React, { useCallback, useState } from 'react';
import type { DriveFileRecord } from '../../../lib/api/driveFiles';
import { canDropItems, isExternalFileDrag, readDragItems, writeDragItems } from '../lib/dragData';
import type { FolderIndex } from '../lib/driveTree';
import type { ItemKey } from '../lib/selection';

/** Chave de destino: id da pasta ou 'root' (raiz / "Meu Drive"). */
const targetKey = (folderId: string | null) => folderId || 'root';

export type DropState = 'idle' | 'valid' | 'invalid' | 'over';

export interface DropTargetProps {
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}

interface UseDriveDragDropParams {
  folderIndex: FolderIndex;
  filesById: Map<string, DriveFileRecord>;
  onMove: (keys: ItemKey[], targetFolderId: string | null) => Promise<boolean>;
  /** Arquivos do computador soltos sobre uma pasta (null = raiz). */
  onUploadFiles: (files: FileList, targetFolderId: string | null) => void;
  canUpload: boolean;
}

/**
 * Arrastar arquivos/pastas para pastas (grade, árvore) ou itens do breadcrumb.
 * Também recebe arquivos do computador soltos sobre uma pasta (upload direto nela).
 */
export function useDriveDragDrop({ folderIndex, filesById, onMove, onUploadFiles, canUpload }: UseDriveDragDropParams) {
  const [draggingKeys, setDraggingKeys] = useState<ItemKey[]>([]);
  const [overTarget, setOverTarget] = useState<string | null>(null);

  const startDrag = useCallback((keys: ItemKey[], e: React.DragEvent) => {
    writeDragItems(e, keys);
    setDraggingKeys(keys);
  }, []);

  const endDrag = useCallback(() => {
    setDraggingKeys([]);
    setOverTarget(null);
  }, []);

  const isValidTarget = useCallback(
    (folderId: string | null) => canDropItems(draggingKeys, folderId, folderIndex, filesById),
    [draggingKeys, filesById, folderIndex]
  );

  const dropState = useCallback(
    (folderId: string | null): DropState => {
      if (draggingKeys.length === 0) return overTarget === targetKey(folderId) ? 'over' : 'idle';
      if (!isValidTarget(folderId)) return 'invalid';
      return overTarget === targetKey(folderId) ? 'over' : 'valid';
    },
    [draggingKeys.length, isValidTarget, overTarget]
  );

  const targetProps = useCallback(
    (folderId: string | null): DropTargetProps => ({
      onDragOver: (e) => {
        const external = draggingKeys.length === 0 && isExternalFileDrag(e);
        if (external ? !canUpload : draggingKeys.length === 0 || !isValidTarget(folderId)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = external ? 'copy' : 'move';
        if (overTarget !== targetKey(folderId)) setOverTarget(targetKey(folderId));
      },
      onDragLeave: (e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setOverTarget((prev) => (prev === targetKey(folderId) ? null : prev));
      },
      onDrop: (e) => {
        if (draggingKeys.length === 0 && isExternalFileDrag(e)) {
          if (!canUpload || !e.dataTransfer.files?.length) return;
          e.preventDefault();
          e.stopPropagation();
          setOverTarget(null);
          onUploadFiles(e.dataTransfer.files, folderId);
          return;
        }
        const keys = readDragItems(e);
        if (keys.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        endDrag();
        if (canDropItems(keys, folderId, folderIndex, filesById)) void onMove(keys, folderId);
      }
    }),
    [canUpload, draggingKeys.length, endDrag, filesById, folderIndex, isValidTarget, onMove, onUploadFiles, overTarget]
  );

  const clearOver = useCallback(() => setOverTarget(null), []);

  return { draggingKeys, isDragging: draggingKeys.length > 0, startDrag, endDrag, dropState, targetProps, clearOver };
}

/** Classes visuais para um destino de soltar. */
export function dropStateClass(state: DropState): string {
  if (state === 'over') return 'ring-2 ring-blue-500 bg-blue-50/80 dark:bg-blue-950/40';
  if (state === 'invalid') return 'opacity-50';
  return '';
}
