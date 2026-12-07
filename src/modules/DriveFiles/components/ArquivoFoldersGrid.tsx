import React from 'react';
import { Folder, Pencil, Trash2 } from 'lucide-react';
import { DriveFolderRecord } from '../../../lib/api/driveFiles';
import { getFolderColorStyle } from './DriveModals';

interface ArquivoFoldersGridProps {
  subfolders: DriveFolderRecord[];
  allFolders: DriveFolderRecord[];
  fileCountsByFolder: Map<string, number>;
  canManageFolders: boolean;
  dragOverFolderId: string | null;
  onSelectFolder: (folderId: string) => void;
  onEditFolder: (folder: DriveFolderRecord) => void;
  onDeleteFolder: (folder: DriveFolderRecord) => void;
  onFolderDragOver: (e: React.DragEvent, folderId: string) => void;
  onFolderDragLeave: (folderId: string) => void;
  onFolderDrop: (e: React.DragEvent, folderId: string) => void;
}

export const ArquivoFoldersGrid: React.FC<ArquivoFoldersGridProps> = ({
  subfolders,
  allFolders,
  fileCountsByFolder,
  canManageFolders,
  dragOverFolderId,
  onSelectFolder,
  onEditFolder,
  onDeleteFolder,
  onFolderDragOver,
  onFolderDragLeave,
  onFolderDrop,
}) => {
  if (subfolders.length === 0) return null;

  const subCountMap = new Map<string, number>();
  for (const f of allFolders) {
    if (f.parent_id) {
      subCountMap.set(f.parent_id, (subCountMap.get(f.parent_id) || 0) + 1);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-black uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
          Pastas ({subfolders.length})
        </span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {subfolders.map((folder) => {
          const colorStyle = getFolderColorStyle(folder.color);
          const filesCount = fileCountsByFolder.get(folder.id) || 0;
          const childFoldersCount = subCountMap.get(folder.id) || 0;
          const subtitleParts: string[] = [];
          if (childFoldersCount > 0) {
            subtitleParts.push(`${childFoldersCount} ${childFoldersCount === 1 ? 'subpasta' : 'subpastas'}`);
          }
          if (filesCount > 0) {
            subtitleParts.push(`${filesCount} ${filesCount === 1 ? 'arquivo' : 'arquivos'}`);
          }
          const subtitle = subtitleParts.length > 0 ? subtitleParts.join(' · ') : 'Pasta vazia';

          return (
            <div
              key={folder.id}
              onDragOver={(e) => onFolderDragOver(e, folder.id)}
              onDragLeave={() => onFolderDragLeave(folder.id)}
              onDrop={(e) => onFolderDrop(e, folder.id)}
              className={`group rounded-2xl border p-3 flex items-center gap-3 transition-all shadow-2xs ${
                dragOverFolderId === folder.id
                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 ring-2 ring-blue-500/30 scale-[1.01]'
                  : 'bg-white dark:bg-neutral-900 border-neutral-200/80 dark:border-neutral-800 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-xs'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectFolder(folder.id)}
                className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                title={`Abrir ${folder.name} (ou solte arquivos aqui para mover)`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${colorStyle.bg} ${colorStyle.text}`}
                >
                  <Folder size={19} />
                </div>
                <div className="min-w-0 flex flex-col">
                  <span className="text-[13px] font-bold text-neutral-900 dark:text-white truncate">
                    {folder.name}
                  </span>
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
                    {subtitle}
                  </span>
                </div>
              </button>

              {canManageFolders && (
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    onClick={() => onEditFolder(folder)}
                    className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                    title={`Editar pasta ${folder.name}`}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFolder(folder)}
                    className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    title={`Excluir pasta ${folder.name}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
