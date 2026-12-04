import React from 'react';
import type { AdminUser, Institution, View } from '../../types';
import { bestEffort } from '../../lib/logger';
import { showToast } from '../ui/Toast';
import { canAccessView, getAllowedCategories, getAllowedItems, parseViewHash } from './navigationItems';

const MAX_RECENT = 8;

function readList(key: string): View[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is View => typeof v === 'string') : [];
  } catch (err) {
    bestEffort('preferência de navegação ilegível; segue com lista vazia', err);
    return [];
  }
}

function writeList(key: string, value: View[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    bestEffort('armazenamento local indisponível; preferência não será lembrada', err);
  }
}

interface AppNavigationOptions {
  enabled: boolean;
  activeView: View;
  setActiveView: (view: View) => void;
  currentUser: AdminUser | null;
  currentInstitution: Institution | null;
}

/** Sincroniza a tela ativa com a URL e guarda recentes e favoritos de cada usuário. */
export function useAppNavigation({
  enabled, activeView, setActiveView, currentUser, currentInstitution,
}: AppNavigationOptions) {
  const userId = currentUser?.id;
  const [recentViews, setRecentViews] = React.useState<View[]>([]);
  const [favorites, setFavorites] = React.useState<View[]>([]);
  const [ready, setReady] = React.useState(false);

  const categories = React.useMemo(
    () => getAllowedCategories(currentUser, currentInstitution), [currentUser, currentInstitution],
  );
  const items = React.useMemo(
    () => getAllowedItems(currentUser, currentInstitution), [currentUser, currentInstitution],
  );

  const isArquivoPath = () => window.location.pathname.toLowerCase().includes('/arquivo-municipal');

  const applyHash = () => {
    if (isArquivoPath()) {
      if (canAccessView(currentUser, currentInstitution, 'drive_files')) {
        setActiveView('drive_files');
        return;
      }
      showToast('Você não tem acesso a essa tela ou ela não está disponível.', 'warning');
      const fallbackUrl = `${window.location.pathname.replace(/\/arquivo-municipal.*$/i, '/servidores')}${window.location.search}#/home`;
      window.history.replaceState(window.history.state, '', fallbackUrl);
      setActiveView('home');
      return;
    }

    const requested = parseViewHash(window.location.hash);
    if (requested === null) {
      if (!window.location.hash) setActiveView('home');
      return;
    }
    const view = requested as View;
    if (canAccessView(currentUser, currentInstitution, view)) {
      setActiveView(view);
      return;
    }
    showToast('Você não tem acesso a essa tela ou ela não está disponível.', 'warning');
    window.history.replaceState(window.history.state, '', '#/home');
    setActiveView('home');
  };

  const applyHashRef = React.useRef(applyHash);
  React.useEffect(() => { applyHashRef.current = applyHash; });

  // Ao entrar: restaura preferências e a tela indicada na URL (F5 e links diretos)
  React.useEffect(() => {
    if (!enabled || !userId) {
      setReady(false);
      return;
    }
    setRecentViews(readList(`gestao360-recent-views-${userId}`));
    setFavorites(readList(`gestao360-favorite-views-${userId}`));
    if (isArquivoPath() || parseViewHash(window.location.hash)) applyHashRef.current();
    setReady(true);
  }, [enabled, userId]);

  // Botões Voltar/Avançar e edição manual da URL
  React.useEffect(() => {
    if (!ready) return;
    const onPopState = () => applyHashRef.current();
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [ready]);

  // Cada troca de tela vira uma entrada no histórico e nos acessos recentes
  React.useEffect(() => {
    if (!ready || !userId) return;
    if (activeView === 'drive_files') {
      if (!isArquivoPath()) {
        const basePath = window.location.pathname.replace(/\/servidores.*$/i, '') || '';
        const targetUrl = `${basePath}/arquivo-municipal${window.location.search}`;
        window.history.pushState(null, '', targetUrl);
      }
    } else if (isArquivoPath()) {
      const basePath = window.location.pathname.replace(/\/arquivo-municipal.*$/i, '') || '';
      const targetUrl = `${basePath}/servidores${window.location.search}#/${activeView}`;
      window.history.pushState(null, '', targetUrl);
    } else {
      const current = parseViewHash(window.location.hash);
      if (current !== activeView) {
        const url = `${window.location.pathname}${window.location.search}#/${activeView}`;
        if (current === null) window.history.replaceState(window.history.state, '', url);
        else window.history.pushState(null, '', url);
      }
    }
    window.scrollTo({ top: 0 });
    if (activeView !== 'home') {
      setRecentViews((prev) => {
        const next = [activeView, ...prev.filter((v) => v !== activeView)].slice(0, MAX_RECENT);
        writeList(`gestao360-recent-views-${userId}`, next);
        return next;
      });
    }
  }, [ready, userId, activeView]);

  const toggleFavorite = (view: View) => {
    if (!userId) return;
    setFavorites((prev) => {
      const next = prev.includes(view) ? prev.filter((v) => v !== view) : [...prev, view];
      writeList(`gestao360-favorite-views-${userId}`, next);
      return next;
    });
  };

  return { categories, items, recentViews, favorites, toggleFavorite };
}
