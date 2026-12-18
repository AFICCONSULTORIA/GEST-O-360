import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Coffee,
  FileCheck,
  Flame,
  Globe,
  GraduationCap,
  HardHat,
  HeartPulse,
  Landmark,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  TreePine,
  Trophy,
  Truck,
} from 'lucide-react';

interface MemoryCityMiniGameProps {
  onExit?: () => void;
}

type DifficultyId = 'easy' | 'medium' | 'hard';

interface MemorySymbol {
  id: string;
  label: string;
  icon: React.ElementType;
  bgClass: string;
  textClass: string;
}

interface MemoryCard {
  uid: string;
  symbolId: string;
  matched: boolean;
}

interface MemoryBestRecord {
  moves: number;
  seconds: number;
}

const SYMBOLS: MemorySymbol[] = [
  { id: 'prefeitura', label: 'Prefeitura', icon: Landmark, bgClass: 'bg-blue-500/15', textClass: 'text-blue-600 dark:text-blue-400' },
  { id: 'saude', label: 'Saúde', icon: HeartPulse, bgClass: 'bg-rose-500/15', textClass: 'text-rose-600 dark:text-rose-400' },
  { id: 'educacao', label: 'Educação', icon: GraduationCap, bgClass: 'bg-indigo-500/15', textClass: 'text-indigo-600 dark:text-indigo-400' },
  { id: 'obras', label: 'Obras', icon: HardHat, bgClass: 'bg-amber-500/15', textClass: 'text-amber-600 dark:text-amber-400' },
  { id: 'ambiente', label: 'Meio Ambiente', icon: TreePine, bgClass: 'bg-emerald-500/15', textClass: 'text-emerald-600 dark:text-emerald-400' },
  { id: 'frota', label: 'Frota', icon: Truck, bgClass: 'bg-orange-500/15', textClass: 'text-orange-600 dark:text-orange-400' },
  { id: 'protocolo', label: 'Protocolo', icon: FileCheck, bgClass: 'bg-cyan-500/15', textClass: 'text-cyan-600 dark:text-cyan-400' },
  { id: 'financas', label: 'Finanças', icon: Scale, bgClass: 'bg-violet-500/15', textClass: 'text-violet-600 dark:text-violet-400' },
  { id: 'cafe', label: 'Cafezinho', icon: Coffee, bgClass: 'bg-yellow-500/15', textClass: 'text-yellow-700 dark:text-yellow-400' },
  { id: 'eventos', label: 'Eventos', icon: Sparkles, bgClass: 'bg-fuchsia-500/15', textClass: 'text-fuchsia-600 dark:text-fuchsia-400' },
  { id: 'transparencia', label: 'Portal', icon: Globe, bgClass: 'bg-teal-500/15', textClass: 'text-teal-600 dark:text-teal-400' },
  { id: 'compliance', label: 'Controle', icon: ShieldCheck, bgClass: 'bg-sky-500/15', textClass: 'text-sky-600 dark:text-sky-400' },
];

const DIFFICULTIES: Record<
  DifficultyId,
  { label: string; pairs: number; gridClass: string; threeStarMoves: number }
> = {
  easy: { label: 'Rápido (6 pares)', pairs: 6, gridClass: 'grid-cols-3 sm:grid-cols-4', threeStarMoves: 9 },
  medium: { label: 'Clássico (8 pares)', pairs: 8, gridClass: 'grid-cols-4', threeStarMoves: 13 },
  hard: { label: 'Desafio (12 pares)', pairs: 12, gridClass: 'grid-cols-4 sm:grid-cols-6', threeStarMoves: 21 },
};

const MEMORY_BEST_PREFIX = 'g360-memory-city-best-';

function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck(pairs: number): MemoryCard[] {
  const chosen = shuffleArray(SYMBOLS).slice(0, pairs);
  const doubled = chosen.flatMap((sym) => [
    { uid: `${sym.id}-a`, symbolId: sym.id, matched: false },
    { uid: `${sym.id}-b`, symbolId: sym.id, matched: false },
  ]);
  return shuffleArray(doubled);
}

