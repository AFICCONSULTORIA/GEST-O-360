import React from 'react';
import { Download } from 'lucide-react';
import { formatBytes } from '../lib/fileTypes';

/** Indicador flutuante de download em partes (com progresso). */
export const DriveDownloadProgress: React.FC<{ progress: { name: string; loaded: number; total: number } | null }> = ({ progress }) => {
  if (!progress) return null;
  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : 0;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[55] w-72 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xl p-3.5 space-y-2"
    >
      <div className="flex items-center gap-2 text-xs font-black text-neutral-800 dark:text-neutral-100 min-w-0">
        <Download size={14} className="text-blue-600 shrink-0" />
        <span className="truncate">Baixando {progress.name}</span>
      </div>
      <div className="h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[10px] font-semibold text-neutral-500">
        {formatBytes(progress.loaded)} de {formatBytes(progress.total)} ({pct}%)
      </p>
    </div>
  );
};
