import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminUser, Institution } from '../../types';
import { showToast } from '../../components/ui/Toast';
import {
  createDriveFolder,
  createGoogleDriveFile,
  DriveFileRecord,
  DriveFolderRecord,
  postDriveAuditLog,
  replaceDriveFileContent,
  updateDriveFile,
  uploadDriveFile,
} from '../../lib/api/driveFiles';
import { DeleteFolderModal, EditFileModal, FolderFormModal } from './components/DriveModals';
import { DrivePreviewModal } from './components/preview/DrivePreviewModal';
import { DriveDownloadProgress } from './components/DriveDownloadProgress';
import { DeleteItemsModal } from './components/DeleteItemsModal';
import { MoveItemsModal } from './components/MoveItemsModal';
import { ArquivoSidebar } from './components/ArquivoSidebar';
import { ArquivoExplorerView } from './components/ArquivoExplorerView';
import { ArquivoEditView } from './components/ArquivoEditView';
import { ArquivoUploadView, BatchUploadProgress } from './components/ArquivoUploadView';
import { QueuedUploadFile } from './lib/dropEntries';
import { ArquivoAuditView } from './components/ArquivoAuditView';
import { ArquivoLoadingScreen } from './components/ArquivoLoadingScreen';
import { NewGoogleDocModal } from './components/NewGoogleDocModal';
import { useDriveData } from './hooks/useDriveData';
import { useDriveActions } from './hooks/useDriveActions';
import { useDrivePreview } from './hooks/useDrivePreview';
import { RECENT_WINDOW_MS } from './lib/driveFilters';
import { fileKey, ItemKey } from './lib/selection';
import {
  appendAuditLog,
  ArquivoScreen,
  AuditActionType,
  AuditLogEntry,
  buildFolderBreadcrumb,
  buildTagsFromMeta,
  FileExtendedMeta,
  formatShortDateTime,
  generateProtocolNumber,
  getAuditLogs,
  getFileExtendedMeta,
  getSoftDeletedIds,
  mapServerAuditLog,
  markSoftDeleted,
  restoreSoftDeleted,
  saveFileExtendedMeta,
  SidebarFilter,
} from './lib/arquivoMunicipalMeta';

interface DriveFilesModuleProps {
  currentUser?: AdminUser | null;
  currentInstitution?: Institution | null;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onExit?: () => void;
}

