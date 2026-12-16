import { supabase } from '../lib/supabase';

export interface MiniGameScoreEntry {
  id: string;
  player_name: string;
  score: number;
  created_at: string;
}

const LOCAL_RANKING_PREFIX = 'g360m-ranking-top3-';
const LOCAL_PLAYER_NAME_KEY = 'g360m-player-name';

function normalizeInstitutionKey(institutionId?: string | null): string {
  const clean = (institutionId || '').trim();
  return clean || 'global';
}

export function getSavedPlayerName(): string {
  try {
    return localStorage.getItem(LOCAL_PLAYER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function savePlayerNameLocal(name: string): void {
  const clean = name.trim().slice(0, 40);
  if (!clean) return;
  try {
    localStorage.setItem(LOCAL_PLAYER_NAME_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

function readLocalRanking(instKey: string): MiniGameScoreEntry[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_RANKING_PREFIX}${instKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.player_name === 'string' && typeof item.score === 'number')
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function writeLocalRanking(instKey: string, entries: MiniGameScoreEntry[]): void {
  try {
    const top3 = [...entries].sort((a, b) => b.score - a.score).slice(0, 3);
    localStorage.setItem(`${LOCAL_RANKING_PREFIX}${instKey}`, JSON.stringify(top3));
  } catch {
    // ignore storage errors
  }
}

export async function fetchTop3MiniGameScores(
  institutionId?: string | null
): Promise<MiniGameScoreEntry[]> {
  const instKey = normalizeInstitutionKey(institutionId);
  try {
    const { data, error } = await supabase.rpc('get_maintenance_minigame_top3', {
      p_institution_id: instKey,
    });
    if (!error && Array.isArray(data)) {
      const mapped: MiniGameScoreEntry[] = data.map((row: Record<string, unknown>) => ({
        id: String(row.id || ''),
        player_name: String(row.player_name || 'Servidor'),
        score: Number(row.score || 0),
        created_at: String(row.created_at || new Date().toISOString()),
      }));
      if (mapped.length > 0) {
        writeLocalRanking(instKey, mapped);
        return mapped;
      }
    }
  } catch {
    // fallback local abaixo
  }
  return readLocalRanking(instKey);
}

export async function submitMiniGameScore({
  playerName,
  score,
  institutionId,
}: {
  playerName: string;
  score: number;
  institutionId?: string | null;
}): Promise<MiniGameScoreEntry[]> {
  const instKey = normalizeInstitutionKey(institutionId);
  const cleanName = playerName.trim().replace(/\s+/g, ' ').slice(0, 40);
  const cleanScore = Math.max(0, Math.min(999999, Math.floor(score)));

  if (cleanName.length < 2 || cleanScore <= 0) {
    return fetchTop3MiniGameScores(instKey);
  }

  savePlayerNameLocal(cleanName);

  // Atualiza cache local imediatamente para resiliência offline
  const localCurrent = readLocalRanking(instKey);
  const localNext: MiniGameScoreEntry[] = [
    ...localCurrent,
    {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      player_name: cleanName,
      score: cleanScore,
      created_at: new Date().toISOString(),
    },
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  writeLocalRanking(instKey, localNext);

  try {
    const { data, error } = await supabase.rpc('submit_maintenance_minigame_score', {
      p_player_name: cleanName,
      p_score: cleanScore,
      p_institution_id: instKey,
    });
    if (!error && Array.isArray(data)) {
      const mapped: MiniGameScoreEntry[] = data.map((row: Record<string, unknown>) => ({
        id: String(row.id || ''),
        player_name: String(row.player_name || 'Servidor'),
        score: Number(row.score || 0),
        created_at: String(row.created_at || new Date().toISOString()),
      }));
      if (mapped.length > 0) {
        writeLocalRanking(instKey, mapped);
        return mapped;
      }
    }
  } catch {
    // mantém resultado local
  }

  return localNext;
}
