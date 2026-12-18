/**
 * Biblioteca de padrões de obstáculos do "Prefeitura Rush".
 *
 * Cada padrão é uma lista de linhas com 3 caracteres (pista esquerda, centro, direita).
 * A primeira linha chega primeiro ao jogador.
 *   .  vazio            B  caixas de arquivo (pular)     H  faixa de reunião (abaixar)
 *   C  armário de aço   M  carrinho de correspondência (vem na contramão, desviar)
 *   o  trilha de carimbos no chão                       *  power-up (ou carimbos)
 */
import type { Lane } from './types';

export type PatternCell = '.' | 'B' | 'H' | 'C' | 'M' | 'o' | '*';

export interface RunPattern {
  tier: number;
  rows: string[];
}

export const ROW_GAP = 0.27;

export const PATTERNS: RunPattern[] = [
  // Nível 0 — aquecimento do expediente
  { tier: 0, rows: ['.B.'] },
  { tier: 0, rows: ['H..'] },
  { tier: 0, rows: ['..H'] },
  { tier: 0, rows: ['C.o'] },
  { tier: 0, rows: ['o.C'] },
  { tier: 0, rows: ['.o.', '.B.', '.o.'] },
  { tier: 0, rows: ['CoC'] },
  { tier: 0, rows: ['B*H'] },
  { tier: 0, rows: ['o..', 'o..', 'B..'] },
  { tier: 0, rows: ['..o', '.C.', 'o..'] },
  // Nível 1 — fila do protocolo
  { tier: 1, rows: ['BBo', '..C'] },
  { tier: 1, rows: ['HHo', 'o.C'] },
  { tier: 1, rows: ['C.C', 'oBo'] },
  { tier: 1, rows: ['.M.'] },
  { tier: 1, rows: ['B.B', '.H.', 'C.C'] },
  { tier: 1, rows: ['oCo', 'HCB'] },
  { tier: 1, rows: ['M.o', '...', 'o.M'] },
  { tier: 1, rows: ['*CC', 'o..', 'BHH'] },
  // Nível 2 — auditoria surpresa
  { tier: 2, rows: ['CC.', '...', 'C.C', '...', '.CC'] },
  { tier: 2, rows: ['M.M'] },
  { tier: 2, rows: ['BHB', 'C.C'] },
  { tier: 2, rows: ['MoC', '...', 'CoM'] },
  { tier: 2, rows: ['HBH', '.C.', 'o*o'] },
  { tier: 2, rows: ['BBB', 'HHH'] },
  { tier: 2, rows: ['CMo', '..o', 'CCo'] },
  // Nível 3 — fechamento do exercício
  { tier: 3, rows: ['CMo', 'BHo', '...', 'oCC'] },
  { tier: 3, rows: ['HCM', 'B.C', 'HHH'] },
  { tier: 3, rows: ['MBM', 'CHC', '.B.'] },
  { tier: 3, rows: ['BBB', 'HHH', 'BBB'] },
  { tier: 3, rows: ['C*C', 'MoM', '...', 'H.H'] },
];

const BLOCKING: PatternCell[] = ['C', 'M'];

/** Uma linha é justa se pelo menos uma pista não tem obstáculo intransponível. */
export function isRowPassable(row: string): boolean {
  if (row.length !== 3) return false;
  return row.split('').some((ch) => !BLOCKING.includes(ch as PatternCell));
}

export function cellAt(row: string, lane: Lane): PatternCell {
  return (row[lane] ?? '.') as PatternCell;
}

export function tierForDistance(distance: number): number {
  return Math.min(3, Math.floor(distance / 320));
}

/** Escolhe um padrão do nível atual ou inferiores, favorecendo o nível atual. */
export function pickPattern(tier: number, rand: () => number = Math.random): RunPattern {
  const pool = PATTERNS.filter((p) => p.tier <= tier);
  const current = pool.filter((p) => p.tier === tier);
  const source = current.length > 0 && rand() < 0.6 ? current : pool;
  return source[Math.floor(rand() * source.length)] ?? PATTERNS[0];
}

/** Espelha horizontalmente um padrão (dobra a variedade sem desenhar mais padrões). */
export function mirrorPattern(pattern: RunPattern): RunPattern {
  return { tier: pattern.tier, rows: pattern.rows.map((r) => r.split('').reverse().join('')) };
}
