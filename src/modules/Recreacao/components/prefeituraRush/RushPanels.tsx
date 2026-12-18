/**
 * Painéis React do "Prefeitura Rush": overlays (início, pausa, recurso, fim) e
 * painel lateral (placar, metas, power-ups, carreira e Top 3).
 */
import React from 'react';
import { BadgeCheck, Gavel, Play, RotateCcw, Stamp, Target, Trophy } from 'lucide-react';
import { MISSION_LABELS } from './engine';
import { careerRank, type CareerStats, type SurfersRankEntry } from './storage';
import { POWER_UP_INFO, REVIVE_COST, type Mission, type PowerUpKind, type RunStats } from './types';

const PRIMARY_BTN =
  'inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold shadow-lg transition cursor-pointer';
const OVERLAY = 'absolute inset-0 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-4';

export const StartOverlay: React.FC<{ onStart: () => void; career: CareerStats }> = ({ onStart, career }) => {
  const rank = careerRank(career);
  return (
    <div className={`${OVERLAY} bg-slate-950/80`}>
      <div className="space-y-1">
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
          Cargo atual: {rank.title}
        </span>
        <h4 className="text-3xl font-black text-white tracking-tight">Prefeitura Rush</h4>
        <p className="text-xs sm:text-sm text-slate-300 max-w-md">
          Atravesse os setores da prefeitura: troque de pista (<strong className="text-white">← →</strong>), pule
          caixas (<strong className="text-white">↑</strong>), abaixe sob reuniões (<strong className="text-white">↓</strong>) e
          fuja dos carrinhos do correio. Cumpra metas para aumentar o multiplicador!
        </p>
      </div>
      <button type="button" onClick={onStart} className={PRIMARY_BTN}>
        <Play size={16} className="fill-slate-950" />
        Bater o ponto e correr
      </button>
      <p className="text-[11px] text-slate-400">Espaço/Enter para começar • P para pausar • M para som</p>
    </div>
  );
};

export const PauseOverlay: React.FC<{ onResume: () => void; missions: Mission[] }> = ({ onResume, missions }) => (
  <div className={`${OVERLAY} bg-slate-950/75`}>
    <p className="text-2xl font-extrabold text-white">Pausa para o cafezinho ☕</p>
    <MissionList missions={missions} dark />
    <button type="button" onClick={onResume} className={PRIMARY_BTN}>
      <Play size={15} className="fill-slate-950" />
      Continuar
    </button>
  </div>
);

export const ReviveOverlay: React.FC<{
  secondsLeft: number;
  coins: number;
  onRevive: () => void;
  onGiveUp: () => void;
}> = ({ secondsLeft, coins, onRevive, onGiveUp }) => (
  <div className={`${OVERLAY} bg-rose-950/70`}>
    <span className="w-14 h-14 rounded-2xl bg-white/10 text-white flex items-center justify-center">
      <Gavel size={28} />
    </span>
    <div className="space-y-1">
      <h4 className="text-2xl font-black text-white">Interpor recurso administrativo?</h4>
      <p className="text-sm text-rose-100">
        Use <strong>{REVIVE_COST} carimbos</strong> (você tem {coins}) para continuar a corrida. Só uma vez por corrida!
      </p>
    </div>
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      <button type="button" onClick={onRevive} className={PRIMARY_BTN}>
        <Stamp size={16} />
        Continuar ({Math.ceil(secondsLeft)}s)
      </button>
      <button
        type="button"
        onClick={onGiveUp}
        className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
      >
        Encerrar expediente
      </button>
    </div>
    <div className="w-56 h-1.5 rounded-full bg-white/15 overflow-hidden">
      <div className="h-full bg-amber-400 transition-[width] duration-100" style={{ width: `${(secondsLeft / 6) * 100}%` }} />
    </div>
  </div>
);

export const GameOverOverlay: React.FC<{
  score: number;
  meters: number;
  coins: number;
  isNewRecord: boolean;
  stats: RunStats;
  onRestart: () => void;
  onExit?: () => void;
}> = ({ score, meters, coins, isNewRecord, stats, onRestart, onExit }) => (
  <div className={`${OVERLAY} bg-slate-950/85`}>
    <div className="space-y-1">
      {isNewRecord ? (
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black animate-pulse">
          🏆 NOVO RECORDE!
        </span>
      ) : (
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-xs font-bold">
          Expediente encerrado!
        </span>
      )}
      <h4 className="text-4xl font-black text-white tabular-nums">{score.toLocaleString('pt-BR')} pts</h4>
      <p className="text-xs text-slate-300">
        {meters.toLocaleString('pt-BR')}m percorridos • {coins} carimbos
      </p>
    </div>
    <div className="grid grid-cols-4 gap-2 text-[11px] text-slate-300">
      {[
        ['Pulos', stats.jumps],
        ['Abaixadas', stats.slides],
        ['Power-ups', stats.powerups],
        ['Maior combo', stats.maxCombo],
      ].map(([lbl, val]) => (
        <div key={lbl} className="rounded-xl bg-white/5 border border-white/10 px-2.5 py-1.5">
          <p className="text-base font-black text-white tabular-nums">{val}</p>
          <p>{lbl}</p>
        </div>
      ))}
    </div>
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      <button
        type="button"
        onClick={onRestart}
        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition cursor-pointer"
      >
        <RotateCcw size={14} />
        Correr de novo
      </button>
      {onExit && (
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
        >
          Catálogo
        </button>
      )}
    </div>
  </div>
);

