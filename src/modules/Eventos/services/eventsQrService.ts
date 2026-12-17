import { supabase } from '../../../lib/supabase';
import { isDemoEnvironment } from '../../../lib/demoManager';
import { withInstitutionQuery } from '../../../lib/institutionModules';
import type { Institution } from '../../../types';
import { DEFAULT_TEAM_12_CARDS, DEFAULT_TEAM_PROJECT_INPUT } from '../data/defaultTeamProject';
import type {
  EventQrCard,
  EventQrCardInput,
  EventQrProject,
  EventQrProjectInput,
  PublicEventExperience,
} from '../types';

const LOCAL_PROJECTS_KEY = '@gestao360:event_qr_projects_v1';
const LOCAL_CARDS_KEY = '@gestao360:event_qr_cards_v1';

export function slugifyEventSegment(input: string, fallback = 'item'): string {
  const clean = (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return clean || fallback;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalProjects(): EventQrProject[] {
  try {
    const raw = localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalProjects(projects: EventQrProject[]): void {
  try {
    localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // ignore storage quota errors
  }
}

function readLocalCards(): EventQrCard[] {
  try {
    const raw = localStorage.getItem(LOCAL_CARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCards(cards: EventQrCard[]): void {
  try {
    localStorage.setItem(LOCAL_CARDS_KEY, JSON.stringify(cards));
  } catch {
    // ignore storage quota errors
  }
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

/** Constrói a URL pública do QR Code (coletivo ou individual) */
export function buildPublicEventQrUrl(
  projectSlug: string,
  cardSlug?: string | null,
  institution?: Institution | null
): string {
  const safeProj = encodeURIComponent(projectSlug.trim());
  const rawPath = cardSlug
    ? `/evento/${safeProj}/${encodeURIComponent(cardSlug.trim())}`
    : `/evento/${safeProj}`;
  const routedPath = withInstitutionQuery(rawPath, institution);
  if (typeof window === 'undefined') return routedPath;
  return `${window.location.origin}${routedPath}`;
}

export async function listEventQrProjects(
  institutionId: string,
  institution?: Institution | null
): Promise<{ projects: EventQrProject[]; usingLocalFallback: boolean }> {
  const inst = institutionId || 'inst_1';
  if (isDemoEnvironment(institution)) {
    const local = readLocalProjects()
      .filter((p) => p.institution_id === inst)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { projects: local, usingLocalFallback: true };
  }

  try {
    const { data, error } = await supabase
      .from('event_qr_projects')
      .select(
        'id, institution_id, slug, title, subtitle, event_date, event_location, general_message, sender_name, qr_call_to_action, accent_color, show_general_message_on_cards, is_active, general_scan_count, created_by, updated_by, created_at, updated_at'
      )
      .eq('institution_id', inst)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingTableError(error)) {
        const local = readLocalProjects()
          .filter((p) => p.institution_id === inst)
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        return { projects: local, usingLocalFallback: true };
      }
      throw error;
    }

    const projects = (data || []) as EventQrProject[];
    // Sincroniza cache local para preview instantâneo
    const otherLocal = readLocalProjects().filter((p) => p.institution_id !== inst);
    writeLocalProjects([...otherLocal, ...projects]);
    return { projects, usingLocalFallback: false };
  } catch (err) {
    console.warn('[Eventos] Fallback local ao listar projetos:', err);
    const local = readLocalProjects()
      .filter((p) => p.institution_id === inst)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { projects: local, usingLocalFallback: true };
  }
}

export async function listEventQrCards(
  projectId: string,
  institution?: Institution | null
): Promise<EventQrCard[]> {
  if (isDemoEnvironment(institution)) {
    return readLocalCards()
      .filter((c) => c.project_id === projectId)
      .sort((a, b) => a.display_order - b.display_order || a.created_at.localeCompare(b.created_at));
  }

  try {
    const { data, error } = await supabase
      .from('event_qr_cards')
      .select(
        'id, project_id, institution_id, slug, person_name, role_title, creative_title, tagline, personal_message, show_general_message, avatar_url, badge_icon, theme_color, display_order, is_active, scan_count, last_scanned_at, guest_reaction, guest_reply, guest_replied_at, created_by, updated_by, created_at, updated_at'
      )
      .eq('project_id', projectId)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(200);

    if (error) {
      if (isMissingTableError(error)) {
        return readLocalCards()
          .filter((c) => c.project_id === projectId)
          .sort((a, b) => a.display_order - b.display_order);
      }
      throw error;
    }

    const cards = (data || []) as EventQrCard[];
    const others = readLocalCards().filter((c) => c.project_id !== projectId);
    writeLocalCards([...others, ...cards]);
    return cards;
  } catch (err) {
    console.warn('[Eventos] Fallback local ao listar cartões:', err);
    return readLocalCards()
      .filter((c) => c.project_id === projectId)
      .sort((a, b) => a.display_order - b.display_order);
  }
}

export async function saveEventQrProject(
  institutionId: string,
  input: EventQrProjectInput,
  existingId?: string | null,
  actorName?: string | null,
  institution?: Institution | null
): Promise<EventQrProject> {
  const inst = institutionId || 'inst_1';
  const now = new Date().toISOString();
  const baseSlug = slugifyEventSegment(input.slug || input.title, 'evento');

  if (isDemoEnvironment(institution)) {
    const all = readLocalProjects();
    if (existingId) {
      const updated = all.map((p) =>
        p.id === existingId
          ? {
              ...p,
              ...input,
              slug: baseSlug,
              updated_by: actorName || p.updated_by,
              updated_at: now,
            }
          : p
      );
      writeLocalProjects(updated);
      const found = updated.find((p) => p.id === existingId);
      if (found) return found;
    }
    const uniqueSlug = all.some((p) => p.slug === baseSlug)
      ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
      : baseSlug;
    const created: EventQrProject = {
      id: makeUuid(),
      institution_id: inst,
      slug: uniqueSlug,
      title: input.title.trim(),
      subtitle: input.subtitle?.trim() || null,
      event_date: input.event_date?.trim() || null,
      event_location: input.event_location?.trim() || null,
      general_message: input.general_message || '',
      sender_name: input.sender_name?.trim() || null,
      qr_call_to_action: input.qr_call_to_action?.trim() || 'Aponte a câmera: tem um recado só para você',
      accent_color: input.accent_color || '#2563eb',
      show_general_message_on_cards: input.show_general_message_on_cards,
      is_active: input.is_active,
      general_scan_count: 0,
      created_by: actorName || null,
      updated_by: actorName || null,
      created_at: now,
      updated_at: now,
    };
    writeLocalProjects([created, ...all]);
    return created;
  }

  const payload = {
    institution_id: inst,
    slug: baseSlug,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || null,
    event_date: input.event_date?.trim() || null,
    event_location: input.event_location?.trim() || null,
    general_message: input.general_message || '',
    sender_name: input.sender_name?.trim() || null,
    qr_call_to_action: input.qr_call_to_action?.trim() || 'Aponte a câmera: tem um recado só para você',
    accent_color: input.accent_color || '#2563eb',
    show_general_message_on_cards: input.show_general_message_on_cards,
    is_active: input.is_active,
    updated_by: actorName || null,
    updated_at: now,
  };

  try {
    if (existingId) {
      const { data, error } = await supabase
        .from('event_qr_projects')
        .update(payload)
        .eq('id', existingId)
        .select()
        .single();
      if (error) throw error;
      const saved = data as EventQrProject;
      writeLocalProjects([saved, ...readLocalProjects().filter((p) => p.id !== saved.id)]);
      return saved;
    }

    // Tenta inserir com slug limpo; se colidir (23505), adiciona sufixo curto
    let attemptSlug = baseSlug;
    for (let i = 0; i < 3; i++) {
      const { data, error } = await supabase
        .from('event_qr_projects')
        .insert({ ...payload, slug: attemptSlug, created_by: actorName || null })
        .select()
        .single();
      if (!error && data) {
        const saved = data as EventQrProject;
        writeLocalProjects([saved, ...readLocalProjects().filter((p) => p.id !== saved.id)]);
        return saved;
      }
      if (error?.code === '23505') {
        attemptSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
        continue;
      }
      throw error;
    }
    throw new Error('Não foi possível gerar um identificador único para o evento.');
  } catch (err) {
    if (isMissingTableError(err)) {
      const all = readLocalProjects();
      const uniqueSlug = existingId
        ? baseSlug
        : all.some((p) => p.slug === baseSlug)
          ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
          : baseSlug;
      const fallback: EventQrProject = {
        id: existingId || makeUuid(),
        institution_id: inst,
        slug: uniqueSlug,
        title: payload.title,
        subtitle: payload.subtitle,
        event_date: payload.event_date,
        event_location: payload.event_location,
        general_message: payload.general_message,
        sender_name: payload.sender_name,
        qr_call_to_action: payload.qr_call_to_action,
        accent_color: payload.accent_color,
        show_general_message_on_cards: payload.show_general_message_on_cards,
        is_active: payload.is_active,
        general_scan_count: 0,
        created_by: actorName || null,
        updated_by: actorName || null,
        created_at: now,
        updated_at: now,
      };
      writeLocalProjects([fallback, ...all.filter((p) => p.id !== fallback.id)]);
      return fallback;
    }
    throw err;
  }
}

export async function deleteEventQrProject(
  projectId: string,
  institution?: Institution | null
): Promise<void> {
  writeLocalProjects(readLocalProjects().filter((p) => p.id !== projectId));
  writeLocalCards(readLocalCards().filter((c) => c.project_id !== projectId));

  if (isDemoEnvironment(institution)) return;

  const { error } = await supabase.from('event_qr_projects').delete().eq('id', projectId);
  if (error && !isMissingTableError(error)) {
    throw error;
  }
}

export async function saveEventQrCard(
  projectId: string,
  institutionId: string,
  input: EventQrCardInput,
  existingId?: string | null,
  actorName?: string | null,
  institution?: Institution | null
): Promise<EventQrCard> {
  const inst = institutionId || 'inst_1';
  const now = new Date().toISOString();
  const baseSlug = slugifyEventSegment(input.slug || input.person_name, 'convidado');

  if (isDemoEnvironment(institution)) {
    const all = readLocalCards();
    if (existingId) {
      const updated = all.map((c) =>
        c.id === existingId
          ? {
              ...c,
              ...input,
              slug: baseSlug,
              updated_by: actorName || c.updated_by,
              updated_at: now,
            }
          : c
      );
      writeLocalCards(updated);
      const found = updated.find((c) => c.id === existingId);
      if (found) return found;
    }
    const siblingSlugs = new Set(all.filter((c) => c.project_id === projectId).map((c) => c.slug));
    const uniqueSlug = siblingSlugs.has(baseSlug)
      ? `${baseSlug}-${Math.random().toString(36).slice(2, 5)}`
      : baseSlug;
    const created: EventQrCard = {
      id: makeUuid(),
      project_id: projectId,
      institution_id: inst,
      slug: uniqueSlug,
      person_name: input.person_name.trim(),
      role_title: input.role_title.trim(),
      creative_title: input.creative_title.trim(),
      tagline: input.tagline.trim(),
      personal_message: input.personal_message || '',
      show_general_message: input.show_general_message,
      avatar_url: input.avatar_url || null,
      badge_icon: input.badge_icon || 'sparkles',
      theme_color: input.theme_color || '#2563eb',
      display_order: input.display_order ?? all.filter((c) => c.project_id === projectId).length + 1,
      is_active: input.is_active,
      scan_count: 0,
      created_by: actorName || null,
      updated_by: actorName || null,
      created_at: now,
      updated_at: now,
    };
    writeLocalCards([...all, created]);
    return created;
  }

  const payload = {
    project_id: projectId,
    institution_id: inst,
    slug: baseSlug,
    person_name: input.person_name.trim(),
    role_title: input.role_title.trim(),
    creative_title: input.creative_title.trim(),
    tagline: input.tagline.trim(),
    personal_message: input.personal_message || '',
    show_general_message: input.show_general_message,
    avatar_url: input.avatar_url || null,
    badge_icon: input.badge_icon || 'sparkles',
    theme_color: input.theme_color || '#2563eb',
    display_order: input.display_order ?? 0,
    is_active: input.is_active,
    updated_by: actorName || null,
    updated_at: now,
  };

  try {
    if (existingId) {
      const { data, error } = await supabase
        .from('event_qr_cards')
        .update(payload)
        .eq('id', existingId)
        .select()
        .single();
      if (error) throw error;
      const saved = data as EventQrCard;
      writeLocalCards([...readLocalCards().filter((c) => c.id !== saved.id), saved]);
      return saved;
    }

    let attemptSlug = baseSlug;
    for (let i = 0; i < 3; i++) {
      const { data, error } = await supabase
        .from('event_qr_cards')
        .insert({ ...payload, slug: attemptSlug, created_by: actorName || null })
        .select()
        .single();
      if (!error && data) {
        const saved = data as EventQrCard;
        writeLocalCards([...readLocalCards().filter((c) => c.id !== saved.id), saved]);
        return saved;
      }
      if (error?.code === '23505') {
        attemptSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 5)}`;
        continue;
      }
      throw error;
    }
    throw new Error('Não foi possível salvar o ambiente individual.');
  } catch (err) {
    if (isMissingTableError(err)) {
      const all = readLocalCards();
      const fallback: EventQrCard = {
        id: existingId || makeUuid(),
        project_id: projectId,
        institution_id: inst,
        slug: baseSlug,
        person_name: payload.person_name,
        role_title: payload.role_title,
        creative_title: payload.creative_title,
        tagline: payload.tagline,
        personal_message: payload.personal_message,
        show_general_message: payload.show_general_message,
        avatar_url: payload.avatar_url,
        badge_icon: payload.badge_icon,
        theme_color: payload.theme_color,
        display_order: payload.display_order,
        is_active: payload.is_active,
        scan_count: 0,
        created_by: actorName || null,
        updated_by: actorName || null,
        created_at: now,
        updated_at: now,
      };
      writeLocalCards([...all.filter((c) => c.id !== fallback.id), fallback]);
      return fallback;
    }
    throw err;
  }
}

export async function deleteEventQrCard(
  cardId: string,
  institution?: Institution | null
): Promise<void> {
  writeLocalCards(readLocalCards().filter((c) => c.id !== cardId));
  if (isDemoEnvironment(institution)) return;

  const { error } = await supabase.from('event_qr_cards').delete().eq('id', cardId);
  if (error && !isMissingTableError(error)) {
    throw error;
  }
}

/** Cria o primeiro projeto completo com as 12 pessoas do PDF, cada uma com seu ambiente próprio */
export async function seedDefaultTeam12Project(
  institutionId: string,
  actorName?: string | null,
  institution?: Institution | null
): Promise<{ project: EventQrProject; cards: EventQrCard[] }> {
  const project = await saveEventQrProject(
    institutionId,
    {
      ...DEFAULT_TEAM_PROJECT_INPUT,
      sender_name: institution?.name ? `Com carinho, ${institution.name}` : DEFAULT_TEAM_PROJECT_INPUT.sender_name,
    },
    null,
    actorName,
    institution
  );

  const cards: EventQrCard[] = [];
  for (const cardInput of DEFAULT_TEAM_12_CARDS) {
    const saved = await saveEventQrCard(
      project.id,
      institutionId,
      cardInput,
      null,
      actorName,
      institution
    );
    cards.push(saved);
  }

  return { project, cards };
}

/** Busca pública via RPC (usada quando alguém escaneia o QR Code pelo celular) */
export async function fetchPublicEventQrExperience(
  projectSlug: string,
  cardSlug?: string | null
): Promise<PublicEventExperience | null> {
  const cleanProj = (projectSlug || '').trim().toLowerCase();
  const cleanCard = (cardSlug || '').trim().toLowerCase() || null;
  if (!cleanProj) return null;

  try {
    const { data, error } = await supabase.rpc('get_public_event_qr_experience', {
      p_project_slug: cleanProj,
      p_card_slug: cleanCard,
    });

    if (!error && data) {
      return data as PublicEventExperience;
    }
  } catch (err) {
    console.warn('[Eventos] RPC pública indisponível, tentando cache local:', err);
  }

  // Fallback local (útil em ambiente Demo ou antes de aplicar a migração SQL)
  const localProject = readLocalProjects().find(
    (p) => p.slug.toLowerCase() === cleanProj && p.is_active
  );
  if (!localProject) return null;

  if (cleanCard) {
    const localCard = readLocalCards().find(
      (c) => c.project_id === localProject.id && c.slug.toLowerCase() === cleanCard && c.is_active
    );
    if (!localCard) return null;

    return {
      mode: 'individual',
      project: {
        id: localProject.id,
        slug: localProject.slug,
        title: localProject.title,
        subtitle: localProject.subtitle,
        event_date: localProject.event_date,
        event_location: localProject.event_location,
        general_message: localProject.general_message,
        sender_name: localProject.sender_name,
        qr_call_to_action: localProject.qr_call_to_action,
        accent_color: localProject.accent_color,
        show_general_message_on_cards: localProject.show_general_message_on_cards,
      },
      card: {
        id: localCard.id,
        slug: localCard.slug,
        person_name: localCard.person_name,
        role_title: localCard.role_title,
        creative_title: localCard.creative_title,
        tagline: localCard.tagline,
        personal_message: localCard.personal_message,
        show_general_message: localCard.show_general_message,
        avatar_url: localCard.avatar_url,
        badge_icon: localCard.badge_icon,
        theme_color: localCard.theme_color,
        scan_count: localCard.scan_count,
        guest_reaction: localCard.guest_reaction,
        guest_reply: localCard.guest_reply,
        guest_replied_at: localCard.guest_replied_at,
      },
    };
  }

  return {
    mode: 'general',
    project: {
      id: localProject.id,
      slug: localProject.slug,
      title: localProject.title,
      subtitle: localProject.subtitle,
      event_date: localProject.event_date,
      event_location: localProject.event_location,
      general_message: localProject.general_message,
      sender_name: localProject.sender_name,
      qr_call_to_action: localProject.qr_call_to_action,
      accent_color: localProject.accent_color,
      show_general_message_on_cards: localProject.show_general_message_on_cards,
      general_scan_count: localProject.general_scan_count,
    },
    card: null,
  };
}

export async function submitPublicEventCardReply(
  projectSlug: string,
  cardSlug: string,
  reaction?: string | null,
  reply?: string | null
): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('submit_public_event_card_reply', {
      p_project_slug: projectSlug.trim().toLowerCase(),
      p_card_slug: cardSlug.trim().toLowerCase(),
      p_reaction: reaction || null,
      p_reply: reply || null,
    });
    if (!error && data === true) return true;
  } catch (err) {
    console.warn('[Eventos] Fallback local ao registrar reação:', err);
  }

  // Fallback local
  const projects = readLocalProjects();
  const project = projects.find((p) => p.slug.toLowerCase() === projectSlug.trim().toLowerCase());
  if (!project) return false;
  const cards = readLocalCards();
  const updated = cards.map((c) =>
    c.project_id === project.id && c.slug.toLowerCase() === cardSlug.trim().toLowerCase()
      ? {
          ...c,
          guest_reaction: reaction || c.guest_reaction,
          guest_reply: reply || c.guest_reply,
          guest_replied_at: new Date().toISOString(),
        }
      : c
  );
  writeLocalCards(updated);
  return true;
}
