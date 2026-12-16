/**
 * Serviço de consulta ao Catálogo Oficial RTC (Receita Federal) sincronizado no Supabase
 * e persistência de trilhas de auditoria fiscal por instituição (multi-tenant).
 */

import { supabase } from '../lib/supabase';
import { reportError } from '../lib/logger';
import type {
  RtcAliquotaReferencia,
  RtcClassificacaoTributaria,
  RtcIntegrationMetadata,
} from '../types/rtc';

export interface RtcAuditLogInput {
  institutionId: string;
  docType: 'NFE_55' | 'NFSE_NACIONAL' | 'OUTRO';
  docNumber?: string;
  chaveAcesso?: string;
  emitenteCnpj?: string;
  status: 'conforme' | 'atencao' | 'reprovada';
  valorTotal: number;
  valorIbsCalculado?: number;
  valorCbsCalculado?: number;
  valorIsCalculado?: number;
  problemasCount: number;
  problemasJson?: unknown;
  rtcMetadata?: RtcIntegrationMetadata;
}

/**
 * Busca classificações tributárias oficiais (`cClassTrib` / `CST`) por código ou descrição.
 */
export async function searchClassificacoesTributarias(
  query: string,
  limit = 25
): Promise<RtcClassificacaoTributaria[]> {
  const sanitized = query.trim();
  const safeLimit = Math.min(Math.max(limit, 1), 100);

  let req = supabase
    .from('rtc_classificacoes_tributarias')
    .select(
      'codigo_cclasstrib, codigo_cst, descricao, tipo_aliquota, percentual_reducao_ibs, percentual_reducao_cbs, ind_redutor_bc, ind_tributacao_regular, ind_credito_presumido, fundamentacao_legal, vigencia_inicio, vigencia_fim, versao_rfb'
    )
    .order('codigo_cclasstrib', { ascending: true })
    .limit(safeLimit);

  if (sanitized) {
    const escaped = sanitized.replace(/[%_,()]/g, '');
    req = req.or(
      `codigo_cclasstrib.ilike.%${escaped}%,codigo_cst.ilike.%${escaped}%,descricao.ilike.%${escaped}%`
    );
  }

  const { data, error } = await req;
  if (error) {
    reportError('rtcCatalogService.searchClassificacoesTributarias', error);
    return [];
  }
  return (data || []) as RtcClassificacaoTributaria[];
}

/**
 * Busca uma classificação tributária exata pelo código `cClassTrib`.
 */
export async function getClassificacaoByCodigo(
  codigoCClassTrib: string
): Promise<RtcClassificacaoTributaria | null> {
  const code = codigoCClassTrib.trim();
  if (!code) return null;

  const { data, error } = await supabase
    .from('rtc_classificacoes_tributarias')
    .select(
      'codigo_cclasstrib, codigo_cst, descricao, tipo_aliquota, percentual_reducao_ibs, percentual_reducao_cbs, ind_redutor_bc, ind_tributacao_regular, ind_credito_presumido, fundamentacao_legal, vigencia_inicio, vigencia_fim, versao_rfb'
    )
    .eq('codigo_cclasstrib', code)
    .maybeSingle();

  if (error) {
    reportError('rtcCatalogService.getClassificacaoByCodigo', error);
    return null;
  }
  return (data as RtcClassificacaoTributaria | null) ?? null;
}

/**
 * Retorna as alíquotas de referência oficiais da RFB para União (CBS), UF (IBS_UF) e Município (IBS_MUN).
 */
export async function getAliquotasReferencia(params: {
  uf?: string;
  codigoIbge?: string;
  anoVigencia?: number;
}): Promise<RtcAliquotaReferencia[]> {
  const ano = params.anoVigencia ?? new Date().getFullYear();

  const filters: string[] = ['esfera.eq.uniao'];
  if (params.uf) {
    filters.push(`and(esfera.eq.uf,uf.eq.${params.uf.toUpperCase().slice(0, 2)})`);
  }
  if (params.codigoIbge) {
    const ibge = params.codigoIbge.replace(/\D/g, '').slice(0, 7);
    if (ibge.length === 7) {
      filters.push(`and(esfera.eq.municipio,codigo_ibge.eq.${ibge})`);
    }
  }

  const { data, error } = await supabase
    .from('rtc_aliquotas_referencia')
    .select(
      'esfera, codigo_ibge, uf, nome_ente, tributo, aliquota_referencia, ano_vigencia, versao_rfb'
    )
    .eq('ano_vigencia', ano)
    .or(filters.join(','))
    .limit(20);

  if (error) {
    reportError('rtcCatalogService.getAliquotasReferencia', error);
    return [];
  }
  return (data || []) as RtcAliquotaReferencia[];
}

/**
 * Persiste um laudo de auditoria RTC no banco com rastreabilidade de versão/hash da Calculadora RFB.
 */
export async function saveRtcAuditLog(input: RtcAuditLogInput): Promise<boolean> {
  const { error } = await supabase.from('rtc_audit_logs').insert({
    institution_id: input.institutionId,
    doc_type: input.docType,
    doc_number: input.docNumber || null,
    chave_acesso: input.chaveAcesso || null,
    emitente_cnpj: input.emitenteCnpj || null,
    status: input.status,
    valor_total: input.valorTotal,
    valor_ibs_calculado: input.valorIbsCalculado ?? null,
    valor_cbs_calculado: input.valorCbsCalculado ?? null,
    valor_is_calculado: input.valorIsCalculado ?? null,
    problemas_count: input.problemasCount,
    problemas_json: input.problemasJson ?? [],
    engine_source: input.rtcMetadata?.engineSource ?? 'local_fallback',
    engine_version: input.rtcMetadata?.engineVersion ?? null,
    engine_hash: input.rtcMetadata?.engineHash ?? null,
    xsd_validated: input.rtcMetadata?.xsdValidated ?? false,
    xsd_valid: input.rtcMetadata?.xsdValid ?? null,
  });

  if (error) {
    reportError('rtcCatalogService.saveRtcAuditLog', error);
    return false;
  }
  return true;
}
