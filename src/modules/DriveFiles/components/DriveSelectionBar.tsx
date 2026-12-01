import React from 'react';
import { CheckSquare, FolderInput, Star, Trash2, X } from 'lucide-react';

interface DriveSelectionBarProps {
  fileCount: number;
  folderCount: number;
  onMove: () => void;
  onStar: () => void;
  onDelete: () => void;
  onClear: () => void;
}

/** Barra contextual de ações em lote para a seleção atual. */
export const DriveSelectionBar: React.FC<DriveSelectionBarProps> = ({ fileCount, folderCount, onMove, onStar, onDelete, onClear }) => {
  const total = fileCount + folderCount;
  if (total === 0) return null;
  const parts = [
    fileCount > 0 ? `${fileCount} ${fileCount === 1 ? 'arquivo' : 'arquivos'}` : '',
    folderCount > 0 ? `${folderCount} ${folderCount === 1 ? 'pasta' : 'pastas'}` : ''
  ].filter(Boolean);
  const btn = 'px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    // Flutuante: não desloca o layout (um clique seleciona sem mover o item sob o cursor)
    <div
      role="toolbar"
      aria-label="Ações da seleção"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl bg-blue-600 text-white rounded-2xl px-4 py-3 shadow-2xl shadow-blue-600/30 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 text-xs font-black" aria-live="polite">
        <CheckSquare size={16} />
        <span>{parts.join(' e ')} selecionado(s)</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onMove} className={btn}>
          <FolderInput size={13} />
          <span>Mover</span>
        </button>
        <button type="button" onClick={onStar} disabled={fileCount === 0} className={btn}>
          <Star size={13} />
          <span>Favoritar</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={fileCount === 0}
          title={folderCount > 0 ? 'Pastas são excluídas individualmente (somente vazias)' : undefined}
          className={`${btn} bg-rose-500 hover:bg-rose-600`}
        >
          <Trash2 size={13} />
          <span>Excluir {fileCount > 0 && folderCount > 0 ? 'arquivos' : ''}</span>
        </button>
        <button type="button" onClick={onClear} className="p-1.5 rounded-xl hover:bg-white/15 cursor-pointer" title="Limpar seleção" aria-label="Limpar seleção">
          <X size={14} />
        </button>
      </div>
    </div>
  );
};
