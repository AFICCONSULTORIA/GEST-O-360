import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  BookOpen,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Percent,
  Sparkles,
} from 'lucide-react';
import { roundCurrency } from '../../utils/fiscalValidatorEngine';
import type { RtcClassificacaoTributaria } from '../../types/rtc';
import { RtcClassTribLookup } from './RtcClassTribLookup';

interface RtcTaxCalculatorTabProps {
  selectedClassTrib?: RtcClassificacaoTributaria | null;
  onGenerateAndAuditXml: (xml: string, label: string) => void;
}

type YearScenario = '2026_teste' | '2027_cbs' | '2033_pleno';

const YEAR_SCENARIOS: Record<
  YearScenario,
  { label: string; pIBSUF: number; pIBSMun: number; pCBS: number; note: string }
> = {
  '2026_teste': {
    label: '2026 (Ano-Teste EC 132)',
    pIBSUF: 0.05,
    pIBSMun: 0.05,
    pCBS: 0.9,
    note: 'Alíquotas-teste (0,90% CBS + 0,10% IBS) compensáveis com PIS/COFINS.',
  },
  '2027_cbs': {
    label: '2027 (CBS Plena + Extinção PIS/COFINS)',
    pIBSUF: 0.05,
    pIBSMun: 0.05,
    pCBS: 8.8,
    note: 'Entrada integral da CBS federal com extinção do PIS e da COFINS.',
  },
  '2033_pleno': {
    label: '2033 (IVA Dual Pleno)',
    pIBSUF: 14.7,
    pIBSMun: 3.0,
    pCBS: 8.8,
    note: 'IBS e CBS plenos no destino com extinção definitiva de ICMS e ISS.',
  },
};

const formatBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const RtcTaxCalculatorTab: React.FC<RtcTaxCalculatorTabProps> = ({
  selectedClassTrib,
  onGenerateAndAuditXml,
}) => {
  const [docType, setDocType] = useState<'NFE_55' | 'NFSE_NACIONAL'>('NFE_55');
  const [scenario, setScenario] = useState<YearScenario>('2026_teste');
  const [baseValue, setBaseValue] = useState<number>(10000);
  const [cClassTrib, setCClassTrib] = useState<string>('000001');
  const [cst, setCst] = useState<string>('000');
  const [classDesc, setClassDesc] = useState<string>('Tributação integral pelo IBS e CBS');
  const [reducaoIbsPct, setReducaoIbsPct] = useState<number>(0);
  const [reducaoCbsPct, setReducaoCbsPct] = useState<number>(0);
  const [hasIS, setHasIS] = useState<boolean>(false);
  const [isRate, setIsRate] = useState<number>(1.5);
  const [issqnRate, setIssqnRate] = useState<number>(3.0);
  const [showPicker, setShowPicker] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedClassTrib) return;
    setCClassTrib(selectedClassTrib.codigo_cclasstrib);
    setCst(selectedClassTrib.codigo_cst);
    setClassDesc(selectedClassTrib.descricao);
    setReducaoIbsPct(Number(selectedClassTrib.percentual_reducao_ibs) || 0);
    setReducaoCbsPct(Number(selectedClassTrib.percentual_reducao_cbs) || 0);
  }, [selectedClassTrib]);

  const calc = useMemo(() => {
    const ref = YEAR_SCENARIOS[scenario];
    const effIbsUfRate = roundCurrency(ref.pIBSUF * (1 - reducaoIbsPct / 100));
    const effIbsMunRate = roundCurrency(ref.pIBSMun * (1 - reducaoIbsPct / 100));
    const effCbsRate = roundCurrency(ref.pCBS * (1 - reducaoCbsPct / 100));

    const vIBSUF = roundCurrency(baseValue * (effIbsUfRate / 100));
    const vIBSMun = roundCurrency(baseValue * (effIbsMunRate / 100));
    const vCBS = roundCurrency(baseValue * (effCbsRate / 100));
    const vIS = hasIS ? roundCurrency(baseValue * (isRate / 100)) : 0;
    const vISSQN =
      docType === 'NFSE_NACIONAL' && scenario !== '2033_pleno'
        ? roundCurrency(baseValue * (issqnRate / 100))
        : 0;

    const totalReforma = roundCurrency(vIBSUF + vIBSMun + vCBS + vIS);
    const totalGeral = roundCurrency(totalReforma + vISSQN);
    const aliquotaEfetivaTotal = baseValue > 0 ? roundCurrency((totalGeral / baseValue) * 100) : 0;

    return {
      effIbsUfRate,
      effIbsMunRate,
      effCbsRate,
      vIBSUF,
      vIBSMun,
      vCBS,
      vIS,
      vISSQN,
      totalReforma,
      totalGeral,
      aliquotaEfetivaTotal,
    };
  }, [scenario, baseValue, reducaoIbsPct, reducaoCbsPct, hasIS, isRate, issqnRate, docType]);

  const handleGenerateXml = () => {
    if (docType === 'NFE_55') {
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe51260600000000000191550010000088881234567890" versao="5.00">
    <ide>
      <cUF>51</cUF>
      <natOp>SIMULACAO RTC ${scenario.toUpperCase()}</natOp>
      <mod>55</mod>
      <serie>1</serie>
      <nNF>8888</nNF>
      <dhEmi>2026-06-01T09:00:00-03:00</dhEmi>
      <cMunFG>5103403</cMunFG>
    </ide>
    <emit>
      <CNPJ>00000000000191</CNPJ>
      <xNome>FORNECEDOR SIMULADO S/A</xNome>
      <IE>130000001</IE>
    </emit>
    <dest>
      <CNPJ>99999999000188</CNPJ>
      <xNome>PREFEITURA MUNICIPAL</xNome>
      <enderDest><cMun>5103403</cMun><UF>MT</UF></enderDest>
    </dest>
    <det nItem="1">
      <prod>
        <xProd>${classDesc.slice(0, 60)}</xProd>
        <NCM>30049099</NCM>
        <uCom>UN</uCom>
        <qCom>1.0000</qCom>
        <vUnCom>${baseValue.toFixed(2)}</vUnCom>
        <vProd>${baseValue.toFixed(2)}</vProd>
      </prod>
      <imposto>
        <IBSCBS>
          <CST>${cst}</CST>
          <cClassTrib>${cClassTrib}</cClassTrib>
          <vBC>${baseValue.toFixed(2)}</vBC>
          <pIBSUF>${calc.effIbsUfRate.toFixed(2)}</pIBSUF>
          <vIBSUF>${calc.vIBSUF.toFixed(2)}</vIBSUF>
          <pIBSMun>${calc.effIbsMunRate.toFixed(2)}</pIBSMun>
          <vIBSMun>${calc.vIBSMun.toFixed(2)}</vIBSMun>
          <pCBS>${calc.effCbsRate.toFixed(2)}</pCBS>
          <vCBS>${calc.vCBS.toFixed(2)}</vCBS>
        </IBSCBS>
        ${hasIS ? `<IS><vBCIS>${baseValue.toFixed(2)}</vBCIS><pIS>${isRate.toFixed(2)}</pIS><vIS>${calc.vIS.toFixed(2)}</vIS></IS>` : ''}
      </imposto>
    </det>
    <total>
      <ICMSTot><vProd>${baseValue.toFixed(2)}</vProd><vNF>${baseValue.toFixed(2)}</vNF></ICMSTot>
      <IBSCBSTot><vIBSUF>${calc.vIBSUF.toFixed(2)}</vIBSUF><vIBSMun>${calc.vIBSMun.toFixed(2)}</vIBSMun><vCBS>${calc.vCBS.toFixed(2)}</vCBS></IBSCBSTot>
    </total>
  </infNFe>
</NFe>`;
      onGenerateAndAuditXml(xml, `Simulação NF-e 55 (cClassTrib ${cClassTrib})`);
    } else {
      const vLiq = roundCurrency(baseValue - calc.vISSQN);
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CompNFSe xmlns="http://www.sped.fazenda.gov.br/nfse">
  <infNFSe Id="NFSe51034030000000000000000000000000000000000000000888">
    <nNFSe>888</nNFSe>
    <dhEmi>2026-06-01T09:00:00-03:00</dhEmi>
    <cLocIncid>5103403</cLocIncid>
    <prest><CNPJ>00000000000191</CNPJ><xNome>PRESTADOR DE SERVICOS LTDA</xNome></prest>
    <toma><CNPJ>99999999000188</CNPJ><xNome>PREFEITURA MUNICIPAL</xNome><UF>MT</UF></toma>
    <serv>
      <xDescServ>${classDesc.slice(0, 60)}</xDescServ>
      <valores>
        <vServ>${baseValue.toFixed(2)}</vServ>
        <vBCISS>${baseValue.toFixed(2)}</vBCISS>
        <pAliqISS>${issqnRate.toFixed(2)}</pAliqISS>
        <vISS>${calc.vISSQN.toFixed(2)}</vISS>
        <vISSRet>${calc.vISSQN.toFixed(2)}</vISSRet>
        <issRetido>1</issRetido>
        <vTotNF>${baseValue.toFixed(2)}</vTotNF>
        <vLiq>${vLiq.toFixed(2)}</vLiq>
      </valores>
      <IBSCBS>
        <CST>${cst}</CST>
        <cClassTrib>${cClassTrib}</cClassTrib>
        <vBC>${baseValue.toFixed(2)}</vBC>
        <pAliqEfetUF>${calc.effIbsUfRate.toFixed(2)}</pAliqEfetUF>
        <vIBSUF>${calc.vIBSUF.toFixed(2)}</vIBSUF>
        <pAliqEfetMun>${calc.effIbsMunRate.toFixed(2)}</pAliqEfetMun>
        <vIBSMun>${calc.vIBSMun.toFixed(2)}</vIBSMun>
        <pAliqEfetCBS>${calc.effCbsRate.toFixed(2)}</pAliqEfetCBS>
        <vCBS>${calc.vCBS.toFixed(2)}</vCBS>
      </IBSCBS>
    </serv>
  </infNFSe>
</CompNFSe>`;
      onGenerateAndAuditXml(xml, `Simulação NFS-e Nacional (cClassTrib ${cClassTrib})`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/20">
              <Calculator size={22} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-white">
                Calculadora Oficial IBS / CBS / IS (LC nº 214/2025)
              </h3>
              <p className="text-xs text-neutral-500">
                Simule a tributação com base nos códigos oficiais cClassTrib da Receita Federal e gere o XML pronto para auditoria.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateXml}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer shrink-0"
          >
            <Sparkles size={14} /> Gerar XML e Auditar Agora <ArrowRight size={14} />
          </button>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Modelo do Documento
            </label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as 'NFE_55' | 'NFSE_NACIONAL')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
            >
              <option value="NFE_55">NF-e Modelo 55 (Mercadorias)</option>
              <option value="NFSE_NACIONAL">NFS-e Padrão Nacional (Serviços)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Cenário de Transição
            </label>
            <select
              value={scenario}
              onChange={(e) => setScenario(e.target.value as YearScenario)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
            >
              {(Object.keys(YEAR_SCENARIOS) as YearScenario[]).map((k) => (
                <option key={k} value={k}>
                  {YEAR_SCENARIOS[k].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Base de Cálculo (R$)
            </label>
            <input
              type="number"
              min={0}
              step={500}
              value={baseValue}
              onChange={(e) => setBaseValue(Number(e.target.value) || 0)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              cClassTrib Aplicado (RFB)
            </label>
            <button
              type="button"
              onClick={() => setShowPicker((p) => !p)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-mono font-black text-indigo-700 dark:text-indigo-300 flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <BookOpen size={13} /> {cClassTrib} (-{reducaoIbsPct}%)
              </span>
              {showPicker ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        </div>

        <p className="text-[11px] text-neutral-500 bg-neutral-50 dark:bg-neutral-800/60 px-4 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Regra ativa ({cClassTrib} / CST {cst}):</strong> {classDesc}
          </span>
          <span className="font-mono text-indigo-600 dark:text-indigo-400">
            {YEAR_SCENARIOS[scenario].note}
          </span>
        </p>

        {showPicker && (
          <RtcClassTribLookup
            onSelectCode={(item) => {
              setCClassTrib(item.codigo_cclasstrib);
              setCst(item.codigo_cst);
              setClassDesc(item.descricao);
              setReducaoIbsPct(Number(item.percentual_reducao_ibs) || 0);
              setReducaoCbsPct(Number(item.percentual_reducao_cbs) || 0);
              setShowPicker(false);
            }}
          />
        )}

        {/* Controles adicionais */}
        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={hasIS}
              onChange={(e) => setHasIS(e.target.checked)}
              className="rounded accent-indigo-600"
            />
            Incluir Imposto Seletivo (IS)
          </label>

          {hasIS && (
            <div className="inline-flex items-center gap-2 text-xs">
              <span className="text-neutral-500 font-bold">Alíquota IS (%):</span>
              <input
                type="number"
                step={0.1}
                min={0}
                value={isRate}
                onChange={(e) => setIsRate(Number(e.target.value) || 0)}
                className="w-20 px-2.5 py-1 rounded-lg bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono font-bold"
              />
            </div>
          )}

          {docType === 'NFSE_NACIONAL' && scenario !== '2033_pleno' && (
            <div className="inline-flex items-center gap-2 text-xs">
              <span className="text-neutral-500 font-bold">ISSQN Municipal (%):</span>
              <input
                type="number"
                step={0.5}
                min={2}
                max={5}
                value={issqnRate}
                onChange={(e) => setIssqnRate(Number(e.target.value) || 0)}
                className="w-20 px-2.5 py-1 rounded-lg bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono font-bold"
              />
            </div>
          )}
        </div>

        {/* Cards de Resultado */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[10px] font-bold uppercase text-neutral-400">IBS Estadual</span>
            <p className="text-lg font-black font-mono text-neutral-900 dark:text-white mt-0.5">
              {formatBRL(calc.vIBSUF)}
            </p>
            <span className="text-[10px] font-mono text-neutral-500">{calc.effIbsUfRate.toFixed(2)}% efetiva</span>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[10px] font-bold uppercase text-neutral-400">IBS Municipal</span>
            <p className="text-lg font-black font-mono text-neutral-900 dark:text-white mt-0.5">
              {formatBRL(calc.vIBSMun)}
            </p>
            <span className="text-[10px] font-mono text-neutral-500">{calc.effIbsMunRate.toFixed(2)}% efetiva</span>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[10px] font-bold uppercase text-neutral-400">CBS Federal</span>
            <p className="text-lg font-black font-mono text-neutral-900 dark:text-white mt-0.5">
              {formatBRL(calc.vCBS)}
            </p>
            <span className="text-[10px] font-mono text-neutral-500">{calc.effCbsRate.toFixed(2)}% efetiva</span>
          </div>

          <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <span className="text-[10px] font-bold uppercase text-neutral-400">
              {docType === 'NFSE_NACIONAL' ? 'ISSQN / IS' : 'Imposto Seletivo'}
            </span>
            <p className="text-lg font-black font-mono text-neutral-900 dark:text-white mt-0.5">
              {formatBRL(calc.vISSQN + calc.vIS)}
            </p>
            <span className="text-[10px] font-mono text-neutral-500">
              {calc.vISSQN > 0 ? `ISS ${issqnRate}%` : hasIS ? `IS ${isRate}%` : 'Não incidente'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-indigo-600 text-white shadow-md col-span-2 lg:col-span-1">
            <span className="text-[10px] font-black uppercase text-indigo-200 flex items-center gap-1">
              <Percent size={11} /> Carga Total
            </span>
            <p className="text-xl font-black font-mono mt-0.5">{formatBRL(calc.totalGeral)}</p>
            <span className="text-[10px] font-mono text-indigo-100">
              {calc.aliquotaEfetivaTotal.toFixed(2)}% sobre a base
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