export const DriveFilesModule: React.FC<DriveFilesModuleProps> = ({
  currentUser,
  currentInstitution,
  darkMode = false,
  onToggleDarkMode,
  onExit,
}) => {
  const institutionId = currentInstitution?.id || currentUser?.institution_id || 'inst_1';
  const institutionName = currentInstitution?.name || 'Prefeitura Municipal';
  const userName = currentUser?.name || currentUser?.email || 'Servidor Público';
  const userRoleLabel = currentUser?.role || 'Servidor Municipal';
  const canDeleteFiles = useMemo(() => {
    const role = (currentUser?.role || '').trim().toLowerCase();
    return role === 'admin' || role === 'super admin' || role === 'super_admin' || role === 'superadmin';
  }, [currentUser?.role]);

  const canManageFolders = useMemo(() => {
    const role = (currentUser?.role || '').toLowerCase();
    const perms = currentUser?.permissions || [];
    return (
      role.includes('admin') ||
      perms.includes('drive_files:admin') ||
      perms.includes('settings')
    );
  }, [currentUser?.role, currentUser?.permissions]);

  const {
    files,
    setFiles,
    folders,
    setFolders,
    serverAuditLogs,
    status,
    loading,
    loadingMore,
    hasMore,
    reload,
    loadMore,
  } = useDriveData(institutionId);
  const actions = useDriveActions({
    files,
    folders,
    setFiles,
    setFolders,
    institutionId,
    institutionName,
    userName,
    reload,
  });
  const preview = useDrivePreview();

  const [screen, setScreen] = useState<ArquivoScreen>('explorer');
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>('home');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState('');

  const [metaVersion, setMetaVersion] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => getAuditLogs(institutionId));
  const [trashMap, setTrashMap] = useState<Record<string, string>>(() =>
    getSoftDeletedIds(institutionId)
  );

  // Modals & async states
  const [showBootSplash, setShowBootSplash] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newDocModalOpen, setNewDocModalOpen] = useState(false);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [editingFolder, setEditingFolder] = useState<DriveFolderRecord | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<DriveFolderRecord | null>(null);
  const [metaModalFile, setMetaModalFile] = useState<DriveFileRecord | null>(null);
  const [moveKeys, setMoveKeys] = useState<ItemKey[] | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    files: DriveFileRecord[];
    mode: 'trash' | 'permanent';
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchUploadProgress | null>(null);
  const [pendingUploadFiles, setPendingUploadFiles] = useState<QueuedUploadFile[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!loading) setHasLoadedOnce(true);
  }, [loading]);

  // Sincroniza trilha oficial de auditoria da nuvem quando disponível
  useEffect(() => {
    if (serverAuditLogs.length > 0) {
      setAuditLogs(serverAuditLogs.map(mapServerAuditLog));
    }
  }, [serverAuditLogs]);

  const recordLog = useCallback(
    (
      action: AuditActionType,
      file: Pick<DriveFileRecord, 'id' | 'file_name'>,
      protocol: string,
      detail: string
    ) => {
      const updated = appendAuditLog(institutionId, {
        who: userName,
        dept: userRoleLabel,
        action,
        fileId: file.id,
        file: file.file_name,
        protocol,
        detail,
        origin: 'Web · Gestão 360',
      });
      setAuditLogs((prev) => {
        const newest = updated[0];
        if (!newest) return prev;
        return [newest, ...prev.filter((item) => item.id !== newest.id)].slice(0, 500);
      });
      void postDriveAuditLog({
        institutionId,
        fileId: file.id,
        who: userName,
        dept: userRoleLabel,
        auditAction: action,
        file: file.file_name,
        protocol,
        detail,
        origin: 'Web · Gestão 360',
      });
    },
    [institutionId, userName, userRoleLabel]
  );

  const isFileInTrash = useCallback(
    (file: DriveFileRecord) => Boolean(file.deleted_at) || Boolean(trashMap[file.id]),
    [trashMap]
  );

  const fileCountsByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files) {
      if (isFileInTrash(f) || !f.folder_id) continue;
      counts.set(f.folder_id, (counts.get(f.folder_id) || 0) + 1);
    }
    return counts;
  }, [files, isFileInTrash]);

  const currentFolder = useMemo(
    () => (currentFolderId ? actions.folderIndex.get(currentFolderId) || null : null),
    [actions.folderIndex, currentFolderId]
  );

  const breadcrumb = useMemo(
    () => buildFolderBreadcrumb(currentFolderId, folders),
    [currentFolderId, folders]
  );

  const subfolders = useMemo(
    () =>
      folders
        .filter((f) => (f.parent_id || null) === currentFolderId)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [folders, currentFolderId]
  );

  const enrichedAllFiles = useMemo(() => {
    void metaVersion;
    return files.map((file) => {
      const fName = file.folder_id ? actions.folderIndex.get(file.folder_id)?.name : undefined;
      return {
        file,
        meta: getFileExtendedMeta(institutionId, file, fName),
      };
    });
  }, [files, actions.folderIndex, institutionId, metaVersion]);

  const editingCount = useMemo(
    () => enrichedAllFiles.filter(({ meta, file }) => !isFileInTrash(file) && meta.lockedBy === userName).length,
    [enrichedAllFiles, isFileInTrash, userName]
  );

  const trashCount = useMemo(
    () => enrichedAllFiles.filter(({ file }) => isFileInTrash(file)).length,
    [enrichedAllFiles, isFileInTrash]
  );

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();

    return enrichedAllFiles.filter(({ file, meta }) => {
      const inTrash = isFileInTrash(file);
      if (sidebarFilter === 'trash') {
        if (!inTrash) return false;
      } else if (inTrash) {
        return false;
      }

      if (currentFolderId !== null) {
        if ((file.folder_id || null) !== currentFolderId) return false;
      } else if (sidebarFilter === 'recent') {
        const ts = new Date(file.updated_at || file.created_at).getTime();
        if (now - ts > RECENT_WINDOW_MS) return false;
      } else if (sidebarFilter === 'starred') {
        if (!file.is_starred) return false;
      } else if (sidebarFilter === 'shared') {
        const isOwnFile = file.uploaded_by_id
          ? file.uploaded_by_id === currentUser?.id
          : (file.uploaded_by_name || '').trim().toLowerCase() === userName.trim().toLowerCase();
        if (isOwnFile) return false;
      } else if (sidebarFilter === 'editing') {
        if (meta.lockedBy !== userName) return false;
      }

      if (q) {
        const hay = `${file.file_name} ${meta.protocol} ${file.uploaded_by_name} ${meta.doctype} ${meta.keywords} ${file.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [enrichedAllFiles, isFileInTrash, sidebarFilter, currentFolderId, currentUser?.id, userName, searchQuery]);

  const selectedEntry = useMemo(() => {
    if (visibleFiles.length === 0) return null;
    if (selectedFileId) {
      const found = visibleFiles.find((item) => item.file.id === selectedFileId);
      if (found) return found;
    }
    return visibleFiles[0];
  }, [visibleFiles, selectedFileId]);

  const selectedFileLogs = useMemo(() => {
    if (!selectedEntry) return [];
    return auditLogs.filter(
      (log) => log.fileId === selectedEntry.file.id || log.protocol === selectedEntry.meta.protocol
    );
  }, [auditLogs, selectedEntry]);

  const editingEntry = useMemo(() => {
    if (!editingFileId) return null;
    return enrichedAllFiles.find((item) => item.file.id === editingFileId) || null;
  }, [enrichedAllFiles, editingFileId]);

  const handleSelectSidebarFilter = (filter: SidebarFilter) => {
    setSidebarFilter(filter);
    setCurrentFolderId(null);
    setScreen('explorer');
  };

  const handleSelectFolder = (folderId: string | null) => {
    setSidebarFilter('home');
    setCurrentFolderId(folderId);
    setScreen('explorer');
  };

  const handleOpenPreview = (file: DriveFileRecord) => {
    const meta = getFileExtendedMeta(institutionId, file, currentFolder?.name);
    recordLog('Visualizou', file, meta.protocol, `Abriu pré-visualização da v${meta.version}`);
    void preview.open(file, visibleFiles.map((v) => v.file));
  };

  const handleDownload = async (file: DriveFileRecord) => {
    const meta = getFileExtendedMeta(institutionId, file, currentFolder?.name);
    recordLog('Baixou', file, meta.protocol, `Download da v${meta.version}`);
    await actions.download(file);
  };

  const handleOpenEdit = (file: DriveFileRecord) => {
    const meta = getFileExtendedMeta(institutionId, file, currentFolder?.name);
    const nowLabel = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const updatedMeta: FileExtendedMeta = {
      ...meta,
      status: 'Em edição',
      lockedBy: userName,
      lockedAt: `hoje, ${nowLabel}`,
    };
    saveFileExtendedMeta(institutionId, file.id, updatedMeta);
    setFiles((prev) =>
      prev.map((f) =>
        f.id === file.id
          ? {
              ...f,
              locked_by_name: userName,
              locked_at: new Date().toISOString(),
              meta_json: updatedMeta as unknown as Record<string, unknown>,
            }
          : f
      )
    );
    setMetaVersion((v) => v + 1);
    recordLog('Bloqueou', file, meta.protocol, `Início de edição (check-out da v${meta.version})`);
    void updateDriveFile({
      id: file.id,
      institutionName,
      lockedByName: userName,
      metaJson: updatedMeta as unknown as Record<string, unknown>,
    }).catch((err: unknown) => {
      console.warn('[ArquivoMunicipal] Falha ao sincronizar estado na nuvem:', err);
    });
    setEditingFileId(file.id);
    setScreen('edit');
  };

  const handleRequestRelease = async (file: DriveFileRecord) => {
    const meta = getFileExtendedMeta(institutionId, file, currentFolder?.name);
    if (canDeleteFiles) {
      const unlockedMeta: FileExtendedMeta = {
        ...meta,
        status: 'Publicado',
        lockedBy: null,
        lockedAt: null,
      };
      saveFileExtendedMeta(institutionId, file.id, unlockedMeta);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === file.id
            ? {
                ...f,
                locked_by_name: null,
                locked_at: null,
                meta_json: unlockedMeta as unknown as Record<string, unknown>,
              }
            : f
        )
      );
      setMetaVersion((v) => v + 1);
      try {
        await updateDriveFile({
          id: file.id,
          institutionName,
          lockedByName: null,
          metaJson: unlockedMeta as unknown as Record<string, unknown>,
        });
      } catch (err: unknown) {
        console.warn('[ArquivoMunicipal] Falha ao liberar bloqueio na nuvem:', err);
      }
      recordLog(
        'Editou',
        file,
        meta.protocol,
        `Bloqueio de ${meta.lockedBy || 'outro usuário'} liberado pelo administrador`
      );
      showToast(`Bloqueio de "${file.file_name}" liberado pelo administrador.`, 'success');
      return;
    }

    recordLog(
      'Compartilhou',
      file,
      meta.protocol,
      `Solicitou liberação da edição para ${meta.lockedBy || 'o editor atual'}`
    );
    showToast(
      `Solicitação de liberação registrada na auditoria para ${meta.lockedBy || 'o editor atual'}.`,
      'info'
    );
  };

  const handleSaveVersion = async (params: {
    mode: 'new_version' | 'new_file';
    reason: string;
    draftNote: string;
    notifyOwner: boolean;
    replacementFile?: File | null;
  }) => {
    if (!editingEntry) return;
    const { file, meta } = editingEntry;
    setSavingEdit(true);
    try {
      if (params.mode === 'new_file') {
        const newProto = generateProtocolNumber(`${file.file_name}-${Date.now()}`, currentFolder?.name);
        if (params.replacementFile) {
          const newMeta: FileExtendedMeta = {
            ...meta,
            protocol: newProto,
            version: 1,
            status: 'Publicado',
            lockedBy: null,
            lockedAt: null,
            draftNote: params.draftNote,
            versions: [
              {
                version: 1,
                author: userName,
                createdAt: formatShortDateTime(new Date().toISOString()),
                reason: params.reason,
              },
            ],
          };
          const uploaded = await uploadDriveFile({
            file: params.replacementFile,
            institutionId,
            institutionName,
            folderId: file.folder_id || currentFolderId,
            description: params.draftNote || params.reason,
            tags: buildTagsFromMeta(newMeta),
            uploadedByName: userName,
          });
          setFiles((prev) => [uploaded, ...prev]);
          saveFileExtendedMeta(institutionId, uploaded.id, newMeta);
          recordLog('Criou', uploaded, newProto, `Derivado de ${meta.protocol}: ${params.reason}`);
        }
        // Unlock original (local + nuvem)
        const unlockedOriginal: FileExtendedMeta = {
          ...meta,
          status: meta.versions.length > 0 ? 'Publicado' : meta.status,
          lockedBy: null,
          lockedAt: null,
        };
        saveFileExtendedMeta(institutionId, file.id, unlockedOriginal);
        void updateDriveFile({
          id: file.id,
          institutionName,
          lockedByName: null,
          metaJson: unlockedOriginal as unknown as Record<string, unknown>,
        }).catch((err: unknown) => {
      console.warn('[ArquivoMunicipal] Falha ao sincronizar estado na nuvem:', err);
    });
        setFiles((prev) =>
          prev.map((f) =>
            f.id === file.id
              ? {
                  ...f,
                  locked_by_name: null,
                  locked_at: null,
                  meta_json: unlockedOriginal as unknown as Record<string, unknown>,
                }
              : f
          )
        );
        setMetaVersion((v) => v + 1);
        showToast('Novo arquivo derivado salvo e original liberado.', 'success');
        setScreen('explorer');
        return;
      }

      // Se o servidor anexou um arquivo revisado no modo "Nova versão", atualiza o binário real no Google Drive
      let contentUpdatedRecord: DriveFileRecord | null = null;
      if (params.replacementFile) {
        contentUpdatedRecord = await replaceDriveFileContent({
          id: file.id,
          file: params.replacementFile,
        });
      }

      const nextVer = meta.version + 1;
      const updatedMeta: FileExtendedMeta = {
        ...meta,
        version: nextVer,
        status: 'Publicado',
        lockedBy: null,
        lockedAt: null,
        draftNote: params.draftNote,
        versions: [
          {
            version: nextVer,
            author: userName,
            createdAt: `Hoje, ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
            reason: params.reason,
          },
          ...meta.versions,
        ],
      };

      const nextTags = buildTagsFromMeta(updatedMeta);
      const updatedRecord = await updateDriveFile({
        id: file.id,
        institutionName,
        description: params.draftNote || params.reason,
        tags: nextTags,
        lockedByName: null,
        metaJson: updatedMeta as unknown as Record<string, unknown>,
      });
      setFiles((prev) =>
        prev.map((f) =>
          f.id === updatedRecord.id
            ? {
                ...f,
                ...(contentUpdatedRecord || {}),
                ...updatedRecord,
                locked_by_name: null,
                locked_at: null,
                meta_json: updatedMeta as unknown as Record<string, unknown>,
              }
            : f
        )
      );
      saveFileExtendedMeta(institutionId, file.id, updatedMeta);
      setMetaVersion((v) => v + 1);
      recordLog(
        'Editou',
        file,
        meta.protocol,
        `Salvou v${nextVer}${params.replacementFile ? ' (arquivo substituído no Drive)' : ''}: ${params.reason}`
      );
      showToast(`Versão v${nextVer} salva e arquivo liberado!`, 'success');
      setScreen('explorer');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Falha ao salvar alterações.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDiscardLock = () => {
    if (!editingEntry) return;
    const { file, meta } = editingEntry;
    const unlockedMeta: FileExtendedMeta = {
      ...meta,
      status: 'Publicado',
      lockedBy: null,
      lockedAt: null,
    };
    saveFileExtendedMeta(institutionId, file.id, unlockedMeta);
    setFiles((prev) =>
      prev.map((f) =>
        f.id === file.id
          ? {
              ...f,
              locked_by_name: null,
              locked_at: null,
              meta_json: unlockedMeta as unknown as Record<string, unknown>,
            }
          : f
      )
    );
    void updateDriveFile({
      id: file.id,
      institutionName,
      lockedByName: null,
      metaJson: unlockedMeta as unknown as Record<string, unknown>,
    }).catch((err: unknown) => {
      console.warn('[ArquivoMunicipal] Falha ao sincronizar estado na nuvem:', err);
    });
    setMetaVersion((v) => v + 1);
    recordLog('Editou', file, meta.protocol, 'Descartou rascunho e liberou bloqueio');
    showToast('Rascunho descartado e arquivo liberado.', 'info');
    setScreen('explorer');
  };

  const handleRestoreVersion = (versionNumber: number) => {
    if (!editingEntry) return;
    const { file, meta } = editingEntry;
    const nextVer = meta.version + 1;
    const updatedMeta: FileExtendedMeta = {
      ...meta,
      version: nextVer,
      versions: [
        {
          version: nextVer,
          author: userName,
          createdAt: `Hoje, ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
          reason: `Restauração da versão v${versionNumber}`,
        },
        ...meta.versions,
      ],
    };
    saveFileExtendedMeta(institutionId, file.id, updatedMeta);
    setMetaVersion((v) => v + 1);
    recordLog('Editou', file, meta.protocol, `Restaurou v${versionNumber} como v${nextVer}`);
    showToast(`Versão v${versionNumber} restaurada como v${nextVer}.`, 'success');
  };

  const handleOpenUpload = useCallback(
    (initialFiles?: QueuedUploadFile[], targetFolderId?: string | null) => {
      if (targetFolderId !== undefined) {
        setSidebarFilter('home');
        setCurrentFolderId(targetFolderId);
      }
      setPendingUploadFiles(initialFiles && initialFiles.length > 0 ? initialFiles : []);
      setScreen('upload');
    },
    []
  );

  const handleDropFileOnFolder = useCallback(
    async (fileId: string, targetFolderId: string | null) => {
      const targetFile = actions.filesById.get(fileId);
      if (!targetFile) return;
      if ((targetFile.folder_id || null) === targetFolderId) return;
      const ok = await actions.moveItems([fileKey(fileId)], targetFolderId);
      if (ok) {
        const destName = targetFolderId
          ? actions.folderIndex.get(targetFolderId)?.name || 'pasta'
          : 'Raiz do Arquivo Municipal';
        const meta = getFileExtendedMeta(institutionId, targetFile, currentFolder?.name);
        recordLog('Editou', targetFile, meta.protocol, `Movido via arrastar-e-soltar para ${destName}`);
      }
    },
    [actions, currentFolder?.name, institutionId, recordLog]
  );

  const handleSubmitUpload = async (params: {
    items: QueuedUploadFile[];
    title: string;
    status: 'Rascunho' | 'Publicado' | 'Em edição' | 'Em revisão' | 'Assinado';
    meta: Omit<FileExtendedMeta, 'lockedBy' | 'lockedAt' | 'versions'>;
  }) => {
    if (!status.isConfigured) {
      showToast('Configure as credenciais OAuth do Google Drive antes de enviar arquivos.', 'error');
      return;
    }
    if (params.items.length === 0) return;

    setUploading(true);
    const folderCache = new Map<string, string>();
    for (const f of folders) {
      const key = `${f.parent_id || 'root'}::${f.name.trim().toLowerCase()}`;
      folderCache.set(key, f.id);
    }

    const ensureFolderPath = async (
      baseFolderId: string | null,
      segments: string[]
    ): Promise<string | null> => {
      let parentId = baseFolderId;
      for (const rawSeg of segments) {
        const seg = rawSeg.trim();
        if (!seg) continue;
        const cacheKey = `${parentId || 'root'}::${seg.toLowerCase()}`;
        const existingId = folderCache.get(cacheKey);
        if (existingId) {
          parentId = existingId;
          continue;
        }
        const created = await createDriveFolder({
          institutionId,
          institutionName,
          name: seg,
          parentId,
          color: 'blue',
          createdByName: userName,
        });
        folderCache.set(cacheKey, created.id);
        setFolders((prev) => [...prev, created]);
        parentId = created.id;
      }
      return parentId;
    };

    let successCount = 0;
    let errorCount = 0;
    let completedCount = 0;
    let lastUploadedId: string | null = null;
    const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    try {
      // 1. Pré-resolve/cria subpastas únicas antes de paralelizar uploads (evita pastas duplicadas)
      const destFolderByIndex: Array<string | null> = [];
      for (let i = 0; i < params.items.length; i += 1) {
        const segs = params.items[i].folderSegments;
        destFolderByIndex[i] = segs.length > 0 ? await ensureFolderPath(currentFolderId, segs) : currentFolderId;
      }

      // 2. Pool paralelo de até 4 uploads simultâneos para acelerar envio de lotes/pastas
      const CONCURRENCY = Math.min(4, params.items.length);
      let nextIdx = 0;
      const uploadedRecords: DriveFileRecord[] = [];

      const worker = async () => {
        while (nextIdx < params.items.length) {
          const i = nextIdx;
          nextIdx += 1;
          const item = params.items[i];
          setBatchProgress({
            currentIndex: completedCount,
            total: params.items.length,
            currentFileName: item.file.name,
            filePercent: 15,
          });
          try {
            const destFolderId = destFolderByIndex[i];
            const itemProtocol =
              i === 0
                ? params.meta.protocol
                : generateProtocolNumber(
                    `${item.relativePath}-${Date.now()}-${i}`,
                    item.folderSegments[item.folderSegments.length - 1] || currentFolder?.name
                  );

            const fullMeta: FileExtendedMeta = {
              ...params.meta,
              protocol: itemProtocol,
              lockedBy: null,
              lockedAt: null,
              versions: [
                {
                  version: 1,
                  author: userName,
                  createdAt: `Hoje, ${nowTime}`,
                  reason:
                    item.folderSegments.length > 0
                      ? `Envio em lote (pasta ${item.folderSegments.join('/')})`
                      : 'Envio inicial classificado no Arquivo Municipal',
                },
              ],
            };

            const uploaded = await uploadDriveFile({
              file: item.file,
              institutionId,
              institutionName,
              folderId: destFolderId,
              description: params.title || item.file.name.replace(/\.[^.]+$/, ''),
              tags: buildTagsFromMeta(fullMeta),
              uploadedByName: userName,
              onProgress: (loaded, total) => {
                if (total > 0) {
                  setBatchProgress({
                    currentIndex: completedCount,
                    total: params.items.length,
                    currentFileName: item.file.name,
                    filePercent: Math.round((loaded / total) * 100),
                  });
                }
              },
            });

            uploadedRecords.push(uploaded);
            saveFileExtendedMeta(institutionId, uploaded.id, fullMeta);
            lastUploadedId = uploaded.id;
            successCount += 1;
            recordLog('Criou', uploaded, fullMeta.protocol, `Envio v1 · ${fullMeta.access} (${fullMeta.status})`);
          } catch (itemErr: unknown) {
            errorCount += 1;
            console.warn(`[ArquivoMunicipal] Falha ao enviar ${item.file.name}:`, itemErr);
          } finally {
            completedCount += 1;
            setBatchProgress({
              currentIndex: Math.min(completedCount, params.items.length - 1),
              total: params.items.length,
              currentFileName: item.file.name,
              filePercent: 100,
            });
          }
        }
      };

      await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
      if (uploadedRecords.length > 0) {
        setFiles((prev) => [...uploadedRecords, ...prev]);
      }

      setMetaVersion((v) => v + 1);
      if (lastUploadedId) setSelectedFileId(lastUploadedId);

      if (successCount > 0 && errorCount === 0) {
        showToast(
          successCount === 1
            ? 'Arquivo enviado e registrado com sucesso!'
            : `${successCount} arquivos enviados com sucesso!`,
          'success'
        );
        setPendingUploadFiles([]);
        setScreen('explorer');
      } else if (successCount > 0) {
        showToast(
          `${successCount} arquivo(s) enviados e ${errorCount} com erro.`,
          'info'
        );
        setPendingUploadFiles([]);
        setScreen('explorer');
      } else {
        showToast('Não foi possível enviar os arquivos selecionados.', 'error');
      }
    } finally {
      setUploading(false);
      setBatchProgress(null);
    }
  };

  const handleSoftOrPermanentDelete = (file: DriveFileRecord) => {
    if (!canDeleteFiles) {
      showToast('Apenas administradores podem excluir arquivos.', 'error');
      return;
    }
    setDeleteConfirm({
      files: [file],
      mode: sidebarFilter === 'trash' ? 'permanent' : 'trash',
    });
  };

  const handleCreateGoogleDoc = async (payload: {
    docKind: 'document' | 'spreadsheet';
    name: string;
    access: 'Público' | 'Restrito' | 'Sigiloso';
  }) => {
    if (!status.isConfigured) {
      showToast('Configure as credenciais OAuth do Google Drive antes de criar documentos online.', 'error');
      return;
    }
    setCreatingDoc(true);
    try {
      const protocol = generateProtocolNumber(`${payload.name}-${Date.now()}`, currentFolder?.name);
      const doctype = payload.docKind === 'spreadsheet' ? 'Planilha orçamentária' : 'Documento administrativo';
      const nowTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const meta: FileExtendedMeta = {
        protocol,
        doctype,
        access: payload.access,
        hasLgpd: false,
        retention: '5 anos',
        status: 'Em edição',
        version: 1,
        linkedProcess: '',
        keywords: '',
        lockedBy: userName,
        lockedAt: `hoje, ${nowTime}`,
        versions: [
          {
            version: 1,
            author: userName,
            createdAt: `Hoje, ${nowTime}`,
            reason: `Criado online (${payload.docKind === 'spreadsheet' ? 'Google Planilhas' : 'Google Docs'})`,
          },
        ],
      };
      const created = await createGoogleDriveFile({
        docKind: payload.docKind,
        name: payload.name,
        institutionId,
        institutionName,
        folderId: currentFolderId,
        description: payload.name,
        tags: buildTagsFromMeta(meta),
        uploadedByName: userName,
      });
      setFiles((prev) => [created, ...prev]);
      saveFileExtendedMeta(institutionId, created.id, meta);
      setMetaVersion((v) => v + 1);
      setSelectedFileId(created.id);
      recordLog('Criou', created, protocol, `Criado no ${payload.docKind === 'spreadsheet' ? 'Google Planilhas' : 'Google Docs'}`);
      setNewDocModalOpen(false);
      setEditingFileId(created.id);
      setScreen('edit');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar documento no Google Drive.', 'error');
    } finally {
      setCreatingDoc(false);
    }
  };

  const handleOpenCreateFolder = () => {
    setEditingFolder(null);
    setFolderModalOpen(true);
  };

  const handleOpenEditFolder = (folder: DriveFolderRecord) => {
    setEditingFolder(folder);
    setFolderModalOpen(true);
  };

  const handleRequestDeleteFolder = (folder: DriveFolderRecord) => {
    const blocker = actions.getFolderDeleteBlocker(folder);
    if (blocker) {
      showToast(blocker, 'error');
      return;
    }
    setDeletingFolder(folder);
  };

  const handleEmptyTrash = () => {
    if (!canDeleteFiles) {
      showToast('Apenas administradores podem excluir arquivos.', 'error');
      return;
    }
    const trashFiles = visibleFiles.map((v) => v.file);
    if (trashFiles.length === 0) return;
    setDeleteConfirm({ files: trashFiles, mode: 'permanent' });
  };

  const handleRestoreFromTrash = async (file: DriveFileRecord) => {
    if (!canDeleteFiles) {
      showToast('Apenas administradores podem restaurar arquivos da lixeira.', 'error');
      return;
    }
    const meta = getFileExtendedMeta(institutionId, file, currentFolder?.name);
    const updated = restoreSoftDeleted(institutionId, file.id);
    setTrashMap({ ...updated });
    setFiles((prev) =>
      prev.map((f) => (f.id === file.id ? { ...f, deleted_at: null, deleted_by_name: null } : f))
    );
    try {
      await updateDriveFile({ id: file.id, institutionName, deletedAt: null });
    } catch {
      // Fallback local caso migração ainda não aplicada
    }
    recordLog('Editou', file, meta.protocol, 'Restaurado da lixeira');
    showToast(`"${file.file_name}" restaurado.`, 'success');
  };

  const drivePathLabel = breadcrumb.length > 0
    ? breadcrumb.map((b) => b.name).join(' / ')
    : 'Arquivo Municipal';

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-[#F9F9F8] dark:bg-neutral-950 font-sans">
      {showBootSplash && (
        <ArquivoLoadingScreen
          institutionName={institutionName}
          isDone={hasLoadedOnce}
          onComplete={() => setShowBootSplash(false)}
        />
      )}
      {screen === 'explorer' && (
        <>
          <ArquivoSidebar
            institutionName={institutionName}
            activeScreen={screen}
            sidebarFilter={sidebarFilter}
            currentFolderId={currentFolderId}
            allFolders={folders}
            fileCountsByFolder={fileCountsByFolder}
            editingCount={editingCount}
            trashCount={trashCount}
            canManageFolders={canManageFolders}
            canDeleteFiles={canDeleteFiles}
            onSelectFilter={handleSelectSidebarFilter}
            onSelectFolder={handleSelectFolder}
            onEditFolder={handleOpenEditFolder}
            onDeleteFolder={handleRequestDeleteFolder}
            onDropFileOnFolder={(fileId, targetFolderId) => {
              void handleDropFileOnFolder(fileId, targetFolderId);
            }}
            onDropExternalOnFolder={(items, targetFolderId) => {
              handleOpenUpload(items, targetFolderId);
            }}
            onOpenAudit={() => {
              setAuditSearch('');
              setScreen('audit');
            }}
            onExit={onExit}
          />
          <ArquivoExplorerView
            userName={userName}
            userRoleLabel={userRoleLabel}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            sidebarFilter={sidebarFilter}
            breadcrumb={breadcrumb}
            currentFolder={currentFolder}
            allFolders={folders}
            subfolders={subfolders}
            fileCountsByFolder={fileCountsByFolder}
            files={visibleFiles}
            selectedFile={selectedEntry}
            selectedFileLogs={selectedFileLogs}
            loading={loading}
            loadingMore={loadingMore}
            hasMore={hasMore}
            onLoadMore={() => {
              void loadMore();
            }}
            isConfigured={status.isConfigured}
            canManageFolders={canManageFolders}
            canDeleteFiles={canDeleteFiles}
            darkMode={darkMode}
            onToggleDarkMode={onToggleDarkMode}
            onReload={reload}
            onSelectFolder={handleSelectFolder}
            onSelectFile={setSelectedFileId}
            onOpenNewFolder={handleOpenCreateFolder}
            onOpenNewGoogleDoc={() => setNewDocModalOpen(true)}
            onEditFolder={handleOpenEditFolder}
            onDeleteFolder={handleRequestDeleteFolder}
            onOpenUpload={(initial) => handleOpenUpload(initial)}
            onDropFileOnFolder={(fileId, targetFolderId) => {
              void handleDropFileOnFolder(fileId, targetFolderId);
            }}
            onOpenPreview={handleOpenPreview}
            onDownload={(f) => {
              void handleDownload(f);
            }}
            onOpenEdit={handleOpenEdit}
            onRequestRelease={handleRequestRelease}
            onOpenMetaEdit={setMetaModalFile}
            onMoveFile={(f) => setMoveKeys([fileKey(f.id)])}
            onMoveMultipleFiles={(list) => setMoveKeys(list.map((f) => fileKey(f.id)))}
            onToggleStar={(f) => {
              void actions.setStarred([f], !f.is_starred);
            }}
            onToggleStarMultiple={(list, starred) => {
              void actions.setStarred(list, starred);
            }}
            onDeleteFile={handleSoftOrPermanentDelete}
            onDeleteMultipleFiles={(list) => {
              if (!canDeleteFiles) {
                showToast('Apenas administradores podem excluir arquivos.', 'error');
                return;
              }
              setDeleteConfirm({
                files: list,
                mode: sidebarFilter === 'trash' ? 'permanent' : 'trash',
              });
            }}
            onEmptyTrash={handleEmptyTrash}
            onRestoreFromTrash={handleRestoreFromTrash}
            onOpenAudit={() => {
              setAuditSearch('');
              setScreen('audit');
            }}
          />
        </>
      )}

      {screen === 'edit' && editingEntry && (
        <div className="flex-1 min-w-0">
          <ArquivoEditView
            file={editingEntry.file}
            meta={editingEntry.meta}
            folderName={currentFolder?.name || 'Arquivo Municipal'}
            saving={savingEdit}
            onBack={() => setScreen('explorer')}
            onSaveVersion={handleSaveVersion}
            onDiscardLock={handleDiscardLock}
            onRestoreVersion={handleRestoreVersion}
            onOpenPreview={handleOpenPreview}
            onOpenAuditForFile={(protocol) => {
              setAuditSearch(protocol);
              setScreen('audit');
            }}
          />
        </div>
      )}

      {screen === 'upload' && (
        <div className="flex-1 min-w-0">
          <ArquivoUploadView
            folderName={currentFolder?.name || 'Arquivo Municipal'}
            folderPathLabel={drivePathLabel}
            existingFiles={visibleFiles.map((v) => v.file)}
            initialFiles={pendingUploadFiles}
            uploading={uploading}
            batchProgress={batchProgress}
            onCancel={() => {
              setPendingUploadFiles([]);
              setScreen('explorer');
            }}
            onSubmitUpload={handleSubmitUpload}
          />
        </div>
      )}

      {screen === 'audit' && (
        <div className="flex-1 min-w-0">
          <ArquivoAuditView
            logs={auditLogs}
            initialSearch={auditSearch}
            onBack={() => setScreen('explorer')}
          />
        </div>
      )}

      {/* Existing Modals & Previewers */}
      <NewGoogleDocModal
        open={newDocModalOpen}
        folderName={currentFolder?.name || null}
        saving={creatingDoc}
        onClose={() => setNewDocModalOpen(false)}
        onSubmit={handleCreateGoogleDoc}
      />

      <FolderFormModal
        open={folderModalOpen}
        editingFolder={editingFolder}
        parentFolderName={editingFolder ? null : currentFolder?.name || null}
        saving={actions.busy}
        onClose={() => {
          setFolderModalOpen(false);
          setEditingFolder(null);
        }}
        onSubmit={async (payload) => {
          const ok = await actions.saveFolder(payload, editingFolder, currentFolderId);
          if (ok) {
            setFolderModalOpen(false);
            setEditingFolder(null);
          }
        }}
      />

      <DeleteFolderModal
        folder={deletingFolder}
        deleting={actions.busy}
        onClose={() => setDeletingFolder(null)}
        onConfirm={async () => {
          if (!deletingFolder) return;
          const targetId = deletingFolder.id;
          const parentId = deletingFolder.parent_id || null;
          const ok = await actions.deleteFolder(deletingFolder);
          if (ok) {
            if (currentFolderId === targetId) setCurrentFolderId(parentId);
            setDeletingFolder(null);
          }
        }}
      />

      <EditFileModal
        file={metaModalFile}
        saving={actions.busy}
        onClose={() => setMetaModalFile(null)}
        onSave={async (payload) => {
          if (!metaModalFile) return;
          const ok = await actions.saveFileDetails(metaModalFile, payload);
          if (ok) setMetaModalFile(null);
        }}
      />

      <MoveItemsModal
        keys={moveKeys || []}
        title="Mover arquivo"
        folders={folders}
        filesById={actions.filesById}
        initialFolderId={currentFolderId}
        saving={actions.busy}
        onClose={() => setMoveKeys(null)}
        onMove={async (targetFolderId) => {
          if (!moveKeys) return;
          const ok = await actions.moveItems(moveKeys, targetFolderId);
          if (ok) setMoveKeys(null);
        }}
      />

      <DeleteItemsModal
        files={deleteConfirm?.files || []}
        mode={deleteConfirm?.mode || 'trash'}
        deleting={actions.busy}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={async () => {
          if (!canDeleteFiles) {
            showToast('Apenas administradores podem excluir arquivos.', 'error');
            setDeleteConfirm(null);
            return;
          }
          if (!deleteConfirm || deleteConfirm.files.length === 0) return;
          if (deleteConfirm.mode === 'trash') {
            const nowIso = new Date().toISOString();
            const ids = deleteConfirm.files.map((f) => f.id);
            const updated = markSoftDeleted(institutionId, ids);
            setTrashMap({ ...updated });
            setFiles((prev) =>
              prev.map((f) =>
                ids.includes(f.id) ? { ...f, deleted_at: nowIso, deleted_by_name: userName } : f
              )
            );
            for (const f of deleteConfirm.files) {
              const meta = getFileExtendedMeta(institutionId, f, currentFolder?.name);
              void updateDriveFile({
                id: f.id,
                institutionName,
                deletedAt: nowIso,
                deletedByName: userName,
              }).catch((err: unknown) => {
      console.warn('[ArquivoMunicipal] Falha ao sincronizar estado na nuvem:', err);
    });
              recordLog('Excluiu', f, meta.protocol, 'Movido para lixeira (30 dias)');
            }
            showToast(
              deleteConfirm.files.length === 1
                ? `"${deleteConfirm.files[0].file_name}" movido para a lixeira.`
                : `${deleteConfirm.files.length} arquivos movidos para a lixeira.`,
              'info'
            );
            setDeleteConfirm(null);
            return;
          }
          const ok = await actions.deleteFiles(deleteConfirm.files);
          if (ok) {
            for (const f of deleteConfirm.files) {
              const meta = getFileExtendedMeta(institutionId, f, currentFolder?.name);
              restoreSoftDeleted(institutionId, f.id);
              recordLog('Excluiu', f, meta.protocol, 'Exclusão definitiva da lixeira');
            }
            setTrashMap({ ...getSoftDeletedIds(institutionId) });
            setDeleteConfirm(null);
          }
        }}
      />

      {preview.itemId && actions.filesById.get(preview.itemId) && (() => {
        const previewFile = actions.filesById.get(preview.itemId)!;
        return (
          <DrivePreviewModal
            file={previewFile}
            folderPath={drivePathLabel}
            position={preview.position}
            count={preview.count}
            hasPrev={preview.hasPrev}
            hasNext={preview.hasNext}
            blob={preview.blob}
            url={preview.url}
            loading={preview.loading}
            progress={preview.progress}
            error={preview.error}
            keyboardSuspended={Boolean(metaModalFile || moveKeys || deleteConfirm || folderModalOpen)}
            onPrev={preview.prev}
            onNext={preview.next}
            onClose={preview.close}
            onRetry={preview.retry}
            onDownload={() => {
              void handleDownload(previewFile);
            }}
            onRename={() => {
              preview.close();
              setMetaModalFile(previewFile);
            }}
            onMove={() => {
              preview.close();
              setMoveKeys([fileKey(previewFile.id)]);
            }}
            onToggleStar={() => {
              void actions.setStarred([previewFile], !previewFile.is_starred);
            }}
            canDelete={canDeleteFiles}
            onDelete={() => {
              preview.close();
              handleSoftOrPermanentDelete(previewFile);
            }}
          />
        );
      })()}

      <DriveDownloadProgress progress={actions.downloadProgress} />
    </div>
  );
};
