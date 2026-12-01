import React, { useCallback, useMemo, useRef, useState } from 'react';
import { CloudUpload, RefreshCw } from 'lucide-react';
import { AdminUser, Institution } from '../../types';
import { showToast } from '../../components/ui/Toast';
import { DriveFileRecord, DriveFolderRecord, MAX_UPLOAD_MB } from '../../lib/api/driveFiles';
import { EditFileModal, DeleteFolderModal, FolderFormModal } from './components/DriveModals';
import { DriveSidebar } from './components/DriveSidebar';
import { DriveFilesList } from './components/DriveFilesList';
import { DrivePreviewModal } from './components/preview/DrivePreviewModal';
import { DriveDownloadProgress } from './components/DriveDownloadProgress';
import { DriveSubfoldersGrid } from './components/DriveSubfoldersGrid';
import { DriveFolderTree } from './components/DriveFolderTree';
import { DriveBreadcrumb } from './components/DriveBreadcrumb';
import { ContextAction, ContextMenuItem, DriveContextMenu } from './components/DriveContextMenu';
import { DriveToolbar } from './components/DriveToolbar';
import { DriveUploadPanel } from './components/DriveUploadPanel';
import { DriveAlerts } from './components/DriveAlerts';
import { DriveSelectionBar } from './components/DriveSelectionBar';
import { DriveEmptyState } from './components/DriveEmptyState';
import { DeleteItemsModal } from './components/DeleteItemsModal';
import { MoveItemsModal } from './components/MoveItemsModal';
import { DriveItemHandlers } from './components/driveItemTypes';
import { useDriveData } from './hooks/useDriveData';
import { useDriveNavigation } from './hooks/useDriveNavigation';
import { useDriveSelection } from './hooks/useDriveSelection';
import { useDriveActions } from './hooks/useDriveActions';
import { useDriveUpload } from './hooks/useDriveUpload';
import { useDriveDragDrop } from './hooks/useDriveDragDrop';
import { useDrivePreview } from './hooks/useDrivePreview';
import { useCoarsePointer } from './hooks/useCoarsePointer';
import { countActiveFilters, DEFAULT_FILTERS, FileFilters, RECENT_WINDOW_MS } from './lib/driveFilters';
import { getLocationView } from './lib/driveView';
import { countFilesByFolder, formatShortPath, getFolderPath } from './lib/driveTree';
import { fileKey, folderKey, ItemKey, parseItemKey } from './lib/selection';
import { isExternalFileDrag } from './lib/dragData';

interface DriveFilesModuleProps {
  currentUser?: AdminUser | null;
  currentInstitution?: Institution | null;
}

interface ContextMenuState {
  x: number;
  y: number;
  keys: ItemKey[];
}

