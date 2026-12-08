import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  FileEdit,
  Folder,
  FolderOpen,
  HardDrive,
  Home,
  Pencil,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { DriveFolderRecord } from '../../../lib/api/driveFiles';
import { ArquivoScreen, buildFolderBreadcrumb, SidebarFilter } from '../lib/arquivoMunicipalMeta';
import { extractDroppedFiles, INTERNAL_FILE_DRAG_MIME, QueuedUploadFile } from '../lib/dropEntries';
import { getFolderColorStyle } from './DriveModals';

interface ArquivoSidebarProps {
  institutionName: string;
  activeScreen: ArquivoScreen;
  sidebarFilter: SidebarFilter;
  currentFolderId: string | null;
  allFolders: DriveFolderRecord[];
  fileCountsByFolder: Map<string, number>;
  editingCount: number;
  trashCount: number;
  canManageFolders?: boolean;
  canDeleteFiles?: boolean;
  onSelectFilter: (filter: SidebarFilter) => void;
  onSelectFolder: (folderId: string) => void;
  onEditFolder?: (folder: DriveFolderRecord) => void;
  onDeleteFolder?: (folder: DriveFolderRecord) => void;
  onDropFileOnFolder?: (fileId: string, targetFolderId: string | null) => void;
  onDropExternalOnFolder?: (items: QueuedUploadFile[], targetFolderId: string | null) => void;
  onOpenAudit: () => void;
  onExit?: () => void;
}

