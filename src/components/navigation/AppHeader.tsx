import React from 'react';
import {
  Bell, CheckCircle2, ChevronDown, ChevronRight, ExternalLink, KeyRound, LifeBuoy, LogOut, Megaphone, Menu, Moon,
  Search, Settings, Sparkles, Star, Sun, type LucideIcon,
} from 'lucide-react';
import type { AdminUser, View } from '../../types';
import { useDismiss } from './useDismiss';
import type { NavAlert, NavItem } from './navigationItems';

interface AppHeaderProps {
  activeItem?: NavItem;
  isFavorite: boolean;
  alerts: NavAlert[];
  currentUser: AdminUser | null;
  darkMode: boolean;
  isDemo: boolean;
  canOpenSettings: boolean;
  publicSiteUrl: string;
  onToggleFavorite: () => void;
  onToggleTheme: () => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  onOpenAnnouncements: () => void;
  onChangePassword: () => void;
  onNavigate: (view: View) => void;
  onLogout: () => void;
}

const FOCUS = 'cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600';
const ICON_BUTTON = `${FOCUS} relative h-11 lg:h-10 shrink-0 flex items-center justify-center rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white transition-colors`;
const SQUARE = 'w-11 lg:w-10';
const PANEL = 'absolute right-0 top-full mt-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl overflow-hidden';
const MENU_ROW = `${FOCUS} w-full flex items-center gap-3 px-4 min-h-11 text-sm font-medium text-left text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors`;

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');

