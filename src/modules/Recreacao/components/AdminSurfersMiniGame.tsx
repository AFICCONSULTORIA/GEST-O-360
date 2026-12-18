/**
 * "Prefeitura Rush" — corrida infinita em 3 pistas pelos setores da prefeitura.
 * Este componente é a casca React: loop de animação, controles (teclado, toque,
 * botões), sincronização do HUD e persistência. A lógica fica em `prefeituraRush/`.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coffee,
  Flame,
  Magnet,
  Maximize2,
  Minimize2,
  PenLine,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RushAudio } from './prefeituraRush/audio';
import {
  createInitialState,
  getMultiplier,
  requestJump,
  requestLane,
  requestSlide,
  resetRun,
  revive,
  updateGame,
  type EngineHooks,
} from './prefeituraRush/engine';
import { drawOverlayFx, drawScene } from './prefeituraRush/renderScene';
import {
  drawCanvasHud,
  drawCoin,
  drawCountdown,
  drawObstacle,
  drawParticlesAndTexts,
  drawPlayer,
  drawPowerUp,
} from './prefeituraRush/renderEntities';
import { GameOverOverlay, PauseOverlay, ReviveOverlay, SidePanel, StartOverlay } from './prefeituraRush/RushPanels';
import {
  addRunToCareer,
  readCareer,
  readMuted,
  readRecord,
  readTop3,
  saveMuted,
  saveRecord,
  saveTop3,
  type SurfersRankEntry,
} from './prefeituraRush/storage';
import { BASE_SPEED, CANVAS_H, CANVAS_W, PLAYER_Z, type GameMode, type Mission, type RunStats } from './prefeituraRush/types';

interface AdminSurfersMiniGameProps {
  onExit?: () => void;
  playerName?: string;
  institutionId?: string | null;
}

interface HudSnapshot {
  score: number;
  coins: number;
  meters: number;
  speedMult: number;
  multiplier: number;
  missionLevel: number;
  missions: Mission[];
  coffee: number;
  magnet: number;
  double: number;
  shield: boolean;
  crashTimer: number;
}

const EMPTY_HUD: HudSnapshot = {
  score: 0,
  coins: 0,
  meters: 0,
  speedMult: 1,
  multiplier: 1,
  missionLevel: 0,
  missions: [],
  coffee: 0,
  magnet: 0,
  double: 0,
  shield: false,
  crashTimer: 0,
};

const CONTROL_BTN =
  'h-12 rounded-xl flex items-center justify-center gap-1 text-xs font-bold cursor-pointer active:scale-95 transition select-none';
const NEUTRAL_BTN =
  'border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200';
const TOOLBAR_BTN =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer';

export const AdminSurfersMiniGame: React.FC<AdminSurfersMiniGameProps> = ({ onExit, playerName, institutionId }) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const stateRef = useRef(createInitialState());
  const audioRef = useRef<RushAudio | null>(null);
  if (!audioRef.current) audioRef.current = new RushAudio(readMuted());

  const [mode, setMode] = useState<GameMode>('idle');
  const [isPaused, setIsPaused] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);
  const [finalStats, setFinalStats] = useState<RunStats>({ jumps: 0, slides: 0, powerups: 0, smashed: 0, maxCombo: 0 });
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [record, setRecord] = useState(() => readRecord());
  const [career, setCareer] = useState(() => readCareer());
  const [top3, setTop3] = useState<SurfersRankEntry[]>(() => readTop3(institutionId));
  const [muted, setMuted] = useState(() => readMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => setTop3(readTop3(institutionId)), [institutionId]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      audioRef.current?.dispose();
    };
  }, []);

  const syncHud = useCallback(() => {
    const st = stateRef.current;
    setHud({
      score: Math.floor(st.score),
      coins: st.coins,
      meters: Math.floor(st.distance),
      speedMult: Math.round((st.speed / BASE_SPEED) * 10) / 10,
      multiplier: getMultiplier(st),
      missionLevel: st.missionLevel,
      missions: st.missions.map((m) => ({ ...m })),
      coffee: Math.ceil(st.coffeeTimer),
      magnet: Math.ceil(st.magnetTimer),
      double: Math.ceil(st.doubleTimer),
      shield: st.hasShield,
      crashTimer: st.crashTimer,
    });
  }, []);

  const finishRun = useCallback(() => {
    const st = stateRef.current;
    st.mode = 'over';
    const finalScore = Math.floor(st.score);
    const finalMeters = Math.floor(st.distance);
    const previousRecord = readRecord();
    setIsNewRecord(finalScore > previousRecord && finalScore > 0);
    if (finalScore > previousRecord) {
      saveRecord(finalScore);
      setRecord(finalScore);
    }
    if (finalScore > 0) {
      const cleanName = (playerName || 'Servidor').trim() || 'Servidor';
      setTop3(
        saveTop3(institutionId, {
          playerName: cleanName,
          score: finalScore,
          coins: st.coins,
          meters: finalMeters,
          date: new Date().toISOString(),
        })
      );
    }
    setCareer(addRunToCareer(st.coins, finalMeters));
    setFinalStats({ ...st.stats });
    syncHud();
    setMode('over');
  }, [institutionId, playerName, syncHud]);

  const hooksRef = useRef<EngineHooks>({
    sfx: () => undefined,
    onCrash: () => undefined,
    onGameOver: () => undefined,
  });
  hooksRef.current = {
    sfx: (name) => audioRef.current?.play(name),
    onCrash: () => {
      syncHud();
      setMode('crashed');
    },
    onGameOver: finishRun,
  };

  const startGame = useCallback(() => {
    audioRef.current?.unlock();
    resetRun(stateRef.current);
    setIsPaused(false);
    setIsNewRecord(false);
    setMode('countdown');
    syncHud();
  }, [syncHud]);

  const togglePause = useCallback(() => {
    const st = stateRef.current;
    if (st.mode !== 'running' && st.mode !== 'countdown') return;
    st.paused = !st.paused;
    setIsPaused(st.paused);
  }, []);

  const doRevive = useCallback(() => {
    if (revive(stateRef.current)) {
      audioRef.current?.play('revive');
      setMode('running');
      syncHud();
    }
  }, [syncHud]);

  const giveUp = useCallback(() => {
    if (stateRef.current.mode === 'crashed') finishRun();
  }, [finishRun]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      saveMuted(next);
      if (audioRef.current) {
        audioRef.current.muted = next;
        if (!next) audioRef.current.unlock();
      }
      return next;
    });
  }, []);

  const moveLane = useCallback((d: -1 | 1) => requestLane(stateRef.current, d, hooksRef.current), []);
  const jump = useCallback(() => requestJump(stateRef.current), []);
  const slide = useCallback(() => requestSlide(stateRef.current, hooksRef.current), []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (el.requestFullscreen) await el.requestFullscreen();
    } catch {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
  };

  // Pausa automática ao trocar de aba / perder o foco
  useEffect(() => {
    const autoPause = () => {
      const st = stateRef.current;
      if ((st.mode === 'running' || st.mode === 'countdown') && !st.paused) {
        st.paused = true;
        setIsPaused(true);
      }
    };
    const onVisibility = () => {
      if (document.hidden) autoPause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', autoPause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', autoPause);
    };
  }, []);

  // Teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const st = stateRef.current;

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }
      if (st.mode === 'idle' || st.mode === 'over') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startGame();
        }
        return;
      }
      if (st.mode === 'crashed') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          doRevive();
        } else if (e.code === 'Escape') {
          e.preventDefault();
          giveUp();
        }
        return;
      }

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          if (!e.repeat) moveLane(-1);
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          if (!e.repeat) moveLane(1);
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'Space':
          e.preventDefault();
          jump();
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          slide();
          break;
        case 'KeyP':
        case 'Escape':
          e.preventDefault();
          togglePause();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doRevive, giveUp, jump, moveLane, slide, startGame, toggleMute, togglePause]);

  // Loop principal
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Canvas nítido em telas de alta densidade
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;

    let rafId = 0;
    let last = performance.now();
    let hudAcc = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      updateGame(st, dt, hooksRef.current);

      if (st.mode === 'running' || st.mode === 'crashed' || st.mode === 'countdown') {
        hudAcc += dt;
        if (hudAcc >= 0.1) {
          hudAcc = 0;
          if (!st.paused) syncHud();
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      if (st.shake > 0.2) ctx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);

      drawScene(ctx, st);

      const doubled = st.doubleTimer > 0;
      const items: Array<{ z: number; draw: () => void }> = [];
      for (const c of st.coinItems) if (c.z <= 1.05 && c.z >= -0.2) items.push({ z: c.z, draw: () => drawCoin(ctx, c, now, doubled) });
      for (const pw of st.powerUps) if (pw.z <= 1.05 && pw.z >= -0.2) items.push({ z: pw.z, draw: () => drawPowerUp(ctx, pw, now) });
      for (const ob of st.obstacles) if (ob.z <= 1.05 && ob.z >= -0.2) items.push({ z: ob.z, draw: () => drawObstacle(ctx, ob, now) });
      items.sort((a, b) => b.z - a.z);

      for (const it of items) if (it.z >= PLAYER_Z) it.draw();
      if (st.mode !== 'idle') drawPlayer(ctx, st, now);
      for (const it of items) if (it.z < PLAYER_Z) it.draw();

      drawParticlesAndTexts(ctx, st);
      ctx.restore();

      drawOverlayFx(ctx, st, now);
      drawCanvasHud(ctx, st, getMultiplier(st));
      drawCountdown(ctx, st);

      // No menu inicial o corredor "anda" devagar ao fundo
      if (st.mode === 'idle') st.travel += dt * 0.12;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

  // Gestos de swipe
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    // Dispara o gesto assim que o dedo percorre distância suficiente (mais responsivo)
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 28 && Math.abs(dy) < 28) return;
    touchStartRef.current = null;
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) jump();
    else slide();
  };

  const handleTouchEnd = () => {
    const st = stateRef.current;
    if (touchStartRef.current && (st.mode === 'idle' || st.mode === 'over')) startGame();
    touchStartRef.current = null;
  };

  const playing = mode === 'running' || mode === 'countdown';
  const powers = [
    hud.coffee > 0 && { key: 'coffee', cls: 'bg-amber-500 text-slate-950', icon: <Coffee size={13} />, text: `Turbo ${hud.coffee}s` },
    hud.magnet > 0 && { key: 'magnet', cls: 'bg-pink-500 text-white', icon: <Magnet size={13} />, text: `Ímã ${hud.magnet}s` },
    hud.double > 0 && { key: 'double', cls: 'bg-violet-500 text-white', icon: <PenLine size={13} />, text: `x2 carimbos ${hud.double}s` },
    hud.shield && { key: 'shield', cls: 'bg-cyan-500 text-slate-950', icon: <Shield size={13} />, text: 'Escudo ativo' },
  ].filter((p): p is { key: string; cls: string; icon: React.ReactElement; text: string } => Boolean(p));

  return (
    <div
      ref={wrapperRef}
      className={`rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden ${
        isFullscreen ? 'p-5 flex flex-col justify-center bg-slate-950' : ''
      }`}
    >
      <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
            <Flame size={19} />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-tight">Prefeitura Rush</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Corra pelos setores da prefeitura, cumpra metas e suba na carreira
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {playing && (
            <button type="button" onClick={togglePause} className={TOOLBAR_BTN}>
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
              {isPaused ? 'Retomar' : 'Pausar'}
            </button>
          )}
          <button type="button" onClick={startGame} className={TOOLBAR_BTN}>
            <RotateCcw size={14} />
            Reiniciar
          </button>
          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Ativar som (M)' : 'Silenciar (M)'}
            aria-label={muted ? 'Ativar som' : 'Silenciar'}
            className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className="p-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 flex flex-col items-center gap-3.5">
          <div className="relative w-full rounded-2xl overflow-hidden border-[3px] border-slate-800 dark:border-neutral-700 shadow-2xl bg-slate-950">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className={`block w-full h-auto aspect-[36/25] touch-none ${isFullscreen ? 'max-h-[78vh] w-auto mx-auto' : ''}`}
            />

            {playing && powers.length > 0 && (
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pointer-events-none">
                {powers.map((p) => (
                  <span
                    key={p.key}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black shadow-md ${p.cls}`}
                  >
                    {p.icon} {p.text}
                  </span>
                ))}
              </div>
            )}

            {mode === 'idle' && <StartOverlay onStart={startGame} career={career} />}
            {playing && isPaused && <PauseOverlay onResume={togglePause} missions={hud.missions} />}
            {mode === 'crashed' && (
              <ReviveOverlay secondsLeft={hud.crashTimer} coins={hud.coins} onRevive={doRevive} onGiveUp={giveUp} />
            )}
            {mode === 'over' && (
              <GameOverOverlay
                score={hud.score}
                meters={hud.meters}
                coins={hud.coins}
                isNewRecord={isNewRecord}
                stats={finalStats}
                onRestart={startGame}
                onExit={onExit}
              />
            )}
          </div>

          <div className="w-full max-w-md grid grid-cols-4 gap-2">
            <button type="button" onClick={() => moveLane(-1)} aria-label="Pista esquerda" className={`${CONTROL_BTN} ${NEUTRAL_BTN}`}>
              <ArrowLeft size={17} /> Esq
            </button>
            <button type="button" onClick={jump} aria-label="Pular" className={`${CONTROL_BTN} bg-emerald-600 hover:bg-emerald-700 text-white`}>
              <ArrowUp size={17} /> Pular
            </button>
            <button type="button" onClick={slide} aria-label="Abaixar" className={`${CONTROL_BTN} bg-rose-600 hover:bg-rose-700 text-white`}>
              <ArrowDown size={17} /> Abaixar
            </button>
            <button type="button" onClick={() => moveLane(1)} aria-label="Pista direita" className={`${CONTROL_BTN} ${NEUTRAL_BTN}`}>
              Dir <ArrowRight size={17} />
            </button>
          </div>
        </div>

        <SidePanel
          score={hud.score}
          record={Math.max(record, hud.score)}
          coins={hud.coins}
          meters={hud.meters}
          speedMult={hud.speedMult}
          multiplier={hud.multiplier}
          missionLevel={hud.missionLevel}
          missions={hud.missions}
          career={career}
          top3={top3}
        />
      </div>
    </div>
  );
};

export default AdminSurfersMiniGame;
