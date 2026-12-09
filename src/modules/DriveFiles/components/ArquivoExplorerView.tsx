import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowUp,
  CheckSquare,
  Download,
  Eye,
  FileText,
  FolderPlus,
  FolderUp,
  GripVertical,
  LayoutGrid,
  LayoutList,
  Lock,
  Moon,
  MoveRight,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  RefreshCw,
  Search,
  Square,
  Star,
  Sun,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
import { ArquivoDetailsPanel } from './ArquivoDetailsPanel';
import { ArquivoFilesGrid } from './ArquivoFilesGrid';
import { ArquivoFilesTable } from './ArquivoFilesTable';
import { ArquivoFilterBar } from './ArquivoFilterBar';
import { ArquivoFoldersGrid } from './ArquivoFoldersGrid';
import {
  AccessLevel,
  AuditLogEntry,
  deriveShortExt,
  DocumentStatus,
  FileExtendedMeta,
  formatShortDateTime,
  SidebarFilter,
  STATUS_COLORS,
} from '../lib/arquivoMunicipalMeta';
import {
  extractDroppedFiles,
  extractInputFiles,
  INTERNAL_FILE_DRAG_MIME,
  QueuedUploadFile,
} from '../lib/dropEntries';

interface EnrichedFile {
  file: DriveFileRecord;
  meta: FileExtendedMeta;
}

interface ArquivoExplorerViewProps {
  userName: string;
  userRoleLabel: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sidebarFilter: SidebarFilter;
  breadcrumb: DriveFolderRecord[];
  currentFolder: DriveFolderRecord | null;
  allFolders: DriveFolderRecord[];
  subfolders: DriveFolderRecord[];
  fileCountsByFolder: Map<string, number>;
  files: EnrichedFile[];
  selectedFile: EnrichedFile | null;
  selectedFileLogs: AuditLogEntry[];
  loading: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isConfigured: boolean;
  canManageFolders?: boolean;
  canDeleteFiles?: boolean;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onReload: () => void;
  onSelectFolder: (folderId: string | null) => void;
  onSelectFile: (fileId: string) => void;
  onOpenNewFolder: () => void;
  onOpenNewGoogleDoc: () => void;
  onEditFolder: (folder: DriveFolderRecord) => void;
  onDeleteFolder: (folder: DriveFolderRecord) => void;
  onOpenUpload: (initialFiles?: QueuedUploadFile[]) => void;
  onDropFileOnFolder: (fileId: string, targetFolderId: string | null) => void;
  onOpenPreview: (file: DriveFileRecord) => void;
  onDownload: (file: DriveFileRecord) => void;
  onOpenEdit: (file: DriveFileRecord) => void;
  onRequestRelease: (file: DriveFileRecord) => void;
  onOpenMetaEdit: (file: DriveFileRecord) => void;
  onMoveFile: (file: DriveFileRecord) => void;
  onMoveMultipleFiles: (files: DriveFileRecord[]) => void;
  onToggleStar: (file: DriveFileRecord) => void;
  onToggleStarMultiple: (files: DriveFileRecord[], starred: boolean) => void;
  onDeleteFile: (file: DriveFileRecord) => void;
  onDeleteMultipleFiles: (files: DriveFileRecord[]) => void;
  onEmptyTrash: () => void;
  onRestoreFromTrash: (file: DriveFileRecord) => void;
  onOpenAudit: () => void;
}

const FILTER_TITLES: Record<SidebarFilter, string> = {
  home: 'Todos os documentos',
  recent: 'Recentes',
  starred: 'Favoritos',
  shared: 'Compartilhados comigo',
  editing: 'Em edição por mim',
  trash: 'Lixeira (30 dias)',
};

const VIEW_MODE_KEY = 'gestao360_arquivo_view_mode';

