import React from 'react';
import {
  ArrowDownUp,
  CheckSquare,
  LayoutGrid,
  LayoutList,
  MoveRight,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { DriveFileRecord } from '../../../lib/api/driveFiles';
import { AccessLevel, DocumentStatus, SidebarFilter } from '../lib/arquivoMunicipalMeta';

interface ArquivoFilterBarProps {
  sidebarFilter: SidebarFilter;
  checkedFiles: DriveFileRecord[];
  typeFilter: string;
  statusFilter: string;
  accessFilter: string;
  ownerFilter: string;
  owners: string[];
  hasActiveFilters: boolean;
  sortBy: 'date' | 'name';
  viewMode: 'list' | 'grid';
  onTypeFilterChange: (v: string) => void;
  onStatusFilterChange: (v: string) => void;
  onAccessFilterChange: (v: string) => void;
  onOwnerFilterChange: (v: string) => void;
  onClearFilters: () => void;
  onToggleSort: () => void;
  onChangeViewMode: (mode: 'list' | 'grid') => void;
  onMoveMultiple: (files: DriveFileRecord[]) => void;
  onToggleStarMultiple: (files: DriveFileRecord[], starred: boolean) => void;
  canDeleteFiles?: boolean;
  onDeleteMultiple: (files: DriveFileRecord[]) => void;
  onClearChecked: () => void;
}

export const ArquivoFilterBar: React.FC<ArquivoFilterBarProps> = ({
  sidebarFilter,
  checkedFiles,
  typeFilter,
  statusFilter,
  accessFilter,
  ownerFilter,
  owners,
  hasActiveFilters,
  sortBy,
  viewMode,
  onTypeFilterChange,
  onStatusFilterChange,
  onAccessFilterChange,
  onOwnerFilterChange,
  onClearFilters,
  onToggleSort,
  onChangeViewMode,
  onMoveMultiple,
  onToggleStarMultiple,
  canDeleteFiles = false,
  onDeleteMultiple,
  onClearChecked,
}) => {
  const selectClass =
    'h-9 px-3 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 rounded-xl text-xs font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer outline-none focus:border-blue-500';

  return (
    <>
      {checkedFiles.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-blue-600 text-white shadow-md">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <CheckSquare size={16} />
            <span>{checkedFiles.length} arquivo(s) selecionado(s)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sidebarFilter !== 'trash' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onMoveMultiple(checkedFiles);
                    onClearChecked();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MoveRight size={13} />
                  <span>Mover</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleStarMultiple(checkedFiles, true);
                    onClearChecked();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Star size={13} />
                  <span>Favoritar</span>
                </button>
              </>
            )}
            {canDeleteFiles && (
              <button
                type="button"
                onClick={() => {
                  onDeleteMultiple(checkedFiles);
                  onClearChecked();
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>{sidebarFilter === 'trash' ? 'Excluir definitivamente' : 'Lixeira'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClearChecked}
              className="p-1.5 rounded-xl hover:bg-white/20 cursor-pointer"
              title="Desmarcar todos"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar por tipo"
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            className={selectClass}
          >
            <option value="all">Tipo: todos</option>
            <option value="PDF">Tipo: PDF</option>
            <option value="DOCX">Tipo: DOCX</option>
            <option value="XLSX">Tipo: XLSX</option>
            <option value="IMG">Tipo: Imagem</option>
          </select>

          <select
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className={selectClass}
          >
            <option value="all">Status: todos</option>
            {(['Em edição', 'Publicado', 'Assinado', 'Rascunho', 'Em revisão'] as DocumentStatus[]).map((st) => (
              <option key={st} value={st}>
                Status: {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por nível de acesso"
            value={accessFilter}
            onChange={(e) => onAccessFilterChange(e.target.value)}
            className={selectClass}
          >
            <option value="all">Acesso: todos</option>
            {(['Público', 'Restrito', 'Sigiloso'] as AccessLevel[]).map((acc) => (
              <option key={acc} value={acc}>
                Acesso: {acc}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por responsável"
            value={ownerFilter}
            onChange={(e) => onOwnerFilterChange(e.target.value)}
            className={selectClass}
          >
            <option value="all">Responsável: todos</option>
            {owners.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="h-9 px-3 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 inline-flex items-center gap-1 cursor-pointer"
            >
              <X size={13} />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSort}
            className="h-9 px-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:border-blue-400 inline-flex items-center gap-1.5 cursor-pointer"
            title="Alternar ordenação (Data / Nome)"
          >
            <ArrowDownUp size={13} />
            <span>{sortBy === 'name' ? 'Nome' : 'Recentes'}</span>
          </button>

          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-2xs"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('list')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
              title="Visualização em lista"
            >
              <LayoutList size={14} />
              <span className="hidden sm:inline">Lista</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('grid')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
              title="Visualização em grade"
            >
              <LayoutGrid size={14} />
              <span className="hidden sm:inline">Grade</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