export const MissionList: React.FC<{ missions: Mission[]; dark?: boolean }> = ({ missions, dark }) => (
  <ul className={`space-y-2 w-full ${dark ? 'max-w-xs text-left' : ''}`}>
    {missions.map((m) => {
      const pct = Math.min(100, (m.progress / m.target) * 100);
      return (
        <li key={m.kind} className="text-xs">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`flex items-center gap-1.5 ${
                m.done ? 'text-emerald-500 font-bold' : dark ? 'text-slate-200' : 'text-neutral-700 dark:text-neutral-200'
              }`}
            >
              {m.done ? <BadgeCheck size={13} /> : <Target size={13} className="opacity-60" />}
              {MISSION_LABELS[m.kind]}
            </span>
            <span className={`tabular-nums font-semibold ${dark ? 'text-slate-300' : 'text-neutral-500 dark:text-neutral-400'}`}>
              {Math.floor(m.progress)}/{m.target}
            </span>
          </div>
          <div className={`mt-1 h-1.5 rounded-full overflow-hidden ${dark ? 'bg-white/15' : 'bg-neutral-200 dark:bg-neutral-800'}`}>
            <div
              className={`h-full rounded-full ${m.done ? 'bg-emerald-500' : 'bg-amber-400'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </li>
      );
    })}
  </ul>
);

const CARD = 'rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50';
const MEDALS = ['🥇', '🥈', '🥉'];

export const SidePanel: React.FC<{
  score: number;
  record: number;
  coins: number;
  meters: number;
  speedMult: number;
  multiplier: number;
  missionLevel: number;
  missions: Mission[];
  career: CareerStats;
  top3: SurfersRankEntry[];
}> = ({ score, record, coins, meters, speedMult, multiplier, missionLevel, missions, career, top3 }) => {
  const rank = careerRank(career);
  const rankPct = rank.next ? Math.min(100, (career.totalCoins / rank.next) * 100) : 100;
  return (
    <div className="lg:col-span-4 space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div className={`${CARD} p-3.5`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Pontos</p>
          <p className="mt-0.5 text-2xl font-black text-neutral-900 dark:text-white tabular-nums">
            {score.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className={`${CARD} p-3.5`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">Recorde</p>
          <p className="mt-0.5 text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
            {record.toLocaleString('pt-BR')}
          </p>
        </div>
        <div className={`${CARD} p-3`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
            <Stamp size={12} className="text-amber-500" /> Carimbos
          </p>
          <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">{coins}</p>
        </div>
        <div className={`${CARD} p-3`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Distância / Vel.
          </p>
          <p className="text-lg font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
            {meters}m • {speedMult.toFixed(1)}x
          </p>
        </div>
      </div>

      <div className={`${CARD} p-3.5 space-y-2.5`}>
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
            <Target size={14} className="text-amber-500" /> Metas do setor • Nível {missionLevel + 1}
          </p>
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">x{multiplier}</span>
        </div>
        {missions.length > 0 ? (
          <MissionList missions={missions} />
        ) : (
          <p className="text-xs text-neutral-500 dark:text-neutral-400">Comece a corrida para receber 3 metas.</p>
        )}
      </div>

      <div className={`${CARD} p-3.5 space-y-2 text-xs text-neutral-600 dark:text-neutral-300`}>
        <p className="font-bold text-neutral-900 dark:text-white">Power-ups do corredor</p>
        {(Object.keys(POWER_UP_INFO) as PowerUpKind[]).map((k) => {
          const info = POWER_UP_INFO[k];
          const desc: Record<PowerUpKind, string> = {
            coffee: 'velocidade extra e derruba tudo pela frente.',
            magnet: 'atrai carimbos das 3 pistas.',
            shield: 'protege contra 1 batida.',
            double: 'cada carimbo vale 2.',
          };
          return (
            <div key={k} className="flex items-center gap-2">
              <span className="text-base">{info.symbol}</span>
              <span>
                <strong>{info.label}:</strong> {desc[k]}
                {info.duration > 0 && <span className="text-neutral-400"> ({info.duration}s)</span>}
              </span>
            </div>
          );
        })}
      </div>

      <div className={`${CARD} p-3.5 space-y-1.5`}>
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-neutral-900 dark:text-white">Carreira: {rank.title}</span>
          <span className="text-neutral-500 dark:text-neutral-400">{career.runs} corridas</span>
        </div>
        <div className="h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${rankPct}%` }} />
        </div>
        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
          {career.totalCoins.toLocaleString('pt-BR')} carimbos na carreira
          {rank.next ? ` • promoção em ${rank.next.toLocaleString('pt-BR')}` : ' • topo da carreira!'}
        </p>
      </div>

      <div className={`${CARD} p-3.5 space-y-2`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
            <Trophy size={14} className="text-amber-500" />
            Melhores corridas
          </span>
          <span className="text-[10px] text-neutral-500 dark:text-neutral-400">Neste dispositivo</span>
        </div>
        {top3.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-1">Faça sua primeira corrida para inaugurar o placar!</p>
        ) : (
          <ol className="space-y-1.5">
            {top3.map((entry, idx) => (
              <li
                key={`${entry.playerName}-${entry.date}-${idx}`}
                className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span>{MEDALS[idx] || `${idx + 1}º`}</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100 truncate">{entry.playerName}</span>
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                  {entry.score.toLocaleString('pt-BR')} pts
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
};
