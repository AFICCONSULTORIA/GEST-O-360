import { supabase } from '../../../lib/supabase';
import { ExtendedTemplate } from './templateUtils';

/**
 * Persistência da biblioteca de modelos em `public.institution_templates`.
 *
 * Antes os modelos ficavam em `institutions.cert_links.__official_templates`, o que
 * deixava a linha da prefeitura com vários MB e tornava lento todo o sistema
 * (essa linha é carregada em toda abertura). Agora só o módulo Modelos os carrega.
 */

interface TemplateRow {
  id: string;
  data: ExtendedTemplate;
  sort_order: number;
}

/** Ordem persistida de cada modelo (id → sort_order) da prefeitura atual. */
export type TemplateSortMap = Map<string, number>;

/**
 * Carrega os modelos da prefeitura. Retorna `null` em caso de erro (mantém o estado atual).
 */
export async function loadInstitutionTemplates(
  institutionId: string
): Promise<{ templates: ExtendedTemplate[]; sortMap: TemplateSortMap } | null> {
  const { data, error } = await supabase
    .from('institution_templates')
    .select('id, data, sort_order')
    .eq('institution_id', institutionId)
    .order('sort_order', { ascending: true });

  if (error) {
    console.warn('[Templates] Falha ao carregar modelos da prefeitura:', error);
    return null;
  }

  const rows = (data || []) as TemplateRow[];
  const sortMap: TemplateSortMap = new Map(rows.map((r) => [r.id, Number(r.sort_order)]));
  return { templates: rows.map((r) => r.data), sortMap };
}

/**
 * Grava somente o que mudou entre `prev` e `next`:
 * - modelos novos ou alterados (comparação por referência) → upsert;
 * - modelos removidos → delete.
 * Se a prefeitura ainda não tem nada salvo (lista vem dos modelos padrão),
 * grava a lista inteira para não perder os demais modelos padrão.
 * Atualiza `sortMap` no lugar.
 */
export async function persistTemplateChanges(
  institutionId: string,
  prev: ExtendedTemplate[],
  next: ExtendedTemplate[],
  sortMap: TemplateSortMap
): Promise<void> {
  const seedAll = sortMap.size === 0;
  const prevById = new Map(prev.map((t) => [t.id, t]));
  const nextIds = new Set(next.map((t) => t.id));
  const minOrder = sortMap.size > 0 ? Math.min(...sortMap.values()) : 0;
  const now = new Date().toISOString();

  const upserts: Array<{
    institution_id: string;
    id: string;
    data: ExtendedTemplate;
    sort_order: number;
    updated_at: string;
  }> = [];
  let prependOffset = 0;

  next.forEach((t, index) => {
    const changed = seedAll || prevById.get(t.id) !== t || !sortMap.has(t.id);
    if (!changed) return;

    let order = sortMap.get(t.id);
    if (order === undefined) {
      // Novos modelos entram no topo da lista (mesmo comportamento da tela)
      order = seedAll ? index : minOrder - 1 - prependOffset;
      if (!seedAll) prependOffset += 1;
    }
    sortMap.set(t.id, order);
    upserts.push({ institution_id: institutionId, id: t.id, data: t, sort_order: order, updated_at: now });
  });

  const removedIds = [...sortMap.keys()].filter((id) => !nextIds.has(id));

  if (upserts.length > 0) {
    const { error } = await supabase
      .from('institution_templates')
      .upsert(upserts, { onConflict: 'institution_id,id' });
    if (error) throw error;
  }

  if (removedIds.length > 0) {
    const { error } = await supabase
      .from('institution_templates')
      .delete()
      .eq('institution_id', institutionId)
      .in('id', removedIds);
    if (error) throw error;
    removedIds.forEach((id) => sortMap.delete(id));
  }
}
