import { supabase } from '../supabase';
import { SupportApiResult } from './supportCases';
import { SupportCaseWithAssignment, isCaseSlaAtRisk } from './supportDesk';

export interface SupportArticle {
  id: string;
  slug: string;
  title: string;
  module_key: string;
  summary: string;
  content: string;
  tags: string[];
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupportMacro {
  id: string;
  shortcut: string;
  title: string;
  category: string;
  content: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupportDeskMetrics {
  total: number;
  openCount: number;
  unassignedCount: number;
  slaAtRiskCount: number;
  resolvedCount: number;
  avgFirstResponseMinutes: number | null;
  avgRating: number | null;
  ratedCount: number;
}

export function computeSupportDeskMetrics(
  cases: SupportCaseWithAssignment[],
  now: Date = new Date()
): SupportDeskMetrics {
  let openCount = 0;
  let unassignedCount = 0;
  let slaAtRiskCount = 0;
  let resolvedCount = 0;
  let firstRespSumMin = 0;
  let firstRespCount = 0;
  let ratingSum = 0;
  let ratedCount = 0;

  for (const c of cases) {
    const isDone = c.status === 'resolvido' || c.status === 'fechado';
    if (isDone) {
      resolvedCount += 1;
    } else {
      openCount += 1;
      if (!c.assigned_agent_id) unassignedCount += 1;
      if (isCaseSlaAtRisk(c, now)) slaAtRiskCount += 1;
    }

    if (c.first_response_at && c.created_at) {
      const diffMin =
        (new Date(c.first_response_at).getTime() - new Date(c.created_at).getTime()) / 60_000;
      if (Number.isFinite(diffMin) && diffMin >= 0) {
        firstRespSumMin += diffMin;
        firstRespCount += 1;
      }
    }

    if (typeof c.rating === 'number' && c.rating >= 1 && c.rating <= 5) {
      ratingSum += c.rating;
      ratedCount += 1;
    }
  }

  return {
    total: cases.length,
    openCount,
    unassignedCount,
    slaAtRiskCount,
    resolvedCount,
    avgFirstResponseMinutes:
      firstRespCount > 0 ? Math.round(firstRespSumMin / firstRespCount) : null,
    avgRating: ratedCount > 0 ? Math.round((ratingSum / ratedCount) * 10) / 10 : null,
    ratedCount
  };
}

export function suggestSupportArticles(
  articles: SupportArticle[],
  query: string,
  activeModule?: string
): SupportArticle[] {
  const cleanQuery = query.trim().toLowerCase();
  const terms = cleanQuery.split(/\s+/).filter((t) => t.length >= 3);
  if (terms.length === 0) {
    if (!activeModule) return [];
    return articles
      .filter((a) => a.is_published && (a.module_key === activeModule || a.module_key === 'geral'))
      .slice(0, 2);
  }

  return articles
    .filter((a) => a.is_published)
    .map((a) => {
      const haystack = `${a.title} ${a.summary} ${a.content} ${(a.tags || []).join(' ')}`.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (haystack.includes(term)) score += 2;
      }
      if (activeModule && a.module_key === activeModule) score += 1;
      return { article: a, score };
    })
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.article);
}

export async function fetchSupportArticles(): Promise<SupportApiResult<SupportArticle[]>> {
  const { data, error } = await supabase
    .from('support_articles')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) return { data: null, error: error.message };
  return { data: (data || []) as SupportArticle[], error: null };
}

export async function saveSupportArticle(params: {
  id?: string;
  title: string;
  moduleKey: string;
  summary: string;
  content: string;
  tags?: string[];
  isPublished?: boolean;
}): Promise<SupportApiResult<SupportArticle>> {
  const slugBase = params.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);

  const payload = {
    slug: params.id ? undefined : `${slugBase || 'artigo'}-${Date.now().toString(36)}`,
    title: params.title.trim(),
    module_key: params.moduleKey || 'geral',
    summary: params.summary.trim(),
    content: params.content.trim(),
    tags: params.tags || [],
    is_published: params.isPublished ?? true,
    updated_at: new Date().toISOString()
  };

  const query = params.id
    ? supabase
        .from('support_articles')
        .update({
          title: payload.title,
          module_key: payload.module_key,
          summary: payload.summary,
          content: payload.content,
          tags: payload.tags,
          is_published: payload.is_published,
          updated_at: payload.updated_at
        })
        .eq('id', params.id)
        .select('*')
        .single()
    : supabase.from('support_articles').insert(payload).select('*').single();

  const { data, error } = await query;
  if (error || !data) {
    return { data: null, error: `Falha ao salvar artigo: ${error?.message || 'erro desconhecido'}` };
  }
  return { data: data as SupportArticle, error: null };
}

export async function fetchSupportMacros(): Promise<SupportApiResult<SupportMacro[]>> {
  const { data, error } = await supabase
    .from('support_macros')
    .select('*')
    .eq('is_active', true)
    .order('title', { ascending: true });
  if (error) return { data: null, error: error.message };
  return { data: (data || []) as SupportMacro[], error: null };
}

export async function saveSupportMacro(params: {
  shortcut: string;
  title: string;
  category: string;
  content: string;
}): Promise<SupportApiResult<SupportMacro>> {
  const normalizedShortcut = params.shortcut.trim().startsWith('/')
    ? params.shortcut.trim().toLowerCase()
    : `/${params.shortcut.trim().toLowerCase()}`;

  const { data, error } = await supabase
    .from('support_macros')
    .insert({
      shortcut: normalizedShortcut,
      title: params.title.trim(),
      category: params.category.trim() || 'geral',
      content: params.content.trim(),
      is_active: true
    })
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: `Falha ao salvar resposta pronta: ${error?.message || 'erro desconhecido'}` };
  }
  return { data: data as SupportMacro, error: null };
}
