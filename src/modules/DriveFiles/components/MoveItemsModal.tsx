import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Folder, FolderInput, HardDrive, RefreshCw, X } from 'lucide-react';
import type { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
import { canDropItems } from '../lib/dragData';
import { buildFolderIndex, getChildFolders, getFolderPath } from '../lib/driveTree';
import { ItemKey } from '../lib/selection';
import { getFolderColorStyle } from './DriveModals';

interface MoveItemsModalProps {
  keys: ItemKey[];
  title: string;
  folders: DriveFolderRecord[];
  filesById: Map<string, DriveFileRecord>;
  initialFolderId: string | null;
  saving: boolean;
  onClose: () => void;
  onMove: (targetFolderId: string | null) => Promise<void>;
}

/** Escolha do destino na árvore de pastas; destinos inválidos ficam desabilitados. */
export const MoveItemsModal: React.FC<MoveItemsModalProps> = ({
  keys,
  title,
  folders,
  filesById,
  initialFolderId,
  saving,
  onClose,
  onMove
}) => {
  const index = useMemo(() => buildFolderIndex(folders), [folders]);
  const [target, setTarget] = useState<string | null>(initialFolderId);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (keys.length === 0) return;
    setTarget(initialFolderId);
    setExpanded(new Set(getFolderPath(initialFolderId, index).map((f) => f.id)));
  }, [keys]);

  useEffect(() => {
    if (keys.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys.length, onClose, saving]);

  if (keys.length === 0) return null;

  const isValid = (folderId: string | null) => canDropItems(keys, folderId, index, filesById);

  const renderNode = (folder: DriveFolderRecord, depth: number): React.ReactNode => {
    const children = getChildFolders(folder.id, folders);
    const open = expanded.has(folder.id);
    const valid = isValid(folder.id);
    const active = target === folder.id;
    const style = getFolderColorStyle(folder.color);
    return (
      <li key={folder.id}>
        <div style={{ paddingLeft: depth * 16 }} className="flex items-center gap-1">
          <button
            type="button"
            aria-label={open ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            onClick={() =>
              setExpanded((prev) => {
                const next = new Set(prev);
                if (next.has(folder.id)) next.delete(folder.id);
                else next.add(folder.id);
                return next;
              })
            }
            className={`p-1 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer ${children.length === 0 ? 'invisible' : ''}`}
          >
            <ChevronRight size={12} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
          </button>
          <button
            type="button"
            disabled={!valid}
            onClick={() => setTarget(folder.id)}
            className={`flex-1 min-w-0 px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
              active
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                : 'border-transparent hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Folder size={15} className={`${style.text} shrink-0`} />
              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-100 truncate">{folder.name}</span>
            </span>
            {active && <Check size={14} className="text-blue-600 shrink-0" />}
          </button>
        </div>
        {open && children.length > 0 && <ul>{children.map((c) => renderNode(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-neutral-900 w-full max-w-lg rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FolderInput size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-neutral-900 dark:text-white truncate">{title}</h3>
              <p className="text-xs text-neutral-500">Escolha a pasta de destino</p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <ul className="space-y-0.5 max-h-[52vh] overflow-y-auto pr-1">
          <li>
            <button
              type="button"
              disabled={!isValid(null)}
              onClick={() => setTarget(null)}
              className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                target === null
                  ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                  : 'border-transparent hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
              }`}
            >
              <span className="inline-flex items-center gap-2 text-xs font-black text-neutral-800 dark:text-neutral-100">
                <HardDrive size={15} /> Meu Drive (raiz)
              </span>
              {target === null && <Check size={14} className="text-blue-600" />}
            </button>
          </li>
          {getChildFolders(null, folders).map((root) => renderNode(root, 0))}
        </ul>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving || !isValid(target)}
            onClick={() => void onMove(target)}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <RefreshCw size={13} className="animate-spin" /> : <FolderInput size={13} />}
            <span>{saving ? 'Movendo...' : 'Mover para cá'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
