import React, { useMemo, useRef, useState } from 'react';
import {
  Edit3,
  Folder,
  FolderPlus,
  FolderUp,
  GripVertical,
  Lock,
  MoveRight,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  UploadCloud,
} from 'lucide-react';
import { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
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
  onReload: () => void;
  onSelectFolder: (folderId: string | null) => void;
  onSelectFile: (fileId: string) => void;
  onOpenNewFolder: () => void;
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
  onReload,
  onSelectFolder,
  onSelectFile,
  onOpenNewFolder,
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
  onRestoreFromTrash,
  onOpenAudit,
}) => {
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accessFilter, setAccessFilter] = useState<string>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [externalDragActive, setExternalDragActive] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const dragDepthRef = useRef(0);
  const quickFolderInputRef = useRef<HTMLInputElement>(null);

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
  const drivePathLabel = breadcrumb.length > 0
    ? breadcrumb.map((b) => b.name).join(' / ')
    : 'Raiz do Arquivo Municipal';

  const activeSel = selectedFile && filteredFiles.some((f) => f.file.id === selectedFile.file.id)
    ? selectedFile
    : filteredFiles[0] || null;

  return (
    <div
      onDragEnter={handleContainerDragEnter}
      onDragOver={handleContainerDragOver}
      onDragLeave={handleContainerDragLeave}
      onDrop={(e) => {
        void handleContainerDrop(e);
      }}
      className="relative flex-1 min-w-0 flex flex-col bg-[#EEF1F4] text-[#14202B]"
    >
      {externalDragActive && (
        <div className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center bg-[#14202B]/55 backdrop-blur-[2px] p-6">
          <div className="bg-white border-2 border-dashed border-[#1F4E9C] rounded-2xl px-10 py-8 shadow-2xl flex flex-col items-center gap-3 text-center max-w-md">
            <UploadCloud size={40} className="text-[#1F4E9C]" />
            <p className="m-0 text-lg font-semibold text-[#14202B]">
              Solte arquivos ou pastas aqui
            </p>
            <p className="m-0 text-sm text-[#5B6773]">
              Eles serão preparados para envio em{' '}
              <strong className="text-[#14202B]">{currentFolder?.name || 'Arquivo Municipal'}</strong>, mantendo a estrutura de subpastas.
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
      <header className="flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3.5 bg-white border-b border-[#DDE3E8]">
        <label className="flex-1 min-w-[260px] flex items-center gap-2.5 border border-[#C9D2DA] rounded-lg px-3.5 h-11 bg-[#F7F9FA] focus-within:border-[#1F4E9C] focus-within:bg-white transition-colors">
          <Search size={17} className="text-[#5B6773] shrink-0" />
          <span className="sr-only">Buscar</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar por nome, nº de protocolo, conteúdo ou responsável"
            className="border-0 bg-transparent flex-1 text-sm text-[#14202B] placeholder:text-[#5B6773] outline-none min-w-0"
          />
        </label>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onReload}
            disabled={loading}
            className="h-10 w-10 rounded-lg border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] flex items-center justify-center text-[#3A4652] cursor-pointer disabled:opacity-50"
            title="Atualizar lista"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <div
            aria-hidden="true"
            className="w-9 h-9 rounded-full bg-[#D6E2F3] text-[#1F4E9C] flex items-center justify-center font-semibold text-[13px]"
          >
            {initials}
          </div>
          <div className="hidden sm:flex flex-col text-[13px] leading-tight">
            <span className="font-semibold text-[#14202B]">{userName}</span>
            <span className="text-[#5B6773]">{userRoleLabel}</span>
          </div>
        </div>
      </header>

      {/* Main Content + Details Aside */}
      <div className="flex flex-wrap gap-6 p-5 sm:p-7 items-start">
        <section className="flex-[999_1_560px] min-w-0 flex flex-col gap-4">
          {/* Breadcrumb + Title + Primary Actions */}
          <div className="flex flex-wrap justify-between items-end gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <nav aria-label="Caminho" className="flex items-center gap-1.5 text-[13px] text-[#5B6773] flex-wrap">
                <button
                  type="button"
                  onClick={() => onSelectFolder(null)}
                  className="text-[#1F4E9C] hover:underline cursor-pointer"
                >
                  Prefeitura
                </button>
                {breadcrumb.map((folder, idx) => (
                  <React.Fragment key={folder.id}>
                    <span>/</span>
                    {idx === breadcrumb.length - 1 ? (
                      <span className="text-[#14202B] font-medium">{folder.name}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectFolder(folder.id)}
                        className="text-[#1F4E9C] hover:underline cursor-pointer"
                      >
                        {folder.name}
                      </button>
                    )}
                  </React.Fragment>
                ))}
              </nav>
              <h1 className="m-0 text-[26px] sm:text-[28px] font-semibold tracking-tight text-[#14202B] truncate">
                {pageTitle}
              </h1>
            </div>

            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={onOpenNewFolder}
                className="h-11 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm text-[#14202B] inline-flex items-center gap-2 cursor-pointer"
              >
                <FolderPlus size={15} />
                <span>Nova pasta</span>
              </button>
              <button
                type="button"
                onClick={() => quickFolderInputRef.current?.click()}
                className="h-11 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm text-[#14202B] inline-flex items-center gap-2 cursor-pointer"
                title="Enviar uma pasta inteira mantendo subpastas"
              >
                <FolderUp size={15} />
                <span>Enviar pasta</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenUpload()}
                className="h-11 px-[18px] bg-[#1F4E9C] hover:bg-[#163A75] text-white rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Upload size={15} />
                <span>Enviar arquivos</span>
              </button>
            </div>
          </div>

          {!isConfigured && (
            <div className="rounded-lg border border-amber-200 bg-[#FDF1DC] text-[#6B3F00] px-4 py-3 text-xs font-medium">
              Integração Google Drive em modo de contingência local ou aguardando configuração de credenciais no servidor.
            </div>
          )}

          {/* Subfolders Strip */}
          {subfolders.length > 0 && sidebarFilter !== 'trash' && (
            <div className="flex flex-wrap gap-2">
              {subfolders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => onSelectFolder(folder.id)}
                  onDragOver={(e) => handleSubfolderDragOver(e, folder.id)}
                  onDragLeave={() => setDragOverFolderId((cur) => (cur === folder.id ? null : cur))}
                  onDrop={(e) => handleSubfolderDrop(e, folder.id)}
                  className={`px-3 py-2 border rounded-lg text-[13px] font-medium text-[#14202B] inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    dragOverFolderId === folder.id
                      ? 'bg-[#EAF1FB] border-[#1F4E9C] ring-2 ring-[#1F4E9C]/30'
                      : 'bg-white border-[#DDE3E8] hover:border-[#1F4E9C]'
                  }`}
                  title={`Abrir ${folder.name} (ou solte um arquivo aqui para mover)`}
                >
                  <Folder size={15} className="text-[#1F4E9C]" />
                  <span>{folder.name}</span>
                </button>
              ))}
            </div>
          )}

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filtrar por tipo"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] text-[#14202B] cursor-pointer outline-none"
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
              className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] text-[#14202B] cursor-pointer outline-none"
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
              className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] text-[#14202B] cursor-pointer outline-none"
            >
              <option value="all">Nível de acesso: todos</option>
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
              className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] text-[#14202B] cursor-pointer outline-none"
            >
              <option value="all">Responsável: todos</option>
              {owners.map((owner) => (
                <option key={owner} value={owner}>
                  {owner}
                </option>
              ))}
            </select>
          </div>

          {/* 6-Column Document Table */}
          <div className="bg-white border border-[#DDE3E8] rounded-[10px] overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-[minmax(0,3fr)_150px_140px_120px_60px_140px] gap-3 px-4 py-3 text-xs font-semibold text-[#5B6773] uppercase tracking-[0.04em] border-b border-[#DDE3E8]">
                <span>Nome</span>
                <span>Protocolo</span>
                <span>Responsável</span>
                <span>Modificado</span>
                <span>Versão</span>
                <span>Status</span>
              </div>

              {loading && filteredFiles.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#5B6773]">
                  Carregando documentos do Arquivo Municipal...
                </div>
              ) : filteredFiles.length === 0 ? (
                <div className="p-10 text-center flex flex-col items-center gap-3">
                  <p className="text-sm text-[#5B6773]">
                    Nenhum documento encontrado com os filtros atuais.
                  </p>
                  {sidebarFilter !== 'trash' && (
                    <button
                      type="button"
                      onClick={() => onOpenUpload()}
                      className="h-10 px-4 bg-[#1F4E9C] text-white rounded-lg text-sm font-semibold cursor-pointer"
                    >
                      Enviar primeiro arquivo
                    </button>
                  )}
                </div>
              ) : (
                filteredFiles.map(({ file, meta }) => {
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
                      className={`grid w-full grid-cols-[minmax(0,3fr)_150px_140px_120px_60px_140px] gap-3 items-center px-4 py-3 border-0 border-b border-[#EEF1F4] text-left text-sm text-[#14202B] min-h-[56px] cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#EAF1FB]' : 'bg-white hover:bg-[#F7F9FA]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {sidebarFilter !== 'trash' && (
                          <GripVertical size={14} className="text-[#9AA5B1] shrink-0 cursor-grab" />
                        )}
                        <span
                          className="flex-none w-10 text-center text-[10px] font-bold py-1 rounded text-white"
                          style={{ backgroundColor: ext.bg }}
                        >
                          {ext.label}
                        </span>
                        <span className="flex flex-col min-w-0">
                          <span className="font-medium truncate">{file.file_name}</span>
                          <span className="text-xs text-[#5B6773]">{meta.access}</span>
                        </span>
                      </span>

                      <span className="font-mono text-[12.5px] text-[#3A4652] truncate">
                        {meta.protocol}
                      </span>

                      <span className="text-[13px] truncate">{file.uploaded_by_name || 'Servidor'}</span>

                      <span className="text-[13px] text-[#3A4652] truncate">
                        {formatShortDateTime(file.updated_at || file.created_at)}
                      </span>

                      <span className="font-mono text-[12.5px]">v{meta.version}</span>

                      <span
                        className="justify-self-start px-2.5 py-0.5 rounded-full text-xs font-semibold"
                        style={{ backgroundColor: statusTone.bg, color: statusTone.fg }}
                      >
                        {meta.status}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <p className="m-0 text-[12.5px] text-[#5B6773]">
            Pasta espelhada no Drive compartilhado <strong className="text-[#14202B]">{drivePathLabel}</strong>.
            Toda abertura, download, edição e exclusão fica registrada na auditoria.
          </p>
        </section>

        {/* Right Details Panel */}
        <aside
          aria-label="Detalhes do arquivo"
          className="flex-[1_1_320px] max-w-full lg:max-w-[380px] w-full bg-white border border-[#DDE3E8] rounded-[10px] p-5 flex flex-col gap-[18px]"
        >
          {!activeSel ? (
            <div className="py-8 text-center text-sm text-[#5B6773]">
              Selecione um arquivo da lista para visualizar detalhes, bloqueio e histórico.
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-bold px-2 py-1 rounded text-white"
                    style={{ backgroundColor: deriveShortExt(activeSel.file.file_name, activeSel.file.mime_type).bg }}
                  >
                    {deriveShortExt(activeSel.file.file_name, activeSel.file.mime_type).label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleStar(activeSel.file)}
                    className="p-1.5 rounded-lg hover:bg-[#EEF1F4] cursor-pointer"
                    title={activeSel.file.is_starred ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                  >
                    <Star
                      size={16}
                      className={activeSel.file.is_starred ? 'fill-amber-400 text-amber-500' : 'text-[#5B6773]'}
                    />
                  </button>
                </div>
                <h2 className="m-0 text-[17px] font-semibold leading-snug text-[#14202B] break-words">
                  {activeSel.file.file_name}
                </h2>
                <span className="font-mono text-[12.5px] text-[#3A4652]">
                  {activeSel.meta.protocol} · v{activeSel.meta.version}
                </span>
              </div>

              {activeSel.meta.lockedBy && (
                <div className="flex gap-2.5 bg-[#FDF1DC] text-[#6B3F00] rounded-lg p-3 text-[13px] leading-relaxed">
                  <Lock size={18} className="shrink-0 mt-0.5" />
                  <span>
                    <strong>Bloqueado para edição</strong> por {activeSel.meta.lockedBy} desde{' '}
                    {activeSel.meta.lockedAt || 'agora'}. Você pode abrir em modo leitura ou pedir a liberação.
                  </span>
                </div>
              )}

              {sidebarFilter === 'trash' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onRestoreFromTrash(activeSel.file)}
                    className="col-span-2 h-11 bg-[#1F4E9C] hover:bg-[#163A75] text-white rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw size={15} />
                    <span>Restaurar arquivo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFile(activeSel.file)}
                    className="col-span-2 h-11 border border-[#E3B4AE] bg-white hover:bg-[#FBE3E1] text-[#A21C10] rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Trash2 size={15} />
                    <span>Excluir definitivamente</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenPreview(activeSel.file)}
                      className="h-11 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm text-[#14202B] cursor-pointer"
                    >
                      Visualizar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownload(activeSel.file)}
                      className="h-11 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm text-[#14202B] cursor-pointer"
                    >
                      Baixar
                    </button>
                    {activeSel.meta.lockedBy && activeSel.meta.lockedBy !== userName ? (
                      <button
                        type="button"
                        onClick={() => onRequestRelease(activeSel.file)}
                        className="col-span-2 h-11 bg-[#1F4E9C] hover:bg-[#163A75] text-white rounded-lg text-sm font-semibold flex items-center justify-center cursor-pointer"
                      >
                        Solicitar liberação da edição
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenEdit(activeSel.file)}
                        className="col-span-2 h-11 bg-[#1F4E9C] hover:bg-[#163A75] text-white rounded-lg text-sm font-semibold flex items-center justify-center cursor-pointer"
                      >
                        {activeSel.meta.status === 'Assinado'
                          ? 'Criar nova versão a partir desta'
                          : 'Editar (bloqueia para outros)'}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#EEF1F4]">
                    <button
                      type="button"
                      onClick={() => onOpenMetaEdit(activeSel.file)}
                      className="text-xs font-medium text-[#1F4E9C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 size={13} />
                      <span>Metadados</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveFile(activeSel.file)}
                      className="text-xs font-medium text-[#3A4652] hover:text-[#1F4E9C] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MoveRight size={13} />
                      <span>Mover</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFile(activeSel.file)}
                      className="text-xs font-medium text-[#A21C10] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Lixeira</span>
                    </button>
                  </div>
                </>
              )}

              <dl className="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px]">
                <dt className="text-[#5B6773]">Responsável</dt>
                <dd className="m-0 font-medium">{activeSel.file.uploaded_by_name || 'Servidor'}</dd>
                <dt className="text-[#5B6773]">Tipo documental</dt>
                <dd className="m-0">{activeSel.meta.doctype}</dd>
                <dt className="text-[#5B6773]">Nível de acesso</dt>
                <dd className="m-0">{activeSel.meta.access}</dd>
                <dt className="text-[#5B6773]">Prazo de guarda</dt>
                <dd className="m-0">{activeSel.meta.retention}</dd>
                <dt className="text-[#5B6773]">Pasta no Drive</dt>
                <dd className="m-0 font-mono text-xs break-words">{drivePathLabel}</dd>
              </dl>

              <div className="flex flex-col gap-2.5 border-t border-[#EEF1F4] pt-4">
                <div className="flex justify-between items-baseline">
                  <h3 className="m-0 text-sm font-semibold text-[#14202B]">Atividade recente</h3>
                  <button
                    type="button"
                    onClick={onOpenAudit}
                    className="text-[13px] text-[#1F4E9C] hover:underline cursor-pointer"
                  >
                    Ver log completo
                  </button>
                </div>

                {selectedFileLogs.length === 0 ? (
                  <p className="text-xs text-[#5B6773] m-0">
                    Nenhuma ação recente registrada para este arquivo nesta sessão.
                  </p>
                ) : (
                  selectedFileLogs.slice(0, 3).map((act) => (
                    <div key={act.id} className="grid grid-cols-[8px_minmax(0,1fr)] gap-2.5 text-[13px] leading-snug">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full mt-1.5"
                        style={{
                          backgroundColor:
                            act.action === 'Bloqueou'
                              ? '#C77700'
                              : act.action === 'Criou'
                              ? '#1C7A4A'
                              : act.action === 'Editou'
                              ? '#1F4E9C'
                              : '#7A8691',
                        }}
                      />
                      <span>
                        <strong className="font-semibold">{act.who}</strong> {act.detail}
                        <br />
                        <span className="text-[#5B6773] text-xs">{act.when}</span>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
