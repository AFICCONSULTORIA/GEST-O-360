import React from 'react';
import { FolderOpen, Search, Star, Clock, Upload } from 'lucide-react';
import type { DriveLocation } from '../lib/driveView';

interface DriveEmptyStateProps {
  location: DriveLocation;
  isSearch: boolean;
  hasActiveFilters: boolean;
  isConfigured: boolean;
  /** Arquivos do computador sendo arrastados sobre a página. */
  isDropActive?: boolean;
  onClearFilters: () => void;
  onUpload: () => void;
}

/** Estado vazio do local atual. */
export const DriveEmptyState: React.FC<DriveEmptyStateProps> = ({
  location,
  isSearch,
  hasActiveFilters,
  isConfigured,
  isDropActive = false,
  onClearFilters,
  onUpload
}) => {
  let icon: React.ReactNode = <FolderOpen size={30} />;
  let title = 'Esta pasta está vazia — arraste arquivos aqui';
  let hint = 'Solte documentos do seu computador nesta área ou clique em Enviar.';
  let canUpload = isConfigured;

  if (isSearch) {
    icon = <Search size={30} />;
    title = 'Nenhum arquivo ou pasta encontrado';
    hint = 'Tente outro termo ou limpe os filtros.';
    canUpload = false;
  } else if (hasActiveFilters) {
    title = 'Nenhum arquivo corresponde aos filtros aplicados';
    hint = 'Ajuste ou limpe os filtros para ver mais itens.';
    canUpload = false;
  } else if (location.kind === 'starred') {
    icon = <Star size={30} />;
    title = 'Nenhum favorito ainda';
    hint = 'Marque arquivos com a estrela para encontrá-los rapidamente aqui.';
    canUpload = false;
  } else if (location.kind === 'recent') {
    icon = <Clock size={30} />;
    title = 'Nenhum arquivo enviado nos últimos 7 dias';
    hint = 'Os envios mais recentes aparecem aqui automaticamente.';
    canUpload = false;
  } else if (location.kind === 'root') {
    title = 'Meu Drive está vazio — arraste arquivos aqui';
  }

  return (
    <div
      className={`rounded-3xl border-2 border-dashed p-14 text-center space-y-3 transition-colors ${
        isDropActive && canUpload
          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
          : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900'
      }`}
    >
      <div className="w-16 h-16 mx-auto rounded-3xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-400">
        {icon}
      </div>
      <div>
        <p className="text-sm font-black text-neutral-700 dark:text-neutral-200">
          {isDropActive && canUpload ? 'Solte para enviar a esta pasta' : title}
        </p>
        <p className="text-xs text-neutral-400 mt-1">{hint}</p>
      </div>
      <div className="flex items-center justify-center gap-2 pt-1">
        {(hasActiveFilters || isSearch) && (
          <button
            type="button"
            onClick={onClearFilters}
            className="px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-black cursor-pointer"
          >
            Limpar busca e filtros
          </button>
        )}
        {canUpload && (
          <button
            type="button"
            onClick={onUpload}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload size={14} />
            <span>Enviar arquivos</span>
          </button>
        )}
      </div>
    </div>
  );
};
