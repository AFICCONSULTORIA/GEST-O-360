import React from 'react';
import { AlertTriangle, Clock, Search, UserCheck } from 'lucide-react';
import {
  SupportCaseWithAssignment,
  SupportQueueFilter,
  isCaseSlaAtRisk
} from '../../../lib/api/supportDesk';

interface SupportDeskQueueColumnProps {
  cases: SupportCaseWithAssignment[];
  selectedCaseId: string | null;
  onSelectCase: (item: SupportCaseWithAssignment) => void;
  filter: SupportQueueFilter;
  onFilterChange: (next: SupportQueueFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isLoading: boolean;
}

const FILTER_TABS: Array<{ id: SupportQueueFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'meus', label: 'Meus' },
  { id: 'sem_dono', label: 'Sem dono' },
  { id: 'vencendo', label: 'Vencendo' },
  { id: 'aguardando_usuario', label: 'Aguardando' }
];

const PRIORITY_BADGE: Record<string, string> = {
  critica: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
  alta: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  media: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  baixa: 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
};

export const SupportDeskQueueColumn: React.FC<SupportDeskQueueColumnProps> = ({
  cases,
  selectedCaseId,
  onSelectCase,
  filter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  isLoading
}) => {
  return (
    <div className="lg:col-span-3 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm flex flex-col max-h-[740px] overflow-hidden">
      <div className="p-3.5 border-b border-neutral-100 dark:border-neutral-800 space-y-2.5">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Protocolo, prefeitura, assunto..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onFilterChange(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
        {isLoading ? (
          <div className="p-6 text-center text-xs text-neutral-400">Carregando fila...</div>
        ) : cases.length === 0 ? (
          <div className="p-6 text-center text-xs text-neutral-400">
            Nenhum chamado nesta fila.
          </div>
        ) : (
          cases.map((item) => {
            const atRisk = isCaseSlaAtRisk(item);
            const selected = item.id === selectedCaseId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectCase(item)}
                className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                  selected
                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10'
                    : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[10px] font-black text-emerald-700 dark:text-emerald-400">
                    {item.protocol}
                  </span>
                  <div className="flex items-center gap-1">
                    {atRisk && (
                      <span
                        title="Prazo SLA próximo ou vencido"
                        className="text-rose-600 dark:text-rose-400"
                      >
                        <AlertTriangle size={12} />
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                        PRIORITY_BADGE[item.priority] || PRIORITY_BADGE.media
                      }`}
                    >
                      {item.priority}
                    </span>
                  </div>
                </div>

                <p className="text-xs font-bold text-neutral-900 dark:text-white line-clamp-1">
                  {item.subject}
                </p>

                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {item.institution_name || item.institution_id} · {item.requester_name}
                </p>

                <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-0.5">
                  <span className="inline-flex items-center gap-1 truncate">
                    <UserCheck size={10} />
                    {item.assigned_agent_name || 'Sem dono'}
                  </span>
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Clock size={10} />
                    {new Date(item.updated_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
