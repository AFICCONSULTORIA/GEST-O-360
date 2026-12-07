import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft } from 'lucide-react';
import {
  AUDIT_ACTION_COLORS,
  AuditActionType,
  AuditLogEntry,
  exportAuditCsv,
} from '../lib/arquivoMunicipalMeta';

interface ArquivoAuditViewProps {
  logs: AuditLogEntry[];
  initialSearch?: string;
  onBack: () => void;
}

export const ArquivoAuditView: React.FC<ArquivoAuditViewProps> = ({
  logs,
  initialSearch = '',
  onBack,
}) => {
  const [periodFilter, setPeriodFilter] = useState<'today' | '7d' | 'all'>('all');
  const [userFilter, setUserFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [query, setQuery] = useState<string>(initialSearch);
  const [onlyDenied, setOnlyDenied] = useState<boolean>(false);

  const users = useMemo(() => {
    const set = new Set<string>();
    for (const row of logs) {
      if (row.who) set.add(row.who);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [logs]);

  const anomaly = useMemo(() => {
    const tenMinAgo = Date.now() - 10 * 60 * 1000;
    const downloadsByUser = new Map<string, number>();
    for (const row of logs) {
      if (row.action === 'Baixou' && row.timestamp >= tenMinAgo) {
        downloadsByUser.set(row.who, (downloadsByUser.get(row.who) || 0) + 1);
      }
    }
    for (const [who, count] of downloadsByUser.entries()) {
      if (count >= 10) {
        return { who, message: `${count} downloads nos últimos minutos pelo usuário ${who}, acima do padrão habitual.` };
      }
    }
    const denied = logs.find((row) => row.action === 'Acesso negado');
    if (denied) {
      return {
        who: denied.who,
        message: `Tentativa de acesso negado registrada para ${denied.who} em "${denied.file}" (${denied.when}).`,
      };
    }
    return null;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const q = query.trim().toLowerCase();

    return logs.filter((row) => {
      if (periodFilter === 'today' && row.timestamp < startOfToday.getTime()) return false;
      if (periodFilter === '7d' && row.timestamp < sevenDaysAgo) return false;
      if (userFilter !== 'all' && row.who !== userFilter) return false;
      if (actionFilter !== 'all' && row.action !== actionFilter) return false;
      if (onlyDenied && row.action !== 'Acesso negado') return false;
      if (q) {
        const hay = `${row.file} ${row.protocol} ${row.detail} ${row.who}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, periodFilter, userFilter, actionFilter, onlyDenied, query]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F8] dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      {/* Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-neutral-200/80 dark:border-neutral-800">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 flex items-center gap-1.5 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
        >
          <ChevronLeft size={15} />
          <span>Arquivos</span>
        </button>

        <h1 className="m-0 text-lg font-black flex-1 min-w-[200px] text-neutral-900 dark:text-white">
          Auditoria e logs
        </h1>

        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => exportAuditCsv(filteredLogs)}
            className="h-10 px-4 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
          >
            Relatório PDF assinado
          </button>
        </div>
      </header>

      <div className="p-5 sm:p-7 flex flex-col gap-4">
        {anomaly && (
          <div className="flex gap-3 items-start bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900 text-rose-800 dark:text-rose-200 rounded-2xl px-4 py-3.5 text-xs sm:text-sm leading-relaxed flex-wrap">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="flex-1 min-w-[280px]">
              <strong>Alerta automático:</strong> {anomaly.message}
            </span>
            <button
              type="button"
              onClick={() => setUserFilter(anomaly.who)}
              className="text-rose-700 dark:text-rose-300 font-bold underline cursor-pointer"
            >
              Analisar
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap gap-2 items-center">
          <select
            aria-label="Período"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as 'today' | '7d' | 'all')}
            className={`h-9 px-3 rounded-xl text-xs font-semibold cursor-pointer outline-none ${
              periodFilter !== 'all'
                ? 'border border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                : 'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200'
            }`}
          >
            <option value="all">Período: todo histórico</option>
            <option value="today">Período: hoje</option>
            <option value="7d">Período: últimos 7 dias</option>
          </select>

          <select
            aria-label="Usuário"
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="h-9 px-3 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 rounded-xl text-xs font-semibold cursor-pointer outline-none"
          >
            <option value="all">Usuário: todos</option>
            {users.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            aria-label="Ação"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-9 px-3 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 rounded-xl text-xs font-semibold cursor-pointer outline-none"
          >
            <option value="all">Ação: todas</option>
            {(Object.keys(AUDIT_ACTION_COLORS) as AuditActionType[]).map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por arquivo ou protocolo..."
            className="h-9 px-3 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white rounded-xl text-xs outline-none focus:border-blue-500 min-w-[220px]"
          />

          <button
            type="button"
            onClick={() => setOnlyDenied((prev) => !prev)}
            className={`h-9 px-3 rounded-xl text-xs font-bold cursor-pointer ${
              onlyDenied
                ? 'border border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                : 'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200'
            }`}
          >
            Só acessos negados
          </button>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs overflow-x-auto">
          <div className="min-w-[960px]">
            <div className="grid grid-cols-[135px_180px_130px_minmax(0,2fr)_minmax(0,2fr)_140px] gap-3 px-4 py-3 text-[11px] font-black text-neutral-400 dark:text-neutral-500 uppercase tracking-wider border-b border-neutral-100 dark:border-neutral-800">
              <span>Data e hora</span>
              <span>Usuário</span>
              <span>Ação</span>
              <span>Arquivo</span>
              <span>Detalhe</span>
              <span>Origem</span>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Nenhum registro de auditoria encontrado para os filtros selecionados.
              </div>
            ) : (
              filteredLogs.map((row) => {
                const tone = AUDIT_ACTION_COLORS[row.action] || AUDIT_ACTION_COLORS.Visualizou;
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-[135px_180px_130px_minmax(0,2fr)_minmax(0,2fr)_140px] gap-3 items-center px-4 py-3 border-b border-neutral-100 dark:border-neutral-800/80 text-xs sm:text-[13px] min-h-[52px]"
                  >
                    <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">{row.when}</span>
                    <span className="flex flex-col min-w-0">
                      <span className="font-bold text-neutral-900 dark:text-white truncate">{row.who}</span>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">{row.dept}</span>
                    </span>
                    <span
                      className="justify-self-start px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                      style={{ backgroundColor: tone.bg, color: tone.fg }}
                    >
                      {row.action}
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="font-medium text-neutral-800 dark:text-neutral-100 truncate">{row.file}</span>
                      <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 truncate">{row.protocol}</span>
                    </span>
                    <span className="text-neutral-600 dark:text-neutral-300">{row.detail}</span>
                    <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400 truncate">{row.origin}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <p className="m-0 text-xs text-neutral-500 dark:text-neutral-400">
          Registros somente leitura: nem administradores podem alterar ou apagar. Cada ação de abertura,
          download, envio, bloqueio, edição ou exclusão fica gravada cronologicamente.
        </p>
      </div>
    </div>
  );
};