function readInitialViewMode(): 'list' | 'grid' {
  if (typeof window === 'undefined' || !window.localStorage) return 'list';
  try {
    return window.localStorage.getItem(VIEW_MODE_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

export const ArquivoExplorerView: React.FC<ArquivoExplorerViewProps> = ({
  userName,
  userRoleLabel,
  searchQuery,
  onSearchChange,
  sidebarFilter,
  breadcrumb,
  currentFolder,
  allFolders,
  subfolders,
  fileCountsByFolder,
  files,
  selectedFile,
  selectedFileLogs,
  loading,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  isConfigured,
  canManageFolders = false,
  canDeleteFiles = false,
  darkMode = false,
  onToggleDarkMode,
  onReload,
  onSelectFolder,
  onSelectFile,
  onOpenNewFolder,
  onOpenNewGoogleDoc,
  onEditFolder,
  onDeleteFolder,
  onOpenUpload,
  onDropFileOnFolder,
  onOpenPreview,
  onDownload,
  onOpenEdit,
  onRequestRelease,
  onOpenMetaEdit,
  onMoveFile,
  onMoveMultipleFiles,
  onToggleStar,
  onToggleStarMultiple,
  onDeleteFile,
  onDeleteMultipleFiles,
  onEmptyTrash,
  onRestoreFromTrash,
  onOpenAudit,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(readInitialViewMode);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accessFilter, setAccessFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [externalDragActive, setExternalDragActive] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const quickFolderInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const changeViewMode = (mode: 'list' | 'grid') => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // ignora erro de storage
    }
  };

  useEffect(() => {
    if (quickFolderInputRef.current) {
      quickFolderInputRef.current.setAttribute('webkitdirectory', '');
      quickFolderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  // Limpa seleção múltipla ao trocar de pasta ou filtro lateral
  useEffect(() => {
    setCheckedIds(new Set());
  }, [currentFolder?.id, sidebarFilter]);

  // Atalho "/" para focar a busca rapidamente
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && checkedIds.size > 0) {
        setCheckedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkedIds.size]);

  const isExternalDragEvent = (dt: DataTransfer | null): boolean => {
    if (!dt) return false;
    const types = Array.from(dt.types || []);
    return types.includes('Files') && !types.includes(INTERNAL_FILE_DRAG_MIME);
  };

  const handleContainerDragEnter = (e: React.DragEvent) => {
    if (!isExternalDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setExternalDragActive(true);
  };

  const handleContainerDragOver = (e: React.DragEvent) => {
    if (!isExternalDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleContainerDragLeave = (e: React.DragEvent) => {
    if (!isExternalDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setExternalDragActive(false);
  };

  const handleContainerDrop = async (e: React.DragEvent) => {
    if (!isExternalDragEvent(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setExternalDragActive(false);
    const items = await extractDroppedFiles(e.dataTransfer);
    if (items.length > 0) {
      onOpenUpload(items);
    }
  };

  const handleSubfolderDragOver = (e: React.DragEvent, folderKey: string) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (types.includes(INTERNAL_FILE_DRAG_MIME)) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverFolderId !== folderKey) setDragOverFolderId(folderKey);
    }
  };

  const handleSubfolderDrop = (e: React.DragEvent, folderId: string | null) => {
    const draggedId = e.dataTransfer.getData(INTERNAL_FILE_DRAG_MIME);
    if (!draggedId) return;
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);
    onDropFileOnFolder(draggedId, folderId);
  };

  const owners = useMemo(() => {
    const set = new Set<string>();
    for (const item of files) {
      if (item.file.uploaded_by_name) set.add(item.file.uploaded_by_name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [files]);

  const hasActiveFilters =
    typeFilter !== 'all' ||
    statusFilter !== 'all' ||
    accessFilter !== 'all' ||
    ownerFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const clearAllFilters = () => {
    setTypeFilter('all');
    setStatusFilter('all');
    setAccessFilter('all');
    setOwnerFilter('all');
    onSearchChange('');
  };

  const filteredFiles = useMemo(() => {
    const list = files.filter(({ file, meta }) => {
      if (typeFilter !== 'all') {
        const ext = deriveShortExt(file.file_name, file.mime_type).label;
        if (ext !== typeFilter) return false;
      }
      if (statusFilter !== 'all' && meta.status !== statusFilter) return false;
      if (accessFilter !== 'all' && meta.access !== accessFilter) return false;
      if (ownerFilter !== 'all' && file.uploaded_by_name !== ownerFilter) return false;
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'name') {
        const cmp = a.file.file_name.localeCompare(b.file.file_name, 'pt-BR', { sensitivity: 'base' });
        return sortDir === 'asc' ? cmp : -cmp;
      }
      const ta = new Date(a.file.updated_at || a.file.created_at).getTime();
      const tb = new Date(b.file.updated_at || b.file.created_at).getTime();
      return sortDir === 'asc' ? ta - tb : tb - ta;
    });
    return sorted;
  }, [files, typeFilter, statusFilter, accessFilter, ownerFilter, sortBy, sortDir]);

  const checkedFiles = useMemo(
    () => filteredFiles.filter(({ file }) => checkedIds.has(file.id)).map(({ file }) => file),
    [filteredFiles, checkedIds]
  );

  const toggleCheck = (fileId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  };

  const toggleCheckAll = () => {
    if (checkedIds.size === filteredFiles.length && filteredFiles.length > 0) {
      setCheckedIds(new Set());
    } else {
      setCheckedIds(new Set(filteredFiles.map((f) => f.file.id)));
    }
  };

  const toggleSort = (field: 'date' | 'name') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const initials = useMemo(() => {
    const parts = (userName || 'SP').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  }, [userName]);

  const pageTitle = currentFolder ? currentFolder.name : FILTER_TITLES[sidebarFilter];
  const drivePathLabel =
    breadcrumb.length > 0 ? breadcrumb.map((b) => b.name).join(' / ') : 'Raiz do Arquivo Municipal';

  const activeSel =
    selectedFile && filteredFiles.some((f) => f.file.id === selectedFile.file.id)
      ? selectedFile
      : filteredFiles[0] || null;

  const parentFolderId = breadcrumb.length >= 2 ? breadcrumb[breadcrumb.length - 2].id : null;

  const filterSelectClass =
    'h-9 px-3 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 rounded-xl text-xs font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer outline-none focus:border-blue-500';

  return (
    <div
      onDragEnter={handleContainerDragEnter}
      onDragOver={handleContainerDragOver}
      onDragLeave={handleContainerDragLeave}
      onDrop={(e) => {
        void handleContainerDrop(e);
      }}
      className="relative flex-1 min-w-0 flex flex-col bg-[#F9F9F8] dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
    >
      {externalDragActive && (
        <div className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center bg-neutral-950/60 backdrop-blur-xs p-6">
          <div className="bg-white dark:bg-neutral-900 border-2 border-dashed border-blue-600 rounded-3xl px-10 py-8 shadow-2xl flex flex-col items-center gap-3 text-center max-w-md">
            <UploadCloud size={40} className="text-blue-600 dark:text-blue-400" />
            <p className="m-0 text-lg font-black text-neutral-900 dark:text-white">
              Solte arquivos ou pastas aqui
            </p>
            <p className="m-0 text-sm text-neutral-500 dark:text-neutral-400">
              Eles serão preparados para envio em{' '}
              <strong className="text-neutral-900 dark:text-white">
                {currentFolder?.name || 'Arquivo Municipal'}
              </strong>
              , mantendo a estrutura de subpastas.
            </p>
          </div>
        </div>
      )}

      <input
        ref={quickFolderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            const items = extractInputFiles(e.target.files);
            if (items.length > 0) onOpenUpload(items);
          }
          e.target.value = '';
        }}
      />

      {/* Top Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 px-5 sm:px-7 py-3 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <label className="flex-1 min-w-[220px] flex items-center gap-2.5 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3.5 h-10 bg-neutral-50 dark:bg-neutral-800/80 focus-within:border-blue-500 focus-within:bg-white dark:focus-within:bg-neutral-900 transition-colors">
          <Search size={16} className="text-neutral-400 shrink-0" />
          <span className="sr-only">Buscar</span>
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por nome, protocolo ou responsável (atalho /)"
            className="border-0 bg-transparent flex-1 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none min-w-0"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="p-1 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
              title="Limpar busca"
            >
              <X size={14} />
            </button>
          )}
        </label>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="h-10 w-10 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer transition-colors"
            title={detailsOpen ? 'Recolher painel de detalhes' : 'Abrir painel de detalhes'}
          >
            {detailsOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
          </button>
          {onToggleDarkMode && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="h-10 w-10 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer transition-colors"
              title={darkMode ? 'Mudar para modo claro' : 'Mudar para modo noturno'}
            >
              {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          )}
          <button
            type="button"
            onClick={onReload}
            disabled={loading}
            className="h-10 w-10 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer disabled:opacity-50"
            title="Atualizar lista"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 flex items-center justify-center font-black text-xs"
          >
            {initials}
          </div>
          <div className="hidden sm:flex flex-col text-xs leading-tight">
            <span className="font-bold text-neutral-900 dark:text-white">{userName}</span>
            <span className="text-neutral-500 dark:text-neutral-400">{userRoleLabel}</span>
          </div>
        </div>
      </header>

      {/* Main Content + Details Aside */}
      <div className="flex flex-wrap gap-6 p-5 sm:p-7 items-start">
        <section className="flex-[999_1_540px] min-w-0 flex flex-col gap-4">
          {/* Breadcrumb + Up Level + Title + Primary Actions */}
          <div className="flex flex-wrap justify-between items-end gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {currentFolder && (
                  <button
                    type="button"
                    onClick={() => onSelectFolder(parentFolderId)}
                    className="h-7 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-1 cursor-pointer"
                    title="Voltar para a pasta anterior"
                  >
                    <ArrowUp size={13} />
                    <span>Voltar</span>
                  </button>
                )}
                <nav
                  aria-label="Caminho"
                  className="flex items-center gap-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400 flex-wrap"
                >
                  <button
                    type="button"
                    onClick={() => onSelectFolder(null)}
                    onDragOver={(e) => handleSubfolderDragOver(e, '__crumb_root__')}
                    onDragLeave={() => setDragOverFolderId((cur) => (cur === '__crumb_root__' ? null : cur))}
                    onDrop={(e) => handleSubfolderDrop(e, null)}
                    className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                      dragOverFolderId === '__crumb_root__'
                        ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200 ring-2 ring-blue-500'
                        : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                    }`}
                  >
                    Prefeitura
                  </button>
                  {breadcrumb.map((folder, idx) => (
                    <React.Fragment key={folder.id}>
                      <span>/</span>
                      {idx === breadcrumb.length - 1 ? (
                        <span className="px-1.5 py-0.5 text-neutral-900 dark:text-white">{folder.name}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectFolder(folder.id)}
                          onDragOver={(e) => handleSubfolderDragOver(e, `__crumb_${folder.id}`)}
                          onDragLeave={() =>
                            setDragOverFolderId((cur) => (cur === `__crumb_${folder.id}` ? null : cur))
                          }
                          onDrop={(e) => handleSubfolderDrop(e, folder.id)}
                          className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                            dragOverFolderId === `__crumb_${folder.id}`
                              ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200 ring-2 ring-blue-500'
                              : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                          }`}
                        >
                          {folder.name}
                        </button>
                      )}
                    </React.Fragment>
                  ))}
                </nav>
              </div>

              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                <h1 className="m-0 text-2xl sm:text-[26px] font-black tracking-tight text-neutral-900 dark:text-white truncate">
                  {pageTitle}
                </h1>
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800/80 px-2.5 py-1 rounded-full">
                  {subfolders.length > 0 && sidebarFilter !== 'trash'
                    ? `${subfolders.length} pasta(s) · `
                    : ''}
                  {filteredFiles.length} {filteredFiles.length === 1 ? 'arquivo' : 'arquivos'}
                </span>
                {canManageFolders && currentFolder && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditFolder(currentFolder)}
                      className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                      title={`Editar pasta "${currentFolder.name}"`}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFolder(currentFolder)}
                      className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-neutral-600 dark:text-neutral-300 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      title={`Excluir pasta "${currentFolder.name}"`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2 flex-wrap">
              {sidebarFilter === 'trash' ? (
                canDeleteFiles && files.length > 0 && (
                  <button
                    type="button"
                    onClick={onEmptyTrash}
                    className="h-10 px-4 border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Trash2 size={14} />
                    <span>Esvaziar lixeira ({files.length})</span>
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onOpenNewGoogleDoc}
                    className="h-10 px-3.5 border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100/80 dark:hover:bg-blue-950/70 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 inline-flex items-center gap-2 cursor-pointer shadow-2xs"
                    title="Criar novo Google Docs ou Google Planilhas"
                  >
                    <FileText size={14} />
                    <span>Novo Docs / Planilha</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNewFolder}
                    className="h-10 px-3.5 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-2 cursor-pointer shadow-2xs"
                  >
                    <FolderPlus size={14} />
                    <span>Nova pasta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFolderInputRef.current?.click()}
                    className="h-10 px-3.5 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-2 cursor-pointer shadow-2xs"
                    title="Enviar uma pasta inteira mantendo subpastas"
                  >
                    <FolderUp size={14} />
                    <span>Enviar pasta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenUpload()}
                    className="h-10 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-all shadow-sm"
                  >
                    <Upload size={14} />
                    <span>Enviar arquivos</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {!isConfigured && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 px-4 py-3 text-xs font-medium">
              Integração Google Drive em modo de contingência local ou aguardando configuração de credenciais no servidor.
            </div>
          )}

          {/* Rich Subfolders Grid */}
          {sidebarFilter !== 'trash' && (
            <ArquivoFoldersGrid
              subfolders={subfolders}
              allFolders={allFolders}
              fileCountsByFolder={fileCountsByFolder}
              canManageFolders={canManageFolders}
              dragOverFolderId={dragOverFolderId}
              onSelectFolder={(id) => onSelectFolder(id)}
              onEditFolder={onEditFolder}
              onDeleteFolder={onDeleteFolder}
              onFolderDragOver={handleSubfolderDragOver}
              onFolderDragLeave={(id) => setDragOverFolderId((cur) => (cur === id ? null : cur))}
              onFolderDrop={handleSubfolderDrop}
            />
          )}

          {/* Batch Selection + Filters + Sort + View Mode */}
          <ArquivoFilterBar
            sidebarFilter={sidebarFilter}
            checkedFiles={checkedFiles}
            typeFilter={typeFilter}
            statusFilter={statusFilter}
            accessFilter={accessFilter}
            ownerFilter={ownerFilter}
            owners={owners}
            hasActiveFilters={hasActiveFilters}
            sortBy={sortBy}
            viewMode={viewMode}
            onTypeFilterChange={setTypeFilter}
            onStatusFilterChange={setStatusFilter}
            onAccessFilterChange={setAccessFilter}
            onOwnerFilterChange={setOwnerFilter}
            onClearFilters={clearAllFilters}
            onToggleSort={() => toggleSort(sortBy === 'date' ? 'name' : 'date')}
            onChangeViewMode={changeViewMode}
            onMoveMultiple={onMoveMultipleFiles}
            onToggleStarMultiple={onToggleStarMultiple}
            canDeleteFiles={canDeleteFiles}
            onDeleteMultiple={onDeleteMultipleFiles}
            onClearChecked={() => setCheckedIds(new Set())}
          />

          {/* Empty / Loading / List / Grid */}
          {loading && filteredFiles.length === 0 ? (
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
              Carregando documentos do Arquivo Municipal...
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-12 text-center flex flex-col items-center gap-3">
              <FileText size={32} className="text-neutral-300 dark:text-neutral-700" />
              <p className="m-0 text-sm font-medium text-neutral-500 dark:text-neutral-400">
                {hasActiveFilters
                  ? 'Nenhum documento corresponde aos filtros aplicados.'
                  : 'Nenhum documento nesta pasta ainda.'}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="h-10 px-4 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Limpar filtros
                </button>
              ) : (
                sidebarFilter !== 'trash' && (
                  <button
                    type="button"
                    onClick={() => onOpenUpload()}
                    className="h-10 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                  >
                    Enviar primeiro arquivo
                  </button>
                )
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <ArquivoFilesGrid
              files={filteredFiles}
              selectedFileId={activeSel?.file.id || null}
              checkedIds={checkedIds}
              sidebarFilter={sidebarFilter}
              onSelectFile={onSelectFile}
              onToggleCheck={toggleCheck}
              onOpenPreview={onOpenPreview}
              onDownload={onDownload}
              onToggleStar={onToggleStar}
            />
          ) : (
            <ArquivoFilesTable
              files={filteredFiles}
              selectedFileId={activeSel?.file.id || null}
              checkedIds={checkedIds}
              sidebarFilter={sidebarFilter}
              sortBy={sortBy}
              sortDir={sortDir}
              onToggleSort={toggleSort}
              onToggleCheckAll={toggleCheckAll}
              onToggleCheck={toggleCheck}
              onSelectFile={onSelectFile}
              onOpenPreview={onOpenPreview}
              onDownload={onDownload}
              onToggleStar={onToggleStar}
            />
          )}

          {hasMore && onLoadMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="h-10 px-5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-2xs"
              >
                <RefreshCw size={13} className={loadingMore ? 'animate-spin' : ''} />
                <span>{loadingMore ? 'Carregando mais arquivos...' : 'Carregar mais arquivos'}</span>
              </button>
            </div>
          )}

          <p className="m-0 text-xs text-neutral-500 dark:text-neutral-400">
            Pasta espelhada no Drive compartilhado{' '}
            <strong className="text-neutral-800 dark:text-neutral-200">{drivePathLabel}</strong>. Arraste
            arquivos para qualquer pasta ou breadcrumb para organizar.
          </p>
        </section>

        {/* Collapsible Right Details Panel */}
        {detailsOpen && (
          <ArquivoDetailsPanel
            activeSel={activeSel}
            userName={userName}
            sidebarFilter={sidebarFilter}
            drivePathLabel={drivePathLabel}
            selectedFileLogs={selectedFileLogs}
            onToggleStar={onToggleStar}
            onRestoreFromTrash={onRestoreFromTrash}
            canDeleteFiles={canDeleteFiles}
            onDeleteFile={onDeleteFile}
            onOpenPreview={onOpenPreview}
            onDownload={onDownload}
            onRequestRelease={onRequestRelease}
            onOpenEdit={onOpenEdit}
            onOpenMetaEdit={onOpenMetaEdit}
            onMoveFile={onMoveFile}
            onOpenAudit={onOpenAudit}
          />
        )}
      </div>
    </div>
  );
};
