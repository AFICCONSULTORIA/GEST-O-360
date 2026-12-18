import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Heart, Pause, Play, RotateCcw, Sparkles, Wind } from 'lucide-react';

interface ZenBreathingMiniGameProps {
  onExit?: () => void;
}

type BreathingPresetId = '478' | 'box' | 'calm';

interface BreathingPhase {
  key: 'inhale' | 'hold' | 'exhale' | 'rest';
  label: string;
  guidance: string;
  seconds: number;
  scale: number;
  ringClass: string;
  coreClass: string;
}

interface BreathingPreset {
  id: BreathingPresetId;
  name: string;
  subtitle: string;
  phases: BreathingPhase[];
}

interface ZenStats {
  sessions: number;
  totalMinutes: number;
}

const ZEN_STATS_KEY = 'g360-zen-breathing-stats-v1';

const PRESETS: BreathingPreset[] = [
  {
    id: '478',
    name: 'Respiração 4-7-8',
    subtitle: 'Alívio profundo da tensão e ansiedade',
    phases: [
      {
        key: 'inhale',
        label: 'Inspire',
        guidance: 'Puxe o ar suavemente pelo nariz',
        seconds: 4,
        scale: 1.24,
        ringClass: 'border-emerald-400/50 bg-emerald-400/15',
        coreClass: 'from-emerald-500 to-teal-500',
      },
      {
        key: 'hold',
        label: 'Segure',
        guidance: 'Mantenha o ar nos pulmões com leveza',
        seconds: 7,
        scale: 1.24,
        ringClass: 'border-indigo-400/50 bg-indigo-400/15',
        coreClass: 'from-indigo-500 to-violet-500',
      },
      {
        key: 'exhale',
        label: 'Expire',
        guidance: 'Solte o ar devagar pela boca, relaxando os ombros',
        seconds: 8,
        scale: 0.78,
        ringClass: 'border-sky-400/50 bg-sky-400/15',
        coreClass: 'from-sky-500 to-cyan-500',
      },
    ],
  },
  {
    id: 'box',
    name: 'Quadrada 4-4-4-4',
    subtitle: 'Foco e clareza antes de reuniões',
    phases: [
      {
        key: 'inhale',
        label: 'Inspire',
        guidance: 'Puxe o ar de forma constante pelo nariz',
        seconds: 4,
        scale: 1.22,
        ringClass: 'border-emerald-400/50 bg-emerald-400/15',
        coreClass: 'from-emerald-500 to-teal-500',
      },
      {
        key: 'hold',
        label: 'Segure',
        guidance: 'Mantenha a calma e a postura relaxada',
        seconds: 4,
        scale: 1.22,
        ringClass: 'border-indigo-400/50 bg-indigo-400/15',
        coreClass: 'from-indigo-500 to-violet-500',
      },
      {
        key: 'exhale',
        label: 'Expire',
        guidance: 'Solte o ar suavemente até esvaziar',
        seconds: 4,
        scale: 0.78,
        ringClass: 'border-sky-400/50 bg-sky-400/15',
        coreClass: 'from-sky-500 to-cyan-500',
      },
      {
        key: 'rest',
        label: 'Pausa',
        guidance: 'Aguarde em silêncio antes do próximo ciclo',
        seconds: 4,
        scale: 0.78,
        ringClass: 'border-slate-400/40 bg-slate-400/10',
        coreClass: 'from-slate-500 to-sky-600',
      },
    ],
  },
  {
    id: 'calm',
    name: 'Calma Suave 4-6',
    subtitle: 'Ritmo leve e acessível para qualquer momento',
    phases: [
      {
        key: 'inhale',
        label: 'Inspire',
        guidance: 'Encha os pulmões sem pressa',
        seconds: 4,
        scale: 1.22,
        ringClass: 'border-emerald-400/50 bg-emerald-400/15',
        coreClass: 'from-emerald-500 to-teal-500',
      },
      {
        key: 'exhale',
        label: 'Expire',
        guidance: 'Solte devagar e deixe a tensão ir embora',
        seconds: 6,
        scale: 0.78,
        ringClass: 'border-sky-400/50 bg-sky-400/15',
        coreClass: 'from-sky-500 to-indigo-500',
      },
    ],
  },
];

const CYCLE_OPTIONS = [3, 5, 8] as const;

function readZenStats(): ZenStats {
  try {
    const raw = localStorage.getItem(ZEN_STATS_KEY);
    if (!raw) return { sessions: 0, totalMinutes: 0 };
    const parsed = JSON.parse(raw);
    return {
      sessions: Number(parsed.sessions) || 0,
      totalMinutes: Number(parsed.totalMinutes) || 0,
    };
  } catch {
    return { sessions: 0, totalMinutes: 0 };
  }
}

