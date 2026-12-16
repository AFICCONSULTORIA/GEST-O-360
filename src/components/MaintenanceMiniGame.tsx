import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bug, Coffee, Flame, Play, RotateCcw, Trophy, Zap, ZapOff } from 'lucide-react';

type SlotEntityType = 'bug' | 'coffee' | 'cable';

interface ActiveSlot {
  type: SlotEntityType;
  id: number;
}

interface FloatingFeedback {
  slotIndex: number;
  text: string;
  tone: 'emerald' | 'amber' | 'rose';
  key: number;
}

const HIGH_SCORE_KEY = 'gestao360-maintenance-minigame-highscore';
const GAME_DURATION_SEC = 30;
const GRID_SIZE = 9;

function readHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = Number(raw || '0');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // localStorage indisponível
  }
}

function getRankLabel(score: number): { title: string; subtitle: string } {
  if (score >= 400) {
    return { title: 'Lenda do Gestão 360', subtitle: 'Você já pode assumir o plantão do TI!' };
  }
  if (score >= 250) {
    return { title: 'Mestre dos Servidores', subtitle: 'Nenhum bug sobreviveu ao seu clique.' };
  }
  if (score >= 120) {
    return { title: 'Técnico de Plantão', subtitle: 'Bom ritmo! Mais um café e bate o recorde.' };
  }
  return { title: 'Estagiário do Café', subtitle: 'Aqueça os dedos e tente outra rodada!' };
}