export const ArquivoSidebar: React.FC<ArquivoSidebarProps> = ({
  institutionName,
  activeScreen,
  sidebarFilter,
  currentFolderId,
  allFolders,
  fileCountsByFolder,
  editingCount,
  trashCount,
  canManageFolders = false,
  canDeleteFiles = false,
  onSelectFilter,
  onSelectFolder,
  onEditFolder,
  onDeleteFolder,
  onDropFileOnFolder,
  onDropExternalOnFolder,
  onOpenAudit,
  onExit,
}) => {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Auto-expande o caminho completo até a pasta atualmente aberta
  useEffect(() => {
    if (!currentFolderId) return;
    const chain = buildFolderBreadcrumb(currentFolderId, allFolders);
    if (chain.length <= 1) return;
    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const folder of chain.slice(0, -1)) {
        next.add(folder.id);
      }
      return next;
    });
  }, [currentFolderId, allFolders]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, DriveFolderRecord[]>();
    for (const folder of allFolders) {
      const key = folder.parent_id || '__root__';
      const list = map.get(key) || [];
      list.push(folder);
      map.set(key, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }
    return map;
  }, [allFolders]);

  const rootFolders = childrenByParent.get('__root__') || [];

  const toggleExpand = (folderId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const handleFolderDragOver = (e: React.DragEvent, folderKey: string) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (types.includes(INTERNAL_FILE_DRAG_MIME) || types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = types.includes(INTERNAL_FILE_DRAG_MIME) ? 'move' : 'copy';
      if (dragOverFolderId !== folderKey) setDragOverFolderId(folderKey);
    }
  };

  const handleFolderDrop = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    setDragOverFolderId(null);
    const draggedFileId = e.dataTransfer.getData(INTERNAL_FILE_DRAG_MIME);
    if (draggedFileId) {
      onDropFileOnFolder?.(draggedFileId, targetFolderId);
      return;
    }
    const items = await extractDroppedFiles(e.dataTransfer);
    if (items.length > 0) {
      onDropExternalOnFolder?.(items, targetFolderId);
    }
  };

  const navBtnClass = (active: boolean) =>
    `w-full text-left px-3 py-2.5 rounded-xl text-[13px] transition-all flex items-center justify-between gap-2 cursor-pointer ${
      active
        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold shadow-2xs'
        : 'text-neutral-600 dark:text-neutral-300 font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800/80 hover:text-neutral-900 dark:hover:text-white'
    }`;

  const renderFolderBranch = (folder: DriveFolderRecord, depth: number): React.ReactNode => {
    const children = childrenByParent.get(folder.id) || [];
    const hasChildren = children.length > 0;
    const isExpanded = expandedIds.has(folder.id);
    const isActive = activeScreen === 'explorer' && currentFolderId === folder.id;
    const colorStyle = getFolderColorStyle(folder.color);
    const fileCount = fileCountsByFolder.get(folder.id) || 0;

    return (
      <div key={folder.id} className="flex flex-col">
        <div
          style={{ paddingLeft: `${depth * 14}px` }}
          onDragOver={(e) => handleFolderDragOver(e, folder.id)}
          onDragLeave={() => setDragOverFolderId((cur) => (cur === folder.id ? null : cur))}
          onDrop={(e) => {
            void handleFolderDrop(e, folder.id);
          }}
          className={`group flex items-center gap-0.5 rounded-xl transition-all ${
            isActive
              ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold'
              : 'text-neutral-600 dark:text-neutral-300 font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800/80'
          } ${dragOverFolderId === folder.id ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950/60' : ''}`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) toggleExpand(folder.id);
            }}
            aria-label={isExpanded ? `Recolher ${folder.name}` : `Expandir ${folder.name}`}
            className={`w-6 h-7 flex items-center justify-center rounded-lg shrink-0 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 ${
              hasChildren ? 'cursor-pointer' : 'invisible'
            }`}
          >
            <ChevronRight size={13} className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onSelectFolder(folder.id)}
            className="flex-1 min-w-0 text-left py-2 pr-2 text-[13px] flex items-center gap-2 truncate cursor-pointer"
            title={`${folder.name} (arraste arquivos ou pastas para cá)`}
          >
            <Folder size={15} className={`shrink-0 ${colorStyle.text}`} />
            <span className="truncate">{folder.name}</span>
          </button>

          {fileCount > 0 && (
            <span className="text-[10px] font-bold text-neutral-400 dark:text-neutral-500 pr-2 group-hover:hidden">
              {fileCount}
            </span>
          )}

          {canManageFolders && (
            <div className="flex items-center gap-0.5 pr-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditFolder?.(folder);
                }}
                className="p-1 rounded-lg hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-neutral-500 dark:text-neutral-400 hover:text-blue-600 dark:hover:text-blue-300 cursor-pointer"
                title={`Editar pasta ${folder.name}`}
              >
                <Pencil size={12} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteFolder?.(folder);
                }}
                className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/60 text-neutral-500 dark:text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                title={`Excluir pasta ${folder.name}`}
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}
        </div>

        {hasChildren && isExpanded && depth < 4 && (
          <div className="flex flex-col gap-0.5 mt-0.5">
            {children.map((child) => renderFolderBranch(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav
      aria-label="Navegação principal do Arquivo Municipal"
      className="w-full lg:w-[276px] shrink-0 bg-white dark:bg-neutral-900 border-b lg:border-b-0 lg:border-r border-neutral-200/80 dark:border-neutral-800 px-3.5 py-5 flex flex-col gap-5"
    >
      {/* Header / Brand */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3 px-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <HardDrive size={19} />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-black text-[15px] text-neutral-900 dark:text-white leading-tight truncate">
              Arquivo Municipal
            </span>
            <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
              {institutionName || 'Prefeitura Municipal'}
            </span>
          </div>
        </div>

        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Voltar ao Gestão 360</span>
          </button>
        )}
      </div>

      {/* Quick Views */}
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => onSelectFilter('home')}
          onDragOver={(e) => handleFolderDragOver(e, '__root__')}
          onDragLeave={() => setDragOverFolderId((cur) => (cur === '__root__' ? null : cur))}
          onDrop={(e) => {
            void handleFolderDrop(e, null);
          }}
          className={`${navBtnClass(
            activeScreen === 'explorer' && sidebarFilter === 'home' && currentFolderId === null
          )} ${dragOverFolderId === '__root__' ? 'ring-2 ring-blue-500' : ''}`}
          title="Raiz do Arquivo Municipal (solte arquivos aqui para mover à raiz)"
        >
          <span className="flex items-center gap-2.5">
            <Home size={15} />
            <span>Início</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('recent')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'recent')}
        >
          <span className="flex items-center gap-2.5">
            <Clock size={15} />
            <span>Recentes</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('starred')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'starred')}
        >
          <span className="flex items-center gap-2.5">
            <Star size={15} />
            <span>Favoritos</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('shared')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'shared')}
        >
          <span className="flex items-center gap-2.5">
            <Users size={15} />
            <span>Compartilhados comigo</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('editing')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'editing')}
        >
          <span className="flex items-center gap-2.5">
            <FileEdit size={15} />
            <span>Em edição por mim</span>
          </span>
          {editingCount > 0 && (
            <span className="bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 rounded-full px-2 py-0.5 text-[11px] font-black leading-none">
              {editingCount}
            </span>
          )}
        </button>
      </div>

      {/* Expandable Folder Tree */}
      <div className="flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto pr-0.5">
        <span className="text-[10px] font-black tracking-[0.08em] uppercase text-neutral-400 dark:text-neutral-500 px-3 pb-1">
          Secretarias e Pastas
        </span>
        {rootFolders.length === 0 ? (
          <div className="px-3 py-2 text-xs text-neutral-400 dark:text-neutral-500 flex items-center gap-2">
            <FolderOpen size={14} className="shrink-0 opacity-70" />
            <span>Nenhuma pasta criada</span>
          </div>
        ) : (
          rootFolders.map((folder) => renderFolderBranch(folder, 0))
        )}
      </div>

      {/* Bottom Governance Links */}
      <div className="flex flex-col gap-1 mt-auto border-t border-neutral-200/80 dark:border-neutral-800 pt-4">
        <button
          type="button"
          onClick={onOpenAudit}
          className={navBtnClass(activeScreen === 'audit')}
        >
          <span className="flex items-center gap-2.5">
            <ShieldCheck size={15} />
            <span>Auditoria e logs</span>
          </span>
        </button>
        {canDeleteFiles && (
          <button
            type="button"
            onClick={() => onSelectFilter('trash')}
            className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'trash')}
          >
            <span className="flex items-center gap-2.5">
              <Trash2 size={15} />
              <span>Lixeira (30 dias)</span>
            </span>
            {trashCount > 0 && (
              <span className="bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 rounded-full px-2 py-0.5 text-[11px] font-black leading-none">
                {trashCount}
              </span>
            )}
          </button>
        )}
      </div>
    </nav>
  );
};
