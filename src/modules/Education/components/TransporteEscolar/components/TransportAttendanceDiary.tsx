import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ClipboardList,
  Download,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { transportService } from '../services/transportService';
import type { SchoolRoute, TransportDiaryEntry } from '../types';

interface TransportAttendanceDiaryProps {
  institutionId: string;
  routes: SchoolRoute[];
}

function getIsoDateOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function formatBrDate(iso: string): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function formatBrTime(iso?: string | null): string {
  if (!iso) return '--:--';
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

export const TransportAttendanceDiary: React.FC<TransportAttendanceDiaryProps> = ({
  institutionId,
  routes,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [startDate, setStartDate] = useState<string>(today);
  const [endDate, setEndDate] = useState<string>(today);
  const [routeFilter, setRouteFilter] = useState<string>('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'ida' | 'volta'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'presente' | 'faltou'>('all');
  const [search, setSearch] = useState<string>('');
  const [entries, setEntries] = useState<TransportDiaryEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const loadDiary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await transportService.loadAttendanceDiary(institutionId, startDate, endDate);
      setEntries(data);
    } finally {
      setLoading(false);
    }
  }, [institutionId, startDate, endDate]);

  useEffect(() => {
    loadDiary();
  }, [loadDiary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      if (routeFilter && item.route_id !== routeFilter) return false;
      if (directionFilter !== 'all' && item.direction !== directionFilter) return false;
      const isPresent = item.status === 'embarcou' || item.status === 'desembarcou';
      if (statusFilter === 'presente' && !isPresent) return false;
      if (statusFilter === 'faltou' && item.status !== 'faltou') return false;
      if (q) {
        const match =
          item.student_name.toLowerCase().includes(q) ||
          item.school_name.toLowerCase().includes(q) ||
          item.route_name.toLowerCase().includes(q) ||
          item.driver_name.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [entries, routeFilter, directionFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const present = filtered.filter(
      (e) => e.status === 'embarcou' || e.status === 'desembarcou'
    ).length;
    const absent = filtered.filter((e) => e.status === 'faltou').length;
    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, absent, rate };
  }, [filtered]);

  const handleExportCsv = () => {
    const header = [
      'Data',
      'Hora',
      'Aluno',
      'Escola',
      'Linha',
      'Sentido',
      'Ponto de Embarque',
      'Ônibus',
      'Motorista/Responsável',
      'Situação',
    ];
    const rows = filtered.map((e) => [
      formatBrDate(e.trip_date),
      formatBrTime(e.recorded_at),
      e.student_name,
      e.school_name,
      `${e.route_code} - ${e.route_name}`,
      e.direction === 'ida' ? 'Ida' : 'Volta',
      e.stop_name,
      e.bus_prefix,
      e.recorded_by,
      e.status === 'faltou' ? 'Faltou' : 'Presente',
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diario-transporte-${startDate}-a-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white dark:bg-neutral-900 p-5 sm:p-6 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-neutral-900 dark:text-white flex items-center gap-2">
            <ClipboardList size={18} className="text-indigo-600" />
            Diário de Frequência do Transporte Escolar
          </h3>
          <p className="text-xs text-neutral-500">
            Registro automático de presenças (✓) e faltas (✕) enviadas pelos motoristas para controle da Secretaria de Educação.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadDiary}
            className="px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={13} />
            Exportar Excel (CSV)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Printer size={13} />
            Imprimir
          </button>
        </div>
      </div>

      {/* KPIs do Diário */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-100 dark:border-neutral-800">
          <p className="text-[10px] font-black uppercase text-neutral-400">Registros no Período</p>
          <p className="text-2xl font-black text-neutral-900 dark:text-white mt-0.5">{stats.total}</p>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-800">
          <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">
            Presenças (✓)
          </p>
          <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
            {stats.present}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200/60 dark:border-rose-800">
          <p className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-300">
            Faltas (✕)
          </p>
          <p className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-0.5">{stats.absent}</p>
        </div>
        <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-800">
          <p className="text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-300">
            Frequência Geral
          </p>
          <p className="text-2xl font-black text-indigo-700 dark:text-indigo-300 mt-0.5">
            {stats.rate}%
          </p>
        </div>
      </div>

      {/* Filtros Rápidos + Período */}
      <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase text-neutral-400 mr-1 flex items-center gap-1">
              <Calendar size={11} /> Período:
            </span>
            {[
              { label: 'Hoje', start: today, end: today },
              { label: 'Últimos 7 dias', start: getIsoDateOffset(6), end: today },
              { label: 'Últimos 30 dias', start: getIsoDateOffset(29), end: today },
            ].map((preset) => {
              const active = startDate === preset.start && endDate === preset.end;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setStartDate(preset.start);
                    setEndDate(preset.end);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-all ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
            />
            <span className="text-neutral-400 font-bold">até</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar aluno, escola ou motorista..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
            />
          </div>

          <select
            value={routeFilter}
            onChange={(e) => setRouteFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
          >
            <option value="">Todas as Linhas</option>
            {routes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} — {r.name}
              </option>
            ))}
          </select>

          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value as 'all' | 'ida' | 'volta')}
            className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
          >
            <option value="all">Ida e Volta</option>
            <option value="ida">Somente Ida</option>
            <option value="volta">Somente Volta</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'presente' | 'faltou')}
            className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
          >
            <option value="all">Todos (Presentes e Faltas)</option>
            <option value="presente">Somente Presentes (✓)</option>
            <option value="faltou">Somente Faltas (✕)</option>
          </select>
        </div>
      </div>

      {/* Tabela Oficial do Diário */}
      <div className="overflow-x-auto">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-neutral-400">
            <RefreshCw size={15} className="animate-spin" />
            Carregando registros do diário...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <p className="text-sm font-bold text-neutral-500">
              Nenhum registro de chamada encontrado neste período.
            </p>
            <p className="text-xs text-neutral-400">
              Assim que o motorista marcar ✓ (Presente) ou ✕ (Faltou) na aba "Chamada do Motorista", os dados aparecem automaticamente aqui.
            </p>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-100 dark:border-neutral-800 text-neutral-400 uppercase font-black">
                <th className="py-3 pr-4">Data / Hora</th>
                <th className="py-3 pr-4">Aluno & Escola</th>
                <th className="py-3 pr-4">Linha & Sentido</th>
                <th className="py-3 pr-4">Motorista / Veículo</th>
                <th className="py-3 text-right">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filtered.map((entry) => {
                const isPresent = entry.status === 'embarcou' || entry.status === 'desembarcou';
                return (
                  <tr key={entry.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/30">
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <p className="font-black text-neutral-900 dark:text-white">
                        {formatBrDate(entry.trip_date)}
                      </p>
                      <p className="text-[11px] text-neutral-400 font-mono">
                        {formatBrTime(entry.recorded_at)}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-bold text-neutral-900 dark:text-white">{entry.student_name}</p>
                      <p className="text-[11px] text-neutral-500">
                        {entry.school_name} • {entry.stop_name}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-bold text-indigo-600 dark:text-indigo-400">
                        {entry.route_code} — {entry.route_name}
                      </p>
                      <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-[10px] font-black uppercase text-neutral-600 dark:text-neutral-300">
                        {entry.direction === 'ida' ? 'Ida (Casa → Escola)' : 'Volta (Escola → Casa)'}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-neutral-800 dark:text-neutral-200">
                        {entry.recorded_by}
                      </p>
                      <p className="text-[11px] text-neutral-400">{entry.bus_prefix}</p>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {isPresent ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
                          <Check size={13} strokeWidth={3} />
                          Presente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] font-black">
                          <X size={13} strokeWidth={3} />
                          Faltou
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
