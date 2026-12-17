import { supabase } from '../../../lib/supabase';
import { isDemoEnvironment } from '../../../lib/demoManager';
import type { Institution } from '../../../types';
import { DEFAULT_EVENT_PHOTO_CHECKLIST } from '../data/defaultPhotoChecklists';
import type {
  EventPhotoChecklistItem,
  EventPhotoChecklistPhase,
  EventPhotoConfig,
  EventPhotoSavedFrame,
} from '../types';
import { blobToDataUrl } from '../utils/eventPhotoCanvas';

const LOCAL_CONFIGS_KEY = '@gestao360:event_photo_configs_v1';
const LOCAL_CHECKLISTS_KEY = '@gestao360:event_photo_checklists_v1';
const LOCAL_FRAME_CACHE_PREFIX = '@gestao360:event_photo_frame_data_v1:';
const FRAME_BUCKET = 'event-photo-frames';

const CONFIG_COLUMNS =
  'id, project_id, institution_id, expected_audience, planned_photos, photographer_name, printer_operator_name, delivery_responsible_name, frame_storage_path, frame_file_name, frame_width, frame_height, frame_updated_at, saved_frames, delivered_photos, sheets_used, total_cost, lessons_learned, created_by, updated_by, created_at, updated_at';

const CHECKLIST_COLUMNS =
  'id, project_id, institution_id, phase, item_key, label, display_order, checked, checked_by, checked_at, created_at, updated_at';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ep-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isMissingTableOrBucketError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string; statusCode?: string | number };
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('bucket not found')
  );
}

