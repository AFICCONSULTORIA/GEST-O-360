import { useCallback, useEffect, useRef, useState } from 'react';
import { DriveFileRecord, fetchDriveFileContent } from '../../../lib/api/driveFiles';
import { getPreviewKind, PREVIEW_MAX_BYTES } from '../lib/previewKinds';

export interface PreviewProgress {
  loaded: number;
  total: number;
}

/**
 * Pré-visualização com navegação anterior/próximo dentro da lista atual.
 * O conteúdo é baixado em partes; o Object URL é revogado ao trocar/fechar.
 */
export function useDrivePreview() {
  const [itemId, setItemId] = useState<string | null>(null);
  const [list, setList] = useState<DriveFileRecord[]>([]);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<PreviewProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const resetContent = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setUrl(null);
    setBlob(null);
    setProgress(null);
    setError(null);
    setLoading(false);
  }, []);

  const load = useCallback(
    async (file: DriveFileRecord) => {
      resetContent();
      setItemId(file.id);
      const kind = getPreviewKind(file.mime_type, file.file_name);
      if (kind === 'none' || Number(file.size_bytes) > PREVIEW_MAX_BYTES) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setProgress({ loaded: 0, total: Number(file.size_bytes) || 0 });
      try {
        const rawContent = await fetchDriveFileContent(file, {
          signal: controller.signal,
          onProgress: (loaded, total) => {
            if (!controller.signal.aborted) setProgress({ loaded, total });
          }
        });
        if (controller.signal.aborted) return;
        const content =
          kind === 'pdf' && rawContent.type !== 'application/pdf'
            ? new Blob([rawContent], { type: 'application/pdf' })
            : rawContent;
        const objectUrl = URL.createObjectURL(content);
        urlRef.current = objectUrl;
        setBlob(content);
        setUrl(objectUrl);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Não foi possível abrir a pré-visualização.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [resetContent]
  );

  /** Abre `file`; `siblings` define a ordem para anterior/próximo. */
  const open = useCallback(
    (file: DriveFileRecord, siblings: DriveFileRecord[]) => {
      setList(siblings.some((f) => f.id === file.id) ? siblings : [file]);
      void load(file);
    },
    [load]
  );

  const position = list.findIndex((f) => f.id === itemId);

  const step = useCallback(
    (delta: number) => {
      const target = list[position + delta];
      if (target) void load(target);
    },
    [list, load, position]
  );

  const close = useCallback(() => {
    resetContent();
    setItemId(null);
    setList([]);
  }, [resetContent]);

  const retry = useCallback(() => {
    const current = list[position];
    if (current) void load(current);
  }, [list, load, position]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    []
  );

  return {
    itemId,
    position,
    count: list.length,
    hasPrev: position > 0,
    hasNext: position >= 0 && position < list.length - 1,
    blob,
    url,
    loading,
    progress,
    error,
    open,
    next: () => step(1),
    prev: () => step(-1),
    close,
    retry
  };
}
