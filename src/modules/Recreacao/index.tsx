import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookA,
  Brain,
  Clock,
  Coffee,
  Flame,
  FolderArchive,
  Gamepad2,
  Keyboard,
  Play,
  Sparkles,
  Trophy,
  Wind,
  Wrench,
} from 'lucide-react';
import { MaintenanceMiniGame } from '../../components/MaintenanceMiniGame';
import {
  fetchTop3MiniGameScores,
  type MiniGameScoreEntry,
} from '../../services/maintenanceMiniGameService';
import { MINI_GAMES_CATALOG } from './catalog';
import { AdminSurfersMiniGame } from './components/AdminSurfersMiniGame';
import { BreakTimerWidget } from './components/BreakTimerWidget';
import { FileTetrisMiniGame } from './components/FileTetrisMiniGame';
import { MemoryCityMiniGame } from './components/MemoryCityMiniGame';
import { WordBreakMiniGame } from './components/WordBreakMiniGame';
import { ZenBreathingMiniGame } from './components/ZenBreathingMiniGame';
import type { MiniGameDefinition, MiniGameId, RecreacaoModuleProps } from './types';

const GAME_ICONS: Record<MiniGameId, React.ElementType> = {
  admin_surfers: Flame,
  maintenance_runner: Wrench,
  file_tetris: FolderArchive,
  zen_breathing: Wind,
  memory_city: Brain,
  word_break: BookA,
};

const MEDALS = ['🥇', '🥈', '🥉'];

const TETRIS_RECORD_KEY = 'g360-file-tetris-record';
const SURFERS_RECORD_KEY = 'g360-admin-surfers-record';
const WORD_STATS_KEY = 'g360-word-break-stats-v1';
const ZEN_STATS_KEY = 'g360-zen-breathing-stats-v1';
const MEMORY_BEST_MEDIUM_KEY = 'g360-memory-city-best-medium';

function readTetrisRecord(): number {
  try {
    return Number(localStorage.getItem(TETRIS_RECORD_KEY)) || 0;
  } catch {
    return 0;
  }
}

function readSurfersRecord(): number {
  try {
    return Number(localStorage.getItem(SURFERS_RECORD_KEY)) || 0;
  } catch {
    return 0;
  }
}

function readWordStats(): { wins: number; streak: number; bestStreak: number } {
  try {
    const raw = localStorage.getItem(WORD_STATS_KEY);
    if (!raw) return { wins: 0, streak: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw);
    return {
      wins: Number(parsed.wins) || 0,
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
    };
  } catch {
    return { wins: 0, streak: 0, bestStreak: 0 };
  }
}

