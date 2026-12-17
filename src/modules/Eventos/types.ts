export type EventBadgeIconId =
  | 'layers'
  | 'bus'
  | 'coffee'
  | 'heart_message'
  | 'carrot'
  | 'calendar_check'
  | 'lightbulb'
  | 'trophy'
  | 'wrench'
  | 'briefcase'
  | 'chef_hat'
  | 'shield_plus'
  | 'sparkles'
  | 'star'
  | 'award'
  | 'gift';

export interface EventQrProject {
  id: string;
  institution_id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  event_date?: string | null;
  event_location?: string | null;
  general_message: string;
  sender_name?: string | null;
  qr_call_to_action: string;
  accent_color: string;
  show_general_message_on_cards: boolean;
  is_active: boolean;
  general_scan_count: number;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventQrCard {
  id: string;
  project_id: string;
  institution_id: string;
  slug: string;
  person_name: string;
  role_title: string;
  creative_title: string;
  tagline: string;
  personal_message: string;
  show_general_message: boolean;
  avatar_url?: string | null;
  badge_icon: EventBadgeIconId;
  theme_color: string;
  display_order: number;
  is_active: boolean;
  scan_count: number;
  last_scanned_at?: string | null;
  guest_reaction?: string | null;
  guest_reply?: string | null;
  guest_replied_at?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicEventExperience {
  mode: 'individual' | 'general';
  project: {
    id: string;
    slug: string;
    title: string;
    subtitle?: string | null;
    event_date?: string | null;
    event_location?: string | null;
    general_message: string;
    sender_name?: string | null;
    qr_call_to_action: string;
    accent_color: string;
    show_general_message_on_cards: boolean;
    general_scan_count?: number;
  };
  card: {
    id: string;
    slug: string;
    person_name: string;
    role_title: string;
    creative_title: string;
    tagline: string;
    personal_message: string;
    show_general_message: boolean;
    avatar_url?: string | null;
    badge_icon: EventBadgeIconId;
    theme_color: string;
    scan_count: number;
    guest_reaction?: string | null;
    guest_reply?: string | null;
    guest_replied_at?: string | null;
  } | null;
}

export interface EventQrProjectInput {
  title: string;
  slug?: string;
  subtitle?: string;
  event_date?: string;
  event_location?: string;
  general_message: string;
  sender_name?: string;
  qr_call_to_action: string;
  accent_color: string;
  show_general_message_on_cards: boolean;
  is_active: boolean;
}

export interface EventQrCardInput {
  person_name: string;
  slug?: string;
  role_title: string;
  creative_title: string;
  tagline: string;
  personal_message: string;
  show_general_message: boolean;
  avatar_url?: string | null;
  badge_icon: EventBadgeIconId;
  theme_color: string;
  display_order?: number;
  is_active: boolean;
}

// ============================================================================
// FOTOS DO EVENTO (Organização, Moldura PNG e Montagem/Impressão Local)
// ============================================================================

export type EventPhotoChecklistPhase = 'materiais' | 'antes' | 'durante' | 'depois';

export interface EventPhotoSavedFrame {
  id: string;
  name: string;
  storage_path: string | null;
  width: number;
  height: number;
  uploaded_at: string;
  uploaded_by?: string | null;
  /** Data URL usado apenas em cache local/demo (nunca link público) */
  local_data_url?: string | null;
}

export interface EventPhotoConfig {
  id: string;
  project_id: string;
  institution_id: string;
  expected_audience: number;
  planned_photos: number;
  photographer_name: string;
  printer_operator_name: string;
  delivery_responsible_name: string;
  frame_storage_path: string | null;
  frame_file_name: string | null;
  frame_width: number | null;
  frame_height: number | null;
  frame_updated_at: string | null;
  saved_frames: EventPhotoSavedFrame[];
  delivered_photos: number;
  sheets_used: number;
  total_cost: number;
  lessons_learned: string;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventPhotoChecklistItem {
  id: string;
  project_id: string;
  institution_id: string;
  phase: EventPhotoChecklistPhase;
  item_key: string;
  label: string;
  display_order: number;
  checked: boolean;
  checked_by: string | null;
  checked_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface LocalPhotoBatchItem {
  id: string;
  fileName: string;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Deslocamento horizontal normalizado (-1 a 1) em relação ao espaço excedente */
  offsetX: number;
  /** Deslocamento vertical normalizado (-1 a 1) em relação ao espaço excedente */
  offsetY: number;
  /** Zoom adicional sobre o encaixe cover (1.0 a 3.0) */
  zoom: number;
  /** Quantidade de cópias na impressão (>= 1) */
  copies: number;
  /** Caminho no bucket privado do Supabase (para sincronizar entre celular e computador) */
  storagePath?: string | null;
  /** Quem enviou a foto */
  uploadedBy?: string | null;
  /** Indica se a foto já está sincronizada na nuvem privada */
  synced?: boolean;
}

