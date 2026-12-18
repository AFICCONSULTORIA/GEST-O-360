import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ChevronsDown,
  FolderArchive,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  RotateCw,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';

interface FileTetrisMiniGameProps {
  onExit?: () => void;
  playerName?: string;
  institutionId?: string | null;
}

type PieceKey = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

interface PieceSpec {
  key: PieceKey;
  tag: string;
  label: string;
  fill: string;
  light: string;
  dark: string;
  matrix: number[][];
}

interface ActivePiece {
  key: PieceKey;
  matrix: number[][];
  x: number;
  y: number;
}

interface FloatingBanner {
  text: string;
  subtext?: string;
  y: number;
  alpha: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface TetrisRankEntry {
  playerName: string;
  score: number;
  lines: number;
  date: string;
}

const COLS = 10;
const ROWS = 20;
const CELL = 38;
const CANVAS_W = COLS * CELL;
const CANVAS_H = ROWS * CELL;
const SPEED_STEP_SECONDS = 30;

const PIECES: Record<PieceKey, PieceSpec> = {
  I: {
    key: 'I',
    tag: 'PDF',
    label: 'Relatório PDF',
    fill: '#06b6d4',
    light: '#67e8f9',
    dark: '#0e7490',
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },
  O: {
    key: 'O',
    tag: 'ZIP',
    label: 'Pasta ZIP',
    fill: '#f59e0b',
    light: '#fcd34d',
    dark: '#b45309',
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  T: {
    key: 'T',
    tag: 'DOC',
    label: 'Ofício DOC',
    fill: '#8b5cf6',
    light: '#c4b5fd',
    dark: '#5b21b6',
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  S: {
    key: 'S',
    tag: 'XLS',
    label: 'Planilha XLS',
    fill: '#10b981',
    light: '#6ee7b7',
    dark: '#047857',
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
  },
  Z: {
    key: 'Z',
    tag: 'URG',
    label: 'Urgente',
    fill: '#f43f5e',
    light: '#fda4af',
    dark: '#be123c',
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  },
  J: {
    key: 'J',
    tag: 'LEI',
    label: 'Decreto / Lei',
    fill: '#3b82f6',
    light: '#93c5fd',
    dark: '#1d4ed8',
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  L: {
    key: 'L',
    tag: 'IMG',
    label: 'Anexo IMG',
    fill: '#f97316',
    light: '#fdba74',
    dark: '#c2410c',
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
};

const ALL_PIECE_KEYS: PieceKey[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
const RANK_PREFIX = 'g360-file-tetris-top3-';
const RECORD_KEY = 'g360-file-tetris-record';

function createEmptyBoard(): (PieceKey | null)[][] {
  return Array.from({ length: ROWS }, () => Array<PieceKey | null>(COLS).fill(null));
}

function cloneMatrix(m: number[][]): number[][] {
  return m.map((row) => [...row]);
}

function rotateMatrixCW(m: number[][]): number[][] {
  const n = m.length;
  const out = Array.from({ length: n }, () => Array<number>(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[c][n - 1 - r] = m[r][c];
    }
  }
  return out;
}

function createBag(): PieceKey[] {
  const bag = [...ALL_PIECE_KEYS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function readLocalRecord(): number {
  try {
    return Number(localStorage.getItem(RECORD_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveLocalRecord(val: number): void {
  try {
    localStorage.setItem(RECORD_KEY, String(val));
  } catch {
    // ignore storage errors
  }
}

function readLocalTop3(institutionId?: string | null): TetrisRankEntry[] {
  const key = `${RANK_PREFIX}${(institutionId || 'global').trim() || 'global'}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => e && typeof e.playerName === 'string' && typeof e.score === 'number')
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function saveLocalTop3(
  institutionId: string | null | undefined,
  entry: TetrisRankEntry
): TetrisRankEntry[] {
  const key = `${RANK_PREFIX}${(institutionId || 'global').trim() || 'global'}`;
  const current = readLocalTop3(institutionId);
  const next = [...current, entry].sort((a, b) => b.score - a.score).slice(0, 3);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function getDropIntervalMs(level: number, elapsedSec: number): number {
  const levelReduction = (level - 1) * 45;
  const timeReduction = elapsedSec * 2.2;
  return Math.max(95, Math.round(760 - levelReduction - timeReduction));
}

function getSpeedMultiplier(level: number, elapsedSec: number): number {
  const interval = getDropIntervalMs(level, elapsedSec);
  return Math.round((760 / interval) * 10) / 10;
}

function formatElapsed(totalSec: number): string {
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

const MiniPiecePreview: React.FC<{ pieceKey: PieceKey | null; emptyLabel: string }> = ({
  pieceKey,
  emptyLabel,
}) => {
  if (!pieceKey) {
    return (
      <div className="h-16 flex items-center justify-center text-[11px] text-neutral-400 dark:text-neutral-500">
        {emptyLabel}
      </div>
    );
  }
  const spec = PIECES[pieceKey];
  const rows = spec.matrix.filter((row) => row.some((v) => v === 1));
  const minCol = Math.min(
    ...rows.map((row) => {
      const idx = row.indexOf(1);
      return idx === -1 ? 99 : idx;
    })
  );
  const maxCol = Math.max(...rows.map((row) => row.lastIndexOf(1)));
  const trimmed = rows.map((row) => row.slice(minCol, maxCol + 1));

  return (
    <div className="flex flex-col items-center gap-1.5 py-1">
      <div className="flex flex-col gap-0.5">
        {trimmed.map((row, rIdx) => (
          <div key={rIdx} className="flex gap-0.5">
            {row.map((cell, cIdx) => (
              <div
                key={cIdx}
                className="w-4 h-4 rounded-[4px]"
                style={
                  cell
                    ? {
                        backgroundColor: spec.fill,
                        boxShadow: `inset 0 2px 0 ${spec.light}, inset 0 -2px 0 ${spec.dark}`,
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ))}
      </div>
      <span className="text-[10px] font-bold tracking-wider uppercase text-neutral-600 dark:text-neutral-300">
        {spec.label}
      </span>
    </div>
  );
};

export const FileTetrisMiniGame: React.FC<FileTetrisMiniGameProps> = ({
  onExit,
  playerName,
  institutionId,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [record, setRecord] = useState(() => readLocalRecord());
  const [nextKey, setNextKey] = useState<PieceKey>('I');
  const [holdKey, setHoldKey] = useState<PieceKey | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isStarted, setIsStarted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [top3, setTop3] = useState<TetrisRankEntry[]>(() => readLocalTop3(institutionId));

  // Estado mutável do loop de 60fps para evitar re-renders desnecessários
  const stateRef = useRef<{
    board: (PieceKey | null)[][];
    active: ActivePiece | null;
    bag: PieceKey[];
    hold: PieceKey | null;
    holdUsed: boolean;
    score: number;
    lines: number;
    level: number;
    paused: boolean;
    gameOver: boolean;
    started: boolean;
    dropAcc: number;
    elapsedMs: number;
    lastSpeedStep: number;
    particles: Particle[];
    banners: FloatingBanner[];
  }>({
    board: createEmptyBoard(),
    active: null,
    bag: createBag(),
    hold: null,
    holdUsed: false,
    score: 0,
    lines: 0,
    level: 1,
    paused: false,
    gameOver: false,
    started: false,
    dropAcc: 0,
    elapsedMs: 0,
    lastSpeedStep: 0,
    particles: [],
    banners: [],
  });

  useEffect(() => {
    setTop3(readLocalTop3(institutionId));
  }, [institutionId]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const pullNextFromBag = useCallback((): PieceKey => {
    const st = stateRef.current;
    if (st.bag.length <= 2) {
      st.bag.push(...createBag());
    }
    const next = st.bag.shift()!;
    setNextKey(st.bag[0]);
    return next;
  }, []);

  const collides = useCallback(
    (board: (PieceKey | null)[][], matrix: number[][], px: number, py: number): boolean => {
      for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix[r].length; c++) {
          if (!matrix[r][c]) continue;
          const nx = px + c;
          const ny = py + r;
          if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
          if (ny >= 0 && board[ny][nx] !== null) return true;
        }
      }
      return false;
    },
    []
  );

  const finalizeGameOver = useCallback(() => {
    const st = stateRef.current;
    st.gameOver = true;
    setIsGameOver(true);

    if (st.score > 0) {
      const currentRec = readLocalRecord();
      if (st.score > currentRec) {
        saveLocalRecord(st.score);
        setRecord(st.score);
      }
      const cleanName = (playerName || 'Servidor').trim() || 'Servidor';
      const updated = saveLocalTop3(institutionId, {
        playerName: cleanName,
        score: st.score,
        lines: st.lines,
        date: new Date().toISOString(),
      });
      setTop3(updated);
    }
  }, [institutionId, playerName]);

  const spawnPiece = useCallback(
    (forcedKey?: PieceKey) => {
      const st = stateRef.current;
      const key = forcedKey ?? pullNextFromBag();
      const matrix = cloneMatrix(PIECES[key].matrix);
      const startX = Math.floor((COLS - matrix[0].length) / 2);
      const startY = key === 'I' ? -1 : 0;

      if (collides(st.board, matrix, startX, startY)) {
        st.active = null;
        finalizeGameOver();
        return;
      }

      st.active = { key, matrix, x: startX, y: startY };
      st.dropAcc = 0;
    },
    [collides, finalizeGameOver, pullNextFromBag]
  );

  const startNewGame = useCallback(() => {
    const st = stateRef.current;
    st.board = createEmptyBoard();
    st.bag = createBag();
    st.hold = null;
    st.holdUsed = false;
    st.score = 0;
    st.lines = 0;
    st.level = 1;
    st.paused = false;
    st.gameOver = false;
    st.started = true;
    st.dropAcc = 0;
    st.elapsedMs = 0;
    st.lastSpeedStep = 0;
    st.particles = [];
    st.banners = [];

    setScore(0);
    setLines(0);
    setLevel(1);
    setElapsedSec(0);
    setHoldKey(null);
    setIsPaused(false);
    setIsGameOver(false);
    setIsStarted(true);

    spawnPiece();
  }, [spawnPiece]);

  const addScore = useCallback((points: number) => {
    const st = stateRef.current;
    st.score += points;
    setScore(st.score);
    if (st.score > readLocalRecord()) {
      saveLocalRecord(st.score);
      setRecord(st.score);
    }
  }, []);

  const lockActivePiece = useCallback(() => {
    const st = stateRef.current;
    const active = st.active;
    if (!active) return;

    for (let r = 0; r < active.matrix.length; r++) {
      for (let c = 0; c < active.matrix[r].length; c++) {
        if (!active.matrix[r][c]) continue;
        const bx = active.x + c;
        const by = active.y + r;
        if (by < 0) {
          finalizeGameOver();
          return;
        }
        st.board[by][bx] = active.key;
      }
    }

    // Verifica linhas completas (arquivadas)
    const clearedRows: number[] = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      if (st.board[r].every((cell) => cell !== null)) {
        clearedRows.push(r);
      }
    }

    if (clearedRows.length > 0) {
      // Partículas de celebração nas linhas arquivadas
      for (const rowIdx of clearedRows) {
        for (let c = 0; c < COLS; c++) {
          const cellKey = st.board[rowIdx][c];
          const color = cellKey ? PIECES[cellKey].fill : '#10b981';
          for (let p = 0; p < 3; p++) {
            st.particles.push({
              x: c * CELL + CELL / 2,
              y: rowIdx * CELL + CELL / 2,
              vx: (Math.random() - 0.5) * 180,
              vy: -40 - Math.random() * 140,
              color,
              size: 3 + Math.random() * 3,
              life: 1,
            });
          }
        }
      }

      const kept = st.board.filter((_, idx) => !clearedRows.includes(idx));
      while (kept.length < ROWS) {
        kept.unshift(Array<PieceKey | null>(COLS).fill(null));
      }
      st.board = kept;

      const count = clearedRows.length;
      const basePoints = count === 1 ? 100 : count === 2 ? 300 : count === 3 ? 500 : 800;
      const gained = basePoints * st.level;
      addScore(gained);

      st.lines += count;
      const nextLevel = Math.floor(st.lines / 10) + 1;
      st.level = nextLevel;
      setLines(st.lines);
      setLevel(nextLevel);

      const labelMap: Record<number, string> = {
        1: 'ARQUIVADO!',
        2: 'DUPLO ARQUIVO!',
        3: 'TRIPLO ARQUIVO!',
        4: 'ARQUIVO PERFEITO!',
      };
      const avgRow = clearedRows.reduce((a, b) => a + b, 0) / count;
      st.banners.push({
        text: labelMap[count] || 'ARQUIVADO!',
        subtext: `+${gained} pts`,
        y: Math.max(56, avgRow * CELL),
        alpha: 1,
      });
    }

    st.holdUsed = false;
    spawnPiece();
  }, [addScore, finalizeGameOver, spawnPiece]);

  const moveHorizontal = useCallback(
    (dir: -1 | 1) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.gameOver || !st.active) return;
      if (!collides(st.board, st.active.matrix, st.active.x + dir, st.active.y)) {
        st.active.x += dir;
      }
    },
    [collides]
  );

  const rotateActive = useCallback(() => {
    const st = stateRef.current;
    if (!st.started || st.paused || st.gameOver || !st.active) return;
    if (st.active.key === 'O') return;
    const rotated = rotateMatrixCW(st.active.matrix);
    const kicks = [0, -1, 1, -2, 2];
    for (const dx of kicks) {
      if (!collides(st.board, rotated, st.active.x + dx, st.active.y)) {
        st.active.matrix = rotated;
        st.active.x += dx;
        return;
      }
    }
  }, [collides]);

  const softDrop = useCallback(() => {
    const st = stateRef.current;
    if (!st.started || st.paused || st.gameOver || !st.active) return;
    if (!collides(st.board, st.active.matrix, st.active.x, st.active.y + 1)) {
      st.active.y += 1;
      st.dropAcc = 0;
      addScore(1);
    } else {
      lockActivePiece();
    }
  }, [addScore, collides, lockActivePiece]);

  const hardDrop = useCallback(() => {
    const st = stateRef.current;
    if (!st.started || st.paused || st.gameOver || !st.active) return;
    let dropped = 0;
    while (!collides(st.board, st.active.matrix, st.active.x, st.active.y + 1)) {
      st.active.y += 1;
      dropped += 1;
    }
    if (dropped > 0) addScore(dropped * 2);
    lockActivePiece();
  }, [addScore, collides, lockActivePiece]);

  const holdActive = useCallback(() => {
    const st = stateRef.current;
    if (!st.started || st.paused || st.gameOver || !st.active || st.holdUsed) return;
    const currentKey = st.active.key;
    const previousHold = st.hold;
    st.hold = currentKey;
    st.holdUsed = true;
    setHoldKey(currentKey);
    if (previousHold) {
      spawnPiece(previousHold);
    } else {
      spawnPiece();
    }
  }, [spawnPiece]);

  const togglePause = useCallback(() => {
    const st = stateRef.current;
    if (!st.started || st.gameOver) return;
    st.paused = !st.paused;
    setIsPaused(st.paused);
  }, []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // ignore fullscreen errors
    }
  };

  // Teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const st = stateRef.current;
      if (!st.started) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startNewGame();
        }
        return;
      }

      if (st.gameOver) {
        if (e.code === 'Enter') {
          e.preventDefault();
          startNewGame();
        }
        return;
      }

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          moveHorizontal(-1);
          break;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          moveHorizontal(1);
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'KeyX':
          e.preventDefault();
          rotateActive();
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          softDrop();
          break;
        case 'Space':
          e.preventDefault();
          hardDrop();
          break;
        case 'KeyC':
        case 'ShiftLeft':
        case 'ShiftRight':
          e.preventDefault();
          holdActive();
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
  }, [hardDrop, holdActive, moveHorizontal, rotateActive, softDrop, startNewGame, togglePause]);

  // Loop de renderização e gravidade
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const drawFileBlock = (
      x: number,
      y: number,
      spec: PieceSpec,
      alpha = 1,
      ghost = false
    ) => {
      const px = x * CELL;
      const py = y * CELL;
      const pad = 1.5;
      const w = CELL - pad * 2;
      const h = CELL - pad * 2;
      const r = 5;

      ctx.save();
      ctx.globalAlpha = alpha;

      if (ghost) {
        ctx.strokeStyle = spec.light;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(px + pad + 1, py + pad + 1, w - 2, h - 2, r);
        ctx.stroke();
        ctx.restore();
        return;
      }

      // Corpo do bloco de arquivo
      ctx.fillStyle = spec.fill;
      ctx.beginPath();
      ctx.roundRect(px + pad, py + pad, w, h, r);
      ctx.fill();

      // Brilho superior
      ctx.fillStyle = spec.light;
      ctx.globalAlpha = alpha * 0.42;
      ctx.beginPath();
      ctx.roundRect(px + pad + 2, py + pad + 2, w - 4, 5, 2.5);
      ctx.fill();

      // Sombra inferior
      ctx.fillStyle = spec.dark;
      ctx.globalAlpha = alpha * 0.5;
      ctx.beginPath();
      ctx.roundRect(px + pad + 2, py + pad + h - 5, w - 4, 3.5, 2);
      ctx.fill();

      // Etiqueta da extensão (PDF, XLS, DOC...)
      ctx.globalAlpha = alpha * 0.96;
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 10px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spec.tag, px + CELL / 2, py + CELL / 2 + 1);

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(80, now - lastTime);
      lastTime = now;
      const st = stateRef.current;

      // Atualiza tempo e aceleração progressiva
      if (st.started && !st.paused && !st.gameOver && st.active) {
        const prevSec = Math.floor(st.elapsedMs / 1000);
        st.elapsedMs += dt;
        const currSec = Math.floor(st.elapsedMs / 1000);
        if (currSec !== prevSec) {
          setElapsedSec(currSec);
        }

        const speedStep = Math.floor(currSec / SPEED_STEP_SECONDS);
        if (speedStep > st.lastSpeedStep) {
          st.lastSpeedStep = speedStep;
          const mult = getSpeedMultiplier(st.level, currSec);
          st.banners.push({
            text: 'ACELERANDO! ⚡',
            subtext: `Velocidade ${mult.toFixed(1)}x`,
            y: CANVAS_H * 0.36,
            alpha: 1,
          });
        }

        st.dropAcc += dt;
        const interval = getDropIntervalMs(st.level, st.elapsedMs / 1000);
        if (st.dropAcc >= interval) {
          st.dropAcc -= interval;
          if (!collides(st.board, st.active.matrix, st.active.x, st.active.y + 1)) {
            st.active.y += 1;
          } else {
            lockActivePiece();
          }
        }
      }

      // Atualiza partículas
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.x += (p.vx * dt) / 1000;
        p.y += (p.vy * dt) / 1000;
        p.vy += (420 * dt) / 1000;
        p.life -= dt / 650;
        if (p.life <= 0) st.particles.splice(i, 1);
      }

      // Atualiza banners flutuantes
      for (let i = st.banners.length - 1; i >= 0; i--) {
        const b = st.banners[i];
        b.y -= (34 * dt) / 1000;
        b.alpha -= dt / 1100;
        if (b.alpha <= 0) st.banners.splice(i, 1);
      }

      // Fundo do tabuleiro
      const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      bgGrad.addColorStop(0, '#0b1623');
      bgGrad.addColorStop(1, '#0f2233');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Grade sutil
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let c = 1; c < COLS; c++) {
        ctx.beginPath();
        ctx.moveTo(c * CELL, 0);
        ctx.lineTo(c * CELL, CANVAS_H);
        ctx.stroke();
      }
      for (let r = 1; r < ROWS; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * CELL);
        ctx.lineTo(CANVAS_W, r * CELL);
        ctx.stroke();
      }

      // Blocos fixados
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cellKey = st.board[r][c];
          if (cellKey) {
            drawFileBlock(c, r, PIECES[cellKey]);
          }
        }
      }

      // Peça fantasma + peça ativa
      if (st.active) {
        const spec = PIECES[st.active.key];
        let ghostY = st.active.y;
        while (!collides(st.board, st.active.matrix, st.active.x, ghostY + 1)) {
          ghostY += 1;
        }
        if (ghostY > st.active.y) {
          for (let r = 0; r < st.active.matrix.length; r++) {
            for (let c = 0; c < st.active.matrix[r].length; c++) {
              if (!st.active.matrix[r][c]) continue;
              const gy = ghostY + r;
              if (gy >= 0) drawFileBlock(st.active.x + c, gy, spec, 0.55, true);
            }
          }
        }
        for (let r = 0; r < st.active.matrix.length; r++) {
          for (let c = 0; c < st.active.matrix[r].length; c++) {
            if (!st.active.matrix[r][c]) continue;
            const ay = st.active.y + r;
            if (ay >= 0) drawFileBlock(st.active.x + c, ay, spec, 1, false);
          }
        }
      }

      // Partículas
      for (const p of st.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, 1.5);
        ctx.fill();
        ctx.restore();
      }

      // Banners flutuantes
      for (const b of st.banners) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, b.alpha);
        ctx.textAlign = 'center';
        ctx.font = '900 19px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(b.text, CANVAS_W / 2, b.y);
        if (b.subtext) {
          ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
          ctx.fillStyle = '#6ee7b7';
          ctx.fillText(b.subtext, CANVAS_W / 2, b.y + 20);
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [collides, lockActivePiece]);

  const medals = ['🥇', '🥈', '🥉'];

  return (
    <div
      ref={wrapperRef}
      className={`rounded-3xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl overflow-hidden ${
        isFullscreen ? 'p-6 flex flex-col justify-center bg-slate-950' : ''
      }`}
    >
      {/* Barra superior do jogo */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
            <FolderArchive size={19} />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-tight">
              Tetris de Arquivos
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Complete linhas horizontais para arquivar documentos e liberar espaço
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isStarted && !isGameOver && (
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
              {isPaused ? 'Retomar' : 'Pausar'}
            </button>
          )}
          <button
            type="button"
            onClick={startNewGame}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <RotateCcw size={14} />
            Reiniciar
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

      {/* Área principal: Tabuleiro grande + HUD lateral */}
      <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda / Centro: Tabuleiro */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col items-center gap-4">
          <div className="relative rounded-2xl overflow-hidden border-[3px] border-slate-800 dark:border-neutral-700 shadow-2xl bg-[#0b1623] w-full max-w-[380px] sm:max-w-[420px]">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className={`block w-full h-auto ${isFullscreen ? 'max-h-[82vh] w-auto mx-auto' : 'max-h-[76vh] w-auto mx-auto'}`}
            />

            {/* Overlay: Tela Inicial */}
            {!isStarted && (
              <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-4">
                <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-lg">
                  <FolderArchive size={28} />
                </span>
                <div className="space-y-1">
                  <h4 className="text-xl font-extrabold text-white">Pronto para arquivar?</h4>
                  <p className="text-xs text-slate-300 max-w-[220px]">
                    Encaixe PDFs, planilhas e ofícios sem deixar a pilha chegar ao topo do servidor!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startNewGame}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold shadow-lg transition cursor-pointer"
                >
                  <Play size={16} className="fill-slate-950" />
                  Começar partida
                </button>
              </div>
            )}

            {/* Overlay: Pausado */}
            {isStarted && isPaused && !isGameOver && (
              <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3">
                <p className="text-xl font-extrabold text-white">Jogo pausado</p>
                <p className="text-xs text-slate-300">Respire fundo e volte quando quiser.</p>
                <button
                  type="button"
                  onClick={togglePause}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold transition cursor-pointer"
                >
                  <Play size={15} className="fill-slate-950" />
                  Continuar
                </button>
              </div>
            )}

            {/* Overlay: Fim de Jogo */}
            {isGameOver && (
              <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-4">
                <div className="space-y-1">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[11px] font-bold">
                    Arquivo lotado!
                  </span>
                  <h4 className="text-2xl font-black text-white">
                    {score.toLocaleString('pt-BR')} pts
                  </h4>
                  <p className="text-xs text-slate-300">
                    {lines} {lines === 1 ? 'linha arquivada' : 'linhas arquivadas'} • Nível {level}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={startNewGame}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition cursor-pointer"
                  >
                    <RotateCcw size={14} />
                    Jogar de novo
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
            )}
          </div>

          {/* Controles táteis / clique rápido */}
          <div className="w-full max-w-[380px] sm:max-w-[420px] grid grid-cols-5 gap-2">
            <button
              type="button"
              onClick={() => moveHorizontal(-1)}
              aria-label="Mover para esquerda"
              className="h-11 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <ArrowLeft size={18} />
            </button>
            <button
              type="button"
              onClick={rotateActive}
              aria-label="Girar peça"
              title="Girar (↑ ou W)"
              className="h-11 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <RotateCw size={18} />
            </button>
            <button
              type="button"
              onClick={softDrop}
              aria-label="Descer devagar"
              title="Descer (↓)"
              className="h-11 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <ArrowDown size={18} />
            </button>
            <button
              type="button"
              onClick={() => moveHorizontal(1)}
              aria-label="Mover para direita"
              className="h-11 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <ArrowRight size={18} />
            </button>
            <button
              type="button"
              onClick={hardDrop}
              aria-label="Queda rápida"
              title="Queda rápida (Espaço)"
              className="h-11 rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <ChevronsDown size={18} />
            </button>
          </div>
        </div>

        {/* Coluna Direita: HUD, Próximo, Guardar e Ranking */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          {/* Placar */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Pontos
              </p>
              <p className="mt-0.5 text-2xl font-black text-neutral-900 dark:text-white tabular-nums">
                {score.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Recorde
              </p>
              <p className="mt-0.5 text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {record.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Arquivadas
              </p>
              <p className="text-lg font-extrabold text-neutral-900 dark:text-white tabular-nums">
                {lines} linhas
              </p>
            </div>
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Nível
              </p>
              <p className="text-lg font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                Nível {level}
              </p>
            </div>
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                <Timer size={12} /> Tempo
              </p>
              <p className="text-lg font-extrabold text-neutral-900 dark:text-white tabular-nums">
                {formatElapsed(elapsedSec)}
              </p>
            </div>
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                <Zap size={12} className="text-amber-500" /> Velocidade
              </p>
              <p className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                {getSpeedMultiplier(level, elapsedSec).toFixed(1)}x
              </p>
            </div>
          </div>

          {/* Próximo Arquivo & Arquivo Guardado (Hold) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 p-3 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
                Próximo
              </p>
              <MiniPiecePreview pieceKey={isStarted ? nextKey : null} emptyLabel="—" />
            </div>

            <button
              type="button"
              onClick={holdActive}
              disabled={!isStarted || isPaused || isGameOver}
              className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950/50 hover:border-sky-500/60 p-3 text-center transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              title="Guardar / Trocar arquivo (Tecla C ou Shift)"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1 flex items-center justify-center gap-1">
                <Repeat2 size={12} />
                Guardar (C)
              </p>
              <MiniPiecePreview pieceKey={holdKey} emptyLabel="Clique ou C" />
            </button>
          </div>

          {/* Atalhos de Teclado */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/40 p-3.5 space-y-1.5 text-xs text-neutral-600 dark:text-neutral-400">
            <p className="font-bold text-neutral-800 dark:text-neutral-200 mb-1">Controles rápidos</p>
            <div className="flex justify-between">
              <span>Mover arquivo</span>
              <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">← / →</span>
            </div>
            <div className="flex justify-between">
              <span>Girar</span>
              <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">↑ ou W</span>
            </div>
            <div className="flex justify-between">
              <span>Queda rápida</span>
              <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">Espaço</span>
            </div>
            <div className="flex justify-between">
              <span>Guardar / Pausar</span>
              <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">C / P</span>
            </div>
          </div>

          {/* Top 3 Local */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <Trophy size={14} className="text-amber-500" />
                Melhores Pontuações
              </span>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400">Neste dispositivo</span>
            </div>
            {top3.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 py-1">
                Complete sua primeira partida para registrar o recorde!
              </p>
            ) : (
              <ol className="space-y-1.5">
                {top3.map((entry, idx) => (
                  <li
                    key={`${entry.playerName}-${entry.date}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span>{medals[idx] || `${idx + 1}º`}</span>
                      <span className="font-semibold text-neutral-800 dark:text-neutral-100 truncate">
                        {entry.playerName}
                      </span>
                    </span>
                    <span className="font-bold text-sky-600 dark:text-sky-400 tabular-nums shrink-0">
                      {entry.score.toLocaleString('pt-BR')} pts
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FileTetrisMiniGame;
