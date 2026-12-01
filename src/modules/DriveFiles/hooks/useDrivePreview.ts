import { useCallback, useEffect, useRef, useState } from 'react';
import { showToast } from '../../../components/ui/Toast';
import { DriveFileRecord, fetchDriveFilePreviewUrl } from '../../../lib/api/driveFiles';
import { getFileTypeCategory } from '../lib/fileTypes';

/** Pré-visualização de arquivo (Object URL revogado ao trocar/fechar). */
export function useDrivePreview() {
  const [item, setItem] = useState<DriveFileRecord | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const urlRef = useRef<string | null>(null);
  const requestRef = useRef(0);

  const replaceUrl = (next: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = next;
    setUrl(next);
  };

  const open = useCallback(async (file: DriveFileRecord) => {
    const requestId = ++requestRef.current;
    replaceUrl(null);
    setItem(file);
    const kind = getFileTypeCategory(file.mime_type, file.file_name);
    if (kind !== 'pdf' && kind !== 'image') return;
    setLoading(true);
    try {
      const objectUrl = await fetchDriveFilePreviewUrl(file.drive_file_id);
      if (requestId === requestRef.current) replaceUrl(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Não foi possível abrir a pré-visualização.', 'error');
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  const close = useCallback(() => {
    requestRef.current += 1;
    replaceUrl(null);
    setItem(null);
    setLoading(false);
  }, []);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  return { item, url, loading, open, close, setItem };
}
