import React from 'react';
import type { AdminUser, Institution, View } from '../../types';
import { isDemoEnvironment } from '../../lib/demoManager';
import { withInstitutionQuery } from '../../lib/institutionModules';
import { AppHeader } from './AppHeader';
import { AppSidebar } from './AppSidebar';
import { CommandPalette } from './CommandPalette';
import { canAccessView, type NavAlert } from './navigationItems';
import type { useAppNavigation } from './useAppNavigation';

interface AppShellProps {
  navigation: ReturnType<typeof useAppNavigation>;
  activeView: View;
  currentUser: AdminUser | null;
  currentInstitution: Institution | null;
  alerts: NavAlert[];
  badges: Partial<Record<View, number>>;
  maintenanceViews?: Partial<Record<View, boolean>>;
  darkMode: boolean;
  searchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
  onNavigate: (view: View) => void;
  onToggleTheme: () => void;
  onChangePassword: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

/** Moldura do painel: menu lateral, cabeçalho e busca global. */
export const AppShell = ({
  navigation, activeView, currentUser, currentInstitution, alerts, badges, maintenanceViews, darkMode, searchOpen, onSearchOpenChange,
  onNavigate, onToggleTheme, onChangePassword, onLogout, children,
}: AppShellProps) => {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { categories, items, favorites, recentViews, toggleFavorite } = navigation;

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Um editor aberto pode tratar o mesmo atalho antes
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      setMobileOpen(false);
      onSearchOpenChange(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSearchOpenChange]);

  const go = (view: View) => {
    setMobileOpen(false);
    onSearchOpenChange(false);
    onNavigate(view);
  };

  return (
    <>
      <a
        href="#conteudo"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('conteudo')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-emerald-700 focus:text-white print:hidden"
      >
        Pular para o conteúdo
      </a>
      <AppSidebar
        categories={categories}
        items={items}
        favorites={favorites}
        activeView={activeView}
        institutionName={currentInstitution?.name}
        badges={badges}
        maintenanceViews={maintenanceViews}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        onNavigate={go}
      />
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh print:min-h-0 print:h-auto print:block bg-neutral-50 dark:bg-neutral-950 print:bg-white">
        <AppHeader
          activeItem={items.find((item) => item.id === activeView)}
          isFavorite={favorites.includes(activeView)}
          alerts={alerts}
          currentUser={currentUser}
          darkMode={darkMode}
          isDemo={isDemoEnvironment(currentInstitution)}
          canOpenSettings={canAccessView(currentUser, currentInstitution, 'settings')}
          publicSiteUrl={withInstitutionQuery('/', currentInstitution)}
          onToggleFavorite={() => toggleFavorite(activeView)}
          onToggleTheme={onToggleTheme}
          onOpenMenu={() => setMobileOpen(true)}
          onOpenSearch={() => onSearchOpenChange(true)}
          onOpenAnnouncements={() => window.dispatchEvent(new CustomEvent('gestao360:open_announcements'))}
          onChangePassword={onChangePassword}
          onNavigate={go}
          onLogout={onLogout}
        />
        {children}
      </div>
      {searchOpen && (
        <CommandPalette items={items} recentViews={recentViews} onNavigate={go} onClose={() => onSearchOpenChange(false)} />
      )}
    </>
  );
};
