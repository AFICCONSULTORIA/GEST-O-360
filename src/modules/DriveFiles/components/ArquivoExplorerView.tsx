import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Folder,
  FolderPlus,
  FolderUp,
  GripVertical,
  LayoutGrid,
  LayoutList,
  Lock,
  Moon,
  Pencil,
  RefreshCw,
  Search,
  Star,
  Sun,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
import { ArquivoDetailsPanel } from './ArquivoDetailsPanel';
import { getFolderColorStyle } from './DriveModals';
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
  subfolders: DriveFolderRecord[];
  files: EnrichedFile[];
  selectedFile: EnrichedFile | null;
  selectedFileLogs: AuditLogEntry[];
  loading: boolean;
  isConfigured: boolean;
  canManageFolders?: boolean;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onReload: () => void;
  onSelectFolder: (folderId: string | null) => void;
  onSelectFile: (fileId: string) => void;
  onOpenNewFolder: () => void;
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
  onToggleStar: (file: DriveFileRecord) => void;
  onDeleteFile: (file: DriveFileRecord) => void;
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
  subfolders,
  files,
  selectedFile,
  selectedFileLogs,
  loading,
  isConfigured,
  canManageFolders = false,
  darkMode = false,
  onToggleDarkMode,
  onReload,
  onSelectFolder,
  onSelectFile,
  onOpenNewFolder,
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
  onToggleStar,
  onDeleteFile,
  onEmptyTrash,
  onRestoreFromTrash,
  onOpenAudit,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(readInitialViewMode);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accessFilter, setAccessFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [externalDragActive, setExternalDragActive] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const quickFolderInputRef = useRef<HTMLInputElement>(null);

  const changeViewMode = (mode: 'list' | 'grid') => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // ignora erro de storage
    }
  };

  React.useEffect(() => {
    if (quickFolderInputRef.current) {
      quickFolderInputRef.current.setAttribute('webkitdirectory', '');
      quickFolderInputRef.current.setAttribute('directory', '');
    }
  }, []);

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

  const handleSubfolderDragOver = (e: React.DragEvent, folderId: string) => {
    const types = Array.from(e.dataTransfer.types || []);
    if (types.includes(INTERNAL_FILE_DRAG_MIME)) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverFolderId !== folderId) setDragOverFolderId(folderId);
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

  const filteredFiles = useMemo(() => {
    return files.filter(({ file, meta }) => {
      if (typeFilter !== 'all') {
        const ext = deriveShortExt(file.file_name, file.mime_type).label;
        if (ext !== typeFilter) return false;
      }
      if (statusFilter !== 'all' && meta.status !== statusFilter) return false;
      if (accessFilter !== 'all' && meta.access !== accessFilter) return false;
      if (ownerFilter !== 'all' && file.uploaded_by_name !== ownerFilter) return false;
      return true;
    });
  }, [files, typeFilter, statusFilter, accessFilter, ownerFilter]);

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
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <label className="flex-1 min-w-[240px] flex items-center gap-2.5 border border-neutral-200 dark:border-neutral-700 rounded-xl px-3.5 h-10 bg-neutral-50 dark:bg-neutral-800/80 focus-within:border-blue-500 focus-within:bg-white dark:focus-within:bg-neutral-900 transition-colors">
          <Search size={16} className="text-neutral-400 shrink-0" />
          <span className="sr-only">Buscar</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por nome, nº de protocolo, conteúdo ou responsável"
            className="border-0 bg-transparent flex-1 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none min-w-0"
          />
        </label>

        <div className="flex items-center gap-2 shrink-0">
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
        <section className="flex-[999_1_560px] min-w-0 flex flex-col gap-4">
          {/* Breadcrumb + Title + Primary Actions */}
          <div className="flex flex-wrap justify-between items-end gap-4">
            <div className="flex flex-col gap-1 min-w-0">
              <nav aria-label="Caminho" className="flex items-center gap-1.5 text-xs font-semibold text-neutral-500 dark:text-neutral-400 flex-wrap">
                <button
                  type="button"
                  onClick={() => onSelectFolder(null)}
                  className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Prefeitura
                </button>
                {breadcrumb.map((folder, idx) => (
                  <React.Fragment key={folder.id}>
                    <span>/</span>
                    {idx === breadcrumb.length - 1 ? (
                      <span className="text-neutral-900 dark:text-white">{folder.name}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectFolder(folder.id)}
                        className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {folder.name}
                      </button>
                    )}
                  </React.Fragment>
                ))}
              </nav>
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="m-0 text-2xl sm:text-[26px] font-black tracking-tight text-neutral-900 dark:text-white truncate">
                  {pageTitle}
                </h1>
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
                files.length > 0 && (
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

          {/* Subfolders Strip */}
          {subfolders.length > 0 && sidebarFilter !== 'trash' && (
            <div className="flex flex-wrap gap-2">
              {subfolders.map((folder) => {
                const colorStyle = getFolderColorStyle(folder.color);
                return (
                  <div
                    key={folder.id}
                    onDragOver={(e) => handleSubfolderDragOver(e, folder.id)}
                    onDragLeave={() => setDragOverFolderId((cur) => (cur === folder.id ? null : cur))}
                    onDrop={(e) => handleSubfolderDrop(e, folder.id)}
                    className={`group border rounded-xl text-xs font-bold text-neutral-800 dark:text-neutral-100 inline-flex items-center transition-all shadow-2xs ${
                      dragOverFolderId === folder.id
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-500 ring-2 ring-blue-500/30'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200/80 dark:border-neutral-800 hover:border-blue-400 dark:hover:border-blue-600'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectFolder(folder.id)}
                      className="px-3.5 py-2.5 inline-flex items-center gap-2 cursor-pointer"
                      title={`Abrir ${folder.name} (ou solte um arquivo aqui para mover)`}
                    >
                      <Folder size={15} className={colorStyle.text} />
                      <span>{folder.name}</span>
                    </button>
                    {canManageFolders && (
                      <div className="flex items-center gap-0.5 pr-1.5 border-l border-neutral-100 dark:border-neutral-800 pl-1">
                        <button
                          type="button"
                          onClick={() => onEditFolder(folder)}
                          className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                          title={`Editar pasta ${folder.name}`}
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFolder(folder)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          title={`Excluir pasta ${folder.name}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Filter Pills + View Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filtrar por tipo"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="all">Tipo: todos</option>
                <option value="PDF">Tipo: PDF</option>
                <option value="DOCX">Tipo: DOCX</option>
                <option value="XLSX">Tipo: XLSX</option>
                <option value="IMG">Tipo: Imagem</option>
              </select>

              <select
                aria-label="Filtrar por status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="all">Status: todos</option>
                {(['Em edição', 'Publicado', 'Assinado', 'Rascunho', 'Em revisão'] as DocumentStatus[]).map((st) => (
                  <option key={st} value={st}>
                    Status: {st}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por nível de acesso"
                value={accessFilter}
                onChange={(e) => setAccessFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="all">Acesso: todos</option>
                {(['Público', 'Restrito', 'Sigiloso'] as AccessLevel[]).map((acc) => (
                  <option key={acc} value={acc}>
                    Acesso: {acc}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por responsável"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className={filterSelectClass}
              >
                <option value="all">Responsável: todos</option>
                {owners.map((owner) => (
                  <option key={owner} value={owner}>
                    {owner}
                  </option>
                ))}
              </select>
            </div>

            {/* List / Grid Switcher */}
            <div
              role="group"
              aria-label="Modo de visualização"
              className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-2xs"
            >
              <button
                type="button"
                onClick={() => changeViewMode('list')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
                title="Visualização em lista"
              >
                <LayoutList size={14} />
                <span className="hidden sm:inline">Lista</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewMode('grid')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
                title="Visualização em grade"
              >
                <LayoutGrid size={14} />
                <span className="hidden sm:inline">Grade</span>
              </button>
            </div>
          </div>

          {/* Empty / Loading / List / Grid */}
          {loading && filteredFiles.length === 0 ? (
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-12 text-center text-sm text-neutral-500 dark:text-neutral-400">
              Carregando documentos do Arquivo Municipal...
            </div>
          ) : filteredFiles.length === 0 ? (
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-12 text-center flex flex-col items-center gap-3">
              <FileText size={32} className="text-neutral-300 dark:text-neutral-700" />
              <p className="m-0 text-sm font-medium text-neutral-500 dark:text-neutral-400">
                Nenhum documento encontrado com os filtros atuais.
              </p>
              {sidebarFilter !== 'trash' && (
                <button
                  type="button"
                  onClick={() => onOpenUpload()}
                  className="h-10 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                >
                  Enviar primeiro arquivo
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredFiles.map(({ file, meta }) => {
                const ext = deriveShortExt(file.file_name, file.mime_type);
                const statusTone = STATUS_COLORS[meta.status] || STATUS_COLORS.Publicado;
                const isSelected = activeSel?.file.id === file.id;

                return (
                  <button
                    key={file.id}
                    type="button"
                    draggable={sidebarFilter !== 'trash'}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(INTERNAL_FILE_DRAG_MIME, file.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onClick={() => onSelectFile(file.id)}
                    onDoubleClick={() => onOpenPreview(file)}
                    className={`group text-left rounded-2xl border p-4 flex flex-col gap-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-500 ring-2 ring-blue-500/20 shadow-sm'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200/80 dark:border-neutral-800 hover:border-blue-300 dark:hover:border-blue-700 hover:shadow-sm'
                    }`}
                  >
                    <div className="w-full h-24 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-100 dark:border-neutral-800 flex flex-col items-center justify-center relative overflow-hidden">
                      <span
                        className="px-3 py-1.5 rounded-xl text-xs font-black text-white shadow-xs tracking-wide"
                        style={{ backgroundColor: ext.bg }}
                      >
                        {ext.label}
                      </span>
                      <span className="mt-1.5 font-mono text-[10px] text-neutral-400 dark:text-neutral-500">
                        v{meta.version} · {meta.access}
                      </span>
                      {file.is_starred && (
                        <Star size={14} className="absolute top-2.5 right-2.5 fill-amber-400 text-amber-500" />
                      )}
                      {meta.lockedBy && (
                        <Lock size={13} className="absolute top-2.5 left-2.5 text-amber-600 dark:text-amber-400" />
                      )}
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      <span className="text-sm font-bold text-neutral-900 dark:text-white line-clamp-2 leading-snug">
                        {file.file_name}
                      </span>
                      <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {meta.protocol}
                      </span>
                    </div>

                    <div className="mt-auto pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {formatShortDateTime(file.updated_at || file.created_at)}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0"
                        style={{ backgroundColor: statusTone.bg, color: statusTone.fg }}
                      >
                        {meta.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs overflow-x-auto">
              <div className="min-w-[740px]">
                <div className="grid grid-cols-[minmax(0,3fr)_145px_135px_115px_56px_130px] gap-3 px-4 py-3 text-[11px] font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-wider border-b border-neutral-100 dark:border-neutral-800">
                  <span>Nome</span>
                  <span>Protocolo</span>
                  <span>Responsável</span>
                  <span>Modificado</span>
                  <span>Versão</span>
                  <span>Status</span>
                </div>

                {filteredFiles.map(({ file, meta }) => {
                  const ext = deriveShortExt(file.file_name, file.mime_type);
                  const statusTone = STATUS_COLORS[meta.status] || STATUS_COLORS.Publicado;
                  const isSelected = activeSel?.file.id === file.id;

                  return (
                    <button
                      key={file.id}
                      type="button"
                      draggable={sidebarFilter !== 'trash'}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(INTERNAL_FILE_DRAG_MIME, file.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => onSelectFile(file.id)}
                      onDoubleClick={() => onOpenPreview(file)}
                      className={`grid w-full grid-cols-[minmax(0,3fr)_145px_135px_115px_56px_130px] gap-3 items-center px-4 py-3 border-0 border-b border-neutral-100 dark:border-neutral-800/80 text-left text-sm min-h-[56px] cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/80 dark:bg-blue-950/40'
                          : 'bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {sidebarFilter !== 'trash' && (
                          <GripVertical size={14} className="text-neutral-300 dark:text-neutral-600 shrink-0 cursor-grab" />
                        )}
                        <span
                          className="flex-none w-10 text-center text-[10px] font-black py-1 rounded-lg text-white"
                          style={{ backgroundColor: ext.bg }}
                        >
                          {ext.label}
                        </span>
                        <span className="flex flex-col min-w-0">
                          <span className="font-bold text-neutral-900 dark:text-white truncate">{file.file_name}</span>
                          <span className="text-xs text-neutral-500 dark:text-neutral-400">{meta.access}</span>
                        </span>
                      </span>

                      <span className="font-mono text-xs text-neutral-600 dark:text-neutral-300 truncate">
                        {meta.protocol}
                      </span>

                      <span className="text-xs font-medium text-neutral-700 dark:text-neutral-200 truncate">
                        {file.uploaded_by_name || 'Servidor'}
                      </span>

                      <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                        {formatShortDateTime(file.updated_at || file.created_at)}
                      </span>

                      <span className="font-mono text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                        v{meta.version}
                      </span>

                      <span
                        className="justify-self-start px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{ backgroundColor: statusTone.bg, color: statusTone.fg }}
                      >
                        {meta.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <p className="m-0 text-xs text-neutral-500 dark:text-neutral-400">
            Pasta espelhada no Drive compartilhado{' '}
            <strong className="text-neutral-800 dark:text-neutral-200">{drivePathLabel}</strong>. Toda
            abertura, download, edição e exclusão fica registrada na auditoria.
          </p>
        </section>

        {/* Right Details Panel */}
        <ArquivoDetailsPanel
          activeSel={activeSel}
          userName={userName}
          sidebarFilter={sidebarFilter}
          drivePathLabel={drivePathLabel}
          selectedFileLogs={selectedFileLogs}
          onToggleStar={onToggleStar}
          onRestoreFromTrash={onRestoreFromTrash}
          onDeleteFile={onDeleteFile}
          onOpenPreview={onOpenPreview}
          onDownload={onDownload}
          onRequestRelease={onRequestRelease}
          onOpenEdit={onOpenEdit}
          onOpenMetaEdit={onOpenMetaEdit}
          onMoveFile={onMoveFile}
          onOpenAudit={onOpenAudit}
        />
      </div>
    </div>
  );
};
