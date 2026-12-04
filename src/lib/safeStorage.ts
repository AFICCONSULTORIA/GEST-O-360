/**
 * Utilitários seguros para leitura/escrita em `localStorage`, evitando
 * travamentos por `QuotaExceededError` quando caches antigos (ex.: listas
 * completas de alunos, certificados ou imagens base64) lotam os 5 MB do browser.
 */

const isProtectedKey = (key: string): boolean =>
  key.startsWith('sb-') ||
  key === 'gestao360-dark-mode' ||
  key === 'gestao360_confirmed_login' ||
  key === 'gestao360_demo_session';

export function pruneOversizedLocalStorageCaches(maxBytesPerKey = 250_000): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  let removed = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || isProtectedKey(k)) continue;
      const val = window.localStorage.getItem(k);
      if (val && val.length > maxBytesPerKey) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
      removed++;
    }
  } catch {
    // Storage indisponível (modo privado estrito)
  }
  return removed;
}

export function safeStorageSet(key: string, value: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // Tenta liberar espaço removendo caches pesados não-essenciais e tenta novamente
    pruneOversizedLocalStorageCaches(100_000);
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}
