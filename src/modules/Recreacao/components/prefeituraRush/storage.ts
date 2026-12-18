/**
 * Persistência local (localStorage) do "Prefeitura Rush": recorde, Top 3 por
 * instituição, preferência de som e estatísticas acumuladas da carreira.
 */
import { bestEffort } from '../../../../lib/logger';

export const RECORD_KEY = 'g360-admin-surfers-record';
const RANK_PREFIX = 'g360-admin-surfers-top3-';
const MUTE_KEY = 'g360-admin-surfers-muted';
const CAREER_KEY = 'g360-admin-surfers-career-v1';

export interface SurfersRankEntry {
  playerName: string;
  score: number;
  coins: number;
  meters: number;
  date: string;
}

export interface CareerStats {
  runs: number;
  totalCoins: number;
  totalMeters: number;
  bestMeters: number;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (err) {
    bestEffort('localStorage indisponível', err);
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    bestEffort('localStorage indisponível', err);
  }
}

export function readRecord(): number {
  return Number(safeGet(RECORD_KEY)) || 0;
}

export function saveRecord(val: number): void {
  safeSet(RECORD_KEY, String(val));
}

const rankKey = (institutionId?: string | null) => `${RANK_PREFIX}${(institutionId || 'global').trim() || 'global'}`;

export function readTop3(institutionId?: string | null): SurfersRankEntry[] {
  const raw = safeGet(rankKey(institutionId));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is SurfersRankEntry =>
          Boolean(e) && typeof e.playerName === 'string' && typeof e.score === 'number'
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  } catch (err) {
    bestEffort('ranking local corrompido', err);
    return [];
  }
}

export function saveTop3(institutionId: string | null | undefined, entry: SurfersRankEntry): SurfersRankEntry[] {
  const next = [...readTop3(institutionId), entry].sort((a, b) => b.score - a.score).slice(0, 3);
  safeSet(rankKey(institutionId), JSON.stringify(next));
  return next;
}

export function readMuted(): boolean {
  return safeGet(MUTE_KEY) === '1';
}

export function saveMuted(muted: boolean): void {
  safeSet(MUTE_KEY, muted ? '1' : '0');
}

const EMPTY_CAREER: CareerStats = { runs: 0, totalCoins: 0, totalMeters: 0, bestMeters: 0 };

export function readCareer(): CareerStats {
  const raw = safeGet(CAREER_KEY);
  if (!raw) return { ...EMPTY_CAREER };
  try {
    const p = JSON.parse(raw) as Partial<CareerStats>;
    return {
      runs: Number(p.runs) || 0,
      totalCoins: Number(p.totalCoins) || 0,
      totalMeters: Number(p.totalMeters) || 0,
      bestMeters: Number(p.bestMeters) || 0,
    };
  } catch (err) {
    bestEffort('estatísticas locais corrompidas', err);
    return { ...EMPTY_CAREER };
  }
}

export function addRunToCareer(coins: number, meters: number): CareerStats {
  const prev = readCareer();
  const next: CareerStats = {
    runs: prev.runs + 1,
    totalCoins: prev.totalCoins + coins,
    totalMeters: prev.totalMeters + meters,
    bestMeters: Math.max(prev.bestMeters, meters),
  };
  safeSet(CAREER_KEY, JSON.stringify(next));
  return next;
}

/** Cargo honorário conforme a carreira acumulada (progressão entre corridas). */
export function careerRank(stats: CareerStats): { title: string; next: number | null } {
  const ladder: Array<[number, string]> = [
    [0, 'Estagiário'],
    [300, 'Auxiliar Administrativo'],
    [1000, 'Assistente Técnico'],
    [2500, 'Analista'],
    [5000, 'Coordenador'],
    [10000, 'Diretor de Departamento'],
    [20000, 'Secretário Municipal'],
  ];
  let title = ladder[0][1];
  let next: number | null = null;
  for (let i = 0; i < ladder.length; i++) {
    if (stats.totalCoins >= ladder[i][0]) {
      title = ladder[i][1];
      next = ladder[i + 1]?.[0] ?? null;
    }
  }
  return { title, next };
}
