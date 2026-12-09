import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../../../components/ui/Toast';
import {
  DriveAccountInfo,
  DriveAuditLogRecord,
  DriveFileRecord,
  DriveFolderRecord,
  DriveQuotaInfo,
  listDriveFiles
} from '../../../lib/api/driveFiles';

export interface DriveStatus {
  isConfigured: boolean;
  configMessage: string | null;
  dbTableMissing: boolean;
  foldersTableMissing: boolean;
  dbError: string | null;
  quota: DriveQuotaInfo | null;
  driveAccount: DriveAccountInfo | null;
}

const INITIAL_STATUS: DriveStatus = {
  isConfigured: true,
  configMessage: null,
  dbTableMissing: false,
  foldersTableMissing: false,
  dbError: null,
  quota: null,
  driveAccount: null
};

/** Carrega arquivos, pastas, cota e diagnóstico do Banco de Arquivos do tenant. */
export function useDriveData(institutionId: string) {
  const [files, setFiles] = useState<DriveFileRecord[]>([]);
  const [folders, setFolders] = useState<DriveFolderRecord[]>([]);
  const [serverAuditLogs, setServerAuditLogs] = useState<DriveAuditLogRecord[]>([]);
  const [status, setStatus] = useState<DriveStatus>(INITIAL_STATUS);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listDriveFiles({ institutionId, limit: 500, offset: 0 });
      setStatus({
        isConfigured: res.configured,
        configMessage: res.message || null,
        dbTableMissing: Boolean(res.dbTableMissing),
        foldersTableMissing: Boolean(res.foldersTableMissing),
        dbError: res.dbError || null,
        quota: res.quota || null,
        driveAccount: res.driveAccount || null
      });
      setFolders(res.folders || []);
      setFiles(res.files || []);
      setHasMore(Boolean(res.hasMore));
      setNextOffset(res.nextOffset || (res.files?.length ?? 0));
      setServerAuditLogs(res.auditLogs || []);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar Banco de Arquivos.';
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [institutionId]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const res = await listDriveFiles({ institutionId, limit: 500, offset: nextOffset });
      const incoming = res.files || [];
      setFiles((prev) => {
        const seen = new Set(prev.map((f) => f.id));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setHasMore(Boolean(res.hasMore));
      setNextOffset(res.nextOffset || nextOffset + incoming.length);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar mais arquivos.';
      showToast(msg, 'error');
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, institutionId, loadingMore, nextOffset]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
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
    loadMore
  };
}