function readZenStats(): { sessions: number; totalMinutes: number } {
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

function readMemoryBest(): { moves: number; seconds: number } | null {
  try {
    const raw = localStorage.getItem(MEMORY_BEST_MEDIUM_KEY);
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

export const RecreacaoModule: React.FC<RecreacaoModuleProps> = ({
  currentUser,
  currentInstitution,
}) => {
  const [activeGameId, setActiveGameId] = useState<MiniGameId | null>(null);
  const [runnerTop3, setRunnerTop3] = useState<MiniGameScoreEntry[]>([]);
  const [surfersRecord, setSurfersRecord] = useState<number>(() => readSurfersRecord());
  const [tetrisRecord, setTetrisRecord] = useState<number>(() => readTetrisRecord());
  const [wordStats, setWordStats] = useState(() => readWordStats());
  const [zenStats, setZenStats] = useState(() => readZenStats());
  const [memoryBest, setMemoryBest] = useState(() => readMemoryBest());

  const availableGames = MINI_GAMES_CATALOG.filter((game) => game.status === 'available');
  const upcomingGames = MINI_GAMES_CATALOG.filter((game) => game.status === 'coming_soon');
  const activeGame = MINI_GAMES_CATALOG.find((game) => game.id === activeGameId) || null;

  useEffect(() => {
    if (activeGameId !== null) return;
    setSurfersRecord(readSurfersRecord());
    setTetrisRecord(readTetrisRecord());
    setWordStats(readWordStats());
    setZenStats(readZenStats());
    setMemoryBest(readMemoryBest());
    let active = true;
    fetchTop3MiniGameScores(currentInstitution?.id).then((list) => {
      if (active) setRunnerTop3(list);
    });
    return () => {
      active = false;
    };
  }, [activeGameId, currentInstitution?.id]);

  const handleStartGame = (game: MiniGameDefinition) => {
    if (game.status !== 'available') return;
    setActiveGameId(game.id);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Cabeçalho do Módulo */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
            <Sparkles size={14} />
            <span>Espaço do Servidor • Intervalo &amp; Bem-Estar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2.5">
            <Gamepad2 className="text-emerald-600 dark:text-emerald-400 shrink-0" size={28} />
            <span>Recreação &amp; Pausa</span>
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
            Um cantinho leve para descansar a mente, dar uma pausa rápida no expediente e voltar com
            mais energia. Escolha um mini-game e aproveite o intervalo.
          </p>
        </div>

        <BreakTimerWidget />
      </div>

      {/* Palco do Mini-Game Ativo */}
      {activeGame ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveGameId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
              >
                <ArrowLeft size={15} />
                Voltar aos jogos
              </button>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white truncate">
                  {activeGame.title}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                  {activeGame.subtitle}
                </p>
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <Keyboard size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{activeGame.controlsHint}</span>
            </div>
          </div>

          <div
            className={
              activeGame.id === 'admin_surfers' ||
              activeGame.id === 'file_tetris' ||
              activeGame.id === 'word_break' ||
              activeGame.id === 'memory_city' ||
              activeGame.id === 'zen_breathing'
                ? 'max-w-5xl mx-auto'
                : 'max-w-4xl mx-auto'
            }
          >
            {activeGame.id === 'admin_surfers' && (
              <AdminSurfersMiniGame
                onExit={() => setActiveGameId(null)}
                playerName={currentUser?.name}
                institutionId={currentInstitution?.id}
              />
            )}
            {activeGame.id === 'maintenance_runner' && (
              <MaintenanceMiniGame
                onExit={() => setActiveGameId(null)}
                exitTitle="Voltar ao catálogo de recreação"
                playerName={currentUser?.name}
                institutionId={currentInstitution?.id}
              />
            )}
            {activeGame.id === 'file_tetris' && (
              <FileTetrisMiniGame
                onExit={() => setActiveGameId(null)}
                playerName={currentUser?.name}
                institutionId={currentInstitution?.id}
              />
            )}
            {activeGame.id === 'word_break' && (
              <WordBreakMiniGame
                onExit={() => setActiveGameId(null)}
                playerName={currentUser?.name}
              />
            )}
            {activeGame.id === 'zen_breathing' && (
              <ZenBreathingMiniGame onExit={() => setActiveGameId(null)} />
            )}
            {activeGame.id === 'memory_city' && (
              <MemoryCityMiniGame onExit={() => setActiveGameId(null)} />
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Jogos Disponíveis Agora */}
          <section aria-label="Jogos disponíveis" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
                Disponíveis para jogar
              </h2>
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {availableGames.length} {availableGames.length === 1 ? 'jogo ativo' : 'jogos ativos'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {availableGames.map((game) => {
                const Icon = GAME_ICONS[game.id];
                const isSurfers = game.id === 'admin_surfers';
                const isRunner = game.id === 'maintenance_runner';
                const isTetris = game.id === 'file_tetris';
                const isWord = game.id === 'word_break';
                const isZen = game.id === 'zen_breathing';

                return (
                  <div
                    key={game.id}
                    className="group rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-sm hover:border-emerald-500/60 hover:shadow-md transition-all flex flex-col"
                  >
                    {/* Imagem de Prévia do Mini-Game */}
                    <button
                      type="button"
                      onClick={() => handleStartGame(game)}
                      aria-label={`Jogar ${game.title}`}
                      className="relative w-full aspect-video overflow-hidden bg-slate-900 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500"
                    >
                      <img
                        src={game.previewImage}
                        alt={`Prévia do mini-game ${game.title}`}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md text-white text-[11px] font-bold border border-white/15">
                          <Icon size={12} />
                          {game.category}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-neutral-950 text-[11px] font-extrabold shadow-sm">
                          {game.badge}
                        </span>
                      </div>
                      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md text-white/95 text-[11px] font-semibold border border-white/15">
                          <Clock size={11} />
                          {game.durationLabel}
                        </span>
                        <span className="w-10 h-10 rounded-full bg-amber-400 group-hover:bg-amber-300 text-neutral-950 flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-110">
                          <Play size={16} className="fill-neutral-950 ml-0.5" />
                        </span>
                      </div>
                    </button>

                    {/* Destaque Visual + Ação */}
                    <div
                      className={`p-5 bg-gradient-to-br ${game.accentGradient} text-white flex flex-col justify-between gap-4`}
                    >
                      <div className="space-y-2">
                        <div>
                          <h3 className="text-xl font-extrabold tracking-tight">{game.title}</h3>
                          <p className="mt-0.5 text-xs sm:text-sm text-white/90 font-medium">
                            {game.subtitle}
                          </p>
                        </div>

                        <p className="text-xs sm:text-sm text-white/90 leading-relaxed">{game.description}</p>
                      </div>

                      <div className="space-y-3.5">
                        <div className="flex flex-wrap gap-2">
                          {game.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-semibold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleStartGame(game)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-sm font-extrabold shadow-lg shadow-black/15 transition cursor-pointer"
                          >
                            <Play size={16} className="fill-neutral-950" />
                            Jogar agora
                          </button>
                          <span className="text-xs text-white/85 flex items-center gap-1.5">
                            <Keyboard size={14} className="shrink-0" />
                            <span className="truncate max-w-[230px]">{game.controlsHint}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Rodapé Informativo do Card */}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4 bg-neutral-50/70 dark:bg-neutral-950/40">
                      {isSurfers ? (
                        <>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                                <Trophy size={15} className="text-emerald-500" />
                                Seu Recorde Local
                              </h4>
                              <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                {surfersRecord.toLocaleString('pt-BR')} pts
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                              <span className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                ☕ Turbo Café
                              </span>
                              <span className="px-2 py-1 rounded-lg bg-pink-500/15 text-pink-700 dark:text-pink-300">
                                🧲 Ímã
                              </span>
                              <span className="px-2 py-1 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
                                🛡️ Compliance
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                            <Flame
                              size={15}
                              className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400"
                            />
                            <span>
                              Use <strong>← →</strong> para trocar de pista, <strong>↑</strong> para
                              pular caixas e <strong>↓</strong> para deslizar sob faixas de reunião!
                            </span>
                          </div>
                        </>
                      ) : isRunner ? (
                        <>
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                                <Trophy size={15} className="text-amber-500" />
                                Ranking Top 3
                              </h4>
                              <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 truncate max-w-[160px]">
                                {currentInstitution?.name || 'Ranking geral'}
                              </span>
                            </div>

                            {runnerTop3.length === 0 ? (
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 p-3 text-center">
                                Nenhuma pontuação registrada ainda — inaugure o placar!
                              </p>
                            ) : (
                              <ol className="space-y-1.5">
                                {runnerTop3.slice(0, 3).map((entry, idx) => (
                                  <li
                                    key={entry.id || `${entry.player_name}-${idx}`}
                                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800"
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span className="text-sm shrink-0">
                                        {MEDALS[idx] || `${idx + 1}º`}
                                      </span>
                                      <span className="text-xs sm:text-sm font-semibold text-neutral-800 dark:text-neutral-100 truncate">
                                        {entry.player_name}
                                      </span>
                                    </span>
                                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                      {entry.score.toLocaleString('pt-BR')} pts
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>

                          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                            <Coffee
                              size={15}
                              className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400"
                            />
                            <span>
                              Dica: pegue as xícaras de café durante a corrida para ativar o{' '}
                              <strong>Modo Turbo</strong>.
                            </span>
                          </div>
                        </>
                      ) : isTetris ? (
                        <>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                                <Trophy size={15} className="text-sky-500" />
                                Seu Recorde Local
                              </h4>
                              <span className="text-sm font-black text-sky-600 dark:text-sky-400 tabular-nums">
                                {tetrisRecord.toLocaleString('pt-BR')} pts
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {[
                                { tag: 'PDF', color: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300' },
                                { tag: 'XLS', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
                                { tag: 'DOC', color: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
                                { tag: 'ZIP', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
                                { tag: 'LEI', color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
                                { tag: 'IMG', color: 'bg-orange-500/15 text-orange-700 dark:text-orange-300' },
                                { tag: 'URG', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
                              ].map((chip) => (
                                <span
                                  key={chip.tag}
                                  className={`px-2 py-1 rounded-lg text-[11px] font-extrabold ${chip.color}`}
                                >
                                  .{chip.tag}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-500/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-sky-900 dark:text-sky-200">
                            <FolderArchive
                              size={15}
                              className="shrink-0 mt-0.5 text-sky-600 dark:text-sky-400"
                            />
                            <span>
                              Dica: use a tecla <strong>C</strong> para guardar um arquivo difícil e
                              feche 4 linhas juntas para fazer um <strong>Arquivo Perfeito</strong>!
                            </span>
                          </div>
                        </>
                      ) : isWord ? (
                        <>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                                <Trophy size={15} className="text-violet-500" />
                                Seu Desempenho
                              </h4>
                              <span className="text-xs font-bold text-violet-600 dark:text-violet-400">
                                {wordStats.wins} {wordStats.wins === 1 ? 'vitória' : 'vitórias'} • Seq.{' '}
                                {wordStats.streak}
                              </span>
                            </div>

                            <div className="flex items-center justify-center gap-1.5 py-1">
                              {[
                                { ch: 'P', cls: 'bg-emerald-600 text-white' },
                                { ch: 'A', cls: 'bg-emerald-600 text-white' },
                                { ch: 'U', cls: 'bg-amber-500 text-white' },
                                { ch: 'S', cls: 'bg-neutral-500 text-white' },
                                { ch: 'A', cls: 'bg-emerald-600 text-white' },
                              ].map((t, idx) => (
                                <span
                                  key={idx}
                                  className={`w-8 h-8 rounded-lg font-black text-sm flex items-center justify-center ${t.cls}`}
                                >
                                  {t.ch}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200/70 dark:border-violet-500/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-violet-900 dark:text-violet-200">
                            <BookA
                              size={15}
                              className="shrink-0 mt-0.5 text-violet-600 dark:text-violet-400"
                            />
                            <span>
                              Jogue a <strong>Palavra do Dia</strong> ou pratique no{' '}
                              <strong>Treino Livre</strong> e copie o resultado 🟩🟨⬛ para a equipe!
                            </span>
                          </div>
                        </>
                      ) : isZen ? (
                        <>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                                <Wind size={15} className="text-sky-500" />
                                Pausas Concluídas
                              </h4>
                              <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
                                {zenStats.sessions} {zenStats.sessions === 1 ? 'sessão' : 'sessões'} •{' '}
                                {zenStats.totalMinutes} min
                              </span>
                            </div>

                            <div className="flex items-center justify-center gap-2 py-1 text-xs font-bold">
                              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                Inspira 4s
                              </span>
                              <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                Segura 7s
                              </span>
                              <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                                Expira 8s
                              </span>
                            </div>
                          </div>

                          <div className="rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-500/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-sky-900 dark:text-sky-200">
                            <Wind
                              size={15}
                              className="shrink-0 mt-0.5 text-sky-600 dark:text-sky-400"
                            />
                            <span>
                              Escolha entre os ritmos <strong>4-7-8</strong>,{' '}
                              <strong>Quadrada</strong> ou <strong>Calma 4-6</strong> para relaxar.
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-sm font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                                <Trophy size={15} className="text-amber-500" />
                                Recorde (8 pares)
                              </h4>
                              <span className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                {memoryBest
                                  ? `${memoryBest.moves} jogadas • ${memoryBest.seconds}s`
                                  : 'Ainda sem recorde'}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {['Prefeitura', 'Saúde', 'Educação', 'Obras', 'Frota', 'Cafezinho'].map(
                                (label) => (
                                  <span
                                    key={label}
                                    className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-bold"
                                  >
                                    {label}
                                  </span>
                                )
                              )}
                            </div>
                          </div>

                          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                            <Brain
                              size={15}
                              className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
                            />
                            <span>
                              Acerte pares em sequência para fazer <strong>Combo</strong> e buscar as{' '}
                              <strong>3 estrelas</strong>!
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Próximos Mini-Games (exibido somente quando houver itens em breve) */}
          {upcomingGames.length > 0 && (
          <section aria-label="Próximos mini-games" className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
                Em breve no espaço de recreação
              </h2>
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                Novos mini-games rápidos e relaxantes estão sendo planejados para os seus intervalos.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {upcomingGames.map((game) => {
                const Icon = GAME_ICONS[game.id];
                return (
                  <div
                    key={game.id}
                    className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-800 bg-white/70 dark:bg-neutral-900/60 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-10 h-10 rounded-xl bg-gradient-to-br ${game.accentGradient} text-white flex items-center justify-center opacity-85`}
                        >
                          <Icon size={20} />
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                          {game.badge}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-neutral-900 dark:text-white">
                          {game.title}
                        </h3>
                        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                          {game.category} • {game.durationLabel}
                        </p>
                      </div>

                      <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        {game.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {game.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-[11px] font-medium text-neutral-500 dark:text-neutral-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          )}
        </div>
      )}
    </div>
  );
};

export default RecreacaoModule;
