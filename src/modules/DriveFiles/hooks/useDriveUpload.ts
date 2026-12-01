import React, { useCallback, useState } from 'react';
import { showToast } from '../../../components/ui/Toast';
import { DriveFileRecord, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, uploadDriveFile } from '../../../lib/api/driveFiles';
import { formatBytes } from '../lib/fileTypes';

export interface UploadQueueItem {
  id: string;
  file: File;
  folderId: string | null;
  status: 'queued' | 'uploading' | 'done' | 'error';
  /** 0–100 durante o envio. */
  progress: number;
  error?: string;
}

interface UseDriveUploadParams {
  institutionId: string;
  institutionName: string;
  userName: string;
  isConfigured: boolean;
  setFiles: React.Dispatch<React.SetStateAction<DriveFileRecord[]>>;
}

/** Fila de envio: cada arquivo vai para a pasta informada (null = raiz). */
export function useDriveUpload({ institutionId, institutionName, userName, isConfigured, setFiles }: UseDriveUploadParams) {
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [description, setDescription] = useState('');

  const updateItem = (id: string, patch: Partial<UploadQueueItem>) =>
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));

  const enqueue = useCallback(
    async (selected: FileList | File[], folderId: string | null, destinationLabel: string) => {
      const fileArray = Array.from(selected);
      if (fileArray.length === 0) return;
      if (!isConfigured) {
        showToast('Configure as credenciais OAuth do Google Drive na Vercel antes de enviar.', 'error');
        return;
      }

      const activeDescription = description.trim();
      const stamp = Date.now();
      const newItems: UploadQueueItem[] = fileArray.map((file, idx) => {
        const tooLarge = file.size > MAX_UPLOAD_BYTES;
        return {
          id: `${stamp}_${idx}_${file.name}`,
          file,
          folderId,
          status: tooLarge ? 'error' : 'queued',
          progress: 0,
          error: tooLarge ? `Excede o limite de ${MAX_UPLOAD_MB} MB (${formatBytes(file.size)})` : undefined
        };
      });

      setQueue((prev) => [...newItems, ...prev].slice(0, 20));
      setIsProcessing(true);

      let successCount = 0;
      for (const item of newItems) {
        if (item.status === 'error') continue;
        updateItem(item.id, { status: 'uploading' });
        try {
          const uploaded = await uploadDriveFile({
            file: item.file,
            institutionId,
            institutionName,
            folderId: item.folderId,
            description: activeDescription,
            uploadedByName: userName,
            onProgress: (loaded, total) =>
              updateItem(item.id, { progress: total > 0 ? Math.round((loaded / total) * 100) : 0 })
          });
          successCount += 1;
          setFiles((prev) => [uploaded, ...prev]);
          updateItem(item.id, { status: 'done', progress: 100 });
        } catch (err: unknown) {
          updateItem(item.id, { status: 'error', error: err instanceof Error ? err.message : 'Falha ao enviar arquivo.' });
        }
      }

      setIsProcessing(false);
      if (successCount > 0) {
        setDescription('');
        showToast(
          successCount === 1
            ? `Arquivo enviado para "${destinationLabel}"!`
            : `${successCount} arquivos enviados para "${destinationLabel}"!`,
          'success'
        );
      }
    },
    [description, institutionId, institutionName, isConfigured, setFiles, userName]
  );

  const clearQueue = useCallback(() => setQueue([]), []);

  return { queue, isProcessing, description, setDescription, enqueue, clearQueue };
}
