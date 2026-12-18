/**
 * Motor de jogo do "Prefeitura Rush": estado, física, geração de padrões,
 * colisões, combos, missões e reviver. Sem dependência de React ou canvas,
 * para poder ser testado isoladamente.
 */
import { cellAt, isRowPassable, mirrorPattern, pickPattern, ROW_GAP, tierForDistance } from './patterns';
import {
  BASE_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  MAX_SPEED,
  POWER_UP_INFO,
  PLAYER_Z,
  REVIVE_COST,
  REVIVE_WINDOW,
  SLIDE_TIME,
  ZONE_LENGTH,
  ZONES,
  projectPoint,
  type GameState,
  type Lane,
  type Mission,
  type MissionKind,
  type ObstacleKind,
  type PowerUpKind,
  type RunnerObstacle,
  type SfxName,
} from './types';

export interface EngineHooks {
  sfx: (name: SfxName) => void;
  onCrash: (canRevive: boolean) => void;
  onGameOver: () => void;
}

type Rand = () => number;

const MISSION_POOL: Record<MissionKind, number[]> = {
  coins: [40, 80, 130, 200],
  jumps: [6, 10, 15, 22],
  slides: [5, 8, 12, 18],
  meters: [400, 800, 1300, 2000],
  powerups: [2, 3, 5, 7],
  combo: [15, 25, 40, 60],
  smash: [3, 5, 8, 12],
};

export const MISSION_LABELS: Record<MissionKind, string> = {
  coins: 'Colete carimbos',
  jumps: 'Pule caixas de arquivo',
  slides: 'Abaixe sob faixas de reunião',
  meters: 'Percorra metros',
  powerups: 'Pegue power-ups',
  combo: 'Faça um combo de carimbos',
  smash: 'Derrube obstáculos no Turbo',
};

export function generateMissions(level: number, rand: Rand = Math.random): Mission[] {
  const kinds = (Object.keys(MISSION_POOL) as MissionKind[]).sort(() => rand() - 0.5).slice(0, 3);
  const idx = Math.min(3, level);
  return kinds.map((kind) => ({ kind, target: MISSION_POOL[kind][idx], progress: 0, done: false }));
}

export function createInitialState(): GameState {
  return {
    mode: 'idle',
    paused: false,
    countdown: 0,
    lane: 1,
    prevLane: 1,
    visualLane: 1,
    jumpY: 0,
    jumpVy: 0,
    jumpBuffer: 0,
    slideTimer: 0,
    landSquash: 0,
    invulnTimer: 0,
    coffeeTimer: 0,
    magnetTimer: 0,
    doubleTimer: 0,
    hasShield: false,
    stumbleTimer: 0,
    slowTimer: 0,
    speed: BASE_SPEED,
    distance: 0,
    travel: 0,
    coins: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    missionLevel: 0,
    missionBonus: 0,
    missions: [],
    stats: { jumps: 0, slides: 0, powerups: 0, smashed: 0, maxCombo: 0 },
    reviveUsed: false,
    crashTimer: 0,
    zoneIndex: 0,
    zoneFlash: 0,
    runPhase: 0,
    shake: 0,
    flash: 0,
    nextId: 1,
    spawnCursor: 0.9,
    obstacles: [],
    coinItems: [],
    powerUps: [],
    particles: [],
    texts: [],
  };
}

/** Reinicia a corrida mantendo o mesmo objeto (o loop de animação guarda a referência). */
export function resetRun(st: GameState, rand: Rand = Math.random): void {
  Object.assign(st, createInitialState(), {
    mode: 'countdown',
    countdown: 3,
    missions: generateMissions(0, rand),
  });
}

export function getMultiplier(st: GameState): number {
  return 1 + st.missionBonus;
}

export function canRevive(st: GameState): boolean {
  return !st.reviveUsed && st.coins >= REVIVE_COST;
}

const isPlaying = (st: GameState) => st.mode === 'running' && !st.paused;

export function requestLane(st: GameState, delta: -1 | 1, hooks?: Pick<EngineHooks, 'sfx'>): void {
  if (!isPlaying(st)) return;
  const next = Math.max(0, Math.min(2, st.lane + delta)) as Lane;
  if (next === st.lane) return;
  st.prevLane = st.lane;
  st.lane = next;
  hooks?.sfx('lane');
}