export const DriveFilesModule: React.FC<DriveFilesModuleProps> = ({ currentUser, currentInstitution }) => {
  const institutionId = currentInstitution?.id || currentUser?.institution_id || 'inst_1';
  const institutionName = currentInstitution?.name || 'Prefeitura Municipal';
  const userName = currentUser?.name || 'Servidor Público';

  const { files, setFiles, folders, setFolders, status, loading, reload } = useDriveData(institutionId);
  const nav = useDriveNavigation(folders, !loading);
  const actions = useDriveActions({ files, folders, setFiles, setFolders, institutionId, institutionName, userName, reload });
  const upload = useDriveUpload({ institutionId, institutionName, userName, isConfigured: status.isConfigured, setFiles });
  const preview = useDrivePreview();
  const isCoarse = useCoarsePointer();
  const { folderIndex, filesById } = actions;

  const [filters, setFilters] = useState<FileFilters>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [isExternalDragging, setIsExternalDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Modais
  const [folderModal, setFolderModal] = useState<{ editing: DriveFolderRecord | null; parentId: string | null } | null>(null);
  const [moveKeys, setMoveKeys] = useState<ItemKey[]>([]);
  const [editingFile, setEditingFile] = useState<DriveFileRecord | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<DriveFolderRecord | null>(null);
  const [deleteFilesTarget, setDeleteFilesTarget] = useState<DriveFileRecord[]>([]);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const view = useMemo(() => getLocationView(nav.location, folders, files, filters), [nav.location, folders, files, filters]);
  const orderedKeys = useMemo(() => [...view.folders.map((f) => folderKey(f.id)), ...view.files.map((f) => fileKey(f.id))], [view]);
  const locationToken = `${nav.location.kind}:${nav.currentFolderId || ''}:${view.isSearch ? 'search' : ''}`;
  const selection = useDriveSelection(orderedKeys, locationToken);
  const uploadTo = useCallback(
    (list: FileList | File[], folderId: string | null) => {
      setIsExternalDragging(false);
      void upload.enqueue(list, folderId, folderId ? folderIndex.get(folderId)?.name || 'pasta' : 'Meu Drive');
    },
    [folderIndex, upload]
  );
  const dnd = useDriveDragDrop({
    folderIndex,
    filesById,
    onMove: actions.moveItems,
    onUploadFiles: uploadTo,
    canUpload: status.isConfigured
  });

  const currentPath = useMemo(() => getFolderPath(nav.currentFolderId, folderIndex), [nav.currentFolderId, folderIndex]);
  const destinationLabel = currentPath.length > 0 ? currentPath[currentPath.length - 1].name : 'Meu Drive';
  const fileCounts = useMemo(() => countFilesByFolder(files), [files]);

  const stats = useMemo(() => {
    const since = Date.now() - RECENT_WINDOW_MS;
    const uploaders = new Set<string>();
    const tags = new Set<string>();
    let starred = 0;
    let recent = 0;
    for (const f of files) {
      if (f.is_starred) starred += 1;
      if (new Date(f.created_at).getTime() >= since) recent += 1;
      if (f.uploaded_by_name) uploaders.add(f.uploaded_by_name);
      (Array.isArray(f.tags) ? f.tags : []).forEach((t) => t && tags.add(t));
    }
    const sortPt = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
    return { starred, recent, uploaders: [...uploaders].sort(sortPt), allTags: [...tags].sort(sortPt) };
  }, [files]);

  const splitKeys = useCallback(
    (keys: ItemKey[]) => {
      const selFiles: DriveFileRecord[] = [];
      const selFolders: DriveFolderRecord[] = [];
      for (const key of keys) {
        const { kind, id } = parseItemKey(key);
        if (kind === 'file') {
          const f = filesById.get(id);
          if (f) selFiles.push(f);
        } else {
          const f = folderIndex.get(id);
          if (f) selFolders.push(f);
        }
      }
      return { files: selFiles, folders: selFolders };
    },
    [filesById, folderIndex]
  );

  // Versão atual do arquivo pré-visualizado (reflete renomear/favoritar/mover)
  const previewFile = preview.itemId ? filesById.get(preview.itemId) || null : null;

  const selectedSplit = useMemo(() => splitKeys(selection.selectedKeys), [selection.selectedKeys, splitKeys]);

  const openItem = useCallback(
    (key: ItemKey) => {
      const { kind, id } = parseItemKey(key);
      if (kind === 'folder') {
        if (filters.searchTerm) setFilters((prev) => ({ ...prev, searchTerm: '' }));
        nav.openFolder(id);
      } else {
        const file = filesById.get(id);
        if (file) preview.open(file, view.files);
      }
    },
    [filesById, filters.searchTerm, nav, preview, view.files]
  );

  const runAction = useCallback(
    (action: ContextAction, keys: ItemKey[]) => {
      const split = splitKeys(keys);
      const single = keys.length === 1 ? keys[0] : null;
      if (action === 'open' && single) openItem(single);
      if (action === 'move') setMoveKeys(keys);
      if (action === 'star') {
        const nextStar = !split.files.every((f) => f.is_starred);
        void actions.setStarred(split.files, nextStar);
      }
      if (action === 'download' && split.files.length === 1) void actions.download(split.files[0]);
      if (action === 'rename') {
        if (split.files.length === 1) setEditingFile(split.files[0]);
        else if (split.folders.length === 1) setFolderModal({ editing: split.folders[0], parentId: split.folders[0].parent_id || null });
      }
      if (action === 'delete') {
        if (split.files.length > 0) setDeleteFilesTarget(split.files);
        else if (split.folders.length === 1) {
          const blocker = actions.getFolderDeleteBlocker(split.folders[0]);
          if (blocker) showToast(blocker, 'error');
          else setDeletingFolder(split.folders[0]);
        }
      }
    },
    [actions, openItem, splitKeys]
  );

  const contextItems = (keys: ItemKey[]): ContextMenuItem[] => {
    const split = splitKeys(keys);
    const single = keys.length === 1;
    const onlyFiles = split.folders.length === 0;
    const allStarred = split.files.length > 0 && split.files.every((f) => f.is_starred);
    const items: ContextMenuItem[] = [];
    if (single) items.push({ action: 'open', label: onlyFiles ? 'Abrir / Pré-visualizar' : 'Abrir pasta' });
    if (single) items.push({ action: 'rename', label: 'Renomear' });
    items.push({ action: 'move', label: 'Mover para…' });
    if (split.files.length > 0) items.push({ action: 'star', label: allStarred ? 'Remover dos favoritos' : 'Favoritar' });
    if (single && onlyFiles) items.push({ action: 'download', label: 'Baixar' });
    items.push({ action: 'delete', label: 'Excluir', disabled: !single && split.files.length === 0 });
    return items;
  };

  const handlers: DriveItemHandlers = {
    isSelected: (key) => selection.selected.has(key),
    onClick: (key, e) => {
      if (isCoarse && !e.shiftKey && !e.ctrlKey && !e.metaKey) openItem(key);
      else selection.handleItemClick(key, e);
    },
    onOpen: openItem,
    onToggleSelect: selection.toggle,
    onContextMenu: (key, e) => {
      e.preventDefault();
      e.stopPropagation();
      const keys = selection.selected.has(key) ? selection.selectedKeys : [key];
      if (!selection.selected.has(key)) selection.ensureSelected(key);
      setContextMenu({ x: e.clientX, y: e.clientY, keys });
    },
    onDragStart: (key, e) => dnd.startDrag(selection.selected.has(key) ? selection.selectedKeys : [key], e),
    onDragEnd: dnd.endDrag,
    dropTargetProps: dnd.targetProps,
    dropState: dnd.dropState
  };

  const onExplorerKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
    if (e.key === 'Escape') selection.clear();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      selection.selectAll();
    } else if (e.key === 'Delete' && selection.selectedKeys.length > 0) runAction('delete', selection.selectedKeys);
    else if (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowLeft')) {
      e.preventDefault();
      nav.goBack();
    }
  };

  const enqueueHere = (list: FileList | File[]) => uploadTo(list, nav.currentFolderId);
  const hasFilters = countActiveFilters({ ...filters, searchTerm: '' }) > 0;

  return (
    <div
      className="max-w-7xl mx-auto pb-16 space-y-5 relative"
      onDragOver={(e) => {
        if (isExternalFileDrag(e) && status.isConfigured) {
          e.preventDefault();
          if (!isExternalDragging) setIsExternalDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsExternalDragging(false);
          dnd.clearOver();
        }
      }}
      onDrop={(e) => {
        // Soltou fora de uma pasta: envia para o local aberto
        if (isExternalFileDrag(e) && e.dataTransfer.files?.length && status.isConfigured) {
          e.preventDefault();
          enqueueHere(e.dataTransfer.files);
        }
        setIsExternalDragging(false);
      }}
    >
      {isExternalDragging && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-5 py-3 rounded-2xl bg-blue-600 text-white shadow-2xl flex items-center gap-3"
        >
          <CloudUpload size={22} className="shrink-0" />
          <div className="text-xs">
            <p className="font-black">Solte sobre uma pasta para enviar para ela</p>
            <p className="font-semibold opacity-90">
              Ou em qualquer lugar para enviar para <strong>{destinationLabel}</strong> • até {MAX_UPLOAD_MB} MB por arquivo
            </p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) enqueueHere(e.target.files);
          e.target.value = '';
        }}
      />

      <DriveAlerts status={status} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <DriveSidebar
          institutionName={institutionName}
          isConfigured={status.isConfigured}
          isProcessingQueue={upload.isProcessing}
          location={nav.location}
          isSearch={view.isSearch}
          counts={stats}
          quota={status.quota}
          driveAccount={status.driveAccount}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onNewFolder={() => setFolderModal({ editing: null, parentId: nav.currentFolderId })}
          onNavigate={(loc) => {
            setFilters((prev) => ({ ...prev, searchTerm: '' }));
            nav.navigate(loc);
          }}
          dropTargetProps={dnd.targetProps}
          dropState={dnd.dropState}
          folderTree={
            <DriveFolderTree
              institutionId={institutionId}
              folders={folders}
              activeFolderId={view.isSearch ? null : nav.currentFolderId}
              activePathIds={currentPath.map((f) => f.id)}
              fileCounts={fileCounts}
              onOpenFolder={(id) => openItem(folderKey(id))}
              onContextMenu={handlers.onContextMenu}
              onDragStart={(key, e) => dnd.startDrag([key], e)}
              onDragEnd={dnd.endDrag}
              dropTargetProps={dnd.targetProps}
              dropState={dnd.dropState}
            />
          }
        />

        <section
          className={`lg:col-span-9 space-y-4 min-w-0 focus:outline-none rounded-3xl transition-shadow ${
            isExternalDragging ? 'outline-2 outline-dashed outline-blue-400/70 outline-offset-4' : ''
          }`}
          onKeyDown={onExplorerKeyDown}
          aria-label="Explorador de arquivos"
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-sm p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <DriveBreadcrumb
                location={nav.location}
                path={currentPath}
                isSearch={view.isSearch}
                canGoBack={nav.canGoBack}
                onBack={nav.goBack}
                onOpenFolder={(id) => {
                  setFilters((prev) => ({ ...prev, searchTerm: '' }));
                  nav.openFolder(id);
                }}
                dropTargetProps={dnd.targetProps}
                dropState={dnd.dropState}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowUploadPanel((v) => !v)}
                  aria-expanded={showUploadPanel}
                  className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showUploadPanel
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                      : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200'
                  }`}
                >
                  <CloudUpload size={14} />
                  <span className="hidden sm:inline">Upload com Descrição</span>
                </button>
                <button
                  type="button"
                  onClick={() => void reload()}
                  disabled={loading}
                  title="Atualizar listagem"
                  aria-label="Atualizar listagem"
                  className="p-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 cursor-pointer"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>

            <DriveUploadPanel
              showDescription={showUploadPanel}
              description={upload.description}
              onDescriptionChange={upload.setDescription}
              destinationLabel={destinationLabel}
              queue={upload.queue}
              isProcessing={upload.isProcessing}
              isConfigured={status.isConfigured}
              onSelectFiles={() => fileInputRef.current?.click()}
              onClearQueue={upload.clearQueue}
            />

            <DriveToolbar
              filters={filters}
              onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              uploaders={stats.uploaders}
              allTags={stats.allTags}
            />
          </div>

          <DriveSelectionBar
            fileCount={selectedSplit.files.length}
            folderCount={selectedSplit.folders.length}
            onMove={() => setMoveKeys(selection.selectedKeys)}
            onStar={() => runAction('star', selection.selectedKeys)}
            onDelete={() => runAction('delete', selection.selectedKeys)}
            onClear={selection.clear}
          />

          {loading ? (
            <div className="p-6 space-y-3 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-14 rounded-2xl bg-neutral-100 dark:bg-neutral-800/70 animate-pulse" />
              ))}
            </div>
          ) : view.folders.length === 0 && view.files.length === 0 ? (
            <DriveEmptyState
              location={nav.location}
              isSearch={view.isSearch}
              hasActiveFilters={hasFilters}
              isConfigured={status.isConfigured}
              isDropActive={isExternalDragging}
              onClearFilters={() => setFilters((prev) => ({ ...DEFAULT_FILTERS, sortBy: prev.sortBy }))}
              onUpload={() => fileInputRef.current?.click()}
            />
          ) : (
            <>
              <DriveSubfoldersGrid
                folders={view.folders}
                allFolders={folders}
                folderIndex={folderIndex}
                fileCounts={fileCounts}
                showPaths={view.showPaths}
                handlers={handlers}
              />
              <DriveFilesList
                viewMode={viewMode}
                files={view.files}
                folderIndex={folderIndex}
                showPaths={view.showPaths}
                downloadingId={actions.downloadingId}
                handlers={handlers}
                allSelected={view.files.length > 0 && view.files.every((f) => selection.selected.has(fileKey(f.id)))}
                onToggleSelectAll={selection.selectAll}
                onToggleStar={(item) => void actions.setStarred([item], !item.is_starred)}
                onDownload={(item) => void actions.download(item)}
                onSelectTagFilter={(tag) => setFilters((prev) => ({ ...prev, tagFilter: tag }))}
              />
            </>
          )}
        </section>
      </div>

      {contextMenu && (
        <DriveContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={contextMenu.keys.length === 1 ? 'Ações' : `${contextMenu.keys.length} itens selecionados`}
          items={contextItems(contextMenu.keys)}
          onAction={(action) => runAction(action, contextMenu.keys)}
          onClose={closeContextMenu}
        />
      )}

      <FolderFormModal
        open={folderModal !== null}
        editingFolder={folderModal?.editing || null}
        parentFolderName={folderModal && !folderModal.editing && folderModal.parentId ? folderIndex.get(folderModal.parentId)?.name || null : null}
        saving={actions.busy}
        onClose={() => setFolderModal(null)}
        onSubmit={async (payload) => {
          if (!folderModal) return;
          if (await actions.saveFolder(payload, folderModal.editing, folderModal.parentId)) setFolderModal(null);
        }}
      />

      <MoveItemsModal
        keys={moveKeys}
        title={moveKeys.length === 1 ? 'Mover item' : `Mover ${moveKeys.length} itens`}
        folders={folders}
        filesById={filesById}
        initialFolderId={nav.currentFolderId}
        saving={actions.busy}
        onClose={() => setMoveKeys([])}
        onMove={async (target) => {
          if (await actions.moveItems(moveKeys, target)) {
            setMoveKeys([]);
            selection.clear();
          }
        }}
      />

      <EditFileModal
        file={editingFile}
        saving={actions.busy}
        onClose={() => setEditingFile(null)}
        onSave={async (payload) => {
          if (editingFile && (await actions.saveFileDetails(editingFile, payload))) setEditingFile(null);
        }}
      />

      <DeleteFolderModal
        folder={deletingFolder}
        deleting={actions.busy}
        onClose={() => setDeletingFolder(null)}
        onConfirm={async () => {
          if (deletingFolder && (await actions.deleteFolder(deletingFolder))) setDeletingFolder(null);
        }}
      />

      <DeleteItemsModal
        files={deleteFilesTarget}
        deleting={actions.busy}
        onClose={() => setDeleteFilesTarget([])}
        onConfirm={async () => {
          const targets = deleteFilesTarget;
          if (await actions.deleteFiles(targets)) {
            setDeleteFilesTarget([]);
            selection.clear();
            if (preview.itemId && targets.some((t) => t.id === preview.itemId)) preview.close();
          }
        }}
      />

      {previewFile && (
        <DrivePreviewModal
          file={previewFile}
          folderPath={formatShortPath(previewFile.folder_id, folderIndex)}
          position={preview.position}
          count={preview.count}
          hasPrev={preview.hasPrev}
          hasNext={preview.hasNext}
          blob={preview.blob}
          url={preview.url}
          loading={preview.loading}
          progress={preview.progress}
          error={preview.error}
          keyboardSuspended={Boolean(folderModal || moveKeys.length || editingFile || deleteFilesTarget.length || deletingFolder)}
          onPrev={preview.prev}
          onNext={preview.next}
          onClose={preview.close}
          onRetry={preview.retry}
          onDownload={() => void actions.download(previewFile)}
          onRename={() => setEditingFile(previewFile)}
          onMove={() => setMoveKeys([fileKey(previewFile.id)])}
          onToggleStar={() => void actions.setStarred([previewFile], !previewFile.is_starred)}
          onDelete={() => setDeleteFilesTarget([previewFile])}
        />
      )}

      <DriveDownloadProgress progress={actions.downloadProgress} />
    </div>
  );
};
