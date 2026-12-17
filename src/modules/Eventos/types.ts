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
