import React, { useCallback, useMemo, useState } from 'react';
import { showToast } from '../../../components/ui/Toast';
import {
  DriveFileRecord,
  DriveFolderRecord,
  createDriveFolder,
  deleteDriveFile,
  deleteDriveFolder,
  downloadDriveFile,
  updateDriveFile,
  updateDriveFolder
} from '../../../lib/api/driveFiles';
import { buildFolderIndex, canMoveFile, canMoveFolder, isDefaultRootFolder, isFolderEmpty } from '../lib/driveTree';
import { ItemKey, parseItemKey } from '../lib/selection';

interface UseDriveActionsParams {
  files: DriveFileRecord[];
  folders: DriveFolderRecord[];
  setFiles: React.Dispatch<React.SetStateAction<DriveFileRecord[]>>;
  setFolders: React.Dispatch<React.SetStateAction<DriveFolderRecord[]>>;
  institutionId: string;
  institutionName: string;
  userName: string;
  reload: () => Promise<void>;
}

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/** Operações de organização (mover, favoritar, renomear, excluir) sobre arquivos e pastas. */
export function useDriveActions({
  files,
  folders,
  setFiles,
  setFolders,
  institutionId,
  institutionName,
  userName,
  reload
}: UseDriveActionsParams) {
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<{ name: string; loaded: number; total: number } | null>(null);
  const folderIndex = useMemo(() => buildFolderIndex(folders), [folders]);
  const filesById = useMemo(() => new Map(files.map((f) => [f.id, f])), [files]);

  const folderLabel = useCallback(
    (folderId: string | null) => (folderId ? folderIndex.get(folderId)?.name || 'pasta' : 'Meu Drive'),
    [folderIndex]
  );

  /** Move arquivos e/ou pastas para `targetFolderId` (null = raiz). */
  const moveItems = useCallback(
    async (keys: ItemKey[], targetFolderId: string | null) => {
      const fileIds: string[] = [];
      const folderIds: string[] = [];
      for (const key of keys) {
        const { kind, id } = parseItemKey(key);
        if (kind === 'file') {
          const file = filesById.get(id);
          if (file && canMoveFile(file, targetFolderId).ok) fileIds.push(id);
        } else {
          const check = canMoveFolder(id, targetFolderId, folderIndex);
          if (check.ok) folderIds.push(id);
          else if (keys.length === 1) {
            showToast(check.reason, 'error');
            return false;
          }
        }
      }
      if (fileIds.length + folderIds.length === 0) return false;

      setBusy(true);
      let moved = 0;
      try {
        for (const id of folderIds) {
          const updated = await updateDriveFolder({ id, parentId: targetFolderId, institutionName });
          setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, ...updated } : f)));
          moved += 1;
        }
        for (const id of fileIds) {
          const updated = await updateDriveFile({ id, folderId: targetFolderId, institutionName });
          setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
          moved += 1;
        }
        showToast(
          moved === 1 ? `Item movido para "${folderLabel(targetFolderId)}".` : `${moved} itens movidos para "${folderLabel(targetFolderId)}".`,
          'success'
        );
        // Pastas movidas alteram folder_category dos arquivos da subárvore
        if (folderIds.length > 0) void reload();
        return true;
      } catch (err: unknown) {
        showToast(errorMessage(err, 'Não foi possível mover o(s) item(ns).'), 'error');
        if (moved > 0) void reload();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [filesById, folderIndex, folderLabel, institutionName, reload, setFiles, setFolders]
  );

  const setStarred = useCallback(
    async (targets: DriveFileRecord[], starred: boolean) => {
      if (targets.length === 0) return;
      const ids = new Set(targets.map((t) => t.id));
      setFiles((prev) => prev.map((f) => (ids.has(f.id) ? { ...f, is_starred: starred } : f)));
      try {
        for (const t of targets) await updateDriveFile({ id: t.id, isStarred: starred });
        if (targets.length > 1) {
          showToast(
            starred ? `${targets.length} arquivo(s) marcados como favoritos.` : `${targets.length} arquivo(s) removidos dos favoritos.`,
            'success'
          );
        }
      } catch (err: unknown) {
        showToast(errorMessage(err, 'Não foi possível atualizar favorito.'), 'error');
        void reload();
      }
    },
    [reload, setFiles]
  );

  const saveFileDetails = useCallback(
    async (file: DriveFileRecord, payload: { fileName: string; description: string; tags: string[] }) => {
      setBusy(true);
      try {
        const updated = await updateDriveFile({
          id: file.id,
          institutionName,
          fileName: payload.fileName,
          description: payload.description,
          tags: payload.tags
        });
        setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        showToast('Detalhes do arquivo atualizados!', 'success');
        return true;
      } catch (err: unknown) {
        showToast(errorMessage(err, 'Não foi possível atualizar o arquivo.'), 'error');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [institutionName, setFiles]
  );

  const deleteFiles = useCallback(
    async (targets: DriveFileRecord[]) => {
      if (targets.length === 0) return false;
      setBusy(true);
      let removed = 0;
      try {
        for (const f of targets) {
          await deleteDriveFile(f.id, f.drive_file_id);
          removed += 1;
          setFiles((prev) => prev.filter((x) => x.id !== f.id));
        }
        showToast(
          removed === 1 ? `"${targets[0].file_name}" movido para a lixeira do Google Drive.` : `${removed} arquivo(s) movidos para a lixeira do Google Drive.`,
          'info'
        );
        return true;
      } catch (err: unknown) {
        showToast(errorMessage(err, 'Erro ao excluir arquivo(s).'), 'error');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [setFiles]
  );

  /** Regra: secretarias não podem ser excluídas e só pastas vazias podem ser excluídas. */
  const getFolderDeleteBlocker = useCallback(
    (folder: DriveFolderRecord): string | null => {
      if (isDefaultRootFolder(folder)) return 'As pastas das secretarias não podem ser excluídas.';
      if (!isFolderEmpty(folder.id, folders, files)) {
        return 'A pasta não está vazia. Mova ou exclua os arquivos e subpastas antes de excluí-la.';
      }
      return null;
    },
    [files, folders]
  );

  const deleteFolder = useCallback(
    async (folder: DriveFolderRecord) => {
      const blocker = getFolderDeleteBlocker(folder);
      if (blocker) {
        showToast(blocker, 'error');
        return false;
      }
      setBusy(true);
      try {
        await deleteDriveFolder(folder.id);
        setFolders((prev) => prev.filter((f) => f.id !== folder.id));
        showToast(`Pasta "${folder.name}" excluída.`, 'info');
        return true;
      } catch (err: unknown) {
        showToast(errorMessage(err, 'Não foi possível excluir a pasta.'), 'error');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [getFolderDeleteBlocker, setFolders]
  );

  const saveFolder = useCallback(
    async (payload: { name: string; color: string }, editing: DriveFolderRecord | null, parentId: string | null) => {
      setBusy(true);
      try {
        if (editing) {
          const updated = await updateDriveFolder({ id: editing.id, name: payload.name, color: payload.color, institutionName });
          setFolders((prev) => prev.map((f) => (f.id === updated.id ? { ...f, ...updated } : f)));
          showToast(`Pasta "${updated.name}" atualizada!`, 'success');
          if (!editing.parent_id && editing.name !== updated.name) void reload();
        } else {
          const created = await createDriveFolder({
            institutionId,
            institutionName,
            name: payload.name,
            parentId,
            color: payload.color,
            createdByName: userName
          });
          setFolders((prev) => [...prev, created]);
          showToast(`Pasta "${created.name}" criada com sucesso!`, 'success');
        }
        return true;
      } catch (err: unknown) {
        showToast(errorMessage(err, 'Não foi possível salvar a pasta.'), 'error');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [institutionId, institutionName, reload, setFolders, userName]
  );

  const download = useCallback(async (item: DriveFileRecord) => {
    setDownloadingId(item.id);
    setDownloadProgress({ name: item.file_name, loaded: 0, total: Number(item.size_bytes) || 0 });
    try {
      await downloadDriveFile(item, (loaded, total) => setDownloadProgress({ name: item.file_name, loaded, total }));
    } catch (err: unknown) {
      showToast(errorMessage(err, 'Falha ao baixar arquivo.'), 'error');
    } finally {
      setDownloadingId(null);
      setDownloadProgress(null);
    }
  }, []);

  return {
    busy,
    downloadingId,
    downloadProgress,
    folderIndex,
    filesById,
    moveItems,
    setStarred,
    saveFileDetails,
    deleteFiles,
    deleteFolder,
    getFolderDeleteBlocker,
    saveFolder,
    download
  };
}
