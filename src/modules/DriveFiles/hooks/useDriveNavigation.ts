import { useCallback, useEffect, useState } from 'react';
import type { DriveFolderRecord } from '../../../lib/api/driveFiles';
import { DriveLocation, isSameLocation, ROOT_LOCATION } from '../lib/driveView';

const MAX_HISTORY = 50;

/** Local atual (raiz, pasta, favoritos, recentes) com histórico para o botão voltar. */
export function useDriveNavigation(folders: DriveFolderRecord[], foldersLoaded: boolean) {
  const [location, setLocation] = useState<DriveLocation>(ROOT_LOCATION);
  const [history, setHistory] = useState<DriveLocation[]>([]);

  const navigate = useCallback(
    (next: DriveLocation) => {
      if (isSameLocation(next, location)) return;
      setHistory((prev) => [...prev, location].slice(-MAX_HISTORY));
      setLocation(next);
    },
    [location]
  );

  const openFolder = useCallback(
    (folderId: string | null) => navigate(folderId ? { kind: 'folder', folderId } : ROOT_LOCATION),
    [navigate]
  );

  const goBack = useCallback(() => {
    const stack = [...history];
    let target = stack.pop();
    // Ignora entradas de pastas que não existem mais
    while (target && target.kind === 'folder' && !folders.some((f) => f.id === target?.folderId)) {
      target = stack.pop();
    }
    if (!target) {
      const current = location.kind === 'folder' ? folders.find((f) => f.id === location.folderId) : undefined;
      target = current?.parent_id ? { kind: 'folder', folderId: current.parent_id } : ROOT_LOCATION;
    }
    setHistory(stack);
    setLocation(target);
  }, [folders, history, location]);

  // Pasta aberta foi excluída/não existe: volta para a raiz
  useEffect(() => {
    if (!foldersLoaded || location.kind !== 'folder') return;
    if (!folders.some((f) => f.id === location.folderId)) setLocation(ROOT_LOCATION);
  }, [folders, foldersLoaded, location]);

  const currentFolderId = location.kind === 'folder' ? location.folderId : null;
  const canGoBack = history.length > 0 || location.kind !== 'root';

  return { location, navigate, openFolder, goBack, canGoBack, currentFolderId };
}
