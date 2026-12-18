/**
 * Tipos, constantes e projeção de perspectiva do jogo "Prefeitura Rush"
 * (corrida infinita em 3 pistas pelo corredor administrativo).
 */

export type Lane = 0 | 1 | 2;
export type ObstacleKind = 'low_boxes' | 'high_banner' | 'tall_cabinet' | 'mail_cart';
export type PowerUpKind = 'coffee' | 'magnet' | 'shield' | 'double';
export type GameMode = 'idle' | 'countdown' | 'running' | 'crashed' | 'over';
export type MissionKind = 'coins' | 'jumps' | 'slides' | 'meters' | 'powerups' | 'combo' | 'smash';
export type SfxName =
  | 'coin'
  | 'jump'
  | 'slide'
  | 'lane'
  | 'power'
  | 'shield'
  | 'smash'
  | 'stumble'
  | 'crash'
  | 'mission'
  | 'zone'
  | 'countdown'
  | 'go'
  | 'revive'
  | 'combo';

export interface RunnerObstacle {
  id: number;
  lane: Lane;
  z: number; // 0 = jogador, 1 = horizonte
  kind: ObstacleKind;
  /** Velocidade própria extra (carrinho de correspondência vem na contramão). */
  ownSpeed: number;
  passed?: boolean;
  smashed?: boolean;
}

export interface RunnerCoin {
  id: number;
  lane: Lane;
  z: number;
  /** Altura lógica (px) acima do piso: 0 = no chão, > 0 = no ar (exige pulo ou ímã). */
  height: number;
}

export interface RunnerPowerUp {
  id: number;
  lane: Lane;
  z: number;
  kind: PowerUpKind;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

export interface FloatingText {
  text: string;
  color: string;
  x: number;
  y: number;
  vy: number;
  alpha: number;
  size: number;
}

export interface Mission {
  kind: MissionKind;
  target: number;
  progress: number;
  done: boolean;
}

export interface RunStats {
  jumps: number;
  slides: number;
  powerups: number;
  smashed: number;
  maxCombo: number;
}

export interface ZoneTheme {
  name: string;
  ceiling: string;
  wall: string;
  wallTrim: string;
  floorA: string;
  floorB: string;
  accent: string;
  lamp: string;
}

export interface GameState {
  mode: GameMode;
  paused: boolean;
  countdown: number;
  lane: Lane;
  prevLane: Lane;
  visualLane: number;
  jumpY: number;
  jumpVy: number;
  jumpBuffer: number;
  slideTimer: number;
  landSquash: number;
  invulnTimer: number;
  coffeeTimer: number;
  magnetTimer: number;
  doubleTimer: number;
  hasShield: boolean;
  stumbleTimer: number;
  slowTimer: number;
  speed: number;
  distance: number;
  travel: number;
  coins: number;
  score: number;
  combo: number;
  comboTimer: number;
  missionLevel: number;
  missionBonus: number;
  missions: Mission[];
  stats: RunStats;
  reviveUsed: boolean;
  crashTimer: number;
  zoneIndex: number;
  zoneFlash: number;
  runPhase: number;
  shake: number;
  flash: number;
  nextId: number;
  spawnCursor: number;
  obstacles: RunnerObstacle[];
  coinItems: RunnerCoin[];
  powerUps: RunnerPowerUp[];
  particles: Particle[];
  texts: FloatingText[];
}

export const CANVAS_W = 720;
export const CANVAS_H = 500;
export const HORIZON_Y = 148;
export const PLAYER_Y = 426;
export const PLAYER_Z = 0.04;

export const BASE_SPEED = 0.52;
export const MAX_SPEED = 1.32;
export const ZONE_LENGTH = 450;
export const REVIVE_COST = 25;
export const REVIVE_WINDOW = 6;
export const JUMP_VELOCITY = 560;
export const GRAVITY = 1650;
export const SLIDE_TIME = 0.62;

export const ZONES: ZoneTheme[] = [
  {
    name: 'Recepção',
    ceiling: '#0b1f24',
    wall: '#134e4a',
    wallTrim: '#0f3b38',
    floorA: '#334155',
    floorB: '#3c4a5f',
    accent: '#2dd4bf',
    lamp: '186, 230, 253',
  },
  {
    name: 'Almoxarifado',
    ceiling: '#1c1408',
    wall: '#5b3d16',
    wallTrim: '#422b0e',
    floorA: '#57534e',
    floorB: '#4a4541',
    accent: '#f59e0b',
    lamp: '254, 243, 199',
  },
  {
    name: 'Gabinete',
    ceiling: '#170b20',
    wall: '#4c1d63',
    wallTrim: '#36134a',
    floorA: '#7f1d1d',
    floorB: '#8f2424',
    accent: '#c084fc',
    lamp: '243, 232, 255',
  },
  {
    name: 'Plenário',
    ceiling: '#0b1430',
    wall: '#1e3a8a',
    wallTrim: '#172c69',
    floorA: '#1e293b',
    floorB: '#283548',
    accent: '#60a5fa',
    lamp: '219, 234, 254',
  },
  {
    name: 'Arquivo Morto',
    ceiling: '#0a0a0b',
    wall: '#3f3f46',
    wallTrim: '#27272a',
    floorA: '#3f3f46',
    floorB: '#4b4b53',
    accent: '#a3e635',
    lamp: '236, 252, 203',
  },
];

export const POWER_UP_INFO: Record<PowerUpKind, { label: string; color: string; glow: string; symbol: string; duration: number }> = {
  coffee: { label: 'Turbo Café', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.35)', symbol: '☕', duration: 5 },
  magnet: { label: 'Ímã de Carimbos', color: '#ec4899', glow: 'rgba(236, 72, 153, 0.35)', symbol: '🧲', duration: 8 },
  shield: { label: 'Escudo Compliance', color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.35)', symbol: '🛡️', duration: 0 },
  double: { label: 'Assinatura Digital', color: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.35)', symbol: '✍️', duration: 10 },
};

/** Perspectiva: 0 no horizonte, 1 na posição do jogador (pode passar de 1 atrás dele). */
export function perspectiveOf(z: number): number {
  const depth = Math.max(-0.25, Math.min(1.15, z));
  if (depth >= 1) return 0;
  return Math.pow(1 - depth, 1.65);
}

/** Projeta uma posição (pista contínua 0..2 e profundidade z) em coordenadas 2D de tela. */
export function projectPoint(laneFloat: number, z: number): { x: number; y: number; scale: number } {
  const persp = perspectiveOf(z);
  const y = HORIZON_Y + (PLAYER_Y - HORIZON_Y) * persp;
  const roadHalfWidth = 54 + 258 * persp;
  const laneOffset = (laneFloat - 1) * (roadHalfWidth * 0.64);
  const x = CANVAS_W / 2 + laneOffset;
  const scale = 0.22 + 0.98 * persp;
  return { x, y, scale };
}