function saveZenStats(stats: ZenStats): void {
  try {
    localStorage.setItem(ZEN_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export const ZenBreathingMiniGame: React.FC<ZenBreathingMiniGameProps> = ({ onExit }) => {
  const [presetId, setPresetId] = useState<BreathingPresetId>('478');
  const [targetCycles, setTargetCycles] = useState<number>(4);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [completed, setCompleted] = useState<boolean>(false);
  const [currentCycle, setCurrentCycle] = useState<number>(1);
  const [phaseIdx, setPhaseIdx] = useState<number>(0);
  const [phaseElapsedMs, setPhaseElapsedMs] = useState<number>(0);
  const [stats, setStats] = useState<ZenStats>(() => readZenStats());

  const preset = useMemo(
    () => PRESETS.find((p) => p.id === presetId) || PRESETS[0],
    [presetId]
  );
  const currentPhase = preset.phases[phaseIdx] || preset.phases[0];
  const cycleDurationSec = useMemo(
    () => preset.phases.reduce((sum, p) => sum + p.seconds, 0),
    [preset.phases]
  );

  const resetSession = (nextPresetId?: BreathingPresetId, nextCycles?: number) => {
    if (nextPresetId) setPresetId(nextPresetId);
    if (nextCycles) setTargetCycles(nextCycles);
    setIsRunning(false);
    setCompleted(false);
    setCurrentCycle(1);
    setPhaseIdx(0);
    setPhaseElapsedMs(0);
  };

  useEffect(() => {
    if (!isRunning || completed) return;

    const tickMs = 100;
    const id = window.setInterval(() => {
      setPhaseElapsedMs((prev) => {
        const next = prev + tickMs;
        const phaseDurationMs = currentPhase.seconds * 1000;
        if (next < phaseDurationMs) return next;

        // Avança para próxima fase ou próximo ciclo
        const nextPhaseIdx = phaseIdx + 1;
        if (nextPhaseIdx < preset.phases.length) {
          setPhaseIdx(nextPhaseIdx);
          return 0;
        }

        if (currentCycle < targetCycles) {
          setCurrentCycle((c) => c + 1);
          setPhaseIdx(0);
          return 0;
        }

        // Sessão concluída!
        setIsRunning(false);
        setCompleted(true);
        const minutesAdded = Math.max(1, Math.round((cycleDurationSec * targetCycles) / 60));
        setStats((prevStats) => {
          const updated: ZenStats = {
            sessions: prevStats.sessions + 1,
            totalMinutes: prevStats.totalMinutes + minutesAdded,
          };
          saveZenStats(updated);
          return updated;
        });
        return phaseDurationMs;
      });
    }, tickMs);

    return () => window.clearInterval(id);
  }, [completed, currentCycle, currentPhase.seconds, cycleDurationSec, isRunning, phaseIdx, preset.phases.length, targetCycles]);

  const remainingPhaseSec = Math.max(
    1,
    Math.ceil((currentPhase.seconds * 1000 - phaseElapsedMs) / 1000)
  );
  const totalEstimatedSec = cycleDurationSec * targetCycles;
  const estMins = Math.floor(totalEstimatedSec / 60);
  const estSecs = totalEstimatedSec % 60;

  const circleScale = isRunning ? currentPhase.scale : 0.92;
  const transitionSeconds = isRunning ? currentPhase.seconds : 0.6;

  return (
    <div className="rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden">
      {/* Barra superior */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
            <Wind size={19} />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-tight">
              Pausa Respiração Guiada
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {preset.name} • {preset.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => resetSession()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <RotateCcw size={14} />
            Reiniciar
          </button>
        </div>
      </div>

      {/* Conteúdo */}
      <div className="p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Coluna Esquerda: Palco Zen */}
        <div className="lg:col-span-7 flex flex-col items-center justify-center gap-6 py-4">
          {completed ? (
            <div className="w-full max-w-md rounded-3xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-8 text-center space-y-4">
              <span className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg">
                <CheckCircle2 size={32} />
              </span>
              <div className="space-y-1">
                <h4 className="text-xl font-extrabold text-neutral-900 dark:text-white">
                  Pausa concluída!
                </h4>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  Você completou {targetCycles} ciclos de {preset.name}. Respire leve e volte no seu
                  ritmo.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    resetSession();
                    setIsRunning(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition cursor-pointer"
                >
                  <Play size={15} />
                  Fazer mais uma pausa
                </button>
                {onExit && (
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-white dark:hover:bg-neutral-800 transition cursor-pointer"
                  >
                    Voltar ao catálogo
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Círculo Respiratório Animado */}
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
                {/* Halo externo */}
                <div
                  className={`absolute inset-4 rounded-full border-2 ${currentPhase.ringClass}`}
                  style={{
                    transform: `scale(${circleScale * 1.08})`,
                    transition: `transform ${transitionSeconds}s ease-in-out`,
                  }}
                />
                {/* Halo intermediário */}
                <div
                  className={`absolute inset-9 rounded-full border ${currentPhase.ringClass}`}
                  style={{
                    transform: `scale(${circleScale})`,
                    transition: `transform ${transitionSeconds}s ease-in-out`,
                  }}
                />
                {/* Núcleo central */}
                <div
                  className={`relative w-40 h-40 sm:w-44 sm:h-44 rounded-full bg-gradient-to-br ${currentPhase.coreClass} text-white shadow-2xl flex flex-col items-center justify-center text-center p-4`}
                  style={{
                    transform: `scale(${circleScale})`,
                    transition: `transform ${transitionSeconds}s ease-in-out`,
                  }}
                >
                  <span className="text-xs font-bold uppercase tracking-widest opacity-90">
                    {isRunning ? currentPhase.label : 'Pronto'}
                  </span>
                  <span className="text-4xl sm:text-5xl font-black tabular-nums leading-none mt-1">
                    {isRunning ? remainingPhaseSec : `${currentPhase.seconds}s`}
                  </span>
                  <span className="text-[11px] font-semibold opacity-85 mt-1">
                    Ciclo {currentCycle} de {targetCycles}
                  </span>
                </div>
              </div>

              {/* Orientação textual */}
              <div className="text-center space-y-1.5 max-w-md min-h-[54px]">
                <p className="text-base sm:text-lg font-bold text-neutral-900 dark:text-white">
                  {isRunning ? currentPhase.guidance : 'Sente-se confortável e solte os ombros'}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isRunning
                    ? `Acompanhe o movimento suave do círculo (${preset.name})`
                    : `Duração estimada: ${estMins > 0 ? `${estMins}min ` : ''}${estSecs > 0 ? `${estSecs}s` : ''}`}
                </p>
              </div>

              {/* Botão Principal */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsRunning((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-sm font-extrabold shadow-lg shadow-sky-500/20 transition cursor-pointer"
                >
                  {isRunning ? <Pause size={17} /> : <Play size={17} className="fill-white" />}
                  {isRunning ? 'Pausar' : phaseElapsedMs > 0 || currentCycle > 1 ? 'Continuar' : 'Iniciar Pausa'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Coluna Direita: Ritmos, Ciclos e Bem-Estar */}
        <div className="lg:col-span-5 space-y-4">
          {/* Seleção de Ritmo */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Escolha o ritmo
            </p>
            <div className="space-y-2">
              {PRESETS.map((p) => {
                const selected = p.id === presetId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => resetSession(p.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
                      selected
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/15 text-sky-950 dark:text-sky-100'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{p.name}</span>
                      <span className="text-[11px] font-semibold opacity-75">
                        {p.phases.map((ph) => ph.seconds).join('-')}s
                      </span>
                    </div>
                    <p className="text-xs opacity-75 mt-0.5">{p.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantidade de Ciclos */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Duração da pausa
            </p>
            <div className="grid grid-cols-3 gap-2">
              {CYCLE_OPTIONS.map((cycles) => (
                <button
                  key={cycles}
                  type="button"
                  onClick={() => resetSession(undefined, cycles)}
                  className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    targetCycles === cycles
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  {cycles} ciclos
                </button>
              ))}
            </div>
          </div>

          {/* Estatísticas Zen */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
              <Heart size={13} className="text-rose-500" />
              Seu histórico de bem-estar
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-3 text-center">
                <p className="text-2xl font-black text-sky-600 dark:text-sky-400 tabular-nums">
                  {stats.sessions}
                </p>
                <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Pausas feitas
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 p-3 text-center">
                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {stats.totalMinutes} min
                </p>
                <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Tempo relaxando
                </p>
              </div>
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-start gap-1.5 pt-1">
              <Sparkles size={13} className="shrink-0 mt-0.5 text-sky-500" />
              <span>Sem pontuação e sem pressa — apenas 2 minutos para cuidar da sua mente.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ZenBreathingMiniGame;
