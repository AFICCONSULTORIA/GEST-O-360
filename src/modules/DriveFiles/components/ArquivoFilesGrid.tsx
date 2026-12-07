import React from 'react';
import { CheckSquare, Download, Eye, Lock, Square, Star } from 'lucide-react';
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

interface ArquivoFilesGridProps {
  files: EnrichedFile[];
  selectedFileId: string | null;
  checkedIds: Set<string>;
  sidebarFilter: SidebarFilter;
  onSelectFile: (fileId: string) => void;
  onToggleCheck: (fileId: string, e: React.MouseEvent) => void;
  onOpenPreview: (file: DriveFileRecord) => void;
  onDownload: (file: DriveFileRecord) => void;
  onToggleStar: (file: DriveFileRecord) => void;
}

export const ArquivoFilesGrid: React.FC<ArquivoFilesGridProps> = ({
  files,
  selectedFileId,
  checkedIds,
  sidebarFilter,
  onSelectFile,
  onToggleCheck,
  onOpenPreview,
  onDownload,
  onToggleStar,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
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
            className={`group text-left rounded-2xl border p-4 flex flex-col gap-3 transition-all cursor-pointer ${
              isChecked || isSelected
                ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/20 shadow-sm'
                : 'bg-white dark:bg-neutral-900 border-neutral-200/80 dark:border-neutral-800 hover:border-blue-300 dark:hover:border-blue-700 hover:shadow-sm'
            }`}
          >
            <div className="w-full h-24 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-100 dark:border-neutral-800 flex flex-col items-center justify-center relative overflow-hidden">
              <button
                type="button"
                onClick={(e) => onToggleCheck(file.id, e)}
                className={`absolute top-2 left-2 p-1 rounded-lg transition-opacity cursor-pointer ${
                  isChecked
                    ? 'text-blue-600 opacity-100'
                    : 'text-neutral-400 opacity-0 group-hover:opacity-100 hover:text-blue-600'
                }`}
                title="Selecionar arquivo"
              >
                {isChecked ? <CheckSquare size={15} /> : <Square size={15} />}
              </button>

              <span
                className="px-3 py-1.5 rounded-xl text-xs font-black text-white shadow-xs tracking-wide"
                style={{ backgroundColor: ext.bg }}
              >
                {ext.label}
              </span>
              <span className="mt-1.5 font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                v{meta.version} · {meta.access}
              </span>

              <div className="absolute top-2 right-2 flex items-center gap-1">
                {meta.lockedBy && <Lock size={13} className="text-amber-600 dark:text-amber-400" />}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStar(file);
                  }}
                  className={`p-1 rounded-lg cursor-pointer ${
                    file.is_starred
                      ? 'text-amber-500'
                      : 'text-neutral-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                  }`}
                  title="Favoritar"
                >
                  <Star size={14} className={file.is_starred ? 'fill-amber-400' : ''} />
                </button>
              </div>

              {sidebarFilter !== 'trash' && (
                <div className="absolute bottom-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenPreview(file);
                    }}
                    className="p-1.5 rounded-lg bg-white/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:text-blue-600 cursor-pointer shadow-2xs"
                    title="Visualizar"
                  >
                    <Eye size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownload(file);
                    }}
                    className="p-1.5 rounded-lg bg-white/90 dark:bg-neutral-900/90 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:text-blue-600 cursor-pointer shadow-2xs"
                    title="Baixar"
                  >
                    <Download size={13} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-sm font-bold text-neutral-900 dark:text-white line-clamp-2 leading-snug">
                {file.file_name}
              </span>
              <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {meta.protocol}
              </span>
            </div>

            <div className="mt-auto pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {formatShortDateTime(file.updated_at || file.created_at)}
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0"
                style={{ backgroundColor: statusTone.bg, color: statusTone.fg }}
              >
                {meta.status}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
