import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, Folder, FolderOpen } from 'lucide-react';
import type { DriveFolderRecord } from '../../../lib/api/driveFiles';
import { getChildFolders } from '../lib/driveTree';
import { folderKey, ItemKey } from '../lib/selection';
import { DropState, DropTargetProps, dropStateClass } from '../hooks/useDriveDragDrop';
import { getFolderColorStyle } from './DriveModals';

interface DriveFolderTreeProps {
  institutionId: string;
  folders: DriveFolderRecord[];
  activeFolderId: string | null;
  /** Pastas do caminho atual (expandidas automaticamente). */
  activePathIds: string[];
  fileCounts: Map<string, number>;
  onOpenFolder: (folderId: string) => void;
  onContextMenu: (key: ItemKey, e: React.MouseEvent) => void;
  onDragStart: (key: ItemKey, e: React.DragEvent) => void;
  onDragEnd: () => void;
  dropTargetProps: (folderId: string | null) => DropTargetProps;
  dropState: (folderId: string | null) => DropState;
}

const storageKey = (institutionId: string) => `gestao360:drive:expanded:${institutionId}`;

function readExpanded(institutionId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(storageKey(institutionId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []);
  } catch (storageErr: unknown) {
    console.warn('[DriveFiles] preferências da árvore indisponíveis:', storageErr instanceof Error ? storageErr.name : 'UnknownError');
    return new Set();
  }
}

function writeExpanded(institutionId: string, expanded: Set<string>): void {
  try {
    window.localStorage.setItem(storageKey(institutionId), JSON.stringify([...expanded]));
  } catch (storageErr: unknown) {
    console.warn('[DriveFiles] não foi possível salvar a árvore:', storageErr instanceof Error ? storageErr.name : 'UnknownError');
  }
}

/** Árvore de pastas da barra lateral (raízes = secretarias), com expandir/recolher. */
export const DriveFolderTree: React.FC<DriveFolderTreeProps> = ({
  institutionId,
  folders,
  activeFolderId,
  activePathIds,
  fileCounts,
  onOpenFolder,
  onContextMenu,
  onDragStart,
  onDragEnd,
  dropTargetProps,
  dropState
}) => {
  const [expanded, setExpanded] = useState<Set<string>>(() => readExpanded(institutionId));

  const childrenByParent = useMemo(() => {
    const map = new Map<string | null, DriveFolderRecord[]>();
    const parents = new Set<string | null>([null, ...folders.map((f) => f.id)]);
    for (const parent of parents) {
      const children = getChildFolders(parent, folders);
      if (children.length > 0) map.set(parent, children);
    }
    return map;
  }, [folders]);

  // Expande automaticamente o caminho da pasta aberta (inclusive ela, para mostrar subpastas)
  useEffect(() => {
    if (activePathIds.length === 0) return;
    setExpanded((prev) => {
      const ancestors = activePathIds.filter((id) => !prev.has(id));
      if (ancestors.length === 0) return prev;
      const next = new Set<string>(prev);
      ancestors.forEach((id) => next.add(id));
      writeExpanded(institutionId, next);
      return next;
    });
  }, [activePathIds, institutionId]);

  const toggle = useCallback(
    (id: string) => {
      setExpanded((prev) => {
        const next = new Set<string>(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        writeExpanded(institutionId, next);
        return next;
      });
    },
    [institutionId]
  );

  const renderNode = (folder: DriveFolderRecord, depth: number): React.ReactNode => {
    const children = childrenByParent.get(folder.id) || [];
    const isOpen = expanded.has(folder.id);
    const isActive = activeFolderId === folder.id;
    const style = getFolderColorStyle(folder.color);
    const count = fileCounts.get(folder.id) || 0;
    return (
      <li key={folder.id} role="treeitem" aria-expanded={children.length > 0 ? isOpen : undefined} aria-selected={isActive}>
        <div
          draggable
          onDragStart={(e) => onDragStart(folderKey(folder.id), e)}
          onDragEnd={onDragEnd}
          onContextMenu={(e) => onContextMenu(folderKey(folder.id), e)}
          {...dropTargetProps(folder.id)}
          style={{ paddingLeft: 4 + depth * 14 }}
          className={`group flex items-center gap-1 pr-2 py-1 rounded-xl text-xs font-bold transition-colors ${
            isActive ? `${style.bg} ${style.text}` : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          } ${dropStateClass(dropState(folder.id))}`}
        >
          <button
            type="button"
            onClick={() => toggle(folder.id)}
            aria-label={isOpen ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            className={`p-0.5 rounded-md hover:bg-neutral-200/70 dark:hover:bg-neutral-700 cursor-pointer ${children.length === 0 ? 'invisible' : ''}`}
          >
            <ChevronRight size={12} className={`transition-transform ${isOpen ? 'rotate-90' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onOpenFolder(folder.id)}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 py-0.5 text-left cursor-pointer"
            title={folder.name}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {isActive ? (
                <FolderOpen size={14} className={`${style.text} shrink-0`} />
              ) : (
                <Folder size={14} className={`${style.text} shrink-0`} />
              )}
              <span className="truncate">{folder.name}</span>
            </span>
            {count > 0 && <span className="text-[10px] font-black opacity-60 shrink-0">{count}</span>}
          </button>
        </div>
        {isOpen && children.length > 0 && <ul role="group">{children.map((c) => renderNode(c, depth + 1))}</ul>}
      </li>
    );
  };

  const roots = childrenByParent.get(null) || [];
  if (roots.length === 0) {
    return <p className="px-2 py-2 text-[11px] font-semibold text-neutral-400">Nenhuma pasta ainda.</p>;
  }
  return (
    <ul role="tree" aria-label="Pastas" className="space-y-0.5 max-h-[22rem] overflow-y-auto pr-0.5">
      {roots.map((root) => renderNode(root, 0))}
    </ul>
  );
};
