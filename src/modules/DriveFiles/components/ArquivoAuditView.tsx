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
    <div className="min-h-screen flex flex-col bg-[#EEF1F4] text-[#14202B]">
      {/* Header */}
      <header className="flex flex-wrap items-center gap-4 px-5 sm:px-7 py-3.5 bg-white border-b border-[#DDE3E8]">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-[#1F4E9C] hover:text-[#163A75] min-h-[44px] cursor-pointer font-medium"
        >
          <ChevronLeft size={16} />
          <span>Arquivos</span>
        </button>

        <h1 className="m-0 text-xl font-semibold flex-1 min-w-[200px]">Auditoria e logs</h1>

        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => exportAuditCsv(filteredLogs)}
            className="h-11 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm cursor-pointer"
          >
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-11 px-4 border border-[#C9D2DA] bg-white hover:bg-[#F7F9FA] rounded-lg text-sm cursor-pointer"
          >
            Relatório PDF assinado
          </button>
        </div>
      </header>

      <div className="p-5 sm:p-7 flex flex-col gap-4">
        {anomaly && (
          <div className="flex gap-3 items-start bg-[#FBE3E1] text-[#7A1E14] rounded-[10px] px-4 py-3.5 text-sm leading-relaxed flex-wrap">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <span className="flex-1 min-w-[280px]">
              <strong>Alerta automático:</strong> {anomaly.message}
            </span>
            <button
              type="button"
              onClick={() => setUserFilter(anomaly.who)}
              className="text-[#7A1E14] font-semibold underline cursor-pointer"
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
            className={`h-9 px-3 rounded-full text-[13px] cursor-pointer outline-none ${
              periodFilter !== 'all'
                ? 'border border-[#1F4E9C] bg-[#EAF1FB] text-[#163A75] font-semibold'
                : 'border border-[#C9D2DA] bg-white text-[#14202B]'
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
            className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] cursor-pointer outline-none"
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
            className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] cursor-pointer outline-none"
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
            className="h-9 px-3 border border-[#C9D2DA] bg-white rounded-full text-[13px] outline-none focus:border-[#1F4E9C] min-w-[220px]"
          />

          <button
            type="button"
            onClick={() => setOnlyDenied((prev) => !prev)}
            className={`h-9 px-3 rounded-full text-[13px] cursor-pointer ${
              onlyDenied
                ? 'border border-[#7A1E14] bg-[#FBE3E1] text-[#7A1E14] font-semibold'
                : 'border border-[#C9D2DA] bg-white text-[#14202B]'
            }`}
          >
            Só acessos negados
          </button>
        </div>

        {/* Table */}
        <div className="bg-white border border-[#DDE3E8] rounded-[10px] overflow-x-auto">
          <div className="min-w-[960px]">
            <div className="grid grid-cols-[135px_180px_130px_minmax(0,2fr)_minmax(0,2fr)_140px] gap-3 px-4 py-3 text-xs font-semibold text-[#5B6773] uppercase tracking-[0.04em] border-b border-[#DDE3E8]">
              <span>Data e hora</span>
              <span>Usuário</span>
              <span>Ação</span>
              <span>Arquivo</span>
              <span>Detalhe</span>
              <span>Origem</span>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#5B6773]">
                Nenhum registro de auditoria encontrado para os filtros selecionados.
              </div>
            ) : (
              filteredLogs.map((row) => {
                const tone = AUDIT_ACTION_COLORS[row.action] || AUDIT_ACTION_COLORS.Visualizou;
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-[135px_180px_130px_minmax(0,2fr)_minmax(0,2fr)_140px] gap-3 items-center px-4 py-3 border-b border-[#EEF1F4] text-[13.5px] min-h-[52px]"
                  >
                    <span className="font-mono text-[12.5px] text-[#3A4652]">{row.when}</span>
                    <span className="flex flex-col min-w-0">
                      <span className="font-medium truncate">{row.who}</span>
                      <span className="text-xs text-[#5B6773] truncate">{row.dept}</span>
                    </span>
                    <span
                      className="justify-self-start px-2.5 py-0.5 rounded-full text-xs font-semibold"
                      style={{ backgroundColor: tone.bg, color: tone.fg }}
                    >
                      {row.action}
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="truncate">{row.file}</span>
                      <span className="font-mono text-xs text-[#5B6773] truncate">{row.protocol}</span>
                    </span>
                    <span className="text-[#3A4652]">{row.detail}</span>
                    <span className="font-mono text-xs text-[#3A4652] truncate">{row.origin}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <p className="m-0 text-[12.5px] text-[#5B6773]">
          Registros somente leitura: nem administradores podem alterar ou apagar. Cada ação de abertura,
          download, envio, bloqueio, edição ou exclusão fica gravada cronologicamente.
        </p>
      </div>
    </div>
  );
};
