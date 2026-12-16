import React from 'react';
import { ArrowLeft, CheckCircle2, Clock, LifeBuoy, Wrench } from 'lucide-react';
import type { ModuleMaintenanceConfig } from '../types';
import { DEFAULT_MAINTENANCE_MESSAGE, DEFAULT_MAINTENANCE_TITLE } from '../services/moduleMaintenanceService';
import { LogoCompass } from './LogoCompass';
import { MaintenanceFunnyScene } from './MaintenanceFunnyScene';

interface ModuleMaintenanceScreenProps {
  moduleLabel: string;
  config: Pick<ModuleMaintenanceConfig, 'title' | 'message' | 'estimated_return'>;
  onGoHome?: () => void;
  onOpenSupport?: () => void;
  showSupportAction?: boolean;
  compact?: boolean;
}

const MAINTENANCE_STEPS = [
  'Aplicando melhorias e atualizações na aba',
  'Validando segurança e integridade dos dados',
  'Realizando testes técnicos antes da liberação',
];

function formatEstimatedReturn(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ModuleMaintenanceScreen: React.FC<ModuleMaintenanceScreenProps> = ({
  moduleLabel,
  config,
  onGoHome,
  onOpenSupport,
  showSupportAction = true,
  compact = false,
}) => {
  const formattedReturn = formatEstimatedReturn(config.estimated_return);
  const title = config.title?.trim() || DEFAULT_MAINTENANCE_TITLE;
  const message = config.message?.trim() || DEFAULT_MAINTENANCE_MESSAGE;

  if (compact) {
    return (
      <div className="rounded-2xl overflow-hidden border border-emerald-700/30 bg-gradient-to-br from-[#0f3d42] via-[#135954] to-[#1f7a5c] p-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-5">
            <MaintenanceFunnyScene compact />
          </div>
          <div className="sm:col-span-7 bg-[#FAF9F6] dark:bg-neutral-900 rounded-2xl p-4 border-2 border-slate-800/80 dark:border-neutral-700 shadow-lg text-left">
            <div className="flex items-center gap-2 mb-1.5">
              <Wrench className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                Gestão 360 • {moduleLabel}
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight">
              {title}
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-neutral-300 mt-1.5 leading-relaxed line-clamp-3 whitespace-pre-line">
              {message}
            </p>
            {formattedReturn && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                <Clock className="w-3 h-3 shrink-0" />
                <span>Previsão: {formattedReturn}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 sm:py-8 animate-in fade-in duration-300">
      <div className="relative mx-auto max-w-5xl rounded-[32px] overflow-hidden shadow-2xl border border-emerald-900/20 dark:border-emerald-500/20 bg-gradient-to-b from-[#0f3d42] via-[#135c56] to-[#23855d]">
        {/* Halo decorativo suave */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-amber-400/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-emerald-300/15 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 p-6 sm:p-10 items-center">
          {/* Coluna Esquerda: Animação divertida do Técnico + Servidor Rebelde */}
          <div className="lg:col-span-6 flex flex-col items-center">
            <div className="w-full max-w-md lg:max-w-none shadow-2xl rounded-3xl">
              <MaintenanceFunnyScene />
            </div>

            <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/25 backdrop-blur-md border border-white/15 text-emerald-50 text-[11px] font-bold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>Manutenção Programada • Gestão 360</span>
            </div>
          </div>

          {/* Coluna Direita: Tela / Monitor Estilo Gestão 360 */}
          <div className="lg:col-span-6">
            <div className="rounded-[28px] bg-[#FAF9F6] dark:bg-neutral-900 border-[4px] border-[#1e293b] dark:border-neutral-700 shadow-[0_20px_50px_rgba(0,0,0,0.28)] p-6 sm:p-8 text-left">
              {/* Cabeçalho do Monitor com Marca Gestão 360 */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-neutral-800">
                <div className="flex items-center gap-2.5 min-w-0">
                  <LogoCompass size={26} disableExpand />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-600 dark:text-neutral-300">
                        GESTÃO 360
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                      Aba: {moduleLabel}
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                  Em Ajuste
                </span>
              </div>

              {/* Título e Mensagem Personalizada */}
              <div className="mt-5">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  {title}
                </h2>
                <p className="mt-3 text-sm text-slate-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                  {message}
                </p>
              </div>

              {/* Lista de Etapas (estilo visual da referência) */}
              <ul className="mt-5 space-y-2.5">
                {MAINTENANCE_STEPS.map((step) => (
                  <li
                    key={step}
                    className="flex items-center gap-2.5 text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>

              {/* Previsão de Retorno */}
              {formattedReturn && (
                <div className="mt-5 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>Previsão de retorno: {formattedReturn}</span>
                </div>
              )}

              {/* Ações */}
              {(onGoHome || (showSupportAction && onOpenSupport)) && (
                <div className="mt-6 pt-5 border-t border-slate-200 dark:border-neutral-800 flex flex-wrap items-center gap-3">
                  {onGoHome && (
                    <button
                      type="button"
                      onClick={onGoHome}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs shadow-lg shadow-amber-500/25 transition cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Voltar ao Início
                    </button>
                  )}
                  {showSupportAction && onOpenSupport && (
                    <button
                      type="button"
                      onClick={onOpenSupport}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-slate-700 dark:text-neutral-200 border border-slate-200 dark:border-neutral-700 font-bold text-xs transition cursor-pointer"
                    >
                      <LifeBuoy className="w-4 h-4" />
                      Falar com o Suporte
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModuleMaintenanceScreen;
