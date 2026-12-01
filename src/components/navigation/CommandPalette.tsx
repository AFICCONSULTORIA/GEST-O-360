import React from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import type { View } from '../../types';
import { searchItems, type NavItem } from './navigationItems';

interface CommandPaletteProps {
  items: NavItem[];
  recentViews: View[];
  onNavigate: (view: View) => void;
  onClose: () => void;
}

export const CommandPalette = ({ items, recentViews, onNavigate, onClose }: CommandPaletteProps) => {
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  const results = React.useMemo(() => {
    if (query.trim()) return searchItems(items, query);
    const recents = recentViews
      .map((view) => items.find((item) => item.id === view))
      .filter((item): item is NavItem => item !== undefined);
    return [...recents, ...items.filter((item) => !recents.includes(item))];
  }, [items, query, recentViews]);

  React.useEffect(() => {
    const previous = document.activeElement;
    inputRef.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  React.useEffect(() => {
    listRef.current?.children[selected]?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((prev) => Math.min(prev + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && e.target === inputRef.current && results[selected]) {
      e.preventDefault();
      onNavigate(results[selected].id);
    } else if (e.key === 'Tab') {
      // Mantém o foco na busca: as opções são percorridas pelas setas
      e.preventDefault();
      inputRef.current?.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-neutral-900/60 p-3 sm:pt-[12vh] print:hidden"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={onKeyDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar no sistema"
        className="mx-auto w-full max-w-xl max-h-[70dvh] flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xl"
      >
        <div className="flex items-center gap-3 px-4 h-14 shrink-0 border-b border-neutral-200 dark:border-neutral-800">
          <Search size={20} className="shrink-0 text-neutral-500" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-activedescendant={results[selected] ? `command-palette-${results[selected].id}` : undefined}
            aria-label="Buscar no sistema"
            autoComplete="off"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelected(0); }}
            placeholder="Busque por tela ou assunto, ex.: combustível"
            className="flex-1 min-w-0 bg-transparent outline-none text-base text-neutral-900 dark:text-white placeholder:text-neutral-500"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-8 text-sm text-center text-neutral-500 dark:text-neutral-400">
            Nada encontrado para “{query}”. Tente outra palavra, como “contrato” ou “aluno”.
          </p>
        ) : (
          <ul ref={listRef} id="command-palette-list" role="listbox" aria-label="Resultados" className="overflow-y-auto p-2">
            {results.map((item, index) => {
              const Icon = item.icon;
              const isSelected = index === selected;
              return (
                <li
                  key={item.id}
                  id={`command-palette-${item.id}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseMove={() => setSelected(index)}
                  onClick={() => onNavigate(item.id)}
                  className={`flex items-center gap-3 px-3 min-h-11 rounded-lg cursor-pointer ${
                    isSelected ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200' : 'text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  <Icon size={18} className="shrink-0" />
                  <span className="text-sm font-medium truncate">{item.label}</span>
                  <span className="ml-auto shrink-0 text-xs text-neutral-500 dark:text-neutral-400">{item.categoryLabel}</span>
                  {isSelected && <CornerDownLeft size={14} className="shrink-0" />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
