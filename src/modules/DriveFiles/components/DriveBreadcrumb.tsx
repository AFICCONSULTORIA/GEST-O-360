import React from 'react';
import { ChevronLeft, ChevronRight, HardDrive, Search, ShieldCheck, Star, Clock } from 'lucide-react';
import type { DriveFolderRecord } from '../../../lib/api/driveFiles';
import type { DriveLocation } from '../lib/driveView';
import { DropState, DropTargetProps, dropStateClass } from '../hooks/useDriveDragDrop';

interface DriveBreadcrumbProps {
  location: DriveLocation;
  path: DriveFolderRecord[];
  isSearch: boolean;
  canGoBack: boolean;
  onBack: () => void;
  onOpenFolder: (folderId: string | null) => void;
  dropTargetProps: (folderId: string | null) => DropTargetProps;
  dropState: (folderId: string | null) => DropState;
}

/** Caminho clicável no topo; cada item da trilha também aceita itens arrastados. */
export const DriveBreadcrumb: React.FC<DriveBreadcrumbProps> = ({
  location,
  path,
  isSearch,
  canGoBack,
  onBack,
  onOpenFolder,
  dropTargetProps,
  dropState
}) => {
  const isRoot = location.kind === 'root' && !isSearch;
  const crumbClass = (active: boolean) =>
    `px-1.5 py-0.5 rounded-lg text-sm font-black truncate max-w-[180px] cursor-pointer transition-colors ${
      active ? 'text-neutral-900 dark:text-white' : 'text-neutral-400 hover:text-blue-600'
    }`;

  return (
    <nav aria-label="Caminho da pasta" className="flex items-center gap-1 flex-wrap min-w-0">
      <button
        type="button"
        onClick={onBack}
        disabled={!canGoBack}
        title="Voltar"
        aria-label="Voltar"
        className="p-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer disabled:opacity-40 disabled:cursor-default mr-1"
      >
        <ChevronLeft size={15} />
      </button>

      <button
        type="button"
        onClick={() => onOpenFolder(null)}
        {...dropTargetProps(null)}
        className={`${crumbClass(isRoot)} inline-flex items-center gap-1.5 ${dropStateClass(dropState(null))}`}
      >
        <HardDrive size={14} /> Meu Drive
      </button>

      {isSearch && (
        <>
          <ChevronRight size={14} className="text-neutral-400" />
          <span className="text-sm font-black text-blue-600 dark:text-blue-400 inline-flex items-center gap-1">
            <Search size={13} /> Resultados da busca
          </span>
        </>
      )}

      {!isSearch && location.kind === 'starred' && (
        <>
          <ChevronRight size={14} className="text-neutral-400" />
          <span className="text-sm font-black text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
            <Star size={14} /> Favoritos
          </span>
        </>
      )}

      {!isSearch && location.kind === 'recent' && (
        <>
          <ChevronRight size={14} className="text-neutral-400" />
          <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
            <Clock size={14} /> Recentes (7 dias)
          </span>
        </>
      )}

      {!isSearch &&
        path.map((crumb, index) => (
          <React.Fragment key={crumb.id}>
            <ChevronRight size={14} className="text-neutral-400" />
            <button
              type="button"
              onClick={() => onOpenFolder(crumb.id)}
              {...dropTargetProps(crumb.id)}
              title={crumb.name}
              aria-current={index === path.length - 1 ? 'page' : undefined}
              className={`${crumbClass(index === path.length - 1)} ${dropStateClass(dropState(crumb.id))}`}
            >
              {crumb.name}
            </button>
          </React.Fragment>
        ))}

      <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider border border-emerald-200/70 dark:border-emerald-800 hidden sm:inline-flex items-center gap-1">
        <ShieldCheck size={11} /> Isolado
      </span>
    </nav>
  );
};
