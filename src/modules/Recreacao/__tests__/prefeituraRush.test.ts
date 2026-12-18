import { describe, expect, it } from 'vitest';
import {
  canRevive,
  createInitialState,
  generateMissions,
  getMultiplier,
  requestJump,
  requestLane,
  resetRun,
  revive,
  spawnPattern,
  updateGame,
  type EngineHooks,
} from '../components/prefeituraRush/engine';
import { isRowPassable, mirrorPattern, PATTERNS } from '../components/prefeituraRush/patterns';
import { REVIVE_COST } from '../components/prefeituraRush/types';
import { careerRank } from '../components/prefeituraRush/storage';

function seeded(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function hooks(): EngineHooks & { crashes: number; overs: number } {
  const h = {
    crashes: 0,
    overs: 0,
    sfx: () => undefined,
    onCrash: () => {
      h.crashes += 1;
    },
    onGameOver: () => {
      h.overs += 1;
    },
  };
  return h;
}

function runningState() {
  const st = createInitialState();
  resetRun(st, seeded());
  st.mode = 'running';
  st.spawnCursor = 99; // sem geração automática
  return st;
}

describe('Prefeitura Rush — padrões', () => {
  it('toda linha de todo padrão (e seu espelho) deixa ao menos uma pista transponível', () => {
    for (const p of PATTERNS) {
      for (const row of [...p.rows, ...mirrorPattern(p).rows]) {
        expect(row).toMatch(/^[.BHCMo*]{3}$/);
        expect(isRowPassable(row)).toBe(true);
      }
    }
  });

  it('existe ao menos um padrão para cada nível de dificuldade 0..3', () => {
    for (let t = 0; t <= 3; t++) expect(PATTERNS.some((p) => p.tier === t)).toBe(true);
  });

  it('gera obstáculos à frente do jogador', () => {
    const st = runningState();
    const end = spawnPattern(st, 1.04, seeded(7));
    expect(end).toBeGreaterThanOrEqual(1.04);
    for (const ob of st.obstacles) expect(ob.z).toBeGreaterThan(0.9);
  });
});

describe('Prefeitura Rush — motor', () => {
  it('contagem regressiva leva ao modo corrida', () => {
    const st = createInitialState();
    resetRun(st, seeded());
    expect(st.mode).toBe('countdown');
    expect(st.missions).toHaveLength(3);
    for (let i = 0; i < 80; i++) updateGame(st, 0.05, hooks());
    expect(st.mode).toBe('running');
  });

  it('pula caixas de arquivo sem bater e conta para as metas', () => {
    const st = runningState();
    const h = hooks();
    st.obstacles.push({ id: 999, lane: 1, z: 0.35, kind: 'low_boxes', ownSpeed: 0 });
    requestJump(st);
    for (let i = 0; i < 60; i++) updateGame(st, 1 / 60, h);
    expect(h.crashes + h.overs).toBe(0);
    expect(st.stats.jumps).toBe(1);
  });

  it('bater de frente num armário encerra a corrida sem carimbos para recurso', () => {
    const st = runningState();
    const h = hooks();
    st.obstacles.push({ id: 1, lane: 1, z: 0.2, kind: 'tall_cabinet', ownSpeed: 0 });
    for (let i = 0; i < 60 && st.mode === 'running'; i++) updateGame(st, 1 / 60, h);
    expect(st.mode).toBe('over');
    expect(h.overs).toBe(1);
  });

  it('com carimbos suficientes oferece recurso e permite continuar uma vez', () => {
    const st = runningState();
    const h = hooks();
    st.coins = REVIVE_COST + 5;
    st.obstacles.push({ id: 1, lane: 1, z: 0.2, kind: 'tall_cabinet', ownSpeed: 0 });
    for (let i = 0; i < 60 && st.mode === 'running'; i++) updateGame(st, 1 / 60, h);
    expect(st.mode).toBe('crashed');
    expect(h.crashes).toBe(1);
    expect(revive(st)).toBe(true);
    expect(st.mode).toBe('running');
    expect(st.coins).toBe(5);
    expect(canRevive(st)).toBe(false);
  });

  it('escudo absorve uma batida', () => {
    const st = runningState();
    const h = hooks();
    st.hasShield = true;
    st.obstacles.push({ id: 1, lane: 1, z: 0.2, kind: 'mail_cart', ownSpeed: 0 });
    for (let i = 0; i < 60; i++) updateGame(st, 1 / 60, h);
    expect(st.mode).toBe('running');
    expect(st.hasShield).toBe(false);
  });

  it('não sai das 3 pistas', () => {
    const st = runningState();
    requestLane(st, -1);
    requestLane(st, -1);
    expect(st.lane).toBe(0);
    requestLane(st, 1);
    requestLane(st, 1);
    requestLane(st, 1);
    expect(st.lane).toBe(2);
  });

  it('cumprir uma meta aumenta o multiplicador', () => {
    const st = runningState();
    const h = hooks();
    st.missions = [{ kind: 'coins', target: 2, progress: 0, done: false }, ...generateMissions(0, seeded(3)).filter((m) => m.kind !== 'coins').slice(0, 2)];
    st.coinItems.push({ id: 1, lane: 1, z: 0.1, height: 0 }, { id: 2, lane: 1, z: 0.15, height: 0 });
    for (let i = 0; i < 30; i++) updateGame(st, 1 / 60, h);
    expect(st.coins).toBe(2);
    expect(getMultiplier(st)).toBe(2);
  });
});

describe('Prefeitura Rush — carreira', () => {
  it('promove conforme carimbos acumulados', () => {
    expect(careerRank({ runs: 0, totalCoins: 0, totalMeters: 0, bestMeters: 0 }).title).toBe('Estagiário');
    expect(careerRank({ runs: 9, totalCoins: 1200, totalMeters: 0, bestMeters: 0 }).title).toBe('Assistente Técnico');
    expect(careerRank({ runs: 99, totalCoins: 50000, totalMeters: 0, bestMeters: 0 }).next).toBeNull();
  });
});