function readLocalConfigs(): EventPhotoConfig[] {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalConfigs(configs: EventPhotoConfig[]): void {
  try {
    localStorage.setItem(LOCAL_CONFIGS_KEY, JSON.stringify(configs));
  } catch {
    // ignora quota cheia
  }
}

function readLocalChecklists(): EventPhotoChecklistItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_CHECKLISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalChecklists(items: EventPhotoChecklistItem[]): void {
  try {
    localStorage.setItem(LOCAL_CHECKLISTS_KEY, JSON.stringify(items));
  } catch {
    // ignora quota cheia
  }
}

export function getCachedFrameDataUrl(projectId: string, storagePath?: string | null): string | null {
  try {
    const key = `${LOCAL_FRAME_CACHE_PREFIX}${projectId}:${storagePath || 'active'}`;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setCachedFrameDataUrl(
  projectId: string,
  dataUrl: string,
  storagePath?: string | null
): void {
  try {
    const key = `${LOCAL_FRAME_CACHE_PREFIX}${projectId}:${storagePath || 'active'}`;
    localStorage.setItem(key, dataUrl);
  } catch {
    // ignora quota cheia do navegador
  }
}

export function clearCachedFrameDataUrl(projectId: string, storagePath?: string | null): void {
  try {
    const key = `${LOCAL_FRAME_CACHE_PREFIX}${projectId}:${storagePath || 'active'}`;
    localStorage.removeItem(key);
  } catch {
    // ignora
  }
}

export function buildEmptyEventPhotoConfig(
  projectId: string,
  institutionId: string
): EventPhotoConfig {
  const now = new Date().toISOString();
  return {
    id: makeId(),
    project_id: projectId,
    institution_id: institutionId || 'inst_1',
    expected_audience: 0,
    planned_photos: 0,
    photographer_name: '',
    printer_operator_name: '',
    delivery_responsible_name: '',
    frame_storage_path: null,
    frame_file_name: null,
    frame_width: null,
    frame_height: null,
    frame_updated_at: null,
    saved_frames: [],
    delivered_photos: 0,
    sheets_used: 0,
    total_cost: 0,
    lessons_learned: '',
    created_by: null,
    updated_by: null,
    created_at: now,
    updated_at: now,
  };
}

function normalizeConfig(row: Record<string, unknown>): EventPhotoConfig {
  return {
    id: String(row.id || makeId()),
    project_id: String(row.project_id || ''),
    institution_id: String(row.institution_id || 'inst_1'),
    expected_audience: Number(row.expected_audience || 0),
    planned_photos: Number(row.planned_photos || 0),
    photographer_name: String(row.photographer_name || ''),
    printer_operator_name: String(row.printer_operator_name || ''),
    delivery_responsible_name: String(row.delivery_responsible_name || ''),
    frame_storage_path: row.frame_storage_path ? String(row.frame_storage_path) : null,
    frame_file_name: row.frame_file_name ? String(row.frame_file_name) : null,
    frame_width: row.frame_width ? Number(row.frame_width) : null,
    frame_height: row.frame_height ? Number(row.frame_height) : null,
    frame_updated_at: row.frame_updated_at ? String(row.frame_updated_at) : null,
    saved_frames: Array.isArray(row.saved_frames) ? (row.saved_frames as EventPhotoSavedFrame[]) : [],
    delivered_photos: Number(row.delivered_photos || 0),
    sheets_used: Number(row.sheets_used || 0),
    total_cost: Number(row.total_cost || 0),
    lessons_learned: String(row.lessons_learned || ''),
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

function buildDefaultChecklists(
  projectId: string,
  institutionId: string
): EventPhotoChecklistItem[] {
  const now = new Date().toISOString();
  return DEFAULT_EVENT_PHOTO_CHECKLIST.map((tpl) => ({
    id: makeId(),
    project_id: projectId,
    institution_id: institutionId || 'inst_1',
    phase: tpl.phase,
    item_key: tpl.item_key,
    label: tpl.label,
    display_order: tpl.display_order,
    checked: false,
    checked_by: null,
    checked_at: null,
    created_at: now,
    updated_at: now,
  }));
}

export async function loadEventPhotoConfig(
  projectId: string,
  institutionId: string,
  institution?: Institution | null
): Promise<{ config: EventPhotoConfig; usingLocalFallback: boolean }> {
  const inst = institutionId || 'inst_1';

  const getLocal = () => {
    const existing = readLocalConfigs().find((c) => c.project_id === projectId);
    if (existing) return existing;
    return buildEmptyEventPhotoConfig(projectId, inst);
  };

  if (isDemoEnvironment(institution)) {
    return { config: getLocal(), usingLocalFallback: true };
  }

  try {
    const { data, error } = await supabase
      .from('event_photo_configs')
      .select(CONFIG_COLUMNS)
      .eq('project_id', projectId)
      .maybeSingle();

    if (error) {
      if (isMissingTableOrBucketError(error)) {
        return { config: getLocal(), usingLocalFallback: true };
      }
      throw error;
    }

    if (!data) {
      return { config: getLocal(), usingLocalFallback: false };
    }

    const config = normalizeConfig(data as unknown as Record<string, unknown>);
    const others = readLocalConfigs().filter((c) => c.project_id !== projectId);
    writeLocalConfigs([config, ...others]);
    return { config, usingLocalFallback: false };
  } catch (err) {
    console.warn('[Eventos/Fotos] Fallback local ao carregar configuração:', err);
    return { config: getLocal(), usingLocalFallback: true };
  }
}

export async function saveEventPhotoConfig(
  config: EventPhotoConfig,
  actorName: string,
  institution?: Institution | null
): Promise<{ config: EventPhotoConfig; usingLocalFallback: boolean }> {
  const now = new Date().toISOString();
  const nextLocal: EventPhotoConfig = {
    ...config,
    updated_by: actorName || config.updated_by || 'Servidor',
    updated_at: now,
  };

  const upsertLocal = (item: EventPhotoConfig) => {
    const others = readLocalConfigs().filter((c) => c.project_id !== item.project_id);
    writeLocalConfigs([item, ...others]);
  };

  upsertLocal(nextLocal);

  if (isDemoEnvironment(institution)) {
    return { config: nextLocal, usingLocalFallback: true };
  }

  const payload = {
    project_id: nextLocal.project_id,
    institution_id: nextLocal.institution_id,
    expected_audience: Math.max(0, Math.floor(Number(nextLocal.expected_audience) || 0)),
    planned_photos: Math.max(0, Math.floor(Number(nextLocal.planned_photos) || 0)),
    photographer_name: nextLocal.photographer_name.trim(),
    printer_operator_name: nextLocal.printer_operator_name.trim(),
    delivery_responsible_name: nextLocal.delivery_responsible_name.trim(),
    frame_storage_path: nextLocal.frame_storage_path,
    frame_file_name: nextLocal.frame_file_name,
    frame_width: nextLocal.frame_width,
    frame_height: nextLocal.frame_height,
    frame_updated_at: nextLocal.frame_updated_at,
    // Não envia data URLs locais para o banco — apenas metadados e storage_path
    saved_frames: (nextLocal.saved_frames || []).map((f) => ({
      id: f.id,
      name: f.name,
      storage_path: f.storage_path,
      width: f.width,
      height: f.height,
      uploaded_at: f.uploaded_at,
      uploaded_by: f.uploaded_by || null,
    })),
    delivered_photos: Math.max(0, Math.floor(Number(nextLocal.delivered_photos) || 0)),
    sheets_used: Math.max(0, Math.floor(Number(nextLocal.sheets_used) || 0)),
    total_cost: Math.max(0, Number(nextLocal.total_cost) || 0),
    lessons_learned: nextLocal.lessons_learned,
    created_by: nextLocal.created_by || actorName || 'Servidor',
    updated_by: actorName || 'Servidor',
    updated_at: now,
  };

  try {
    const { data, error } = await supabase
      .from('event_photo_configs')
      .upsert(payload, { onConflict: 'project_id' })
      .select(CONFIG_COLUMNS)
      .single();

    if (error) {
      if (isMissingTableOrBucketError(error)) {
        return { config: nextLocal, usingLocalFallback: true };
      }
      throw error;
    }

    const saved = normalizeConfig(data as unknown as Record<string, unknown>);
    upsertLocal(saved);
    return { config: saved, usingLocalFallback: false };
  } catch (err) {
    console.warn('[Eventos/Fotos] Fallback local ao salvar configuração:', err);
    return { config: nextLocal, usingLocalFallback: true };
  }
}

export async function loadEventPhotoChecklists(
  projectId: string,
  institutionId: string,
  institution?: Institution | null
): Promise<{ items: EventPhotoChecklistItem[]; usingLocalFallback: boolean }> {
  const inst = institutionId || 'inst_1';

  const getOrSeedLocal = () => {
    const all = readLocalChecklists();
    const existing = all.filter((i) => i.project_id === projectId);
    if (existing.length > 0) {
      return existing.sort((a, b) => a.display_order - b.display_order);
    }
    const seeded = buildDefaultChecklists(projectId, inst);
    writeLocalChecklists([...all, ...seeded]);
    return seeded;
  };

  if (isDemoEnvironment(institution)) {
    return { items: getOrSeedLocal(), usingLocalFallback: true };
  }

  try {
    const { data, error } = await supabase
      .from('event_photo_checklists')
      .select(CHECKLIST_COLUMNS)
      .eq('project_id', projectId)
      .order('display_order', { ascending: true })
      .limit(200);

    if (error) {
      if (isMissingTableOrBucketError(error)) {
        return { items: getOrSeedLocal(), usingLocalFallback: true };
      }
      throw error;
    }

    let items = (data || []) as EventPhotoChecklistItem[];
    if (items.length === 0) {
      // Semeia os itens padrão no banco para este evento
      const defaults = buildDefaultChecklists(projectId, inst).map((item) => ({
        project_id: item.project_id,
        institution_id: item.institution_id,
        phase: item.phase,
        item_key: item.item_key,
        label: item.label,
        display_order: item.display_order,
        checked: false,
      }));

      const { data: inserted, error: insertError } = await supabase
        .from('event_photo_checklists')
        .upsert(defaults, { onConflict: 'project_id,item_key' })
        .select(CHECKLIST_COLUMNS);

      if (insertError) {
        if (isMissingTableOrBucketError(insertError)) {
          return { items: getOrSeedLocal(), usingLocalFallback: true };
        }
        throw insertError;
      }
      items = (inserted || []) as EventPhotoChecklistItem[];
    }

    const others = readLocalChecklists().filter((i) => i.project_id !== projectId);
    writeLocalChecklists([...others, ...items]);
    return { items, usingLocalFallback: false };
  } catch (err) {
    console.warn('[Eventos/Fotos] Fallback local ao carregar checklists:', err);
    return { items: getOrSeedLocal(), usingLocalFallback: true };
  }
}

export async function toggleEventPhotoChecklistItem(
  item: EventPhotoChecklistItem,
  checked: boolean,
  actorName: string,
  institution?: Institution | null
): Promise<EventPhotoChecklistItem> {
  const now = new Date().toISOString();
  const updated: EventPhotoChecklistItem = {
    ...item,
    checked,
    checked_by: checked ? actorName || 'Servidor' : null,
    checked_at: checked ? now : null,
    updated_at: now,
  };

  // Atualiza cache local imediatamente
  const all = readLocalChecklists();
  const exists = all.some(
    (i) => i.project_id === item.project_id && i.item_key === item.item_key
  );
  const nextAll = exists
    ? all.map((i) =>
        i.project_id === item.project_id && i.item_key === item.item_key ? updated : i
      )
    : [...all, updated];
  writeLocalChecklists(nextAll);

  if (isDemoEnvironment(institution)) {
    return updated;
  }

  try {
    const { data, error } = await supabase
      .from('event_photo_checklists')
      .upsert(
        {
          project_id: updated.project_id,
          institution_id: updated.institution_id,
          phase: updated.phase,
          item_key: updated.item_key,
          label: updated.label,
          display_order: updated.display_order,
          checked: updated.checked,
          checked_by: updated.checked_by,
          checked_at: updated.checked_at,
          updated_at: now,
        },
        { onConflict: 'project_id,item_key' }
      )
      .select(CHECKLIST_COLUMNS)
      .single();

    if (error) {
      if (isMissingTableOrBucketError(error)) {
        return updated;
      }
      throw error;
    }

    return data as EventPhotoChecklistItem;
  } catch (err) {
    console.warn('[Eventos/Fotos] Fallback local ao salvar item do checklist:', err);
    return updated;
  }
}

export async function addCustomChecklistItem(
  projectId: string,
  institutionId: string,
  phase: EventPhotoChecklistPhase,
  label: string,
  nextOrder: number,
  institution?: Institution | null
): Promise<EventPhotoChecklistItem> {
  const now = new Date().toISOString();
  const itemKey = `custom_${phase}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const created: EventPhotoChecklistItem = {
    id: makeId(),
    project_id: projectId,
    institution_id: institutionId || 'inst_1',
    phase,
    item_key: itemKey,
    label: label.trim(),
    display_order: nextOrder,
    checked: false,
    checked_by: null,
    checked_at: null,
    created_at: now,
    updated_at: now,
  };

  writeLocalChecklists([...readLocalChecklists(), created]);

  if (isDemoEnvironment(institution)) {
    return created;
  }

  try {
    const { data, error } = await supabase
      .from('event_photo_checklists')
      .insert({
        project_id: created.project_id,
        institution_id: created.institution_id,
        phase: created.phase,
        item_key: created.item_key,
        label: created.label,
        display_order: created.display_order,
        checked: false,
      })
      .select(CHECKLIST_COLUMNS)
      .single();

    if (error) {
      if (isMissingTableOrBucketError(error)) {
        return created;
      }
      throw error;
    }

    return data as EventPhotoChecklistItem;
  } catch (err) {
    console.warn('[Eventos/Fotos] Fallback local ao adicionar item do checklist:', err);
    return created;
  }
}

/**
 * Faz upload da moldura PNG transparente para o bucket privado `event-photo-frames`
 * (ou mantém em cache local caso esteja em modo demo/offline) e retorna a Data URL
 * para prévia imediata e uso offline na montagem.
 */
export async function uploadEventPhotoFrame(params: {
  projectId: string;
  institutionId: string;
  file: File;
  width: number;
  height: number;
  actorName: string;
  currentConfig: EventPhotoConfig;
  institution?: Institution | null;
}): Promise<{
  config: EventPhotoConfig;
  frameDataUrl: string;
  usingLocalFallback: boolean;
}> {
  const { projectId, institutionId, file, width, height, actorName, currentConfig, institution } =
    params;
  const inst = institutionId || 'inst_1';
  const frameId = makeId();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const storagePath = `${inst}/${projectId}/${frameId}-${safeName}`;
  const now = new Date().toISOString();

  const frameDataUrl = await blobToDataUrl(file);
  let uploadedToStorage = false;

  if (!isDemoEnvironment(institution)) {
    try {
      const { error: uploadError } = await supabase.storage
        .from(FRAME_BUCKET)
        .upload(storagePath, file, {
          contentType: 'image/png',
          upsert: true,
        });

      if (!uploadError) {
        uploadedToStorage = true;
      } else if (!isMissingTableOrBucketError(uploadError)) {
        console.warn('[Eventos/Fotos] Falha no upload da moldura para Storage:', uploadError);
      }
    } catch (err) {
      console.warn('[Eventos/Fotos] Storage indisponível ao enviar moldura:', err);
    }
  }

  const effectivePath = uploadedToStorage ? storagePath : `local:${frameId}`;
  // Salva no cache local para continuar funcionando offline
  setCachedFrameDataUrl(projectId, frameDataUrl, effectivePath);
  setCachedFrameDataUrl(projectId, frameDataUrl, 'active');

  const newFrameEntry: EventPhotoSavedFrame = {
    id: frameId,
    name: file.name,
    storage_path: effectivePath,
    width,
    height,
    uploaded_at: now,
    uploaded_by: actorName,
  };

  const nextSavedFrames = [
    newFrameEntry,
    ...(currentConfig.saved_frames || []).filter((f) => f.id !== frameId),
  ].slice(0, 12);

  const updatedConfig: EventPhotoConfig = {
    ...currentConfig,
    frame_storage_path: effectivePath,
    frame_file_name: file.name,
    frame_width: width,
    frame_height: height,
    frame_updated_at: now,
    saved_frames: nextSavedFrames,
  };

  const savedResult = await saveEventPhotoConfig(updatedConfig, actorName, institution);
  return {
    config: savedResult.config,
    frameDataUrl,
    usingLocalFallback: savedResult.usingLocalFallback || !uploadedToStorage,
  };
}

/**
 * Baixa a moldura PNG do bucket privado (via download autenticado, sem link público)
 * e armazena em cache local para uso offline na tela de montagem e impressão.
 */
export async function loadEventPhotoFrameDataUrl(
  projectId: string,
  storagePath: string | null,
  institution?: Institution | null
): Promise<string | null> {
  if (!storagePath) return null;

  // Primeiro tenta cache local para carregamento instantâneo e suporte offline
  const cached = getCachedFrameDataUrl(projectId, storagePath);
  if (cached) return cached;

  if (storagePath.startsWith('local:') || isDemoEnvironment(institution)) {
    return getCachedFrameDataUrl(projectId, 'active');
  }

  try {
    const { data, error } = await supabase.storage.from(FRAME_BUCKET).download(storagePath);
    if (error || !data) {
      return getCachedFrameDataUrl(projectId, 'active');
    }
    const dataUrl = await blobToDataUrl(data);
    setCachedFrameDataUrl(projectId, dataUrl, storagePath);
    setCachedFrameDataUrl(projectId, dataUrl, 'active');
    return dataUrl;
  } catch (err) {
    console.warn('[Eventos/Fotos] Erro ao baixar moldura do Storage (usando cache):', err);
    return getCachedFrameDataUrl(projectId, 'active');
  }
}

/**
 * Remove a moldura ativa do evento.
 */
export async function removeActiveEventPhotoFrame(
  currentConfig: EventPhotoConfig,
  actorName: string,
  institution?: Institution | null
): Promise<EventPhotoConfig> {
  const prevPath = currentConfig.frame_storage_path;
  if (prevPath) {
    clearCachedFrameDataUrl(currentConfig.project_id, prevPath);
  }
  clearCachedFrameDataUrl(currentConfig.project_id, 'active');

  const updated: EventPhotoConfig = {
    ...currentConfig,
    frame_storage_path: null,
    frame_file_name: null,
    frame_width: null,
    frame_height: null,
    frame_updated_at: null,
    saved_frames: (currentConfig.saved_frames || []).filter(
      (f) => f.storage_path !== prevPath
    ),
  };

  if (prevPath && !prevPath.startsWith('local:') && !isDemoEnvironment(institution)) {
    try {
      await supabase.storage.from(FRAME_BUCKET).remove([prevPath]);
    } catch {
      // ignora falha de limpeza no storage
    }
  }

  const result = await saveEventPhotoConfig(updated, actorName, institution);
  return result.config;
}