export function requestJump(st: GameState): void {
  if (!isPlaying(st)) return;
  // Buffer: aceita o comando um pouco antes de tocar o chão.
  st.jumpBuffer = 0.14;
}

export function requestSlide(st: GameState, hooks?: Pick<EngineHooks, 'sfx'>): void {
  if (!isPlaying(st)) return;
  if (st.jumpY > 4) st.jumpVy = -900; // mergulho rápido no ar
  st.jumpBuffer = 0;
  if (st.slideTimer <= 0) hooks?.sfx('slide');
  st.slideTimer = SLIDE_TIME;
}

export function revive(st: GameState): boolean {
  if (st.mode !== 'crashed' || !canRevive(st)) return false;
  st.coins -= REVIVE_COST;
  st.reviveUsed = true;
  st.mode = 'running';
  st.invulnTimer = 2.6;
  st.stumbleTimer = 0;
  st.slowTimer = 0;
  st.jumpY = 0;
  st.jumpVy = 0;
  st.obstacles = st.obstacles.filter((o) => o.z > 0.55);
  st.texts.push(makeText('RECURSO DEFERIDO!', '#86efac', 200, 26));
  return true;
}

function makeText(text: string, color: string, y: number, size = 22, x = 360): GameState['texts'][number] {
  return { text, color, x, y, vy: -38, alpha: 1, size };
}

function burst(st: GameState, x: number, y: number, color: string, count = 10, rand: Rand = Math.random): void {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + rand() * 0.4;
    const spd = 70 + rand() * 150;
    st.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 50,
      color,
      size: 2.5 + rand() * 3.5,
      life: 1,
    });
  }
}

function bumpMission(st: GameState, kind: MissionKind, value: number, hooks: EngineHooks, absolute = false): void {
  for (const m of st.missions) {
    if (m.kind !== kind || m.done) continue;
    m.progress = absolute ? Math.max(m.progress, value) : m.progress + value;
    if (m.progress >= m.target) {
      m.progress = m.target;
      m.done = true;
      st.missionBonus += 1;
      st.texts.push(makeText(`META CUMPRIDA! x${getMultiplier(st)}`, '#fde047', 190, 24));
      hooks.sfx('mission');
    }
  }
  if (st.missions.length > 0 && st.missions.every((m) => m.done)) {
    st.missionLevel += 1;
    st.missions = generateMissions(st.missionLevel);
    st.texts.push(makeText('NOVAS METAS DO SETOR!', '#a5f3fc', 230, 20));
  }
}

const OBSTACLE_BY_CELL: Partial<Record<string, ObstacleKind>> = {
  B: 'low_boxes',
  H: 'high_banner',
  C: 'tall_cabinet',
  M: 'mail_cart',
};

export const CART_SPEED = 0.32;

/** Instancia um padrão a partir da profundidade `startZ` e devolve a profundidade final. */
export function spawnPattern(st: GameState, startZ: number, rand: Rand = Math.random): number {
  let pattern = pickPattern(tierForDistance(st.distance), rand);
  if (rand() < 0.5) pattern = mirrorPattern(pattern);

  pattern.rows.forEach((row, r) => {
    if (!isRowPassable(row)) return;
    const z = startZ + r * ROW_GAP;
    for (const lane of [0, 1, 2] as Lane[]) {
      const cell = cellAt(row, lane);
      const kind = OBSTACLE_BY_CELL[cell];
      if (kind) {
        // O carrinho nasce mais longe para chegar no mesmo ritmo da linha.
        const ownSpeed = kind === 'mail_cart' ? CART_SPEED : 0;
        const spawnZ = ownSpeed > 0 ? z * ((st.speed + ownSpeed) / Math.max(0.3, st.speed)) : z;
        st.obstacles.push({ id: st.nextId++, lane, z: spawnZ, kind, ownSpeed });
        if (kind === 'low_boxes' && rand() < 0.7) {
          [42, 78, 42].forEach((h, i) =>
            st.coinItems.push({ id: st.nextId++, lane, z: z + (i - 1) * 0.07, height: h })
          );
        }
      } else if (cell === 'o') {
        for (let i = 0; i < 3; i++) st.coinItems.push({ id: st.nextId++, lane, z: z + i * (ROW_GAP / 3), height: 0 });
      } else if (cell === '*') {
        if (rand() < 0.55) {
          const kinds: PowerUpKind[] = ['coffee', 'magnet', 'shield', 'double'];
          st.powerUps.push({ id: st.nextId++, lane, z, kind: kinds[Math.floor(rand() * kinds.length)] });
        } else {
          st.coinItems.push({ id: st.nextId++, lane, z, height: 0 });
        }
      }
    }
  });

  // Power-up surpresa em pista livre (baixa chance)
  if (rand() < 0.07) {
    const lastRow = pattern.rows[pattern.rows.length - 1] ?? '...';
    const free = ([0, 1, 2] as Lane[]).filter((l) => cellAt(lastRow, l) === '.');
    if (free.length > 0) {
      const kinds: PowerUpKind[] = ['coffee', 'magnet', 'shield', 'double'];
      st.powerUps.push({
        id: st.nextId++,
        lane: free[Math.floor(rand() * free.length)],
        z: startZ + pattern.rows.length * ROW_GAP,
        kind: kinds[Math.floor(rand() * kinds.length)],
      });
    }
  }

  return startZ + (pattern.rows.length - 1) * ROW_GAP;
}

