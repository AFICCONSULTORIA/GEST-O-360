import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  FileCode,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Lock,
  Copy,
  Check,
  ExternalLink,
  Download,
  BookOpen,
  ChevronDown,
  ChevronUp,
  History,
} from 'lucide-react';
import type { Institution } from '../../types';
import { getApiAuthHeaders, supabase } from '../../lib/supabase';
import { InstitutionCertA1Card } from './InstitutionCertA1Card';
import { RtcClassTribLookup } from './RtcClassTribLookup';

interface NfseNacionalEmitterTabProps {
  currentInstitution?: Institution | null;
  onAuditEmittedXml?: (xml: string, label: string) => void;
}

interface EmissionHistoryRow {
  id: string;
  ambiente: string;
  status: string;
  dps_numero: number;
  chave_acesso?: string | null;
  numero_nfse?: string | null;
  tomador_nome: string;
  valor_servico: number;
  erro_sefin?: string | null;
  created_at: string;
}

const formatBRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const NfseNacionalEmitterTab: React.FC<NfseNacionalEmitterTabProps> = ({
  currentInstitution,
  onAuditEmittedXml,
}) => {
  const [ambiente, setAmbiente] = useState<'homologacao' | 'producao'>('homologacao');
  const [showCertVault, setShowCertVault] = useState(false);
  const [showClassTribPicker, setShowClassTribPicker] = useState(false);

  // Dados da DPS
  const [serie, setSerie] = useState('1');
  const [nDPS, setNDPS] = useState<number>(1);
  const [dataCompetencia, setDataCompetencia] = useState(new Date().toISOString().slice(0, 10));
  const [cLocEmi, setCLocEmi] = useState('5108204'); // IBGE 7 dígitos
  const [prestadorCpfCnpj, setPrestadorCpfCnpj] = useState('');
  const [prestadorIM, setPrestadorIM] = useState('');
  const [opSimpNac, setOpSimpNac] = useState<1 | 2 | 3>(1);

  const [tomadorCpfCnpj, setTomadorCpfCnpj] = useState('');
  const [tomadorNome, setTomadorNome] = useState(currentInstitution?.name || '');

  const [cTribNac, setCTribNac] = useState('040101');
  const [cNBS, setCNBS] = useState('123012200');
  const [xDescServ, setXDescServ] = useState('');
  const [cst, setCst] = useState('200');
  const [cClassTrib, setCClassTrib] = useState('200029');

  const [valorServico, setValorServico] = useState<number>(2400);
  const [aliquotaIss, setAliquotaIss] = useState<number>(3);
  const [issRetido, setIssRetido] = useState<boolean>(true);
  const [valorIrrf, setValorIrrf] = useState<number>(0);

  // Certificado avulso opcional (para prestadores externos sem salvar no cofre da prefeitura)
  const [useOneTimePfx, setUseOneTimePfx] = useState(false);
  const [oneTimeFile, setOneTimeFile] = useState<File | null>(null);
  const [oneTimePassword, setOneTimePassword] = useState('');

  // Estados de execução e resultado
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewXml, setPreviewXml] = useState<string | null>(null);
  const [copiedXml, setCopiedXml] = useState(false);
  const [emissionResult, setEmissionResult] = useState<{
    ok: boolean;
    status?: string;
    dpsId?: string;
    chaveAcesso?: string;
    numeroNfse?: string;
    xmlNfse?: string;
    error?: string;
  } | null>(null);

  const [history, setHistory] = useState<EmissionHistoryRow[]>([]);

  const loadHistory = React.useCallback(async () => {
    try {
      let query = supabase
        .from('nfse_emissions')
        .select('id, ambiente, status, dps_numero, chave_acesso, numero_nfse, tomador_nome, valor_servico, erro_sefin, created_at')
        .order('created_at', { ascending: false })
        .limit(8);
      if (currentInstitution?.id) {
        query = query.eq('institution_id', currentInstitution.id);
      }
      const { data } = await query;
      if (Array.isArray(data)) setHistory(data as EmissionHistoryRow[]);
    } catch {
      // Sem sessão autenticada ou tabela vazia
    }
  }, [currentInstitution?.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const totals = useMemo(() => {
    const vIss = Number(((valorServico * aliquotaIss) / 100).toFixed(2));
    const vIssRet = issRetido ? vIss : 0;
    const vLiq = Math.max(0, Number((valorServico - vIssRet - valorIrrf).toFixed(2)));
    return { vIss, vIssRet, vLiq };
  }, [valorServico, aliquotaIss, issRetido, valorIrrf]);

  const buildPayload = async (mode: 'preview_dps' | 'emit') => {
    let oneTimePfxBase64 = '';
    if (mode === 'emit' && useOneTimePfx && oneTimeFile) {
      oneTimePfxBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const r = String(reader.result || '');
          resolve(r.includes(',') ? r.split(',')[1] : r);
        };
        reader.onerror = () => reject(new Error('Falha ao ler arquivo .pfx'));
        reader.readAsDataURL(oneTimeFile);
      });
    }

    return {
      mode,
      ambiente,
      institutionId: currentInstitution?.id,
      serie,
      nDPS,
      dataCompetencia,
      cLocEmi,
      prestadorCpfCnpj,
      prestadorIM,
      opSimpNac,
      tomadorCpfCnpj,
      tomadorNome,
      cTribNac,
      cNBS,
      xDescServ,
      cst,
      cClassTrib,
      valorServico,
      aliquotaIss,
      issRetido,
      valorIrrf,
      ...(oneTimePfxBase64 ? { oneTimePfxBase64, oneTimePassword } : {}),
    };
  };

  const handlePreviewDps = async () => {
    setIsSubmitting(true);
    setEmissionResult(null);
    setPreviewXml(null);
    try {
      const payload = await buildPayload('preview_dps');
      const resp = await fetch('/api/emitir-nfse-nacional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { ok?: boolean; xmlDps?: string; dpsId?: string; error?: string };
      if (data.ok && data.xmlDps) {
        setPreviewXml(data.xmlDps);
      } else {
        setEmissionResult({ ok: false, error: data.error || 'Preencha todos os campos obrigatórios.' });
      }
    } catch (err: unknown) {
      setEmissionResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Erro ao gerar prévia da DPS.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmitNfse = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setEmissionResult(null);
    setPreviewXml(null);

    try {
      const payload = await buildPayload('emit');
      const headers = await getApiAuthHeaders();
      const resp = await fetch('/api/emitir-nfse-nacional', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        status?: string;
        dpsId?: string;
        chaveAcesso?: string;
        numeroNfse?: string;
        xmlNfse?: string;
        xmlDpsAssinado?: string;
        error?: string;
      };

      setEmissionResult({
        ok: Boolean(data.ok),
        status: data.status,
        dpsId: data.dpsId,
        chaveAcesso: data.chaveAcesso,
        numeroNfse: data.numeroNfse,
        xmlNfse: data.xmlNfse,
        error: data.error,
      });

      if (data.xmlDpsAssinado) setPreviewXml(data.xmlDpsAssinado);
      if (data.ok) {
        setNDPS((prev) => prev + 1);
        loadHistory();
      }
    } catch (err: unknown) {
      setEmissionResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Erro ao transmitir DPS para a Sefin Nacional.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadDanfse = async (chave: string, amb: string) => {
    const headers = await getApiAuthHeaders();
    const instParam = currentInstitution?.id ? `&institutionId=${encodeURIComponent(currentInstitution.id)}` : '';
    const resp = await fetch(
      `/api/danfse-pdf?chave=${encodeURIComponent(chave)}&ambiente=${encodeURIComponent(amb)}${instParam}`,
      { headers }
    );
    if (!resp.ok) return;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho + Seletor de Ambiente */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/20 shrink-0">
              <Send size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-white">
                Emissor Oficial NFS-e Padrão Nacional (Sefin Nacional)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Assinatura XMLDSig com Certificado A1 + transmissão direta via mTLS (sem intermediários pagos) + geração de DANFSe PDF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setAmbiente('homologacao')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition ${
                  ambiente === 'homologacao'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Homologação (Testes)
              </button>
              <button
                type="button"
                onClick={() => setAmbiente('producao')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition ${
                  ambiente === 'producao'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Produção (Oficial)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowCertVault((v) => !v)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-xs font-bold text-slate-700 dark:text-neutral-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Lock size={13} />
              {showCertVault ? 'Ocultar Cofre A1' : 'Certificado A1 (Cofre)'}
            </button>

            <a
              href="https://www.nfse.gov.br/EmissorNacional"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5 hover:bg-neutral-50"
            >
              <ExternalLink size={13} /> Emissor Web Gov.br
            </a>
          </div>
        </div>

        {showCertVault && (
          <InstitutionCertA1Card
            institutionId={currentInstitution?.id}
            institutionName={currentInstitution?.name}
          />
        )}

        {/* Formulário da DPS */}
        <form onSubmit={handleEmitNfse} className="space-y-5">
          {/* Bloco 1: Identificação & Prestador */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                CNPJ / CPF do Prestador *
              </label>
              <input
                type="text"
                required
                value={prestadorCpfCnpj}
                onChange={(e) => setPrestadorCpfCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Município IBGE (7 dígitos) *
              </label>
              <input
                type="text"
                required
                value={cLocEmi}
                onChange={(e) => setCLocEmi(e.target.value)}
                placeholder="5108204"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Série / Nº DPS *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={serie}
                  onChange={(e) => setSerie(e.target.value)}
                  className="w-20 px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                />
                <input
                  type="number"
                  min={1}
                  value={nDPS}
                  onChange={(e) => setNDPS(Number(e.target.value) || 1)}
                  className="flex-1 px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Regime Simples Nacional
              </label>
              <select
                value={opSimpNac}
                onChange={(e) => setOpSimpNac(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
              >
                <option value={1}>1 - Não Optante (Regime Regular)</option>
                <option value={2}>2 - Optante MEI</option>
                <option value={3}>3 - Optante ME / EPP</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                CNPJ / CPF do Tomador *
              </label>
              <input
                type="text"
                required
                value={tomadorCpfCnpj}
                onChange={(e) => setTomadorCpfCnpj(e.target.value)}
                placeholder="03.503.646/0001-80"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Nome / Razão Social do Tomador *
              </label>
              <input
                type="text"
                required
                value={tomadorNome}
                onChange={(e) => setTomadorNome(e.target.value)}
                placeholder="MUNICIPIO DE TORIXOREU"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Competência
              </label>
              <input
                type="date"
                value={dataCompetencia}
                onChange={(e) => setDataCompetencia(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>
          </div>

          {/* Bloco 2: Serviço, Valores e Reforma Tributária */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Cód. Tributação Nacional (cTribNac) *
              </label>
              <input
                type="text"
                required
                value={cTribNac}
                onChange={(e) => setCTribNac(e.target.value)}
                placeholder="040101"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Código NBS
              </label>
              <input
                type="text"
                value={cNBS}
                onChange={(e) => setCNBS(e.target.value)}
                placeholder="123012200"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Valor do Serviço (R$) *
              </label>
              <input
                type="number"
                min={0.01}
                step={0.01}
                required
                value={valorServico}
                onChange={(e) => setValorServico(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                Alíquota ISS (%) / IRRF (R$)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.25}
                  value={aliquotaIss}
                  onChange={(e) => setAliquotaIss(Number(e.target.value) || 0)}
                  className="w-20 px-2.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                />
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={valorIrrf}
                  onChange={(e) => setValorIrrf(Number(e.target.value) || 0)}
                  placeholder="IRRF"
                  className="flex-1 px-2.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                cClassTrib (LC 214/2025)
              </label>
              <button
                type="button"
                onClick={() => setShowClassTribPicker((v) => !v)}
                className="w-full px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-mono font-black text-indigo-700 dark:text-indigo-300 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-1">
                  <BookOpen size={12} /> {cst}/{cClassTrib}
                </span>
                {showClassTribPicker ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>
          </div>

          {showClassTribPicker && (
            <RtcClassTribLookup
              onSelectCode={(item) => {
                setCst(item.codigo_cst);
                setCClassTrib(item.codigo_cclasstrib);
                setShowClassTribPicker(false);
              }}
            />
          )}

          <div>
            <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              Discriminação / Descrição do Serviço *
            </label>
            <textarea
              rows={3}
              required
              value={xDescServ}
              onChange={(e) => setXDescServ(e.target.value)}
              placeholder="Descreva detalhadamente o serviço prestado, número do processo/contrato e dados bancários..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs"
            />
          </div>

          {/* Opções de Retenção + Certificado Avulso */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={issRetido}
                  onChange={(e) => setIssRetido(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                ISS Retido pelo Tomador (LC 116/2003)
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useOneTimePfx}
                  onChange={(e) => setUseOneTimePfx(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                Usar Certificado A1 avulso do prestador nesta emissão
              </label>
            </div>

            <div className="text-right text-xs">
              <span className="text-neutral-500">ISS ({aliquotaIss}%): </span>
              <strong className="font-mono">{formatBRL(totals.vIss)}</strong>
              <span className="mx-2 text-neutral-300">|</span>
              <span className="text-neutral-500">Valor Líquido: </span>
              <strong className="font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                {formatBRL(totals.vLiq)}
              </strong>
            </div>
          </div>

          {useOneTimePfx && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800">
              <input
                type="file"
                accept=".pfx,.p12"
                onChange={(e) => setOneTimeFile(e.target.files?.[0] || null)}
                className="text-xs font-bold"
              />
              <input
                type="password"
                value={oneTimePassword}
                onChange={(e) => setOneTimePassword(e.target.value)}
                placeholder="Senha do Certificado A1 avulso (não é salva no banco)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-indigo-200 dark:border-indigo-800 text-xs font-bold"
              />
            </div>
          )}

          {/* Botões de Ação */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handlePreviewDps}
              className="px-5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <FileCode size={15} /> Gerar Prévia XML DPS (v1.00)
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-6 py-2.5 rounded-xl text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer ${
                ambiente === 'producao'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {isSubmitting ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              {ambiente === 'producao'
                ? 'Assinar e Emitir NFS-e (Produção)'
                : 'Assinar e Testar na Sefin (Homologação)'}
            </button>
          </div>
        </form>
      </div>

      {/* Resultado da Emissão */}
      {emissionResult && (
        <div
          className={`p-5 rounded-3xl border space-y-3 ${
            emissionResult.ok
              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {emissionResult.ok ? (
                <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
              ) : (
                <XCircle size={22} className="text-rose-600 shrink-0" />
              )}
              <div>
                <h4 className="text-sm font-black text-neutral-900 dark:text-white">
                  {emissionResult.ok
                    ? `NFS-e Nº ${emissionResult.numeroNfse || 'Autorizada'} emitida na Sefin Nacional!`
                    : 'Não foi possível concluir a emissão na Sefin Nacional'}
                </h4>
                {emissionResult.chaveAcesso && (
                  <p className="text-xs font-mono text-emerald-800 dark:text-emerald-300">
                    Chave: {emissionResult.chaveAcesso}
                  </p>
                )}
                {emissionResult.error && (
                  <p className="text-xs text-rose-800 dark:text-rose-300 mt-0.5">{emissionResult.error}</p>
                )}
              </div>
            </div>

            {emissionResult.ok && emissionResult.chaveAcesso && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadDanfse(emissionResult.chaveAcesso!, ambiente)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} /> Baixar DANFSe PDF
                </button>
                {emissionResult.xmlNfse && onAuditEmittedXml && (
                  <button
                    type="button"
                    onClick={() =>
                      onAuditEmittedXml(
                        emissionResult.xmlNfse!,
                        `NFS-e Emitida Nº ${emissionResult.numeroNfse || ''}`
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Auditar Nota Emitida
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visualizador do XML DPS */}
      {previewXml && (
        <div className="bg-neutral-950 text-emerald-300 rounded-3xl p-5 border border-neutral-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold text-neutral-400">
              XML Oficial DPS v1.00 (Padrão Sefin Nacional)
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(previewXml);
                setCopiedXml(true);
                setTimeout(() => setCopiedXml(false), 1800);
              }}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedXml ? <Check size={13} /> : <Copy size={13} />}
              {copiedXml ? 'XML Copiado' : 'Copiar XML DPS'}
            </button>
          </div>
          <pre className="text-[11px] font-mono overflow-x-auto max-h-80 whitespace-pre-wrap">
            {previewXml}
          </pre>
        </div>
      )}

      {/* Histórico recente de emissões */}
      {history.length > 0 && (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
            <History size={16} className="text-indigo-500" />
            <h4 className="text-sm font-black text-neutral-900 dark:text-white">
              Últimas Emissões NFS-e Nacional
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 dark:bg-neutral-800/60 text-[10px] uppercase text-neutral-500">
                <tr>
                  <th className="px-5 py-2.5">DPS / NFS-e</th>
                  <th className="px-5 py-2.5">Tomador</th>
                  <th className="px-5 py-2.5">Ambiente</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Valor</th>
                  <th className="px-5 py-2.5 text-right">DANFSe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {history.map((row) => (
                  <tr key={row.id}>
                    <td className="px-5 py-3 font-mono font-bold">
                      DPS {row.dps_numero} {row.numero_nfse ? `• NFS-e ${row.numero_nfse}` : ''}
                    </td>
                    <td className="px-5 py-3 font-medium truncate max-w-[200px]">{row.tomador_nome}</td>
                    <td className="px-5 py-3 uppercase text-[10px] font-bold">{row.ambiente}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          row.status === 'autorizada'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-bold">
                      {formatBRL(Number(row.valor_servico) || 0)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {row.chave_acesso && row.status === 'autorizada' ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadDanfse(row.chave_acesso!, row.ambiente)}
                          className="text-indigo-600 hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download size={12} /> PDF
                        </button>
                      ) : (
                        <span className="text-neutral-400 text-[10px]" title={row.erro_sefin || ''}>
                          {row.erro_sefin ? <AlertTriangle size={13} className="inline text-amber-500" /> : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