function readBestRecord(diff: DifficultyId): MemoryBestRecord | null {
  try {
    const raw = localStorage.getItem(`${MEMORY_BEST_PREFIX}${diff}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed.moves === 'number' && typeof parsed.seconds === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveBestRecord(diff: DifficultyId, record: MemoryBestRecord): MemoryBestRecord {
  const current = readBestRecord(diff);
  const isBetter =
    !current ||
    record.moves < current.moves ||
    (record.moves === current.moves && record.seconds < current.seconds);
  const best = isBetter ? record : current;
  if (isBetter) {
    try {
      localStorage.setItem(`${MEMORY_BEST_PREFIX}${diff}`, JSON.stringify(best));
    } catch {
      // ignore storage errors
    }
  }
  return best;
}

function formatClock(totalSec: number): string {
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export const MemoryCityMiniGame: React.FC<MemoryCityMiniGameProps> = ({ onExit }) => {
  const [difficulty, setDifficulty] = useState<DifficultyId>('medium');
  const [cards, setCards] = useState<MemoryCard[]>(() => buildDeck(DIFFICULTIES.medium.pairs));
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [moves, setMoves] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [bestCombo, setBestCombo] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [started, setStarted] = useState<boolean>(false);
  const [won, setWon] = useState<boolean>(false);
  const [bestRecord, setBestRecord] = useState<MemoryBestRecord | null>(() =>
    readBestRecord('medium')
  );

  const timeoutRef = useRef<number | null>(null);
  const config = DIFFICULTIES[difficulty];

  const symbolMap = useMemo(() => {
    const map: Record<string, MemorySymbol> = {};
    for (const s of SYMBOLS) map[s.id] = s;
    return map;
  }, []);

  const matchedPairs = useMemo(
    () => cards.filter((c) => c.matched).length / 2,
    [cards]
  );

  const startNewMatch = useCallback((nextDiff?: DifficultyId) => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    const targetDiff = nextDiff || difficulty;
    if (nextDiff) setDifficulty(nextDiff);
    setCards(buildDeck(DIFFICULTIES[targetDiff].pairs));
    setFlippedUids([]);
    setIsChecking(false);
    setMoves(0);
    setCombo(0);
    setBestCombo(0);
    setElapsedSec(0);
    setStarted(false);
    setWon(false);
    setBestRecord(readBestRecord(targetDiff));
  }, [difficulty]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!started || won) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [started, won]);

  const handleCardClick = (card: MemoryCard) => {
    if (isChecking || won || card.matched || flippedUids.includes(card.uid)) return;
    if (!started) setStarted(true);

    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length < 2) return;

    const nextMoves = moves + 1;
    setMoves(nextMoves);
    setIsChecking(true);

    const [firstUid, secondUid] = nextFlipped;
    const firstCard = cards.find((c) => c.uid === firstUid);
    const secondCard = cards.find((c) => c.uid === secondUid);

    if (firstCard && secondCard && firstCard.symbolId === secondCard.symbolId) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setBestCombo((prev) => Math.max(prev, nextCombo));

      timeoutRef.current = window.setTimeout(() => {
        setCards((prev) => {
          const updated = prev.map((c) =>
            c.uid === firstUid || c.uid === secondUid ? { ...c, matched: true } : c
          );
          const allMatched = updated.every((c) => c.matched);
          if (allMatched) {
            setWon(true);
            const saved = saveBestRecord(difficulty, { moves: nextMoves, seconds: elapsedSec });
            setBestRecord(saved);
          }
          return updated;
        });
        setFlippedUids([]);
        setIsChecking(false);
      }, 280);
    } else {
      setCombo(0);
      timeoutRef.current = window.setTimeout(() => {
        setFlippedUids([]);
        setIsChecking(false);
      }, 720);
    }
  };

  const starsCount =
    moves <= config.threeStarMoves ? 3 : moves <= config.threeStarMoves + 5 ? 2 : 1;

  return (
    <div className="rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden">
      {/* Barra superior */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
            <Brain size={19} />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-tight">
              Memória Municipal
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Encontre os pares dos setores e serviços da prefeitura com o menor número de jogadas
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl bg-neutral-200/70 dark:bg-neutral-800 p-0.5">
            {(['easy', 'medium', 'hard'] as DifficultyId[]).map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => startNewMatch(diff)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  difficulty === diff
                    ? 'bg-white dark:bg-neutral-900 text-amber-700 dark:text-amber-300 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {diff === 'easy' ? '6 pares' : diff === 'medium' ? '8 pares' : '12 pares'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => startNewMatch()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <RotateCcw size={14} />
            Embaralhar
          </button>
        </div>
      </div>

      {/* HUD Compacto */}
      <div className="px-4 sm:px-6 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Pares
          </p>
          <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {matchedPairs} / {config.pairs}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Jogadas
          </p>
          <p className="text-lg font-black text-neutral-900 dark:text-white tabular-nums">
            {moves}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
            <Timer size={12} /> Tempo
          </p>
          <p className="text-lg font-black text-neutral-900 dark:text-white tabular-nums">
            {formatClock(elapsedSec)}
          </p>
        </div>
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
            {combo >= 2 ? (
              <>
                <Flame size={12} className="text-amber-500" /> Combo
              </>
            ) : (
              <>
                <Trophy size={12} className="text-amber-500" /> Recorde
              </>
            )}
          </p>
          <p className="text-lg font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {combo >= 2
              ? `${combo}x seguido!`
              : bestRecord
                ? `${bestRecord.moves} jog. (${formatClock(bestRecord.seconds)})`
                : '—'}
          </p>
        </div>
      </div>

      {/* Banner de Vitória */}
      {won && (
        <div className="mx-4 sm:mx-6 mt-4 rounded-2xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-0.5 text-amber-500">
              {Array.from({ length: 3 }).map((_, i) => (
                <Star
                  key={i}
                  size={20}
                  className={i < starsCount ? 'fill-amber-400 text-amber-500' : 'text-neutral-300 dark:text-neutral-700'}
                />
              ))}
            </div>
            <div>
              <p className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                Memória afiada! Todos os {config.pairs} pares encontrados!
              </p>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                {moves} jogadas em {formatClock(elapsedSec)}
                {bestCombo >= 2 ? ` • Melhor combo: ${bestCombo}x` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => startNewMatch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <RotateCcw size={14} />
              Jogar novamente
            </button>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-500/40 text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-white/60 dark:hover:bg-neutral-800 transition cursor-pointer"
              >
                Catálogo
              </button>
            )}
          </div>
        </div>
      )}

      {/* Grade de Cartas */}
      <div className="p-4 sm:p-6">
        <div className={`grid ${config.gridClass} gap-3 max-w-3xl mx-auto`}>
          {cards.map((card) => {
            const isRevealed = card.matched || flippedUids.includes(card.uid);
            const sym = symbolMap[card.symbolId];
            const Icon = sym.icon;

            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(card)}
                disabled={isRevealed || isChecking}
                aria-label={isRevealed ? sym.label : 'Carta virada para baixo'}
                className={`aspect-square rounded-2xl border-2 p-2.5 flex flex-col items-center justify-center gap-1.5 transition-all duration-200 select-none ${
                  card.matched
                    ? 'border-emerald-500/70 bg-emerald-50/70 dark:bg-emerald-500/15 scale-[0.98]'
                    : isRevealed
                      ? 'border-amber-400 bg-white dark:bg-neutral-800 shadow-md scale-[1.02]'
                      : 'border-neutral-200 dark:border-neutral-700 bg-gradient-to-br from-slate-800 to-slate-900 dark:from-neutral-800 dark:to-neutral-950 hover:border-amber-400/70 hover:-translate-y-0.5 shadow-sm cursor-pointer'
                }`}
              >
                {isRevealed ? (
                  <>
                    <span
                      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center ${sym.bgClass} ${sym.textClass}`}
                    >
                      <Icon size={24} />
                    </span>
                    <span className="text-[11px] sm:text-xs font-bold text-neutral-800 dark:text-neutral-100 leading-tight text-center">
                      {sym.label}
                    </span>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-1 text-amber-400/80">
                    <Landmark size={22} />
                    <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400">
                      G360
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default MemoryCityMiniGame;