export const AppHeader = ({
  activeItem, isFavorite, alerts, currentUser, darkMode, isDemo, canOpenSettings, publicSiteUrl, onToggleFavorite,
  onToggleTheme, onOpenMenu, onOpenSearch, onOpenAnnouncements, onChangePassword, onNavigate, onLogout,
}: AppHeaderProps) => {
  const [alertsOpen, setAlertsOpen] = React.useState(false);
  const [userOpen, setUserOpen] = React.useState(false);
  const alertsRef = useDismiss(alertsOpen, () => setAlertsOpen(false));
  const userRef = useDismiss(userOpen, () => setUserOpen(false));
  const userName = currentUser?.name || currentUser?.email || 'Usuário';
  const isHome = !activeItem || activeItem.id === 'home';
  const favoriteLabel = isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
  const themeLabel = darkMode ? 'Modo claro' : 'Modo escuro';
  const ThemeIcon = darkMode ? Sun : Moon;

  const userAction = (label: string, Icon: LucideIcon, action: () => void) => (
    <button type="button" className={MENU_ROW} onClick={() => { setUserOpen(false); action(); }}>
      <Icon size={18} className="text-neutral-500" /> {label}
    </button>
  );

  return (
    <header className="sticky top-0 z-[45] h-16 shrink-0 flex items-center gap-1 sm:gap-2 px-2 sm:px-4 lg:px-6 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 print:hidden">
      <button type="button" onClick={onOpenMenu} aria-label="Abrir menu" className={`${ICON_BUTTON} ${SQUARE} lg:hidden`}>
        <Menu size={20} />
      </button>

      <nav aria-label="Você está em" className="flex items-center gap-1.5 min-w-0 flex-1 text-sm">
        {isHome ? (
          <span className="font-semibold text-neutral-900 dark:text-white">Início</span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className={`${FOCUS} hidden md:block text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:underline`}
            >
              Início
            </button>
            <ChevronRight size={14} className="hidden md:block shrink-0 text-neutral-400" />
            <span className="hidden xl:block shrink-0 text-neutral-500 dark:text-neutral-400">{activeItem.categoryLabel}</span>
            <ChevronRight size={14} className="hidden xl:block shrink-0 text-neutral-400" />
            <span aria-current="page" className="font-semibold text-neutral-900 dark:text-white truncate">{activeItem.label}</span>
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-pressed={isFavorite}
              aria-label={favoriteLabel}
              title={favoriteLabel}
              className={`${ICON_BUTTON} ${SQUARE}`}
            >
              <Star size={18} className={isFavorite ? 'fill-amber-400 text-amber-500' : ''} />
            </button>
          </>
        )}
      </nav>

      {isDemo && (
        <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300">
          <Sparkles size={13} /> Demonstração
        </span>
      )}

      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Buscar no sistema"
        className={`${ICON_BUTTON} w-11 md:w-60 md:justify-start md:px-3 md:gap-2 md:bg-neutral-100 md:dark:bg-neutral-800`}
      >
        <Search size={18} className="shrink-0" />
        <span className="hidden md:block text-sm">Buscar no sistema</span>
        <kbd className="hidden md:block ml-auto font-sans text-xs px-1.5 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900">Ctrl K</kbd>
      </button>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={themeLabel}
        title={themeLabel}
        className={`${ICON_BUTTON} ${SQUARE} max-sm:hidden`}
      >
        <ThemeIcon size={20} />
      </button>

      <div ref={alertsRef} className="relative">
        <button
          type="button"
          onClick={() => { setAlertsOpen(!alertsOpen); setUserOpen(false); }}
          aria-expanded={alertsOpen}
          aria-label={alerts.length > 0 ? `Alertas: ${alerts.length}` : 'Alertas'}
          title="Alertas"
          className={`${ICON_BUTTON} ${SQUARE}`}
        >
          <Bell size={20} />
          {alerts.length > 0 && (
            <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-bold leading-[18px] text-center">
              {alerts.length}
            </span>
          )}
        </button>
        {alertsOpen && (
          <div className={`${PANEL} w-80 max-w-[calc(100vw-1rem)] max-sm:-right-12`}>
            <p className="px-4 py-3 text-sm font-semibold text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800">Alertas</p>
            {alerts.length === 0 && (
              <p className="flex items-center gap-2 px-4 py-5 text-sm text-neutral-500 dark:text-neutral-400">
                <CheckCircle2 size={18} className="text-emerald-600" /> Nenhuma pendência no momento.
              </p>
            )}
            {alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                disabled={!alert.view}
                onClick={() => {
                  setAlertsOpen(false);
                  if (alert.view) onNavigate(alert.view);
                }}
                className={`${MENU_ROW} py-2.5`}
              >
                <span className={`w-2 h-2 shrink-0 rounded-full ${alert.type === 'warning' ? 'bg-amber-500' : 'bg-sky-500'}`} />
                <span className="flex-1">{alert.text}</span>
                {alert.view && <ChevronRight size={16} className="shrink-0 text-neutral-400" />}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setAlertsOpen(false); onOpenAnnouncements(); }}
              className={`${MENU_ROW} border-t border-neutral-200 dark:border-neutral-800`}
            >
              <Megaphone size={18} className="text-neutral-500" /> Comunicados oficiais
            </button>
          </div>
        )}
      </div>

      <div ref={userRef} className="relative">
        <button
          type="button"
          onClick={() => { setUserOpen(!userOpen); setAlertsOpen(false); }}
          aria-expanded={userOpen}
          aria-label={`Menu do usuário: ${userName}`}
          className={`${FOCUS} h-11 flex items-center gap-2 px-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors`}
        >
          <span className="w-9 h-9 rounded-full bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center">{initialsOf(userName)}</span>
          <ChevronDown size={16} className="hidden sm:block text-neutral-500" />
        </button>
        {userOpen && (
          <div className={`${PANEL} w-72 max-w-[calc(100vw-1rem)]`}>
            <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800">
              <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">{userName}</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">{currentUser?.role}</p>
            </div>
            <div className="sm:hidden">{userAction(themeLabel, ThemeIcon, onToggleTheme)}</div>
            {currentUser && userAction('Alterar senha', KeyRound, onChangePassword)}
            {canOpenSettings && userAction('Configurações e usuários', Settings, () => onNavigate('settings'))}
            {userAction('Suporte e ajuda', LifeBuoy, () => onNavigate('support'))}
            <a href={publicSiteUrl} className={MENU_ROW}>
              <ExternalLink size={18} className="text-neutral-500" /> Ir para o portal público
            </a>
            <button
              type="button"
              onClick={onLogout}
              className={`${FOCUS} w-full flex items-center gap-3 px-4 min-h-11 text-sm font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 border-t border-neutral-200 dark:border-neutral-800`}
            >
              <LogOut size={18} /> Sair do sistema
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
