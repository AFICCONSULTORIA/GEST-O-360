import React from 'react';
import { CheckCircle2, Clock, RefreshCw, Upload, XCircle } from 'lucide-react';
import { formatBytes } from '../lib/fileTypes';
import type { UploadQueueItem } from '../hooks/useDriveUpload';

interface DriveUploadPanelProps {
  showDescription: boolean;
  description: string;
  onDescriptionChange: (value: string) => void;
  destinationLabel: string;
  queue: UploadQueueItem[];
  isProcessing: boolean;
  isConfigured: boolean;
  onSelectFiles: () => void;
  onClearQueue: () => void;
}

const STATUS_ICON: Record<UploadQueueItem['status'], React.ReactNode> = {
  uploading: <RefreshCw size={13} className="animate-spin text-blue-500 shrink-0" />,
  queued: <Clock size={13} className="text-neutral-400 shrink-0" />,
  done: <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />,
  error: <XCircle size={13} className="text-rose-500 shrink-0" />
};

/** Descrição opcional do envio e fila de upload com status por arquivo. */
export const DriveUploadPanel: React.FC<DriveUploadPanelProps> = ({
  showDescription,
  description,
  onDescriptionChange,
  destinationLabel,
  queue,
  isProcessing,
  isConfigured,
  onSelectFiles,
  onClearQueue
}) => {
  if (!showDescription && queue.length === 0) return null;
  return (
    <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-800 p-4 space-y-3">
      {showDescription && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder={`Descrição opcional para os arquivos enviados em "${destinationLabel}"...`}
            aria-label="Descrição dos arquivos enviados"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
          <button
            type="button"
            disabled={isProcessing || !isConfigured}
            onClick={onSelectFiles}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Upload size={14} />
            <span>Selecionar Arquivos</span>
          </button>
        </div>
      )}

      {queue.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500">Fila de Envio ({queue.length})</span>
            {!isProcessing && (
              <button
                type="button"
                onClick={onClearQueue}
                className="text-[11px] font-bold text-neutral-500 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
              >
                Limpar
              </button>
            )}
          </div>
          <ul className="space-y-1 max-h-36 overflow-y-auto pr-1" aria-live="polite">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/60 dark:border-neutral-800 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {STATUS_ICON[item.status]}
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-800 dark:text-neutral-100 truncate">{item.file.name}</p>
                    {item.error && <p className="text-[10px] font-semibold text-rose-500 truncate">{item.error}</p>}
                    {item.status === 'uploading' && (
                      <div
                        className="mt-1 h-1 w-40 max-w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden"
                        role="progressbar"
                        aria-valuenow={item.progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div className="h-full bg-blue-500 transition-all" style={{ width: `${item.progress}%` }} />
                      </div>
                    )}
                  </div>
                </div>
                <span className="text-[10px] font-bold text-neutral-400 shrink-0">
                  {item.status === 'uploading' ? `${item.progress}% • ` : ''}
                  {formatBytes(item.file.size)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
