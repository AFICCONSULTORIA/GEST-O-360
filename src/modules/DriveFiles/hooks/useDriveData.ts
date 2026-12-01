import { useCallback, useEffect, useState } from 'react';
import { showToast } from '../../../components/ui/Toast';
import {
  DriveAccountInfo,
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
  const [status, setStatus] = useState<DriveStatus>(INITIAL_STATUS);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listDriveFiles({ institutionId });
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao consultar Banco de Arquivos.';
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { files, setFiles, folders, setFolders, status, loading, reload };
}