function handleCrash(st: GameState, hooks: EngineHooks): void {
  st.shake = 16;
  st.flash = 1;
  hooks.sfx('crash');
  const pt = projectPoint(st.visualLane, PLAYER_Z);
  burst(st, pt.x, pt.y - 50, '#f87171', 18);
  if (canRevive(st)) {
    st.mode = 'crashed';
    st.crashTimer = REVIVE_WINDOW;
    hooks.onCrash(true);
  } else {
    st.mode = 'over';
    hooks.onGameOver();
  }
}

function stumble(st: GameState, hooks: EngineHooks, bounceBack: boolean): boolean {
  if (st.stumbleTimer > 0) {
    handleCrash(st, hooks);
    return true;
  }
  if (bounceBack) {
    const back = st.prevLane;
    st.prevLane = st.lane;
    st.lane = back;
  }
  st.stumbleTimer = 4;
  st.slowTimer = 0.9;
  st.invulnTimer = Math.max(st.invulnTimer, 0.5);
  st.combo = 0;
  st.shake = 8;
  st.texts.push(makeText('ESBARRÃO! Cuidado...', '#fca5a5', 215, 20));
  hooks.sfx('stumble');
  return false;
}

/** Resolve a colisão de um obstáculo com o jogador. Retorna true se a corrida parou. */
function collide(st: GameState, ob: RunnerObstacle, hooks: EngineHooks): boolean {
  const pt = projectPoint(ob.lane, Math.max(0, ob.z));
  if (st.coffeeTimer > 0) {
    ob.smashed = true;
    st.score += 50 * getMultiplier(st);
    st.shake = 6;
    st.stats.smashed += 1;
    burst(st, pt.x, pt.y - 30, '#fbbf24', 14);
    hooks.sfx('smash');
    bumpMission(st, 'smash', 1, hooks);
    return false;
  }
  if (st.invulnTimer > 0) return false;

  // Raspão lateral: o obstáculo está na pista que o jogador está deixando ou chegando.
  const midSwitch = Math.abs(st.lane - st.visualLane) > 0.18;
  if (midSwitch) {
    ob.passed = true;
    return stumble(st, hooks, ob.lane === st.lane);
  }

  if (st.hasShield) {
    st.hasShield = false;
    st.invulnTimer = 1.4;
    ob.smashed = true;
    st.shake = 9;
    burst(st, pt.x, pt.y - 30, '#22d3ee', 16);
    st.texts.push(makeText('ESCUDO PROTEGEU!', '#67e8f9', 215));
    hooks.sfx('shield');
    return false;
  }
  handleCrash(st, hooks);
  return true;
}

