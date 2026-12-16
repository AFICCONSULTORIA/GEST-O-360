import React, { useState } from 'react';
import { ShieldCheck, Check, Copy, Cpu, FileCheck2, Clock, Info } from 'lucide-react';
import type { RtcIntegrationMetadata } from '../../types/rtc';

interface RtcEngineSealProps {
  metadata?: RtcIntegrationMetadata;
  compact?: boolean;
}

export const RtcEngineSeal: React.FC<RtcEngineSealProps> = ({ metadata, compact = false }) => {
  const [copiedHash, setCopiedHash] = useState(false);

  const isOfficial = metadata?.engineSource === 'rfb_rtc_api';

  const handleCopyHash = () => {
    if (!metadata?.engineHash) return;
    navigator.clipboard?.writeText(metadata.engineHash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
          isOfficial
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
            : 'bg-slate-50 dark:bg-neutral-800/70 border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-300'
        }`}
      >
        {isOfficial ? <ShieldCheck size={12} className="text-emerald-600 shrink-0" /> : <Cpu size={12} className="text-slate-500 shrink-0" />}
        <span>
          {isOfficial
            ? `Motor Oficial RFB RTC${metadata.engineVersion ? ` v${metadata.engineVersion}` : ''}`
            : 'Motor Determinístico Local (NT 2026.010 / NT 008)'}
        </span>
        {isOfficial && metadata.xsdValidated && (
          <span
            className={`ml-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
              metadata.xsdValid
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            {metadata.xsdValid ? 'XSD OK' : 'XSD ERRO'}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
        isOfficial
          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/80'
          : 'bg-slate-50/80 dark:bg-neutral-900/70 border-slate-200 dark:border-neutral-800'
      }`}
    >
      <div className="flex items-start sm:items-center gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isOfficial
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
              : 'bg-slate-200 dark:bg-neutral-800 text-slate-700 dark:text-neutral-300'
          }`}
        >
          {isOfficial ? <ShieldCheck size={20} /> : <Cpu size={20} />}
        </div>

        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs font-black uppercase tracking-wider ${
                isOfficial
                  ? 'text-emerald-900 dark:text-emerald-200'
                  : 'text-slate-800 dark:text-neutral-200'
              }`}
            >
              {isOfficial
                ? 'Selo de Auditoria Oficial — Calculadora RTC (Receita Federal)'
                : 'Auditoria Determinística Local — Gestão 360'}
            </span>
            {isOfficial && metadata?.engineVersion && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono font-bold">
                v{metadata.engineVersion}
              </span>
            )}
          </div>

          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
            {isOfficial
              ? 'Validado contra o motor oficial da Reforma Tributária (Portaria Cotec nº 342/2026 — LC nº 214/2025).'
              : 'Regras NT 2026.010 / NT 008 aplicadas localmente. Configure RTC_CALCULATOR_URL para ativar o recálculo e XSD oficial da RFB.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isOfficial && metadata?.xsdValidated && (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
              metadata.xsdValid
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            <FileCheck2 size={12} />
            {metadata.xsdValid ? 'XSD Oficial Conforme' : 'Falha XSD Oficial'}
          </span>
        )}

        {isOfficial && metadata?.engineHash && (
          <button
            type="button"
            onClick={handleCopyHash}
            title={`Hash criptográfico oficial: ${metadata.engineHash}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950 transition-colors cursor-pointer"
          >
            {copiedHash ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
            <span>{copiedHash ? 'Hash copiado' : `${metadata.engineHash.slice(0, 14)}…`}</span>
          </button>
        )}

        {typeof metadata?.latencyMs === 'number' && metadata.latencyMs > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[10px] font-mono text-neutral-500">
            <Clock size={10} />
            {metadata.latencyMs}ms
          </span>
        )}

        {!isOfficial && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 text-[10px] font-bold text-slate-600 dark:text-neutral-300">
            <Info size={11} />
            Fallback Seguro
          </span>
        )}
      </div>
    </div>
  );
};
