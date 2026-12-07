import React, { useState } from 'react';
import { ArrowLeft, FolderOpen, ShieldCheck, Trash2 } from 'lucide-react';
import { DriveFolderRecord } from '../../../lib/api/driveFiles';
import { ArquivoScreen, SidebarFilter } from '../lib/arquivoMunicipalMeta';
import { extractDroppedFiles, INTERNAL_FILE_DRAG_MIME, QueuedUploadFile } from '../lib/dropEntries';

interface ArquivoSidebarProps {
  institutionName: string;
  activeScreen: ArquivoScreen;
  sidebarFilter: SidebarFilter;
  currentFolderId: string | null;
  rootFolders: DriveFolderRecord[];
  editingCount: number;
  trashCount: number;
  onSelectFilter: (filter: SidebarFilter) => void;
  onSelectFolder: (folderId: string) => void;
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
  rootFolders,
  editingCount,
  trashCount,
  onSelectFilter,
  onSelectFolder,
  onDropFileOnFolder,
  onDropExternalOnFolder,
  onOpenAudit,
  onExit,
}) => {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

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
    `w-full text-left px-3 py-2.5 rounded-md text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer ${
      active
        ? 'bg-[#24364A] text-white font-semibold'
        : 'text-[#E6EBF0] hover:bg-[#1E2E3F]'
    }`;

  return (
    <nav
      aria-label="Navegação principal do Arquivo Municipal"
      className="w-full lg:w-[260px] shrink-0 bg-[#14202B] text-[#E6EBF0] px-4 py-6 flex flex-col gap-6"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5 px-2">
          <div
            aria-hidden="true"
            className="w-[34px] h-[34px] rounded-lg bg-[#1F4E9C] flex items-center justify-center font-bold text-sm text-white shrink-0"
          >
            PM
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-semibold text-[15px] text-white leading-tight truncate">
              Arquivo Municipal
            </span>
            <span className="text-xs text-[#A9B4BF] truncate">
              {institutionName || 'Prefeitura Municipal'}
            </span>
          </div>
        </div>

        {onExit && (
          <button
            type="button"
            onClick={onExit}
            className="w-full px-3 py-2 rounded-lg bg-[#1D2D3D] hover:bg-[#24364A] text-xs font-medium text-[#CBD5E1] flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Voltar ao Gestão 360</span>
          </button>
        )}
      </div>

      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          onClick={() => onSelectFilter('home')}
          className={navBtnClass(
            activeScreen === 'explorer' && sidebarFilter === 'home' && currentFolderId === null
          )}
        >
          <span>Início</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('recent')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'recent')}
        >
          <span>Recentes</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('starred')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'starred')}
        >
          <span>Favoritos</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('shared')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'shared')}
        >
          <span>Compartilhados comigo</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('editing')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'editing')}
        >
          <span>Em edição por mim</span>
          {editingCount > 0 && (
            <span className="bg-[#F2B84B] text-[#14202B] rounded-full px-2 py-0.5 text-xs font-semibold leading-none">
              {editingCount}
            </span>
          )}
        </button>
      </div>

      <div className="flex flex-col gap-0.5">
        <span className="text-[11px] tracking-[0.08em] uppercase text-[#A9B4BF] px-3 pb-1.5">
          Secretarias e Pastas
        </span>
        {rootFolders.length === 0 ? (
          <div className="px-3 py-2 text-xs text-[#94A3B8] flex items-center gap-2">
            <FolderOpen size={14} className="shrink-0 opacity-70" />
            <span>Nenhuma pasta raiz criada</span>
          </div>
        ) : (
          rootFolders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              onDragOver={(e) => handleFolderDragOver(e, folder.id)}
              onDragLeave={() => setDragOverFolderId((cur) => (cur === folder.id ? null : cur))}
              onDrop={(e) => {
                void handleFolderDrop(e, folder.id);
              }}
              className={`${navBtnClass(
                activeScreen === 'explorer' && currentFolderId === folder.id
              )} ${dragOverFolderId === folder.id ? 'ring-2 ring-[#60A5FA] bg-[#24364A]' : ''}`}
              title={`${folder.name} (arraste arquivos ou pastas para cá)`}
            >
              <span className="truncate">{folder.name}</span>
            </button>
          ))
        )}
      </div>

      <div className="flex flex-col gap-0.5 mt-auto border-t border-[#2B3B4C] pt-4">
        <button
          type="button"
          onClick={onOpenAudit}
          className={navBtnClass(activeScreen === 'audit')}
        >
          <span className="flex items-center gap-2">
            <ShieldCheck size={15} />
            <span>Auditoria e logs</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSelectFilter('trash')}
          className={navBtnClass(activeScreen === 'explorer' && sidebarFilter === 'trash')}
        >
          <span className="flex items-center gap-2">
            <Trash2 size={15} />
            <span>Lixeira (30 dias)</span>
          </span>
          {trashCount > 0 && (
            <span className="bg-[#2B3B4C] text-[#E6EBF0] rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none">
              {trashCount}
            </span>
          )}
        </button>
      </div>
    </nav>
  );
};