export const MaintenanceMiniGame: React.FC = () => {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'finished'>('idle');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState<number>(readHighScore);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [combo, setCombo] = useState(0);
  const [slots, setSlots] = useState<(ActiveSlot | null)[]>(() => Array(GRID_SIZE).fill(null));
  const [feedback, setFeedback] = useState<FloatingFeedback | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const entityCounterRef = useRef(0);
  const scoreRef = useRef(0);
  const highScoreRef = useRef(highScore);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    highScoreRef.current = highScore;
  }, [highScore]);

  const startGame = useCallback(() => {
    setScore(0);
    scoreRef.current = 0;
    setCombo(0);
    setTimeLeft(GAME_DURATION_SEC);
    setSlots(Array(GRID_SIZE).fill(null));
    setFeedback(null);
    setIsNewRecord(false);
    setPhase('playing');
  }, []);

  // Cronômetro regressivo
  useEffect(() => {
    if (phase !== 'playing') return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setPhase('finished');
          setSlots(Array(GRID_SIZE).fill(null));
          if (scoreRef.current > highScoreRef.current) {
            setHighScore(scoreRef.current);
            saveHighScore(scoreRef.current);
            setIsNewRecord(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  // Spawner dinâmico de Bugs, Cafés e Cabos
  useEffect(() => {
    if (phase !== 'playing') return;

    const spawn = () => {
      setSlots((prev) => {
        const emptyIndices = prev
          .map((item, idx) => (item === null ? idx : -1))
          .filter((idx) => idx !== -1);
        if (emptyIndices.length === 0) return prev;

        const targetIdx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
        const roll = Math.random();
        const type: SlotEntityType = roll < 0.68 ? 'bug' : roll < 0.85 ? 'coffee' : 'cable';
        const id = ++entityCounterRef.current;

        const next = [...prev];
        next[targetIdx] = { type, id };

        const lifetimeMs = type === 'coffee' ? 1150 : type === 'cable' ? 1450 : 1350;
        window.setTimeout(() => {
          setSlots((current) => {
            if (current[targetIdx]?.id !== id) return current;
            const cleared = [...current];
            cleared[targetIdx] = null;
            return cleared;
          });
        }, lifetimeMs);

        return next;
      });
    };

    spawn();
    const spawner = window.setInterval(spawn, 650);
    return () => window.clearInterval(spawner);
  }, [phase]);

  const handleSlotClick = (idx: number) => {
    if (phase !== 'playing') return;
    const entity = slots[idx];
    if (!entity) return;

    // Remove imediatamente
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });

    const fbKey = ++entityCounterRef.current;

    if (entity.type === 'bug') {
      const nextCombo = combo + 1;
      const multiplier = nextCombo >= 8 ? 3 : nextCombo >= 4 ? 2 : 1;
      const points = 10 * multiplier;
      setCombo(nextCombo);
      setScore((prev) => prev + points);
      setFeedback({
        slotIndex: idx,
        text: multiplier > 1 ? `+${points} (x${multiplier})` : `+${points}`,
        tone: 'emerald',
        key: fbKey,
      });
    } else if (entity.type === 'coffee') {
      const points = 25;
      setCombo((prev) => prev + 1);
      setScore((prev) => prev + points);
      setTimeLeft((prev) => Math.min(prev + 2, 45));
      setFeedback({
        slotIndex: idx,
        text: '+25 • +2s ☕',
        tone: 'amber',
        key: fbKey,
      });
    } else {
      // Cabo de energia — penalidade
      setCombo(0);
      setScore((prev) => Math.max(0, prev - 15));
      setFeedback({
        slotIndex: idx,
        text: '-15 Cabo!',
        tone: 'rose',
        key: fbKey,
      });
    }
  };

  const multiplier = combo >= 8 ? 3 : combo >= 4 ? 2 : 1;
  const rank = getRankLabel(score);

  return (
    <div className="w-full min-h-[320px] sm:min-h-[400px] lg:min-h-[460px] rounded-[28px] bg-gradient-to-b from-[#0b2f34] via-[#0e3f45] to-[#08262a] border border-white/15 p-4 sm:p-6 flex flex-col justify-between gap-4 select-none shadow-2xl">
      {/* Placar superior */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-2xl bg-black/25 border border-white/10 px-3 py-2 text-center">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/70">Pontos</p>
          <p className="text-lg sm:text-xl font-black text-white font-mono leading-tight">{score}</p>
        </div>

        <div className="rounded-2xl bg-black/25 border border-white/10 px-3 py-2 text-center">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80">Tempo</p>
          <p
            className={`text-lg sm:text-xl font-black font-mono leading-tight ${
              timeLeft <= 5 && phase === 'playing' ? 'text-rose-400 animate-pulse' : 'text-amber-300'
            }`}
          >
            {timeLeft}s
          </p>
        </div>

        <div className="rounded-2xl bg-black/25 border border-white/10 px-3 py-2 text-center">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/70 flex items-center justify-center gap-1">
            <Trophy className="w-3 h-3 text-amber-400" /> Recorde
          </p>
          <p className="text-lg sm:text-xl font-black text-emerald-300 font-mono leading-tight">
            {Math.max(highScore, score)}
          </p>
        </div>
      </div>

      {/* Área central: Idle / Tabuleiro 3x3 / Fim */}
      {phase === 'idle' && (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2 gap-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
            <Bug className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-black text-white">Caça aos Bugs do Servidor</h3>
            <p className="text-xs sm:text-sm text-emerald-100/80 mt-1 max-w-sm mx-auto">
              Ajude o TI enquanto aguardamos! Clique nos bugs, pegue cafés bônus e evite puxar o cabo de energia.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 border border-emerald-400/25">
              🐞 Bug: +10 pts
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-200 border border-amber-400/25">
              ☕ Café: +25 pts & +2s
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/25">
              ⚡ Cabo: -15 pts
            </span>
          </div>

          <button
            type="button"
            onClick={startGame}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs sm:text-sm shadow-lg shadow-black/25 transition active:scale-95 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Começar Rodada (30s)
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <div className="flex-1 flex flex-col justify-center gap-3">
          <div className="flex items-center justify-between text-[11px] font-bold px-1">
            <span className="text-emerald-100/80">Clique rápido nos ícones que aparecerem!</span>
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                <Flame className="w-3.5 h-3.5" />
                Combo {combo} {multiplier > 1 ? `• x${multiplier}` : ''}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            {slots.map((entity, idx) => {
              const showFb = feedback && feedback.slotIndex === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSlotClick(idx)}
                  className={`relative h-20 sm:h-24 rounded-2xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer active:scale-95 ${
                    entity?.type === 'bug'
                      ? 'bg-emerald-500/20 border-emerald-400/70 hover:bg-emerald-500/30 shadow-lg shadow-emerald-500/15'
                      : entity?.type === 'coffee'
                      ? 'bg-amber-400/20 border-amber-400/80 hover:bg-amber-400/30 shadow-lg shadow-amber-400/20'
                      : entity?.type === 'cable'
                      ? 'bg-rose-500/20 border-rose-400/70 hover:bg-rose-500/30'
                      : 'bg-black/25 border-white/10 hover:border-white/20'
                  }`}
                >
                  {/* Luzinhas decorativas de rack de servidor */}
                  <span className="absolute top-2 left-2.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/50" />
                    <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
                  </span>

                  {entity?.type === 'bug' && (
                    <div className="flex flex-col items-center gap-1 animate-in zoom-in-75 duration-150">
                      <Bug className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-300" />
                      <span className="text-[10px] font-black uppercase text-emerald-200">Bug!</span>
                    </div>
                  )}

                  {entity?.type === 'coffee' && (
                    <div className="flex flex-col items-center gap-1 animate-in zoom-in-75 duration-150">
                      <Coffee className="w-7 h-7 sm:w-8 sm:h-8 text-amber-300" />
                      <span className="text-[10px] font-black uppercase text-amber-200">+Café</span>
                    </div>
                  )}

                  {entity?.type === 'cable' && (
                    <div className="flex flex-col items-center gap-1 animate-in zoom-in-75 duration-150">
                      <ZapOff className="w-7 h-7 sm:w-8 sm:h-8 text-rose-300" />
                      <span className="text-[10px] font-black uppercase text-rose-200">Cabo!</span>
                    </div>
                  )}

                  {!entity && (
                    <span className="text-[10px] font-mono text-white/15">SLOT 0{idx + 1}</span>
                  )}

                  {showFb && (
                    <span
                      key={feedback.key}
                      className={`pointer-events-none absolute -top-2.5 px-2 py-0.5 rounded-full text-[10px] font-black shadow-md animate-bounce ${
                        feedback.tone === 'emerald'
                          ? 'bg-emerald-400 text-neutral-950'
                          : feedback.tone === 'amber'
                          ? 'bg-amber-300 text-neutral-950'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {feedback.text}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {phase === 'finished' && (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2 gap-3.5 animate-in fade-in duration-200">
          <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center">
            {isNewRecord ? <Trophy className="w-8 h-8 animate-bounce" /> : <Zap className="w-8 h-8" />}
          </div>

          {isNewRecord && (
            <span className="px-3 py-1 rounded-full bg-amber-400 text-neutral-950 text-[10px] font-black uppercase tracking-wider">
              Novo Recorde Pessoal!
            </span>
          )}

          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200/75">
              Tempo Esgotado • {score} pontos
            </p>
            <h3 className="text-xl sm:text-2xl font-black text-white mt-0.5">{rank.title}</h3>
            <p className="text-xs sm:text-sm text-emerald-100/80 mt-1">{rank.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={startGame}
            className="mt-1 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs sm:text-sm shadow-lg shadow-black/25 transition active:scale-95 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Jogar Novamente
          </button>
        </div>
      )}

      {/* Rodapé discreto */}
      <div className="text-center text-[10px] text-emerald-100/55 font-medium">
        Mini-game de espera • seu recorde fica salvo neste navegador
      </div>
    </div>
  );
};

export default MaintenanceMiniGame;
