import type React from 'react';
import type { ItemKey } from '../lib/selection';
import type { DropState, DropTargetProps } from '../hooks/useDriveDragDrop';

/** Interações comuns a pastas e arquivos exibidos no explorador. */
export interface DriveItemHandlers {
  isSelected: (key: ItemKey) => boolean;
  /** Clique simples: seleciona (Shift/Ctrl) ou, em telas de toque, abre. */
  onClick: (key: ItemKey, e: React.MouseEvent) => void;
  /** Duplo clique / Enter: abre pasta ou pré-visualiza arquivo. */
  onOpen: (key: ItemKey) => void;
  onToggleSelect: (key: ItemKey) => void;
  onContextMenu: (key: ItemKey, e: React.MouseEvent) => void;
  onDragStart: (key: ItemKey, e: React.DragEvent) => void;
  onDragEnd: () => void;
  dropTargetProps: (folderId: string | null) => DropTargetProps;
  dropState: (folderId: string | null) => DropState;
}

export function itemKeyDown(key: ItemKey, handlers: DriveItemHandlers) {
  return (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handlers.onOpen(key);
    } else if (e.key === ' ') {
      e.preventDefault();
      handlers.onToggleSelect(key);
    }
  };
}
