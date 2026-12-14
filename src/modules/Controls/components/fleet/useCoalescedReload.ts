import { useCallback, useEffect, useRef } from 'react';

/**
 * Agrupa vários pedidos de recarga (Realtime, BroadcastChannel, eventos locais e polling)
 * em uma única execução, e impede que duas recargas rodem ao mesmo tempo.
 *
 * Sem isso, uma importação em lote com N linhas gera N eventos INSERT no Realtime e
 * N recargas completas e sobrepostas do módulo, travando a interface.
 */
export function useCoalescedReload(reload: () => Promise<void>, delayMs = 800): () => void {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runningRef = useRef(false);
  const pendingRef = useRef(false);
  const unmountedRef = useRef(false);

  const run = useCallback(async () => {
    timerRef.current = null;
    if (unmountedRef.current) return;
    if (runningRef.current) {
      pendingRef.current = true;
      return;
    }
    runningRef.current = true;
    try {
      await reloadRef.current();
    } finally {
      runningRef.current = false;
      if (pendingRef.current && !unmountedRef.current) {
        pendingRef.current = false;
        timerRef.current = setTimeout(run, delayMs);
      }
    }
  }, [delayMs]);

  const schedule = useCallback(() => {
    if (unmountedRef.current) return;
    if (runningRef.current) {
      pendingRef.current = true;
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(run, delayMs);
  }, [run, delayMs]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return schedule;
}
