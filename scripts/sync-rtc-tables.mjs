#!/usr/bin/env node
/**
 * Sincronizador de Dados Abertos da Calculadora RTC (Receita Federal / SERPRO)
 * Lê os endpoints `/api/calculadora/dados-abertos/*` do container oficial da RFB
 * e atualiza as tabelas `rtc_classificacoes_tributarias` e `rtc_aliquotas_referencia` no Supabase.
 *
 * Uso:
 *   node scripts/sync-rtc-tables.mjs
 *   node scripts/sync-rtc-tables.mjs --dry-run
 *
 * Variáveis exigidas (.env.local / ambiente):
 *   RTC_CALCULATOR_URL=http://localhost:8080
 *   SUPABASE_URL=https://...
 *   SUPABASE_SERVICE_ROLE_KEY=...
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const DRY_RUN = process.argv.includes('--dry-run');
const RTC_BASE_URL = (process.env.RTC_CALCULATOR_URL || 'http://localhost:8080').replace(/\/+$/, '');
const RTC_API_KEY = process.env.RTC_API_KEY?.trim() || '';
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ANO_VIGENCIA = Number(process.env.RTC_SYNC_YEAR || new Date().getFullYear());

async function fetchRtcJson(path) {
  const url = `${RTC_BASE_URL}/api/calculadora/dados-abertos/${path.replace(/^\/+/, '')}`;
  const headers = { Accept: 'application/json' };
  if (RTC_API_KEY) headers.Authorization = `Bearer ${RTC_API_KEY}`;

  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ao consultar ${url}`);
  }
  return {
    data: await res.json(),
    version: res.headers.get('x-rtc-version') || process.env.RTC_ENGINE_VERSION || 'rfb-api',
  };
}

function normalizeClassificacoes(raw, version) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.itens) ? raw.itens : [];
  const rows = [];

  for (const item of list) {
    // Suporta retorno plano ou aninhado por CST -> classificacoesTributarias[]
    if (Array.isArray(item.classificacoesTributarias)) {
      const cstCode = String(item.codigo || item.cst || '').trim();
      for (const ct of item.classificacoesTributarias) {
        const code = String(ct.codigo || ct.cClassTrib || '').trim();
        if (!code) continue;
        rows.push({
          codigo_cclasstrib: code,
          codigo_cst: cstCode || String(ct.cst || '000'),
          descricao: String(ct.descricao || ct.nome || 'Sem descrição'),
          tipo_aliquota: ct.tipoAliquota ? String(ct.tipoAliquota) : null,
          percentual_reducao_ibs: Number(ct.percentualReducaoIbs ?? ct.pRedAliqIBS ?? 0) || 0,
          percentual_reducao_cbs: Number(ct.percentualReducaoCbs ?? ct.pRedAliqCBS ?? 0) || 0,
          ind_redutor_bc: Boolean(ct.indRedutorBc ?? ct.redutorBaseCalculo),
          ind_tributacao_regular: Boolean(ct.indTributacaoRegular ?? ct.tributacaoRegular),
          ind_credito_presumido: Boolean(ct.indCreditoPresumido ?? ct.creditoPresumido),
          fundamentacao_legal: ct.fundamentacaoLegal ? String(ct.fundamentacaoLegal) : null,
          vigencia_inicio: ct.dataInicioVigencia || null,
          vigencia_fim: ct.dataFimVigencia || null,
          versao_rfb: version,
          synced_at: new Date().toISOString(),
        });
      }
      continue;
    }

    const code = String(item.codigo || item.cClassTrib || '').trim();
    if (!code) continue;
    rows.push({
      codigo_cclasstrib: code,
      codigo_cst: String(item.cst || item.codigoCst || '000').trim(),
      descricao: String(item.descricao || item.nome || 'Sem descrição'),
      tipo_aliquota: item.tipoAliquota ? String(item.tipoAliquota) : null,
      percentual_reducao_ibs: Number(item.percentualReducaoIbs ?? item.pRedAliqIBS ?? 0) || 0,
      percentual_reducao_cbs: Number(item.percentualReducaoCbs ?? item.pRedAliqCBS ?? 0) || 0,
      ind_redutor_bc: Boolean(item.indRedutorBc ?? item.redutorBaseCalculo),
      ind_tributacao_regular: Boolean(item.indTributacaoRegular ?? item.tributacaoRegular),
      ind_credito_presumido: Boolean(item.indCreditoPresumido ?? item.creditoPresumido),
      fundamentacao_legal: item.fundamentacaoLegal ? String(item.fundamentacaoLegal) : null,
      vigencia_inicio: item.dataInicioVigencia || null,
      vigencia_fim: item.dataFimVigencia || null,
      versao_rfb: version,
      synced_at: new Date().toISOString(),
    });
  }

  return rows;
}

async function main() {
  console.log(`[sync-rtc] Conectando em ${RTC_BASE_URL} (dryRun=${DRY_RUN})...`);

  let classificacoes = [];
  let version = 'rfb-api';

  try {
    const res = await fetchRtcJson('situacoes-tributarias/cbs-ibs');
    version = res.version;
    classificacoes = normalizeClassificacoes(res.data, version);
    console.log(`[sync-rtc] Carregadas ${classificacoes.length} classificações cClassTrib/CST (versão ${version}).`);
  } catch (err) {
    console.error('[sync-rtc] Falha ao buscar situacoes-tributarias/cbs-ibs:', err.message);
    process.exit(1);
  }

  let aliquotaUniaoRow = null;
  try {
    const resUniao = await fetchRtcJson(`aliquota-uniao?data=${ANO_VIGENCIA}-01-01`);
    const valor = Number(resUniao.data?.aliquotaReferencia ?? resUniao.data?.aliquota ?? resUniao.data);
    if (Number.isFinite(valor) && valor >= 0) {
      aliquotaUniaoRow = {
        esfera: 'uniao',
        codigo_ibge: null,
        uf: null,
        nome_ente: 'União Federal (RFB Oficial)',
        tributo: 'CBS',
        aliquota_referencia: valor,
        ano_vigencia: ANO_VIGENCIA,
        versao_rfb: resUniao.version,
        synced_at: new Date().toISOString(),
      };
      console.log(`[sync-rtc] Alíquota CBS União (${ANO_VIGENCIA}): ${valor}%`);
    }
  } catch (err) {
    console.warn('[sync-rtc] Aviso: não foi possível buscar aliquota-uniao:', err.message);
  }

  if (DRY_RUN) {
    console.log('[sync-rtc] DRY-RUN concluído. Amostra de 3 classificações:', classificacoes.slice(0, 3));
    return;
  }

  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
    console.error('[sync-rtc] Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para persistir no Supabase.');
    process.exit(1);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false },
  });

  if (classificacoes.length > 0) {
    const BATCH = 200;
    for (let i = 0; i < classificacoes.length; i += BATCH) {
      const slice = classificacoes.slice(i, i + BATCH);
      const { error } = await supabase
        .from('rtc_classificacoes_tributarias')
        .upsert(slice, { onConflict: 'codigo_cclasstrib' });
      if (error) {
        console.error(`[sync-rtc] Erro no upsert de classificações (lote ${i}):`, error.message);
        process.exit(1);
      }
    }
    console.log(`[sync-rtc] ${classificacoes.length} classificações sincronizadas com sucesso no Supabase.`);
  }

  if (aliquotaUniaoRow) {
    const { error } = await supabase
      .from('rtc_aliquotas_referencia')
      .upsert([aliquotaUniaoRow]);
    if (error) {
      console.warn('[sync-rtc] Aviso ao atualizar alíquota União:', error.message);
    } else {
      console.log('[sync-rtc] Alíquota de referência da União sincronizada.');
    }
  }
}

main().catch((err) => {
  console.error('[sync-rtc] Erro inesperado:', err);
  process.exit(1);
});
