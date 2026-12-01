import React from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import type { DriveFileRecord } from '../../../lib/api/driveFiles';
import { formatBytes } from '../lib/fileTypes';

interface DeleteItemsModalProps {
  files: DriveFileRecord[];
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/** Confirmação de exclusão (lixeira do Google Drive) de um ou mais arquivos. */
export const DeleteItemsModal: React.FC<DeleteItemsModalProps> = ({ files, deleting, onClose, onConfirm }) => {
  if (files.length === 0) return null;
  const totalBytes = files.reduce((sum, f) => sum + (Number(f.size_bytes) || 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !deleting && onClose()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Confirmar exclusão"
        className="bg-white dark:bg-neutral-900 w-full max-w-md rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <Trash2 size={20} />
          </div>
          <div>
            <h3 className="text-base font-black text-neutral-900 dark:text-white">
              {files.length === 1 ? 'Excluir arquivo?' : `Excluir ${files.length} arquivos?`}
            </h3>
            <p className="text-xs text-neutral-500">Será removido do sistema e movido para a lixeira do Google Drive.</p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200/70 dark:border-neutral-700">
          <p className="text-xs font-black text-neutral-900 dark:text-white truncate">
            {files.length === 1 ? files[0].file_name : files.slice(0, 3).map((f) => f.file_name).join(', ') + (files.length > 3 ? '…' : '')}
          </p>
          <p className="text-[11px] font-semibold text-neutral-500 mt-0.5">{formatBytes(totalBytes)}</p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {deleting && <RefreshCw size={13} className="animate-spin" />}
            <span>{deleting ? 'Excluindo...' : 'Mover para Lixeira'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
