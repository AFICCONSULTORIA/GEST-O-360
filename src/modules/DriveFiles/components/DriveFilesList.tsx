import React from 'react';
import { CheckSquare, Download, Folder, MoreVertical, RefreshCw, Square, Star } from 'lucide-react';
import { DriveFileRecord } from '../../../lib/api/driveFiles';
import { fileKey } from '../lib/selection';
import { formatShortPath, FolderIndex } from '../lib/driveTree';
import { formatBytes } from '../lib/fileTypes';
import { DriveItemHandlers, itemKeyDown } from './driveItemTypes';
import { DriveFileIcon } from './DriveFileIcon';

interface DriveFilesListProps {
  viewMode: 'list' | 'grid';
  files: DriveFileRecord[];
  folderIndex: FolderIndex;
  showPaths: boolean;
  downloadingId: string | null;
  handlers: DriveItemHandlers;
  allSelected: boolean;
  onToggleSelectAll: () => void;
  onToggleStar: (item: DriveFileRecord) => void;
  onDownload: (item: DriveFileRecord) => void;
  onSelectTagFilter: (tag: string) => void;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Arquivos do local atual em lista ou grade. */
export const DriveFilesList: React.FC<DriveFilesListProps> = ({
  viewMode,
  files,
  folderIndex,
  showPaths,
  downloadingId,
  handlers,
  allSelected,
  onToggleSelectAll,
  onToggleStar,
  onDownload,
  onSelectTagFilter
}) => {
  if (files.length === 0) return null;

  const pathBadge = (item: DriveFileRecord) =>
    showPaths ? (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold text-[10px] max-w-[220px] truncate"
        title={formatShortPath(item.folder_id, folderIndex, 8)}
      >
        <Folder size={10} className="shrink-0" />
        <span className="truncate">{formatShortPath(item.folder_id, folderIndex)}</span>
      </span>
    ) : null;

  const starButton = (item: DriveFileRecord, size: number) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleStar(item);
      }}
      title={item.is_starred ? 'Remover dos favoritos' : 'Marcar como favorito'}
      aria-label={item.is_starred ? 'Remover dos favoritos' : 'Marcar como favorito'}
      aria-pressed={Boolean(item.is_starred)}
      className="p-0.5 cursor-pointer"
    >
      <Star
        size={size}
        className={item.is_starred ? 'text-amber-400 fill-amber-400' : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-400'}
      />
    </button>
  );

  const checkbox = (key: ReturnType<typeof fileKey>, selected: boolean) => (
    <button
      type="button"
      aria-label={selected ? 'Desmarcar arquivo' : 'Selecionar arquivo'}
      onClick={(e) => {
        e.stopPropagation();
        handlers.onToggleSelect(key);
      }}
      className="text-neutral-400 hover:text-blue-600 cursor-pointer"
    >
      {selected ? <CheckSquare size={15} className="text-blue-600" /> : <Square size={15} />}
    </button>
  );

  const actions = (item: DriveFileRecord, key: ReturnType<typeof fileKey>) => (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        disabled={downloadingId === item.id}
        onClick={(e) => {
          e.stopPropagation();
          onDownload(item);
        }}
        className="p-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 cursor-pointer disabled:opacity-50"
        title="Baixar"
        aria-label={`Baixar ${item.file_name}`}
      >
        {downloadingId === item.id ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handlers.onContextMenu(key, e);
        }}
        className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
        title="Mais ações"
        aria-label={`Mais ações para ${item.file_name}`}
      >
        <MoreVertical size={14} />
      </button>
    </div>
  );

  const itemProps = (key: ReturnType<typeof fileKey>, selected: boolean) => ({
    role: 'option' as const,
    'aria-selected': selected,
    tabIndex: 0,
    draggable: true,
    onDragStart: (e: React.DragEvent) => handlers.onDragStart(key, e),
    onDragEnd: handlers.onDragEnd,
    onClick: (e: React.MouseEvent) => handlers.onClick(key, e),
    onDoubleClick: () => handlers.onOpen(key),
    onKeyDown: itemKeyDown(key, handlers),
    onContextMenu: (e: React.MouseEvent) => handlers.onContextMenu(key, e)
  });

  return (
    <section className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm overflow-hidden">
      <div className="px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-[11px] font-bold text-neutral-500 bg-neutral-50/50 dark:bg-neutral-900">
        <button
          type="button"
          onClick={onToggleSelectAll}
          className="inline-flex items-center gap-2 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
        >
          {allSelected ? <CheckSquare size={14} className="text-blue-600" /> : <Square size={14} />}
          <span>
            {files.length} {files.length === 1 ? 'arquivo' : 'arquivos'}
          </span>
        </button>
        <span className="text-[10px] text-neutral-400 hidden sm:inline">
          Duplo clique abre • Shift/Ctrl seleciona vários • Botão direito para mais ações
        </span>
      </div>

      {viewMode === 'list' ? (
        <div role="listbox" aria-multiselectable="true" aria-label="Arquivos" className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {files.map((item) => {
            const key = fileKey(item.id);
            const selected = handlers.isSelected(key);
            const itemTags = Array.isArray(item.tags) ? item.tags : [];
            return (
              <div
                key={item.id}
                {...itemProps(key, selected)}
                className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-default select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                  selected ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-1.5 shrink-0">
                    {checkbox(key, selected)}
                    {starButton(item, 14)}
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0">
                    <DriveFileIcon mime={item.mime_type} name={item.file_name} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-black text-neutral-900 dark:text-white truncate" title={item.file_name}>
                      {item.file_name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 mt-0.5">
                      {pathBadge(item)}
                      {itemTags.slice(0, 3).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTagFilter(tag);
                          }}
                          className="px-1.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-bold text-[10px] hover:bg-blue-100 cursor-pointer"
                        >
                          #{tag}
                        </button>
                      ))}
                      <span className="font-bold text-neutral-700 dark:text-neutral-300">{formatBytes(item.size_bytes)}</span>
                      <span>• {item.uploaded_by_name}</span>
                      <span>• {formatDate(item.created_at)}</span>
                    </div>
                  </div>
                </div>
                {actions(item, key)}
              </div>
            );
          })}
        </div>
      ) : (
        <div role="listbox" aria-multiselectable="true" aria-label="Arquivos" className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {files.map((item) => {
            const key = fileKey(item.id);
            const selected = handlers.isSelected(key);
            return (
              <div
                key={item.id}
                {...itemProps(key, selected)}
                className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 cursor-default select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  selected
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-500/30'
                    : 'border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-800/30 hover:border-blue-300 dark:hover:border-blue-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {checkbox(key, selected)}
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-700 flex items-center justify-center">
                      <DriveFileIcon mime={item.mime_type} name={item.file_name} size={20} />
                    </div>
                  </div>
                  {starButton(item, 15)}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <p className="text-xs font-black text-neutral-900 dark:text-white truncate" title={item.file_name}>
                    {item.file_name}
                  </p>
                  {pathBadge(item)}
                  {item.description && <p className="text-[11px] text-neutral-500 line-clamp-2">{item.description}</p>}
                  <div className="flex items-center justify-between text-[10px] font-bold text-neutral-400">
                    <span>{formatBytes(item.size_bytes)}</span>
                    <span>{formatDate(item.created_at)}</span>
                  </div>
                </div>
                <div className="flex justify-end pt-2 border-t border-neutral-200/60 dark:border-neutral-800">{actions(item, key)}</div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
