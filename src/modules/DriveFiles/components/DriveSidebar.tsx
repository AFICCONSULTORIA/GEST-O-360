import React from 'react';
import { HardDrive, Upload, FolderPlus, Star, Clock } from 'lucide-react';
import { DriveAccountInfo, DriveQuotaInfo } from '../../../lib/api/driveFiles';
import type { DriveLocation } from '../lib/driveView';
import { formatBytes } from '../lib/fileTypes';
import { DropState, DropTargetProps, dropStateClass } from '../hooks/useDriveDragDrop';

interface DriveSidebarProps {
  institutionName: string;
  isConfigured: boolean;
  isProcessingQueue: boolean;
  location: DriveLocation;
  isSearch: boolean;
  counts: { starred: number; recent: number };
  quota: DriveQuotaInfo | null;
  driveAccount: DriveAccountInfo | null;
  /** Árvore de pastas (DriveFolderTree). */
  folderTree: React.ReactNode;
  onTriggerUpload: () => void;
  onNewFolder: () => void;
  onNavigate: (location: DriveLocation) => void;
  dropTargetProps: (folderId: string | null) => DropTargetProps;
  dropState: (folderId: string | null) => DropState;
}

export const DriveSidebar: React.FC<DriveSidebarProps> = ({
  institutionName,
  isConfigured,
  isProcessingQueue,
  location,
  isSearch,
  counts,
  quota,
  driveAccount,
  folderTree,
  onTriggerUpload,
  onNewFolder,
  onNavigate,
  dropTargetProps,
  dropState
}) => {
  const usagePercent =
    quota && quota.limitBytes ? Math.min(100, Number(((quota.usageBytes / quota.limitBytes) * 100).toFixed(2))) : 0;
  const freeBytes = quota && quota.limitBytes ? Math.max(0, quota.limitBytes - quota.usageBytes) : 0;
  const quotaBarColor = usagePercent >= 90 ? 'bg-rose-500' : usagePercent >= 70 ? 'bg-amber-500' : 'bg-blue-600';

  const navClass = (active: boolean, activeClass: string) =>
    `w-full px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
      active ? activeClass : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
    }`;

  return (
    <aside className="lg:col-span-3 space-y-4">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-neutral-100 dark:border-neutral-800">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-600/20">
            <HardDrive size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-neutral-900 dark:text-white truncate">Banco de Arquivos</h2>
            <p className="text-[11px] font-semibold text-neutral-500 truncate" title={institutionName}>
              {institutionName}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isProcessingQueue || !isConfigured}
            onClick={onTriggerUpload}
            className="px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-blue-600/20 transition-all"
          >
            <Upload size={14} />
            <span>Enviar</span>
          </button>
          <button
            type="button"
            disabled={!isConfigured}
            onClick={onNewFolder}
            className="px-3 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 disabled:opacity-50 text-neutral-800 dark:text-neutral-100 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <FolderPlus size={14} />
            <span>Pasta</span>
          </button>
        </div>

        <nav className="space-y-1">
          <button
            type="button"
            onClick={() => onNavigate({ kind: 'root' })}
            {...dropTargetProps(null)}
            className={`${navClass(location.kind === 'root' && !isSearch, 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300')} ${dropStateClass(dropState(null))}`}
          >
            <span className="inline-flex items-center gap-2">
              <HardDrive size={14} />
              <span>Meu Drive</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ kind: 'starred' })}
            className={navClass(location.kind === 'starred' && !isSearch, 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300')}
          >
            <span className="inline-flex items-center gap-2">
              <Star size={14} className={counts.starred > 0 ? 'text-amber-500' : ''} />
              <span>Favoritos</span>
            </span>
            {counts.starred > 0 && <span className="text-[10px] font-black opacity-75">{counts.starred}</span>}
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ kind: 'recent' })}
            className={navClass(location.kind === 'recent' && !isSearch, 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300')}
          >
            <span className="inline-flex items-center gap-2">
              <Clock size={14} />
              <span>Recentes (7 dias)</span>
            </span>
            {counts.recent > 0 && <span className="text-[10px] font-black opacity-75">{counts.recent}</span>}
          </button>
        </nav>

        <div className="space-y-1 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <div className="px-2 flex items-center justify-between">
            <p className="text-[10px] font-black uppercase tracking-wider text-neutral-400">Pastas</p>
            <button
              type="button"
              title="Criar nova pasta"
              aria-label="Criar nova pasta"
              onClick={onNewFolder}
              className="p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-blue-600 cursor-pointer"
            >
              <FolderPlus size={13} />
            </button>
          </div>
          {folderTree}
        </div>

        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-black text-neutral-500 uppercase tracking-wider text-[10px]">Google Drive</span>
            <span className="font-black text-blue-600 dark:text-blue-400">{usagePercent.toFixed(1)}%</span>
          </div>
          <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
            <div
              className={`h-full ${quotaBarColor} rounded-full transition-all duration-500`}
              style={{ width: `${Math.max(quota && quota.usageBytes > 0 ? 3 : 0, usagePercent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-semibold text-neutral-500">
            <span>{quota ? formatBytes(quota.usageBytes) : '—'} usados</span>
            <span>{quota ? formatBytes(freeBytes) : '5 TB'} livre</span>
          </div>
          {driveAccount?.email && (
            <div className="flex items-center gap-1.5 text-[10px] font-bold text-neutral-400 truncate pt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="truncate">{driveAccount.email}</span>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
