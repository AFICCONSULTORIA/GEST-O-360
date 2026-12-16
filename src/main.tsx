import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';
import { pruneOversizedLocalStorageCaches } from './lib/safeStorage';

pruneOversizedLocalStorageCaches();

declare global {
  interface Window {
    __deferredInstallPrompt?: Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__deferredInstallPrompt = e as Window['__deferredInstallPrompt'];
  window.dispatchEvent(new Event('pwa-install-available'));
});

window.addEventListener('appinstalled', () => {
  window.__deferredInstallPrompt = undefined;
});

// Remove cache legado de assets no Service Worker que podia reter HTML em vez de CSS/JS após deploy
if (typeof window !== 'undefined' && 'caches' in window) {
  window.caches.delete('gestao360-hashed-assets').catch(() => {});
}

// Recuperação automática após novo deploy na Vercel quando o browser/PWA ainda aponta para chunks ou CSS antigos
const reloadOnceOnStaleChunk = () => {
  try {
    const key = 'gestao360_stale_chunk_reload_at';
    const last = Number(sessionStorage.getItem(key) || '0');
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // sessionStorage indisponível — segue com reload único
  }
  if ('caches' in window) {
    window.caches.delete('gestao360-hashed-assets').catch(() => {});
  }
  window.location.reload();
};

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadOnceOnStaleChunk();
});

window.addEventListener(
  'error',
  (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.tagName === 'LINK') {
      const link = target as HTMLLinkElement;
      if (link.rel === 'stylesheet' && link.href.includes('/assets/')) {
        reloadOnceOnStaleChunk();
      }
    } else if (target.tagName === 'SCRIPT') {
      const script = target as HTMLScriptElement;
      if (script.src && script.src.includes('/assets/')) {
        reloadOnceOnStaleChunk();
      }
    }
  },
  true
);

window.addEventListener('unhandledrejection', (event) => {
  const msg = String((event.reason as { message?: string } | undefined)?.message || event.reason || '');
  if (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed')
  ) {
    reloadOnceOnStaleChunk();
  }
});

const ModuleFallback = () => (
  <div className="min-h-dvh bg-[#F9F9F8] dark:bg-neutral-950 flex flex-col items-center justify-center p-6 text-center">
    <div className="w-10 h-10 border-4 border-neutral-900/10 dark:border-white/10 border-t-neutral-900 dark:border-t-white rounded-full animate-spin mb-3" />
    <p className="text-xs font-black uppercase tracking-widest text-neutral-400">
      Carregando...
    </p>
  </div>
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary fullScreen>
      <Suspense fallback={<ModuleFallback />}>
        <App />
      </Suspense>
    </AppErrorBoundary>
  </StrictMode>
);
