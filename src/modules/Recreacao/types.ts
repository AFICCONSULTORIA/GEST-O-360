import type { AdminUser, Institution } from '../../types';

export type MiniGameId =
  | 'maintenance_runner'
  | 'admin_surfers'
  | 'file_tetris'
  | 'zen_breathing'
  | 'memory_city'
  | 'word_break';

export type MiniGameStatus = 'available' | 'coming_soon';

export interface MiniGameDefinition {
  id: MiniGameId;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  status: MiniGameStatus;
  durationLabel: string;
  controlsHint: string;
  badge: string;
  accentGradient: string;
  previewImage: string;
  tags: string[];
}

export interface RecreacaoModuleProps {
  currentUser?: AdminUser | null;
  currentInstitution?: Institution | null;
}
