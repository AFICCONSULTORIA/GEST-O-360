import React from 'react';
import { CheckSquare, Folder, MoreVertical, Square } from 'lucide-react';
import { DriveFolderRecord } from '../../../lib/api/driveFiles';
import { folderKey } from '../lib/selection';
import { formatShortPath, FolderIndex } from '../lib/driveTree';
import { dropStateClass } from '../hooks/useDriveDragDrop';
import { DriveItemHandlers, itemKeyDown } from './driveItemTypes';
import { getFolderColorStyle } from './DriveModals';

interface DriveSubfoldersGridProps {
  folders: DriveFolderRecord[];
  allFolders: DriveFolderRecord[];
  folderIndex: FolderIndex;
  fileCounts: Map<string, number>;
  showPaths: boolean;
  handlers: DriveItemHandlers;
}

/** Pastas do local atual (exibidas antes dos arquivos). */
export const DriveSubfoldersGrid: React.FC<DriveSubfoldersGridProps> = ({
  folders,
  allFolders,
  folderIndex,
  fileCounts,
  showPaths,
  handlers
}) => {
  if (folders.length === 0) return null;

  return (
    <section className="space-y-2.5" aria-label="Pastas">
      <h3 className="px-1 text-[11px] font-black uppercase tracking-wider text-neutral-400">Pastas ({folders.length})</h3>
      <div role="listbox" aria-multiselectable="true" aria-label="Pastas" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {folders.map((folder) => {
          const key = folderKey(folder.id);
          const style = getFolderColorStyle(folder.color);
          const fileCount = fileCounts.get(folder.id) || 0;
          const subCount = allFolders.filter((f) => f.parent_id === folder.id).length;
          const selected = handlers.isSelected(key);
          return (
            <div
              key={folder.id}
              role="option"
              aria-selected={selected}
              tabIndex={0}
              draggable
              onDragStart={(e) => handlers.onDragStart(key, e)}
              onDragEnd={handlers.onDragEnd}
              {...handlers.dropTargetProps(folder.id)}
              onClick={(e) => handlers.onClick(key, e)}
              onDoubleClick={() => handlers.onOpen(key)}
              onKeyDown={itemKeyDown(key, handlers)}
              onContextMenu={(e) => handlers.onContextMenu(key, e)}
              className={`group p-3.5 rounded-2xl border flex items-center justify-between gap-2 transition-all cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                selected
                  ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-blue-300 dark:hover:border-blue-700 shadow-xs'
              } ${dropStateClass(handlers.dropState(folder.id))}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  aria-label={selected ? 'Desmarcar pasta' : 'Selecionar pasta'}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlers.onToggleSelect(key);
                  }}
                  className={`text-neutral-400 hover:text-blue-600 cursor-pointer ${selected ? '' : 'sm:opacity-0 sm:group-hover:opacity-100'}`}
                >
                  {selected ? <CheckSquare size={15} className="text-blue-600" /> : <Square size={15} />}
                </button>
                <div className={`w-10 h-10 rounded-xl ${style.bg} ${style.text} flex items-center justify-center shrink-0`}>
                  <Folder size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-neutral-900 dark:text-white truncate" title={folder.name}>
                    {folder.name}
                  </p>
                  <p className="text-[10px] font-semibold text-neutral-400 truncate">
                    {showPaths && folder.parent_id
                      ? formatShortPath(folder.parent_id, folderIndex, 2)
                      : `${fileCount} ${fileCount === 1 ? 'arquivo' : 'arquivos'}${
                          subCount > 0 ? ` • ${subCount} ${subCount === 1 ? 'subpasta' : 'subpastas'}` : ''
                        }`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={`Mais ações para ${folder.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  handlers.onContextMenu(key, e);
                }}
                className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer shrink-0"
              >
                <MoreVertical size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
