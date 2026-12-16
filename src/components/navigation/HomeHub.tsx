import React from 'react';
import { AlertTriangle, ChevronRight, Search, Star, Wrench } from 'lucide-react';
import type { View } from '../../types';
import type { NavAlert, NavCategory, NavItem } from './navigationItems';

interface HomeHubProps {
  userName?: string;
  institutionName?: string;
  categories: NavCategory[];
  items: NavItem[];
  recentViews: View[];
  favorites: View[];
  alerts: NavAlert[];
  maintenanceViews?: Partial<Record<View, boolean>>;
  onNavigate: (view: View) => void;
  onToggleFavorite: (view: View) => void;
  onOpenSearch: () => void;
}

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  return hour < 18 ? 'Boa tarde' : 'Boa noite';
};

const HEADING = 'text-lg font-semibold text-neutral-900 dark:text-white mb-3';
const CARD = 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl';
const FOCUS = 'cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600';

export const HomeHub = ({
  userName, institutionName, categories, items, recentViews, favorites, alerts, maintenanceViews, onNavigate, onToggleFavorite, onOpenSearch,
}: HomeHubProps) => {
  const pick = (views: View[]) => views
    .map((view) => items.find((item) => item.id === view))
    .filter((item): item is NavItem => item !== undefined);
  const recentItems = pick(recentViews).slice(0, 4);
  const favoriteItems = pick(favorites);
  const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  const renderShortcuts = (title: string, list: NavItem[]) => (
    <section aria-label={title}>
      <h2 className={HEADING}>{title}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {list.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`${CARD} ${FOCUS} flex items-center gap-3 p-4 text-left hover:border-emerald-600 dark:hover:border-emerald-500 transition-colors`}
            >
              <span className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Icon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-900 dark:text-white leading-snug">
                  <span className="truncate">{item.label}</span>
                  {maintenanceViews?.[item.id] && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
                      <Wrench size={10} /> Manutenção
                    </span>
                  )}
                </span>
                <span className="block text-xs text-neutral-500 dark:text-neutral-400 truncate">{item.categoryLabel}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-white">
            {greeting()}{userName ? `, ${userName.split(' ')[0]}` : ''}
          </h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {[institutionName, today].filter(Boolean).join(', ')}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSearch}
          className={`${CARD} ${FOCUS} flex items-center gap-3 px-4 h-12 w-full md:w-80 text-sm text-neutral-500 dark:text-neutral-400 hover:border-emerald-600`}
        >
          <Search size={18} /> O que você precisa fazer?
        </button>
      </div>

      {alerts.length > 0 && (
        <section aria-label="Precisa da sua atenção">
          <h2 className={HEADING}>Precisa da sua atenção</h2>
          <div className={`${CARD} divide-y divide-neutral-200 dark:divide-neutral-800 overflow-hidden`}>
            {alerts.map((alert) => (
              <button
                key={alert.id}
                type="button"
                disabled={!alert.view}
                onClick={() => { if (alert.view) onNavigate(alert.view); }}
                className={`${FOCUS} w-full flex items-center gap-3 px-4 py-2 min-h-12 text-sm text-left font-medium text-neutral-800 dark:text-neutral-200 enabled:hover:bg-neutral-50 dark:enabled:hover:bg-neutral-800`}
              >
                <AlertTriangle size={18} className={`shrink-0 ${alert.type === 'warning' ? 'text-amber-600' : 'text-sky-600'}`} />
                <span className="flex-1">{alert.text}</span>
                {alert.view && <ChevronRight size={18} className="shrink-0 text-neutral-400" />}
              </button>
            ))}
          </div>
        </section>
      )}

      {favoriteItems.length > 0 && renderShortcuts('Favoritos', favoriteItems)}
      {recentItems.length > 0 && renderShortcuts('Continue de onde parou', recentItems)}

      <section aria-label="Todos os módulos">
        <h2 className={HEADING}>Todos os módulos</h2>
        <div className="columns-1 md:columns-2 xl:columns-3 gap-4">
          {categories.map((category) => {
            const CategoryIcon = category.icon;
            return (
              <div key={category.id} className={`${CARD} p-2 mb-4 break-inside-avoid`}>
                <h3 className="flex items-center gap-2 px-2 py-2 text-sm font-semibold text-neutral-900 dark:text-white">
                  <CategoryIcon size={18} className="text-emerald-700 dark:text-emerald-400" /> {category.label}
                </h3>
                <ul>
                  {category.items.map((item) => {
                    const Icon = item.icon;
                    const favorite = favorites.includes(item.id);
                    return (
                      <li key={item.id} className="group flex items-center rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800">
                        <button
                          type="button"
                          onClick={() => onNavigate(item.id)}
                          className={`${FOCUS} flex-1 min-w-0 flex items-center gap-3 px-2 min-h-11 lg:min-h-9 text-sm text-left rounded-lg text-neutral-700 dark:text-neutral-200`}
                        >
                          <Icon size={18} className="shrink-0 text-neutral-500 dark:text-neutral-400" />
                          <span className="truncate">{item.label}</span>
                          {maintenanceViews?.[item.id] && (
                            <span className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
                              <Wrench size={10} /> Manutenção
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(item.id)}
                          aria-pressed={favorite}
                          aria-label={`${favorite ? 'Remover dos' : 'Adicionar aos'} favoritos: ${item.label}`}
                          title={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                          className={`${FOCUS} w-11 h-11 lg:h-9 shrink-0 flex items-center justify-center rounded-lg text-neutral-400 hover:text-amber-500 ${
                            favorite ? '' : '[@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                          }`}
                        >
                          <Star size={16} className={favorite ? 'fill-amber-400 text-amber-500' : ''} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
