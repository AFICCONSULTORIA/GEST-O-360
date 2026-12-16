import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Landmark,
  Copy,
  Check,
  Sliders,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { Institution } from '../../types';
import {
  buildLdoLoaIbsNote,
  simulateMunicipalIbsRevenue,
} from '../../utils/ibsRevenueProjection';

interface IbsRevenueProjectionPanelProps {
  currentInstitution?: Institution | null;
}

const formatBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const formatCompactBRL = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(v);

const SCENARIO_PRESETS = [
  { label: 'Município Consumidor (+12%)', shift: 12, growth: 2.5 },
  { label: 'Equilíbrio Neutro (0%)', shift: 0, growth: 2.0 },
  { label: 'Polo Produtor / Agro (-8%)', shift: -8, growth: 2.0 },
];

export const IbsRevenueProjectionPanel: React.FC<IbsRevenueProjectionPanelProps> = ({
  currentInstitution,
}) => {
  const [annualIssRevenue, setAnnualIssRevenue] = useState<number>(3_500_000);
  const [annualIcmsQuotaRevenue, setAnnualIcmsQuotaRevenue] = useState<number>(14_500_000);
  const [destinationShiftPct, setDestinationShiftPct] = useState<number>(10);
  const [annualRealGrowthPct, setAnnualRealGrowthPct] = useState<number>(2.5);
  const [ibsMunicipalRatePct, setIbsMunicipalRatePct] = useState<number>(3.0);
  const [copiedNote, setCopiedNote] = useState<boolean>(false);

  const input = useMemo(
    () => ({
      annualIssRevenue,
      annualIcmsQuotaRevenue,
      destinationShiftPct,
      annualRealGrowthPct,
      ibsMunicipalRatePct,
    }),
    [
      annualIssRevenue,
      annualIcmsQuotaRevenue,
      destinationShiftPct,
      annualRealGrowthPct,
      ibsMunicipalRatePct,
    ]
  );

  const result = useMemo(() => simulateMunicipalIbsRevenue(input), [input]);

  const handleCopyLdoNote = () => {
    const note = buildLdoLoaIbsNote(currentInstitution?.name, input, result);
    navigator.clipboard?.writeText(note);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Painel */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/20 shrink-0">
              <TrendingUp size={22} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-white">
                Projeção de Receita Municipal — ISS + ICMS → IBS no Destino (2026–2033)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Planejamento orçamentário LDO/LOA conforme cronograma de transição da EC nº 132/2023 e LC nº 214/2025.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {SCENARIO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setDestinationShiftPct(preset.shift);
                  setAnnualRealGrowthPct(preset.growth);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                  destinationShiftPct === preset.shift
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {preset.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleCopyLdoNote}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {copiedNote ? <Check size={13} /> : <Copy size={13} />}
              {copiedNote ? 'Nota LDO/LOA Copiada!' : 'Copiar Nota LDO/LOA'}
            </button>
          </div>
        </div>

        {/* Parâmetros de Entrada */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              ISS Próprio Anual Atual (R$)
            </label>
            <input
              type="number"
              min={0}
              step={100000}
              value={annualIssRevenue}
              onChange={(e) => setAnnualIssRevenue(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold text-neutral-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Cota-Parte ICMS Anual (R$)
            </label>
            <input
              type="number"
              min={0}
              step={250000}
              value={annualIcmsQuotaRevenue}
              onChange={(e) => setAnnualIcmsQuotaRevenue(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold text-neutral-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mb-1">
              Efeito Destino ({destinationShiftPct >= 0 ? '+' : ''}
              {destinationShiftPct}%)
            </label>
            <input
              type="range"
              min={-25}
              max={35}
              step={1}
              value={destinationShiftPct}
              onChange={(e) => setDestinationShiftPct(Number(e.target.value))}
              className="w-full accent-indigo-600 mt-2"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Crescimento Real ({annualRealGrowthPct.toFixed(1)}% a.a.)
            </label>
            <input
              type="range"
              min={0}
              max={8}
              step={0.5}
              value={annualRealGrowthPct}
              onChange={(e) => setAnnualRealGrowthPct(Number(e.target.value))}
              className="w-full accent-emerald-600 mt-2"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Alíquota Ref. IBS Municipal (%)
            </label>
            <input
              type="number"
              min={0.5}
              max={10}
              step={0.1}
              value={ibsMunicipalRatePct}
              onChange={(e) => setIbsMunicipalRatePct(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold text-neutral-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* KPIs Consolidados */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
            Base Atual (ISS + Cota ICMS)
          </span>
          <p className="text-2xl font-black text-neutral-900 dark:text-white font-mono mt-1">
            {formatCompactBRL(result.baseTotalRevenue)}
          </p>
          <span className="text-[11px] text-neutral-500">Arrecadação anual de referência</span>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
            Projeção 2033 (IBS Pleno)
          </span>
          <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400 font-mono mt-1">
            {formatCompactBRL(result.finalYear2033.totalProjectedRevenue)}
          </p>
          <span className="text-[11px] text-neutral-500">100% tributação no destino</span>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
            Impacto Líquido em 2033
          </span>
          <p
            className={`text-2xl font-black font-mono mt-1 ${
              result.finalYear2033.netReformDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {result.finalYear2033.netReformDelta >= 0 ? '+' : ''}
            {formatCompactBRL(result.finalYear2033.netReformDelta)}
          </p>
          <span className="text-[11px] text-neutral-500">
            {result.finalYear2033.netReformDeltaPct >= 0 ? '+' : ''}
            {result.finalYear2033.netReformDeltaPct.toFixed(1)}% vs. cenário sem reforma
          </span>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
            Saldo Acumulado (2026–2033)
          </span>
          <p
            className={`text-2xl font-black font-mono mt-1 ${
              result.cumulativeDelta2026_2033 >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {result.cumulativeDelta2026_2033 >= 0 ? '+' : ''}
            {formatCompactBRL(result.cumulativeDelta2026_2033)}
          </p>
          <span className="text-[11px] text-neutral-500">Efeito líquido nos 8 exercícios</span>
        </div>
      </div>

      {/* Síntese Executiva */}
      <div
        className={`p-5 rounded-3xl border flex items-start gap-3 ${
          result.riskLevel === 'ganho'
            ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
            : result.riskLevel === 'atencao'
            ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            : 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200'
        }`}
      >
        {result.riskLevel === 'ganho' ? (
          <Sparkles size={20} className="shrink-0 mt-0.5" />
        ) : result.riskLevel === 'atencao' ? (
          <AlertTriangle size={20} className="shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck size={20} className="shrink-0 mt-0.5" />
        )}
        <div>
          <h4 className="text-xs font-black uppercase tracking-wider mb-1">
            Síntese para o Anexo de Metas Fiscais (LDO / LOA)
          </h4>
          <p className="text-xs leading-relaxed font-medium">{result.executiveSummary}</p>
        </div>
      </div>

      {/* Gráfico Empilhado de Transição */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2">
            <Sliders size={16} className="text-indigo-500" />
            Curva de Substituição de Receitas (2026–2033)
          </h4>
          <span className="text-[11px] text-neutral-500">Valores anuais em R$</span>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={result.rows} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => formatCompactBRL(Number(v))} tick={{ fontSize: 11 }} width={76} />
              <Tooltip
                formatter={(value: unknown) => formatBRL(Number(value) || 0)}
                contentStyle={{ borderRadius: 12, fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area
                type="monotone"
                dataKey="issResidual"
                stackId="1"
                name="ISS Residual"
                stroke="#64748b"
                fill="#94a3b8"
                fillOpacity={0.55}
              />
              <Area
                type="monotone"
                dataKey="icmsQuotaResidual"
                stackId="1"
                name="Cota-Parte ICMS Residual"
                stroke="#f59e0b"
                fill="#fbbf24"
                fillOpacity={0.55}
              />
              <Area
                type="monotone"
                dataKey="ibsDestinationRevenue"
                stackId="1"
                name="IBS Municipal (Destino)"
                stroke="#4f46e5"
                fill="#6366f1"
                fillOpacity={0.75}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabela Analítica Ano a Ano */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
          <h4 className="text-sm font-black text-neutral-900 dark:text-white flex items-center gap-2">
            <Landmark size={16} className="text-indigo-500" />
            Demonstrativo Anual de Transição (ISS / ICMS / IBS)
          </h4>
          <span className="text-[11px] text-neutral-500">EC nº 132/2023 • LC nº 214/2025</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 dark:bg-neutral-800/60 text-[10px] uppercase text-neutral-500">
              <tr>
                <th className="px-5 py-3">Exercício</th>
                <th className="px-5 py-3 text-right">ISS Residual</th>
                <th className="px-5 py-3 text-right">Cota ICMS</th>
                <th className="px-5 py-3 text-right">IBS Destino</th>
                <th className="px-5 py-3 text-right">Total Projetado</th>
                <th className="px-5 py-3 text-right">Impacto Reforma</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {result.rows.map((row) => (
                <tr key={row.year} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <td className="px-5 py-3 font-bold text-neutral-900 dark:text-white">
                    {row.label}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-neutral-600 dark:text-neutral-300">
                    {formatBRL(row.issResidual)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-neutral-600 dark:text-neutral-300">
                    {formatBRL(row.icmsQuotaResidual)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {formatBRL(row.ibsDestinationRevenue)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-black text-neutral-900 dark:text-white">
                    {formatBRL(row.totalProjectedRevenue)}
                  </td>
                  <td
                    className={`px-5 py-3 text-right font-mono font-bold ${
                      row.netReformDelta > 0
                        ? 'text-emerald-600'
                        : row.netReformDelta < 0
                        ? 'text-rose-600'
                        : 'text-neutral-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 justify-end">
                      {row.netReformDelta < 0 && <TrendingDown size={12} />}
                      {row.netReformDelta >= 0 ? '+' : ''}
                      {formatBRL(row.netReformDelta)} ({row.netReformDeltaPct >= 0 ? '+' : ''}
                      {row.netReformDeltaPct.toFixed(1)}%)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