function collectCoin(st: GameState, x: number, y: number, hooks: EngineHooks): void {
  const mult = getMultiplier(st) * (st.doubleTimer > 0 ? 2 : 1);
  st.coins += st.doubleTimer > 0 ? 2 : 1;
  st.combo += 1;
  st.comboTimer = 1.6;
  st.stats.maxCombo = Math.max(st.stats.maxCombo, st.combo);
  st.score += 10 * mult;
  burst(st, x, y, '#facc15', 5);
  hooks.sfx('coin');
  bumpMission(st, 'coins', st.doubleTimer > 0 ? 2 : 1, hooks);
  bumpMission(st, 'combo', st.combo, hooks, true);
  if (st.combo % 10 === 0) {
    st.score += 5 * st.combo * getMultiplier(st);
    st.texts.push(makeText(`COMBO ${st.combo}!`, '#fef08a', 180, 22 + Math.min(10, st.combo / 10)));
    hooks.sfx('combo');
  }
}

function collectPowerUp(st: GameState, kind: PowerUpKind, x: number, y: number, hooks: EngineHooks): void {
  const info = POWER_UP_INFO[kind];
  if (kind === 'coffee') st.coffeeTimer = info.duration;
  else if (kind === 'magnet') st.magnetTimer = info.duration;
  else if (kind === 'double') st.doubleTimer = info.duration;
  else st.hasShield = true;
  st.stats.powerups += 1;
  burst(st, x, y, info.color, 16);
  st.texts.push(makeText(`${info.label.toUpperCase()}! ${info.symbol}`, '#ffffff', 205));
  hooks.sfx('power');
  bumpMission(st, 'powerups', 1, hooks);
}

