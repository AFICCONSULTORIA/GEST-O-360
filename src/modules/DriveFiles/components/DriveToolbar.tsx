import React, { useState } from 'react';
import { ArrowUpDown, LayoutGrid, List as ListIcon, Search, SlidersHorizontal, Tag, X } from 'lucide-react';
import { countActiveFilters, DateRangeFilter, DEFAULT_FILTERS, FileFilters, SortOption } from '../lib/driveFilters';

interface DriveToolbarProps {
  filters: FileFilters;
  onChange: (patch: Partial<FileFilters>) => void;
  viewMode: 'list' | 'grid';
  onViewModeChange: (mode: 'list' | 'grid') => void;
  uploaders: string[];
  allTags: string[];
}

const TYPE_OPTIONS = [
  { id: 'all', label: 'Todos' },
  { id: 'pdf', label: 'PDF' },
  { id: 'image', label: 'Imagens' },
  { id: 'sheet', label: 'Planilhas' },
  { id: 'doc', label: 'Docs' }
] as const;

const selectClass =
  'w-full px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-bold text-neutral-800 dark:text-neutral-100 cursor-pointer';
const labelClass = 'block text-[10px] font-black uppercase tracking-wider text-neutral-400 mb-1';

/** Busca global, filtro por tipo, filtros avançados e alternância lista/grade. */
export const DriveToolbar: React.FC<DriveToolbarProps> = ({
  filters,
  onChange,
  viewMode,
  onViewModeChange,
  uploaders,
  allTags
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const activeCount = countActiveFilters(filters);

  return (
    <>
      <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={filters.searchTerm}
            onChange={(e) => onChange({ searchTerm: e.target.value })}
            placeholder="Buscar em todas as pastas por nome, #etiqueta, descrição ou servidor..."
            aria-label="Buscar arquivos e pastas"
            className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-800/50 text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
          {filters.searchTerm && (
            <button
              type="button"
              onClick={() => onChange({ searchTerm: '' })}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/60 p-0.5 text-[11px] font-bold">
            {TYPE_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange({ typeFilter: t.id })}
                aria-pressed={filters.typeFilter === t.id}
                className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  filters.typeFilter === t.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-white dark:hover:bg-neutral-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showAdvanced || activeCount > 0
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>Filtros</span>
            {activeCount > 0 && <span className="px-1.5 rounded-md bg-blue-600 text-white text-[10px] font-black">{activeCount}</span>}
          </button>

          <div className="inline-flex items-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/60 p-0.5">
            {(['list', 'grid'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onViewModeChange(mode)}
                title={mode === 'list' ? 'Lista' : 'Grade'}
                aria-label={mode === 'list' ? 'Exibir em lista' : 'Exibir em grade'}
                aria-pressed={viewMode === mode}
                className={`p-2 rounded-lg cursor-pointer transition-colors ${
                  viewMode === mode
                    ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {mode === 'list' ? <ListIcon size={14} /> : <LayoutGrid size={14} />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showAdvanced && (
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelClass} htmlFor="drive-filter-date">Período de Envio</label>
            <select
              id="drive-filter-date"
              value={filters.dateFilter}
              onChange={(e) => onChange({ dateFilter: e.target.value as DateRangeFilter })}
              className={selectClass}
            >
              <option value="all">Qualquer data</option>
              <option value="today">Hoje</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d">Últimos 30 dias</option>
              <option value="year">Este ano</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="drive-filter-uploader">Enviado por</label>
            <select
              id="drive-filter-uploader"
              value={filters.uploaderFilter}
              onChange={(e) => onChange({ uploaderFilter: e.target.value })}
              className={selectClass}
            >
              <option value="all">Todos os servidores</option>
              {uploaders.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="drive-filter-sort">Ordenação</label>
            <div className="relative">
              <ArrowUpDown size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
              <select
                id="drive-filter-sort"
                value={filters.sortBy}
                onChange={(e) => onChange({ sortBy: e.target.value as SortOption })}
                className={`${selectClass} pl-8`}
              >
                <option value="newest">Mais recentes</option>
                <option value="oldest">Mais antigos</option>
                <option value="largest">Maior tamanho</option>
                <option value="name">Nome (A–Z)</option>
              </select>
            </div>
          </div>

          {allTags.length > 0 && (
            <div className="sm:col-span-3 flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 inline-flex items-center gap-1 mr-1">
                <Tag size={11} /> Etiquetas:
              </span>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onChange({ tagFilter: filters.tagFilter === tag ? '' : tag })}
                  aria-pressed={filters.tagFilter === tag}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    filters.tagFilter === tag
                      ? 'bg-blue-600 text-white'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          {activeCount > 0 && (
            <div className="sm:col-span-3 flex justify-end">
              <button
                type="button"
                onClick={() => onChange({ ...DEFAULT_FILTERS, sortBy: filters.sortBy })}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 dark:text-rose-400 cursor-pointer"
              >
                Limpar todos os filtros ({activeCount})
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
};
