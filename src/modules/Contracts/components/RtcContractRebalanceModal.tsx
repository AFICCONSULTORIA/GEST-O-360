import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Scale,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  TrendingDown,
  Copy,
  Check,
  BookOpen,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { Contract } from '../../../types';
import type { RtcClassificacaoTributaria } from '../../../types/rtc';
import { RtcClassTribLookup } from '../../../components/fiscal/RtcClassTribLookup';
import {
  buildRebalanceTechnicalNote,
  RTC_TRANSITION_SCHEDULE,
  simulateContractRebalance,
  type RtcContractOperationType,
} from '../../../utils/rtcRebalanceSimulator';

interface RtcContractRebalanceModalProps {
  isOpen: boolean;
  contract: Contract | null;
  institutionName?: string;
  onClose: () => void;
}

const formatBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const RtcContractRebalanceModal: React.FC<RtcContractRebalanceModalProps> = ({
  isOpen,
  contract,
  institutionName,
  onClose,
}) => {
  const [contractValue, setContractValue] = useState<number>(250000);
  const [operationType, setOperationType] = useState<RtcContractOperationType>('servico');
  const [targetYear, setTargetYear] = useState<number>(2027);
  const [legacyPisCofinsRate, setLegacyPisCofinsRate] = useState<number>(3.65);
  const [legacyIcmsOrIssRate, setLegacyIcmsOrIssRate] = useState<number>(5.0);
  const [supplierCreditRatioPct, setSupplierCreditRatioPct] = useState<number>(25);
  const [cClassTrib, setCClassTrib] = useState<string>('000001');
  const [cClassTribDescription, setCClassTribDescription] = useState<string>(
    'Situações tributadas integralmente pelo IBS e CBS'
  );
  const [reducaoIbsPct, setReducaoIbsPct] = useState<number>(0);
  const [reducaoCbsPct, setReducaoCbsPct] = useState<number>(0);
  const [supplierRequestedIncreasePct, setSupplierRequestedIncreasePct] = useState<number>(8.5);
  const [showCatalogPicker, setShowCatalogPicker] = useState<boolean>(false);
  const [copiedNote, setCopiedNote] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    if (contract) {
      setContractValue(Number(contract.amount) || 250000);
      const objLower = `${contract.object || ''} ${contract.category || ''}`.toLowerCase();
      if (objLower.includes('merenda') || objLower.includes('alimenta') || objLower.includes('gênero')) {
        setOperationType('mercadoria');
        setLegacyPisCofinsRate(9.25);
        setLegacyIcmsOrIssRate(12);
        setCClassTrib('200003');
        setCClassTribDescription('Alimentação humana (Cesta Básica Nacional — Alíquota Zero)');
        setReducaoIbsPct(100);
        setReducaoCbsPct(100);
      } else if (objLower.includes('medicament') || objLower.includes('hospital') || objLower.includes('saúde')) {
        setOperationType('mercadoria');
        setLegacyPisCofinsRate(9.25);
        setLegacyIcmsOrIssRate(17);
        setCClassTrib('200030');
        setCClassTribDescription('Dispositivos médicos e medicamentos (Redução 60% LC 214/2025)');
        setReducaoIbsPct(60);
        setReducaoCbsPct(60);
      } else if (objLower.includes('educa') || objLower.includes('escolar')) {
        setOperationType('servico');
        setLegacyPisCofinsRate(3.65);
        setLegacyIcmsOrIssRate(5);
        setCClassTrib('200028');
        setCClassTribDescription('Serviços de educação — Anexo II (Redução 60% LC 214/2025)');
        setReducaoIbsPct(60);
        setReducaoCbsPct(60);
      } else if (objLower.includes('combust') || objLower.includes('material') || objLower.includes('aquisi')) {
        setOperationType('mercadoria');
        setLegacyPisCofinsRate(9.25);
        setLegacyIcmsOrIssRate(17);
        setCClassTrib('000001');
        setCClassTribDescription('Situações tributadas integralmente pelo IBS e CBS');
        setReducaoIbsPct(0);
        setReducaoCbsPct(0);
      } else {
        setOperationType('servico');
        setLegacyPisCofinsRate(3.65);
        setLegacyIcmsOrIssRate(5);
        setCClassTrib('000001');
        setCClassTribDescription('Situações tributadas integralmente pelo IBS e CBS');
        setReducaoIbsPct(0);
        setReducaoCbsPct(0);
      }
    }
  }, [isOpen, contract]);

  const simulationInput = useMemo(
    () => ({
      contractValue,
      operationType,
      targetYear,
      legacyPisCofinsRate,
      legacyIcmsOrIssRate,
      supplierCreditRatioPct,
      cClassTrib,
      cClassTribDescription,
      reducaoIbsPct,
      reducaoCbsPct,
      supplierRequestedIncreasePct,
    }),
    [
      contractValue,
      operationType,
      targetYear,
      legacyPisCofinsRate,
      legacyIcmsOrIssRate,
      supplierCreditRatioPct,
      cClassTrib,
      cClassTribDescription,
      reducaoIbsPct,
      reducaoCbsPct,
      supplierRequestedIncreasePct,
    ]
  );

  const result = useMemo(() => simulateContractRebalance(simulationInput), [simulationInput]);

  if (!isOpen) return null;

  const handleSelectClassTrib = (item: RtcClassificacaoTributaria) => {
    setCClassTrib(item.codigo_cclasstrib);
    setCClassTribDescription(item.descricao);
    setReducaoIbsPct(Number(item.percentual_reducao_ibs) || 0);
    setReducaoCbsPct(Number(item.percentual_reducao_cbs) || 0);
    setShowCatalogPicker(false);
  };

  const handleCopyTechnicalNote = () => {
    const note = buildRebalanceTechnicalNote(
      {
        number: contract?.number,
        vendorName: contract?.vendorName,
        object: contract?.object,
        institutionName,
      },
      simulationInput,
      result
    );
    navigator.clipboard?.writeText(note);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 2200);
  };

  const verdictStyle =
    result.verdict === 'INDEFERIMENTO_REDUCAO_CARGA'
      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
      : result.verdict === 'DEFERIMENTO_PARCIAL'
      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
      : 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl max-w-4xl w-full my-8 overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <Scale size={22} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-white">
                Simulador de Reequilíbrio Contratual — Reforma Tributária
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {contract
                  ? `Contrato ${contract.number} • ${contract.vendorName}`
                  : 'Análise preventiva de aditivos (Lei 14.133/2021, Art. 124 c/c LC nº 214/2025)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Parâmetros de Entrada */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Valor do Contrato (R$)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={contractValue}
                onChange={(e) => setContractValue(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold text-neutral-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Ano-Base da Transição
              </label>
              <select
                value={targetYear}
                onChange={(e) => setTargetYear(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white"
              >
                {RTC_TRANSITION_SCHEDULE.map((y) => (
                  <option key={y.year} value={y.year}>
                    {y.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Natureza do Objeto
              </label>
              <select
                value={operationType}
                onChange={(e) => {
                  const next = e.target.value as RtcContractOperationType;
                  setOperationType(next);
                  if (next === 'servico') {
                    setLegacyPisCofinsRate(3.65);
                    setLegacyIcmsOrIssRate(5);
                  } else {
                    setLegacyPisCofinsRate(9.25);
                    setLegacyIcmsOrIssRate(17);
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white"
              >
                <option value="servico">Prestação de Serviços (ISS)</option>
                <option value="mercadoria">Fornecimento de Bens (ICMS)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-rose-600 dark:text-rose-400 mb-1">
                Reajuste Pleiteado pelo Fornecedor (%)
              </label>
              <input
                type="number"
                step={0.5}
                value={supplierRequestedIncreasePct}
                onChange={(e) => setSupplierRequestedIncreasePct(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs font-mono font-black text-rose-700 dark:text-rose-300"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                PIS/COFINS Anterior (%)
              </label>
              <input
                type="number"
                step={0.05}
                value={legacyPisCofinsRate}
                onChange={(e) => setLegacyPisCofinsRate(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                {operationType === 'servico' ? 'ISS Anterior (%)' : 'ICMS Anterior (%)'}
              </label>
              <input
                type="number"
                step={0.5}
                value={legacyIcmsOrIssRate}
                onChange={(e) => setLegacyIcmsOrIssRate(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Créditos de Insumos na Cadeia ({supplierCreditRatioPct}%)
              </label>
              <input
                type="range"
                min={0}
                max={70}
                step={5}
                value={supplierCreditRatioPct}
                onChange={(e) => setSupplierCreditRatioPct(Number(e.target.value))}
                className="w-full accent-indigo-600 mt-2"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                cClassTrib Aplicado (RFB)
              </label>
              <button
                type="button"
                onClick={() => setShowCatalogPicker((p) => !p)}
                className="w-full px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-mono font-black text-indigo-700 dark:text-indigo-300 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <BookOpen size={13} /> {cClassTrib} (-{reducaoIbsPct}%)
                </span>
                {showCatalogPicker ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {showCatalogPicker && (
            <RtcClassTribLookup onSelectCode={handleSelectClassTrib} />
          )}

          {/* Parecer Técnico Principal */}
          <div className={`p-5 rounded-2xl border space-y-2 ${verdictStyle}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.verdict === 'INDEFERIMENTO_REDUCAO_CARGA' ? (
                  <TrendingDown size={20} />
                ) : result.verdict === 'DEFERIMENTO_PARCIAL' ? (
                  <AlertTriangle size={20} />
                ) : (
                  <CheckCircle2 size={20} />
                )}
                <h4 className="text-sm font-black uppercase tracking-wide">
                  {result.verdictTitle}
                </h4>
              </div>
              <span className="px-2.5 py-0.5 rounded-lg bg-white/70 dark:bg-black/30 text-[10px] font-black uppercase">
                Ano-Base {result.targetYear}
              </span>
            </div>
            <p className="text-xs leading-relaxed font-medium">{result.verdictSummary}</p>
          </div>

          {/* 4 Cards de Confronto Financeiro */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
              <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                Impacto Líquido Real
              </span>
              <span
                className={`text-xl font-black font-mono ${
                  result.netTaxDeltaPct <= 0 ? 'text-emerald-600' : 'text-amber-600'
                }`}
              >
                {result.netTaxDeltaPct >= 0 ? '+' : ''}
                {result.netTaxDeltaPct.toFixed(2)} p.p.
              </span>
              <span className="text-[10px] text-neutral-500 block mt-0.5">
                {result.legacyEffectiveBurdenPct.toFixed(2)}% → {result.newEffectiveBurdenPct.toFixed(2)}%
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
              <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                Valor Pleiteado
              </span>
              <span className="text-lg font-black font-mono text-rose-600">
                {formatBRL(result.supplierRequestedValue)}
              </span>
              <span className="text-[10px] text-neutral-500 block mt-0.5">
                +{supplierRequestedIncreasePct.toFixed(2)}% solicitado
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
              <span className="text-[10px] font-bold text-neutral-500 uppercase block">
                Valor Técnico Recomendado
              </span>
              <span className="text-lg font-black font-mono text-indigo-600 dark:text-indigo-400">
                {formatBRL(result.recommendedNewValue)}
              </span>
              <span className="text-[10px] text-neutral-500 block mt-0.5">
                Conforme LC nº 214/2025
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase block">
                Economia ao Erário
              </span>
              <span className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-300">
                {formatBRL(result.potentialPublicSavings)}
              </span>
              <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 block mt-0.5">
                Glosa preventiva frente ao pleito
              </span>
            </div>
          </div>

          {/* Curva de Transição 2026–2033 */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
            <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800/70 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Calculator size={13} /> Cronograma de Transição EC 132/2023 (2026–2033)
              </span>
              <span className="text-[10px] text-neutral-500">cClassTrib {cClassTrib}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50/50 dark:bg-neutral-900 text-[10px] uppercase text-neutral-500">
                  <tr>
                    <th className="px-4 py-2">Ano</th>
                    <th className="px-4 py-2">Carga Anterior</th>
                    <th className="px-4 py-2">Carga Nova Líquida</th>
                    <th className="px-4 py-2">Variação</th>
                    <th className="px-4 py-2 text-right">Valor Projetado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {result.projections.map((p) => (
                    <tr
                      key={p.year}
                      onClick={() => setTargetYear(p.year)}
                      className={`cursor-pointer transition-colors ${
                        p.year === targetYear
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40 font-bold'
                          : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                      }`}
                    >
                      <td className="px-4 py-2 font-mono">{p.label}</td>
                      <td className="px-4 py-2 font-mono">{p.legacyBurdenPct.toFixed(2)}%</td>
                      <td className="px-4 py-2 font-mono">{p.newBurdenPct.toFixed(2)}%</td>
                      <td
                        className={`px-4 py-2 font-mono font-bold ${
                          p.netDeltaPct <= 0 ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {p.netDeltaPct >= 0 ? '+' : ''}
                        {p.netDeltaPct.toFixed(2)} p.p.
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        {formatBRL(p.estimatedContractValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="px-6 py-4 bg-neutral-50 dark:bg-neutral-800/50 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-[11px] text-neutral-500 flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
            Baseado na Lei 14.133/2021 (Arts. 124 e 134) e LC nº 214/2025
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyTechnicalNote}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {copiedNote ? <Check size={14} /> : <Copy size={14} />}
              {copiedNote ? 'Nota Técnica Copiada!' : 'Copiar Nota Técnica para Processo'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 text-neutral-800 dark:text-white text-xs font-bold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
