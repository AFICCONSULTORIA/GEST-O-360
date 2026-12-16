import React, { useMemo, useState } from 'react';
import {
  Upload,
  FileCode,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Wrench,
  Copy,
  Check,
  Printer,
  RefreshCw,
  ClipboardCheck,
  CheckSquare,
  Square,
  Layers,
  MessageSquare,
  Sparkles,
  Loader2,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import {
  auditFiscalDocument,
  generateAccountantChecklist,
  SAMPLE_DOCUMENTS,
  type AccountantChecklistItem,
  type FiscalDiagnostic,
} from '../../utils/fiscalValidatorEngine';
import {
  validateFiscalXmlWithRtc,
  type NotaFiscalAnalysisResult,
} from '../../services/notaFiscalValidatorService';
import { readFiscalPdf } from '../../utils/pdfFiscalReader';
import type { Institution } from '../../types';
import { RtcEngineSeal } from './RtcEngineSeal';

interface AuditorUnifiedWorkspaceProps {
  currentInstitution?: Institution | null;
  externalXmlRequest?: { xml: string; label: string; nonce: number } | null;
}

type InputMode = 'upload' | 'xml';
type ResultSubTab = 'resumo' | 'checklist' | 'itens' | 'xml';

const formatBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const AuditorUnifiedWorkspace: React.FC<AuditorUnifiedWorkspaceProps> = ({
  currentInstitution,
  externalXmlRequest,
}) => {
  const [inputMode, setInputMode] = useState<InputMode>('upload');
  const [xmlDraft, setXmlDraft] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzingLabel, setAnalyzingLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [simpleResult, setSimpleResult] = useState<NotaFiscalAnalysisResult | null>(null);
  const [diagnostic, setDiagnostic] = useState<FiscalDiagnostic | null>(null);
  const [auditedXml, setAuditedXml] = useState('');
  const [fileName, setFileName] = useState('');
  const [resultSubTab, setResultSubTab] = useState<ResultSubTab>('resumo');

  const [checklist, setChecklist] = useState<AccountantChecklistItem[]>([]);
  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>({});
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedXml, setCopiedXml] = useState(false);

  const runUnifiedXmlAudit = React.useCallback(async (xmlText: string, label: string) => {
    setIsAnalyzing(true);
    setAnalyzingLabel(label);
    setErrorMsg(null);
    setFileName(label);
    setAuditedXml(xmlText);
    setXmlDraft(xmlText);

    try {
      const [rtcSimple, techDiag] = await Promise.all([
        validateFiscalXmlWithRtc(xmlText),
        Promise.resolve(auditFiscalDocument(xmlText)),
      ]);
      setSimpleResult(rtcSimple);
      setDiagnostic(techDiag);
      setChecklist(generateAccountantChecklist(techDiag));
      setManualChecks({});
      setResultSubTab('resumo');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível auditar este XML fiscal.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  React.useEffect(() => {
    if (externalXmlRequest?.xml) {
      runUnifiedXmlAudit(externalXmlRequest.xml, externalXmlRequest.label);
    }
  }, [externalXmlRequest, runUnifiedXmlAudit]);

  const handleProcessFile = async (file: File) => {
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    setIsAnalyzing(true);
    setAnalyzingLabel(file.name);
    setErrorMsg(null);
    setFileName(file.name);

    try {
      if (isPdf) {
        const extracted = await readFiscalPdf(file);
        const xmlFromPdf = extracted.xmlGenerated;
        const [rtcSimple, techDiag] = await Promise.all([
          validateFiscalXmlWithRtc(xmlFromPdf),
          Promise.resolve(auditFiscalDocument(xmlFromPdf)),
        ]);
        setSimpleResult(rtcSimple);
        setDiagnostic(techDiag);
        setAuditedXml(xmlFromPdf);
        setChecklist(generateAccountantChecklist(techDiag));
        setManualChecks({});
        setResultSubTab('resumo');
      } else {
        const text = await file.text();
        await runUnifiedXmlAudit(text, file.name);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível ler este arquivo. Envie um XML ou PDF válido de NF-e/NFS-e.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const checklistProgress = useMemo(() => {
    if (checklist.length === 0) return { passed: 0, total: 0, pct: 0 };
    let passed = 0;
    for (const item of checklist) {
      const checked =
        manualChecks[item.id] !== undefined ? manualChecks[item.id] : item.status === 'conforme';
      if (checked) passed += 1;
    }
    return { passed, total: checklist.length, pct: Math.round((passed / checklist.length) * 100) };
  }, [checklist, manualChecks]);

  const handleCopySupplierMessage = () => {
    if (!simpleResult) return;
    const lines = [
      `*NOTIFICAÇÃO DE AUDITORIA FISCAL — GESTÃO 360*`,
      currentInstitution?.name ? `*Órgão:* ${currentInstitution.name}` : '',
      `*Documento:* ${simpleResult.resumo.tipo} Nº ${simpleResult.resumo.numero}`,
      `*Emitente:* ${simpleResult.resumo.emitente}`,
      `*Valor Total:* ${simpleResult.resumo.valorTotalDestacado}`,
    ].filter(Boolean);

    if (simpleResult.rtcMetadata?.engineSource === 'rfb_rtc_api') {
      lines.push(
        `*Motor Oficial:* Calculadora RTC RFB${simpleResult.rtcMetadata.engineVersion ? ` v${simpleResult.rtcMetadata.engineVersion}` : ''}`
      );
      if (simpleResult.rtcMetadata.engineHash) {
        lines.push(`*Hash Oficial (Portaria Cotec 342/2026):* ${simpleResult.rtcMetadata.engineHash}`);
      }
    }

    lines.push('');
    if (simpleResult.aprovada) {
      lines.push('✅ *RESULTADO: NOTA FISCAL APROVADA PARA LIQUIDAÇÃO*');
    } else {
      lines.push('⚠️ *RESULTADO: PENDÊNCIAS IDENTIFICADAS ANTES DO PAGAMENTO*');
      simpleResult.problemas.forEach((p, idx) => {
        lines.push(`${idx + 1}. [${p.gravidade.toUpperCase()}] ${p.problema}`);
        lines.push(`   → Como corrigir: ${p.comoCorrigir}`);
      });
    }

    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2200);
  };

  const resetAudit = () => {
    setSimpleResult(null);
    setDiagnostic(null);
    setAuditedXml('');
    setFileName('');
    setErrorMsg(null);
  };

  return (
    <div className="space-y-6">
      {/* ÁREA DE ENTRADA (XML / PDF) */}
      {!simpleResult && !isAnalyzing && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-white">
                Enviar Nota Fiscal (XML ou PDF) para Auditoria Completa
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Leitura real dos dados da NF-e ou NFS-e com conferência de IBS/CBS/IS, cClassTrib, retenções municipais e Checklist Contábil.
              </p>
            </div>

            <div className="inline-flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-2xl self-start">
              {(
                [
                  { id: 'upload', label: 'Arquivo XML / PDF', icon: Upload },
                  { id: 'xml', label: 'Colar XML', icon: FileCode },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setInputMode(tab.id);
                    setErrorMsg(null);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    inputMode === tab.id
                      ? 'bg-white dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  <tab.icon size={14} />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* MODO 1: UPLOAD DRAG & DROP */}
          {inputMode === 'upload' && (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleProcessFile(f);
              }}
              className={`block rounded-3xl border-2 border-dashed p-10 text-center transition-all cursor-pointer ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 scale-[1.01]'
                  : 'border-neutral-300 dark:border-neutral-700 hover:border-indigo-400 hover:bg-neutral-50/60 dark:hover:bg-neutral-800/40'
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-600/20">
                <Upload size={28} />
              </div>
              <h4 className="text-base font-black text-neutral-900 dark:text-white">
                Arraste o XML ou PDF (DANFE / DANFSe) aqui
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 max-w-md mx-auto">
                Compatível com NF-e Modelo 55 (NT 2026.010 / 2026.007), NFS-e Padrão Nacional (NT 008) e leitura inteligente de PDF.
              </p>
              <span className="inline-flex items-center gap-2 mt-5 px-5 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-black">
                Selecionar Arquivo do Computador <ArrowRight size={14} />
              </span>
              <input
                type="file"
                accept=".xml,.pdf,application/xml,text/xml,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleProcessFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          )}

          {/* MODO 2: COLAR XML */}
          {inputMode === 'xml' && (
            <div className="space-y-3">
              <textarea
                rows={7}
                value={xmlDraft}
                onChange={(e) => setXmlDraft(e.target.value)}
                placeholder="Cole aqui o conteúdo completo do XML da NF-e ou NFS-e..."
                className="w-full p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 font-mono text-xs text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!xmlDraft.trim()}
                  onClick={() => runUnifiedXmlAudit(xmlDraft, 'XML Colado Manualmente')}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-black flex items-center gap-2 cursor-pointer"
                >
                  Auditar XML Agora <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Atalhos Oficiais de Consulta Pública (Receita Federal / Sefaz) */}
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-[11px] font-bold text-neutral-500">
              Precisa baixar o XML ou conferir a autenticidade oficial?
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://www.nfse.gov.br/ConsultaPublica"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
              >
                <ExternalLink size={13} /> Consulta Pública NFS-e (nfse.gov.br)
              </a>
              <a
                href="https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=7PhJ+gAVw2g="
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <ExternalLink size={13} /> Consulta Pública NF-e (Fazenda)
              </a>
            </div>
          </div>

          {/* Exemplos rápidos em 1 clique */}
          <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-neutral-500 flex items-center gap-1 mr-1">
              <Sparkles size={13} className="text-indigo-500" /> Testar em 1 clique:
            </span>
            <button
              type="button"
              onClick={() =>
                runUnifiedXmlAudit(SAMPLE_DOCUMENTS.nfe2026Conforme, 'Exemplo: NF-e 55 Conforme (2026)')
              }
              className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer"
            >
              NF-e 55 Conforme
            </button>
            <button
              type="button"
              onClick={() =>
                runUnifiedXmlAudit(
                  SAMPLE_DOCUMENTS.nfe2026ComDivergenciaBlocoW,
                  'Exemplo: NF-e c/ Divergência Bloco W'
                )
              }
              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold hover:bg-rose-100 cursor-pointer"
            >
              NF-e com Erro Bloco W
            </button>
            <button
              type="button"
              onClick={() =>
                runUnifiedXmlAudit(
                  SAMPLE_DOCUMENTS.nfseNacionalConforme,
                  'Exemplo: NFS-e Padrão Nacional NT 008'
                )
              }
              className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold hover:bg-indigo-100 cursor-pointer"
            >
              NFS-e Nacional NT 008
            </button>
          </div>

          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <XCircle size={16} className="shrink-0" />
              {errorMsg}
            </div>
          )}
        </div>
      )}

      {/* ESTADO DE CARREGAMENTO */}
      {isAnalyzing && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-12 text-center space-y-3 shadow-sm">
          <Loader2 size={36} className="text-indigo-600 animate-spin mx-auto" />
          <h4 className="text-base font-black text-neutral-900 dark:text-white">
            Auditando documento fiscal com Motor RTC...
          </h4>
          <p className="text-xs text-neutral-500">
            Extraindo dados reais, validando XSD, cClassTrib, alíquotas CBS/IBS e checklist contábil ({analyzingLabel})
          </p>
        </div>
      )}

      {/* RESULTADO UNIFICADO */}
      {simpleResult && !isAnalyzing && (
        <div className="space-y-5">
          {/* Banner de Status Principal */}
          <div
            className={`p-6 rounded-3xl border shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
              simpleResult.aprovada
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                : simpleResult.status === 'atencao'
                ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
                : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
            }`}
          >
            <div className="flex items-start sm:items-center gap-4">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-md ${
                  simpleResult.aprovada
                    ? 'bg-emerald-600'
                    : simpleResult.status === 'atencao'
                    ? 'bg-amber-500'
                    : 'bg-rose-600'
                }`}
              >
                {simpleResult.aprovada ? (
                  <CheckCircle2 size={30} />
                ) : simpleResult.status === 'atencao' ? (
                  <AlertTriangle size={30} />
                ) : (
                  <XCircle size={30} />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/80 dark:bg-black/30">
                    {simpleResult.aprovada
                      ? '100% REGULAR'
                      : simpleResult.status === 'atencao'
                      ? 'PONTOS DE ATENÇÃO'
                      : 'PENDÊNCIAS BLOQUEANTES'}
                  </span>
                  <span className="text-xs font-mono text-neutral-600 dark:text-neutral-300">
                    {simpleResult.resumo.tipo} Nº {simpleResult.resumo.numero} • {fileName}
                  </span>
                </div>
                <h3 className="text-xl font-black text-neutral-900 dark:text-white">
                  {simpleResult.aprovada
                    ? 'Nota Fiscal Aprovada para Liquidação'
                    : simpleResult.status === 'atencao'
                    ? 'Nota Fiscal com Ressalvas Contábeis'
                    : 'Nota Fiscal com Erros — Requer Retificação'}
                </h3>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              <a
                href={
                  simpleResult.resumo.tipo.includes('Serviço')
                    ? 'https://www.nfse.gov.br/ConsultaPublica'
                    : 'https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=7PhJ+gAVw2g='
                }
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  const key = diagnostic?.extra?.rawKey || simpleResult.dadosExtraidos?.chaveAcesso;
                  if (key) navigator.clipboard?.writeText(key);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink size={14} /> Consulta Pública
              </a>
              <button
                type="button"
                onClick={handleCopySupplierMessage}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5 cursor-pointer"
              >
                {copiedMsg ? <Check size={14} className="text-emerald-600" /> : <MessageSquare size={14} />}
                {copiedMsg ? 'Copiado!' : 'Instruções Fornecedor'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={14} /> Imprimir Laudo
              </button>
              <button
                type="button"
                onClick={resetAudit}
                className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={14} /> Nova Nota
              </button>
            </div>
          </div>

          {/* Selo Oficial RFB */}
          <RtcEngineSeal metadata={simpleResult.rtcMetadata} />

          {/* KPIs Resumo da Nota */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <span className="text-[10px] font-bold uppercase text-neutral-400">Emitente</span>
              <p className="text-xs font-black text-neutral-900 dark:text-white truncate mt-0.5" title={simpleResult.resumo.emitente}>
                {simpleResult.resumo.emitente}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <span className="text-[10px] font-bold uppercase text-neutral-400">Valor Destacado</span>
              <p className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                {simpleResult.resumo.valorTotalDestacado}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <span className="text-[10px] font-bold uppercase text-neutral-400">IBS + CBS Apurados</span>
              <p className="text-base font-black font-mono text-indigo-600 dark:text-indigo-400 mt-0.5">
                {diagnostic ? formatBRL(diagnostic.summary.vIBS + diagnostic.summary.vCBS) : '—'}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <span className="text-[10px] font-bold uppercase text-neutral-400">Checklist Contábil</span>
              <p className="text-base font-black font-mono text-neutral-900 dark:text-white mt-0.5">
                {checklistProgress.passed}/{checklistProgress.total} ({checklistProgress.pct}%)
              </p>
            </div>
          </div>

          {/* Sub-abas do Resultado */}
          <div className="flex flex-wrap gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-2 print:hidden">
            {(
              [
                { id: 'resumo', label: `Apontamentos (${simpleResult.problemas.length})`, icon: AlertTriangle },
                { id: 'checklist', label: `Checklist Contábil (${checklist.length})`, icon: ClipboardCheck },
                { id: 'itens', label: `Itens & Tributos (${diagnostic?.extra?.items?.length || 0})`, icon: Layers },
                { id: 'xml', label: 'XML Auditado', icon: FileCode },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setResultSubTab(st.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  resultSubTab === st.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200'
                }`}
              >
                <st.icon size={14} />
                {st.label}
              </button>
            ))}
          </div>

          {/* SUB-ABA 1: RESUMO & APONTAMENTOS */}
          {resultSubTab === 'resumo' && (
            <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
              {simpleResult.problemas.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
                  <h4 className="text-base font-black text-neutral-900 dark:text-white">
                    Nenhum apontamento impeditivo encontrado
                  </h4>
                  <p className="text-xs text-neutral-500 max-w-lg mx-auto">
                    Fechamento numérico, bloco IBS/CBS, classificação tributária e retenções municipais estão em conformidade.
                  </p>
                </div>
              ) : (
                simpleResult.problemas.map((p, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-2xl border space-y-2.5 ${
                      p.gravidade === 'erro'
                        ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
                        : 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase text-white ${
                          p.gravidade === 'erro' ? 'bg-rose-600' : 'bg-amber-600'
                        }`}
                      >
                        {p.gravidade === 'erro' ? 'Erro Crítico' : 'Aviso'}
                      </span>
                      <span className="text-xs font-bold text-neutral-900 dark:text-white">
                        {p.problema}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-start gap-2.5 text-xs">
                      <Wrench size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                      <span className="text-neutral-700 dark:text-neutral-300">
                        <strong className="text-emerald-700 dark:text-emerald-400">Como corrigir: </strong>
                        {p.comoCorrigir}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SUB-ABA 2: CHECKLIST CONTÁBIL */}
          {resultSubTab === 'checklist' && (
            <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 space-y-3">
              {checklist.map((item) => {
                const isChecked =
                  manualChecks[item.id] !== undefined
                    ? manualChecks[item.id]
                    : item.status === 'conforme';
                return (
                  <div
                    key={item.id}
                    onClick={() =>
                      setManualChecks((prev) => ({ ...prev, [item.id]: !isChecked }))
                    }
                    className="p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 flex items-start gap-3 cursor-pointer transition"
                  >
                    <span className="mt-0.5 text-indigo-600 shrink-0">
                      {isChecked ? <CheckSquare size={18} /> : <Square size={18} className="text-neutral-400" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                          {item.categoryTitle}
                        </span>
                        <span className="text-[10px] font-mono text-neutral-400">{item.normaRef}</span>
                      </div>
                      <p className="text-xs font-black text-neutral-900 dark:text-white mt-0.5">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-0.5">{item.description}</p>
                      {item.divergenceDetails && (
                        <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300 mt-1">
                          {item.divergenceDetails}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SUB-ABA 3: ITENS & TRIBUTOS */}
          {resultSubTab === 'itens' && (
            <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 dark:bg-neutral-800/70 text-[10px] uppercase text-neutral-500">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Descrição</th>
                      <th className="px-4 py-3">cClassTrib</th>
                      <th className="px-4 py-3 text-right">Base (vBC)</th>
                      <th className="px-4 py-3 text-right">IBS (UF+Mun)</th>
                      <th className="px-4 py-3 text-right">CBS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {(diagnostic?.extra?.items || []).map((it) => (
                      <tr key={it.itemNumber}>
                        <td className="px-4 py-3 font-mono">{it.itemNumber}</td>
                        <td className="px-4 py-3 font-bold text-neutral-900 dark:text-white">
                          {it.description}
                        </td>
                        <td className="px-4 py-3 font-mono text-indigo-600 dark:text-indigo-400">
                          {it.cClassTrib || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{formatBRL(it.vBC)}</td>
                        <td className="px-4 py-3 text-right font-mono">
                          {formatBRL(it.vIBSUF + it.vIBSMun)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{formatBRL(it.vCBS)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SUB-ABA 4: XML */}
          {resultSubTab === 'xml' && (
            <div className="bg-neutral-950 text-emerald-300 rounded-3xl p-5 space-y-3 border border-neutral-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-neutral-400">{fileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(auditedXml);
                    setCopiedXml(true);
                    setTimeout(() => setCopiedXml(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedXml ? <Check size={13} /> : <Copy size={13} />}
                  {copiedXml ? 'XML Copiado' : 'Copiar XML'}
                </button>
              </div>
              <pre className="text-[11px] font-mono overflow-x-auto max-h-96 whitespace-pre-wrap">
                {auditedXml}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
