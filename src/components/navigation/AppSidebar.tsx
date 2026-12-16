import React from 'react';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import type { View } from '../../types';
import { LogoCompass } from '../LogoCompass';
import { VersionBadge } from '../VersionBadge';
import { bestEffort } from '../../lib/logger';
import { NavItemButton } from './NavItemButton';
import { HOME_ITEM, type NavCategory, type NavItem } from './navigationItems';

interface AppSidebarProps {
  categories: NavCategory[];
  items: NavItem[];
  favorites: View[];
  activeView: View;
  institutionName?: string;
  badges: Partial<Record<View, number>>;
  maintenanceViews?: Partial<Record<View, boolean>>;
  mobileOpen: boolean;
  onMobileClose: () => void;
  onNavigate: (view: View) => void;
}

const COLLAPSED_KEY = 'gestao360-sidebar-collapsed';
const FOCUS = 'cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600';

const readCollapsed = (): boolean => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch (err) {
    bestEffort('armazenamento local indisponível; menu inicia aberto', err);
    return false;
  }
};

export const AppSidebar = ({
  categories, items, favorites, activeView, institutionName, badges, maintenanceViews, mobileOpen, onMobileClose, onNavigate,
}: AppSidebarProps) => {
  const [collapsed, setCollapsed] = React.useState(readCollapsed);
  const activeCategory = categories.find((c) => c.items.some((i) => i.id === activeView))?.id;
  const [openCategories, setOpenCategories] = React.useState<string[]>([]);
  const drawerRef = React.useRef<HTMLDivElement>(null);
  const onMobileCloseRef = React.useRef(onMobileClose);
  React.useEffect(() => { onMobileCloseRef.current = onMobileClose; }, [onMobileClose]);

  // Ao navegar, abre só a seção da tela atual para o menu não ficar longo
  React.useEffect(() => {
    if (activeCategory) setOpenCategories([activeCategory]);
  }, [activeCategory]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onMobileCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [mobileOpen]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, String(next));
    } catch (err) {
      bestEffort('armazenamento local indisponível; preferência do menu não será lembrada', err);
    }
  };

  const toggleCategory = (id: string) => {
    setOpenCategories((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const favoriteItems = favorites
    .map((view) => items.find((item) => item.id === view))
    .filter((item): item is NavItem => item !== undefined);

  const renderBody = (compact: boolean) => {
    const renderItem = (item: NavItem) => (
      <NavItemButton
        key={item.id}
        item={item}
        active={activeView === item.id}
        collapsed={compact}
        badge={badges[item.id]}
        inMaintenance={Boolean(maintenanceViews?.[item.id])}
        onClick={() => onNavigate(item.id)}
      />
    );

    return (
      <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
        {renderItem(HOME_ITEM)}

        {favoriteItems.length > 0 && (
          <div className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-0.5">
            {!compact && <p className="px-3 pb-1 text-xs font-semibold text-neutral-500 dark:text-neutral-400">Favoritos</p>}
            {favoriteItems.map(renderItem)}
          </div>
        )}

        {categories.map((category) => {
          const open = openCategories.includes(category.id);
          const CategoryIcon = category.icon;
          const pending = category.items.reduce((sum, item) => sum + (badges[item.id] || 0), 0);

          if (compact) {
            return (
              <div
                key={category.id}
                role="group"
                aria-label={category.label}
                className="mt-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-0.5"
              >
                {category.items.map(renderItem)}
              </div>
            );
          }

          return (
            <div key={category.id} className="mt-2">
              <button
                type="button"
                onClick={() => toggleCategory(category.id)}
                aria-expanded={open}
                className={`${FOCUS} w-full flex items-center gap-3 px-3 min-h-11 lg:min-h-10 rounded-lg text-sm font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors`}
              >
                <CategoryIcon size={18} className="shrink-0 text-neutral-500 dark:text-neutral-400" />
                <span className="text-left leading-snug">{category.label}</span>
                {!open && pending > 0 && <span role="img" aria-label="Há pendências" className="w-2 h-2 shrink-0 rounded-full bg-rose-600" />}
                <ChevronDown size={16} className={`ml-auto shrink-0 text-neutral-400 transition-transform ${open ? '' : '-rotate-90'}`} />
              </button>
              {open && (
                <div className="ml-4 pl-1 mt-0.5 space-y-0.5 border-l border-neutral-200 dark:border-neutral-800">
                  {category.items.map(renderItem)}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    );
  };

  const renderBrand = (compact: boolean) => (
    <button
      type="button"
      onClick={() => onNavigate('home')}
      aria-label="Gestão 360: ir para o início"
      className={`${FOCUS} flex items-center gap-3 min-w-0 text-left rounded-lg`}
    >
      <span className="shrink-0"><LogoCompass size={34} /></span>
      {!compact && (
        <span className="min-w-0">
          <span className="block text-base font-bold leading-tight text-neutral-900 dark:text-white">Gestão 360</span>
          {institutionName && (
            <span className="block text-xs text-neutral-500 dark:text-neutral-400 truncate" title={institutionName}>{institutionName}</span>
          )}
        </span>
      )}
    </button>
  );

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? 'Expandir menu' : 'Recolher menu';

  return (
    <>
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-dvh z-[46] bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 print:hidden ${collapsed ? 'w-[72px]' : 'w-64'}`}
      >
        <div className={`h-16 shrink-0 flex items-center border-b border-neutral-200 dark:border-neutral-800 ${collapsed ? 'justify-center' : 'px-4'}`}>
          {renderBrand(collapsed)}
        </div>
        {renderBody(collapsed)}
        <div className="shrink-0 p-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
          {!collapsed && <VersionBadge variant="footer" />}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={toggleLabel}
            title={toggleLabel}
            className={`${FOCUS} h-9 rounded-lg flex items-center justify-center text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white transition-colors ${collapsed ? 'w-full' : 'w-9'}`}
          >
            <ToggleIcon size={18} />
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="lg:hidden print:hidden fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-neutral-900/60" onClick={onMobileClose} aria-hidden="true" />
          <div
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="absolute inset-y-0 left-0 w-[300px] max-w-[85vw] bg-white dark:bg-neutral-900 shadow-2xl flex flex-col outline-none safe-pt safe-pb"
          >
            <div className="h-16 shrink-0 px-4 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800">
              {renderBrand(false)}
              <button
                type="button"
                onClick={onMobileClose}
                aria-label="Fechar menu"
                className={`${FOCUS} w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800`}
              >
                <X size={20} />
              </button>
            </div>
            {renderBody(false)}
            <div className="shrink-0 p-4 border-t border-neutral-200 dark:border-neutral-800">
              <VersionBadge variant="footer" />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
