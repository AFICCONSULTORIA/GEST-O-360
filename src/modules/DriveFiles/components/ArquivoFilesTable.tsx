import React from 'react';
import { CheckSquare, Download, Eye, GripVertical, Square, Star } from 'lucide-react';
import { DriveFileRecord } from '../../../lib/api/driveFiles';
import {
  deriveShortExt,
  FileExtendedMeta,
  formatShortDateTime,
  SidebarFilter,
  STATUS_COLORS,
} from '../lib/arquivoMunicipalMeta';
import { INTERNAL_FILE_DRAG_MIME } from '../lib/dropEntries';

interface EnrichedFile {
  file: DriveFileRecord;
  meta: FileExtendedMeta;
}

interface ArquivoFilesTableProps {
  files: EnrichedFile[];
  selectedFileId: string | null;
  checkedIds: Set<string>;
  sidebarFilter: SidebarFilter;
  sortBy: 'date' | 'name';
  sortDir: 'asc' | 'desc';
  onToggleSort: (field: 'date' | 'name') => void;
  onToggleCheckAll: () => void;
  onToggleCheck: (fileId: string, e: React.MouseEvent) => void;
  onSelectFile: (fileId: string) => void;
  onOpenPreview: (file: DriveFileRecord) => void;
  onDownload: (file: DriveFileRecord) => void;
  onToggleStar: (file: DriveFileRecord) => void;
}

export const ArquivoFilesTable: React.FC<ArquivoFilesTableProps> = ({
  files,
  selectedFileId,
  checkedIds,
  sidebarFilter,
  sortBy,
  sortDir,
  onToggleSort,
  onToggleCheckAll,
  onToggleCheck,
  onSelectFile,
  onOpenPreview,
  onDownload,
  onToggleStar,
}) => {
  return (
    <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[32px_minmax(0,3fr)_135px_125px_110px_52px_120px] gap-2.5 items-center px-4 py-3 text-[11px] font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-wider border-b border-neutral-100 dark:border-neutral-800">
          <button
            type="button"
            onClick={onToggleCheckAll}
            className="flex items-center justify-center text-neutral-400 hover:text-blue-600 cursor-pointer"
            title="Selecionar todos"
          >
            {checkedIds.size === files.length && files.length > 0 ? (
              <CheckSquare size={15} className="text-blue-600" />
            ) : (
              <Square size={15} />
            )}
          </button>
          <button
            type="button"
            onClick={() => onToggleSort('name')}
            className="text-left uppercase hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
          >
            Nome {sortBy === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>
          <span>Protocolo</span>
          <span>Responsável</span>
          <button
            type="button"
            onClick={() => onToggleSort('date')}
            className="text-left uppercase hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
          >
            Modificado {sortBy === 'date' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>
          <span>Ver.</span>
          <span>Status</span>
        </div>

        {files.map(({ file, meta }) => {
          const ext = deriveShortExt(file.file_name, file.mime_type);
          const statusTone = STATUS_COLORS[meta.status] || STATUS_COLORS.Publicado;
          const isSelected = selectedFileId === file.id;
          const isChecked = checkedIds.has(file.id);

          return (
            <div
              key={file.id}
              draggable={sidebarFilter !== 'trash'}
              onDragStart={(e) => {
                e.dataTransfer.setData(INTERNAL_FILE_DRAG_MIME, file.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => onSelectFile(file.id)}
              onDoubleClick={() => onOpenPreview(file)}
              className={`group grid w-full grid-cols-[32px_minmax(0,3fr)_135px_125px_110px_52px_120px] gap-2.5 items-center px-4 py-3 border-b border-neutral-100 dark:border-neutral-800/80 text-left text-sm min-h-[56px] cursor-pointer transition-colors ${
                isChecked || isSelected
                  ? 'bg-blue-50/80 dark:bg-blue-950/40'
                  : 'bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
              }`}
            >
              <button
                type="button"
                onClick={(e) => onToggleCheck(file.id, e)}
                className={`flex items-center justify-center cursor-pointer ${
                  isChecked
                    ? 'text-blue-600'
                    : 'text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-500'
                }`}
                title="Selecionar arquivo"
              >
                {isChecked ? <CheckSquare size={15} /> : <Square size={15} />}
              </button>

              <span className="flex items-center gap-2.5 min-w-0">
                {sidebarFilter !== 'trash' && (
                  <GripVertical size={13} className="text-neutral-300 dark:text-neutral-600 shrink-0 cursor-grab" />
                )}
                <span
                  className="flex-none w-10 text-center text-[10px] font-black py-1 rounded-lg text-white"
                  style={{ backgroundColor: ext.bg }}
                >
                  {ext.label}
                </span>
                <span className="flex flex-col min-w-0 flex-1">
                  <span className="font-bold text-neutral-900 dark:text-white truncate">{file.file_name}</span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">{meta.access}</span>
                </span>
                {sidebarFilter !== 'trash' && (
                  <span className="hidden xl:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPreview(file);
                      }}
                      className="p-1.5 rounded-lg hover:bg-neutral-200/70 dark:hover:bg-neutral-700 text-neutral-500 hover:text-blue-600 cursor-pointer"
                      title="Visualizar"
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDownload(file);
                      }}
                      className="p-1.5 rounded-lg hover:bg-neutral-200/70 dark:hover:bg-neutral-700 text-neutral-500 hover:text-blue-600 cursor-pointer"
                      title="Baixar"
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleStar(file);
                      }}
                      className="p-1.5 rounded-lg hover:bg-neutral-200/70 dark:hover:bg-neutral-700 text-neutral-500 hover:text-amber-500 cursor-pointer"
                      title="Favoritar"
                    >
                      <Star size={14} className={file.is_starred ? 'fill-amber-400 text-amber-500' : ''} />
                    </button>
                  </span>
                )}
              </span>

              <span className="font-mono text-xs text-neutral-600 dark:text-neutral-300 truncate">
                {meta.protocol}
              </span>

              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-200 truncate">
                {file.uploaded_by_name || 'Servidor'}
              </span>

              <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                {formatShortDateTime(file.updated_at || file.created_at)}
              </span>

              <span className="font-mono text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                v{meta.version}
              </span>

              <span
                className="justify-self-start px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                style={{ backgroundColor: statusTone.bg, color: statusTone.fg }}
              >
                {meta.status}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