/** Avança a simulação em `dt` segundos. */
export function updateGame(st: GameState, dt: number, hooks: EngineHooks, rand: Rand = Math.random): void {
  // Efeitos visuais seguem mesmo pausado na contagem / batida
  if (!st.paused) {
    for (let i = st.particles.length - 1; i >= 0; i--) {
      const p = st.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 400 * dt;
      p.life -= dt * 1.6;
      if (p.life <= 0) st.particles.splice(i, 1);
    }
    for (let i = st.texts.length - 1; i >= 0; i--) {
      const t = st.texts[i];
      t.y += t.vy * dt;
      t.alpha -= dt * 0.85;
      if (t.alpha <= 0) st.texts.splice(i, 1);
    }
    st.shake = Math.max(0, st.shake - dt * 30);
    st.flash = Math.max(0, st.flash - dt * 2.5);
    st.zoneFlash = Math.max(0, st.zoneFlash - dt * 1.5);
  }

  if (st.paused) return;

  if (st.mode === 'countdown') {
    const before = Math.ceil(st.countdown);
    st.countdown -= dt;
    const after = Math.ceil(st.countdown);
    if (st.countdown <= 0) {
      st.mode = 'running';
      hooks.sfx('go');
    } else if (after !== before) {
      hooks.sfx('countdown');
    }
    return;
  }

  if (st.mode === 'crashed') {
    st.crashTimer -= dt;
    if (st.crashTimer <= 0) {
      st.mode = 'over';
      hooks.onGameOver();
    }
    return;
  }

  if (st.mode !== 'running') return;

  // Velocidade progressiva
  const base = Math.min(MAX_SPEED, BASE_SPEED + st.distance * 0.0005);
  let eff = st.coffeeTimer > 0 ? base * 1.4 : base;
  if (st.slowTimer > 0) eff *= 0.75;
  st.speed = eff;

  const mult = getMultiplier(st);
  const dz = eff * dt;
  st.distance += dz * 28;
  st.travel += dz;
  st.score += dz * (st.coffeeTimer > 0 ? 90 : 45) * mult;
  st.runPhase += dt * (eff / BASE_SPEED);

  bumpMission(st, 'meters', Math.floor(st.distance), hooks, true);

  // Troca de setor (zona temática)
  const zone = Math.floor(st.distance / ZONE_LENGTH) % ZONES.length;
  if (zone !== st.zoneIndex) {
    st.zoneIndex = zone;
    st.zoneFlash = 1;
    st.texts.push(makeText(`SETOR: ${ZONES[zone].name.toUpperCase()}`, ZONES[zone].accent, 170, 26));
    hooks.sfx('zone');
  }

  // Troca de pista suave
  st.visualLane += (st.lane - st.visualLane) * Math.min(1, dt * 15);

  // Pulo com buffer
  if (st.jumpBuffer > 0) {
    st.jumpBuffer -= dt;
    if (st.jumpY <= 2) {
      st.jumpVy = JUMP_VELOCITY;
      st.jumpY = 0.1;
      st.slideTimer = 0;
      st.jumpBuffer = 0;
      hooks.sfx('jump');
    }
  }
  if (st.jumpY > 0) {
    st.jumpY += st.jumpVy * dt;
    st.jumpVy -= GRAVITY * dt;
    if (st.jumpY <= 0) {
      st.jumpY = 0;
      st.jumpVy = 0;
      st.landSquash = 1;
    }
  }

  st.landSquash = Math.max(0, st.landSquash - dt * 6);
  st.slideTimer = Math.max(0, st.slideTimer - dt);
  st.invulnTimer = Math.max(0, st.invulnTimer - dt);
  st.coffeeTimer = Math.max(0, st.coffeeTimer - dt);
  st.magnetTimer = Math.max(0, st.magnetTimer - dt);
  st.doubleTimer = Math.max(0, st.doubleTimer - dt);
  st.stumbleTimer = Math.max(0, st.stumbleTimer - dt);
  st.slowTimer = Math.max(0, st.slowTimer - dt);
  if (st.comboTimer > 0) {
    st.comboTimer -= dt;
    if (st.comboTimer <= 0) st.combo = 0;
  }

  // Geração por distância: novos padrões entram quando o último se aproxima.
  st.spawnCursor -= dz;
  if (st.spawnCursor < 1.0) {
    const gap = Math.max(0.36, 0.56 - tierForDistance(st.distance) * 0.05);
    st.spawnCursor = spawnPattern(st, Math.max(1.04, st.spawnCursor + gap), rand);
  }

  // Obstáculos
  for (let i = st.obstacles.length - 1; i >= 0; i--) {
    const ob = st.obstacles[i];
    ob.z -= dz + ob.ownSpeed * dt;
    if (!ob.passed && !ob.smashed && ob.z <= 0.095 && ob.z >= -0.03) {
      if (Math.abs(st.visualLane - ob.lane) < 0.42) {
        const clearedLow = ob.kind === 'low_boxes' && st.jumpY > 36;
        const clearedHigh = ob.kind === 'high_banner' && st.slideTimer > 0 && st.jumpY < 10;
        if (clearedLow || clearedHigh) {
          ob.passed = true;
          st.score += 15 * mult;
          if (clearedLow) {
            st.stats.jumps += 1;
            bumpMission(st, 'jumps', 1, hooks);
          } else {
            st.stats.slides += 1;
            bumpMission(st, 'slides', 1, hooks);
          }
        } else if (collide(st, ob, hooks)) {
          return;
        }
      }
    }
    if (ob.z < -0.2) st.obstacles.splice(i, 1);
  }

  // Carimbos (moedas) com ímã
  for (let i = st.coinItems.length - 1; i >= 0; i--) {
    const c = st.coinItems[i];
    c.z -= dz;
    const magnet = st.magnetTimer > 0 && c.z < 0.35 && c.z > -0.05;
    const sameLane = Math.abs(st.visualLane - c.lane) < 0.46;
    const heightOk = c.height === 0 ? st.jumpY < 60 : st.jumpY >= c.height - 34;
    if (c.z <= 0.12 && c.z >= -0.05 && (magnet || (sameLane && heightOk))) {
      const pt = projectPoint(c.lane, Math.max(0, c.z));
      collectCoin(st, pt.x, pt.y - 28 - c.height * pt.scale, hooks);
      st.coinItems.splice(i, 1);
      continue;
    }
    if (c.z < -0.15) st.coinItems.splice(i, 1);
  }

  // Power-ups
  for (let i = st.powerUps.length - 1; i >= 0; i--) {
    const pw = st.powerUps[i];
    pw.z -= dz;
    if (pw.z <= 0.12 && pw.z >= -0.05 && Math.abs(st.visualLane - pw.lane) < 0.48) {
      const pt = projectPoint(pw.lane, Math.max(0, pw.z));
      collectPowerUp(st, pw.kind, pt.x, pt.y - 36, hooks);
      st.powerUps.splice(i, 1);
      continue;
    }
    if (pw.z < -0.15) st.powerUps.splice(i, 1);
  }
}
