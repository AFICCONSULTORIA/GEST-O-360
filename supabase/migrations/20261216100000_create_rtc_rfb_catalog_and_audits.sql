-- ============================================================================
-- INTEGRAÇÃO OFICIAL CALCULADORA RTC (RECEITA FEDERAL / SERPRO)
-- Portaria Cotec nº 342/2026 — Reforma Tributária do Consumo (LC nº 214/2025)
--
-- Tabelas:
-- 1. rtc_classificacoes_tributarias : Dados Abertos RFB (cClassTrib / CST)
-- 2. rtc_aliquotas_referencia       : Alíquotas de referência (União / UF / Mun)
-- 3. rtc_audit_logs                 : Trilha multi-tenant de auditorias fiscais
-- ============================================================================

-- 1. Catálogo Oficial de Classificações Tributárias (cClassTrib / CST)
CREATE TABLE IF NOT EXISTS public.rtc_classificacoes_tributarias (
  codigo_cclasstrib TEXT PRIMARY KEY,
  codigo_cst TEXT NOT NULL,
  descricao TEXT NOT NULL,
  tipo_aliquota TEXT,
  percentual_reducao_ibs NUMERIC(6, 2) NOT NULL DEFAULT 0,
  percentual_reducao_cbs NUMERIC(6, 2) NOT NULL DEFAULT 0,
  ind_redutor_bc BOOLEAN NOT NULL DEFAULT false,
  ind_tributacao_regular BOOLEAN NOT NULL DEFAULT false,
  ind_credito_presumido BOOLEAN NOT NULL DEFAULT false,
  fundamentacao_legal TEXT,
  vigencia_inicio DATE,
  vigencia_fim DATE,
  versao_rfb TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rtc_cclasstrib_cst
  ON public.rtc_classificacoes_tributarias (codigo_cst);

GRANT SELECT ON TABLE public.rtc_classificacoes_tributarias TO anon, authenticated;
ALTER TABLE public.rtc_classificacoes_tributarias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rtc_cclasstrib_public_read ON public.rtc_classificacoes_tributarias;
CREATE POLICY rtc_cclasstrib_public_read
  ON public.rtc_classificacoes_tributarias
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS rtc_cclasstrib_superadmin_write ON public.rtc_classificacoes_tributarias;
CREATE POLICY rtc_cclasstrib_superadmin_write
  ON public.rtc_classificacoes_tributarias
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

-- 2. Catálogo Oficial de Alíquotas de Referência (União, UF e Município)
CREATE TABLE IF NOT EXISTS public.rtc_aliquotas_referencia (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  esfera TEXT NOT NULL CHECK (esfera IN ('uniao', 'uf', 'municipio')),
  codigo_ibge TEXT,
  uf TEXT,
  nome_ente TEXT NOT NULL,
  tributo TEXT NOT NULL CHECK (tributo IN ('CBS', 'IBS_UF', 'IBS_MUN')),
  aliquota_referencia NUMERIC(7, 4) NOT NULL,
  ano_vigencia INTEGER NOT NULL,
  versao_rfb TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rtc_aliquotas_ente_ano
  ON public.rtc_aliquotas_referencia (
    esfera,
    COALESCE(codigo_ibge, ''),
    COALESCE(uf, ''),
    tributo,
    ano_vigencia
  );

CREATE INDEX IF NOT EXISTS idx_rtc_aliquotas_lookup
  ON public.rtc_aliquotas_referencia (ano_vigencia, esfera, uf, codigo_ibge);

GRANT SELECT ON TABLE public.rtc_aliquotas_referencia TO anon, authenticated;
ALTER TABLE public.rtc_aliquotas_referencia ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rtc_aliquotas_public_read ON public.rtc_aliquotas_referencia;
CREATE POLICY rtc_aliquotas_public_read
  ON public.rtc_aliquotas_referencia
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS rtc_aliquotas_superadmin_write ON public.rtc_aliquotas_referencia;
CREATE POLICY rtc_aliquotas_superadmin_write
  ON public.rtc_aliquotas_referencia
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

-- 3. Trilha de Auditoria Fiscal RTC (Multi-Tenant Rigoroso por Instituição)
CREATE TABLE IF NOT EXISTS public.rtc_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  doc_type TEXT NOT NULL CHECK (doc_type IN ('NFE_55', 'NFSE_NACIONAL', 'OUTRO')),
  doc_number TEXT,
  chave_acesso TEXT,
  emitente_cnpj TEXT,
  status TEXT NOT NULL CHECK (status IN ('conforme', 'atencao', 'reprovada')),
  valor_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  valor_ibs_calculado NUMERIC(14, 2),
  valor_cbs_calculado NUMERIC(14, 2),
  valor_is_calculado NUMERIC(14, 2),
  problemas_count INTEGER NOT NULL DEFAULT 0,
  problemas_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  engine_source TEXT NOT NULL DEFAULT 'local_fallback' CHECK (engine_source IN ('rfb_rtc_api', 'local_fallback')),
  engine_version TEXT,
  engine_hash TEXT,
  xsd_validated BOOLEAN NOT NULL DEFAULT false,
  xsd_valid BOOLEAN,
  created_by UUID DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_rtc_audit_logs_inst_created
  ON public.rtc_audit_logs (institution_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rtc_audit_logs_inst_chave
  ON public.rtc_audit_logs (institution_id, chave_acesso)
  WHERE chave_acesso IS NOT NULL;

REVOKE ALL ON TABLE public.rtc_audit_logs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rtc_audit_logs TO authenticated;
ALTER TABLE public.rtc_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rtc_audit_logs_tenant_strict ON public.rtc_audit_logs;
CREATE POLICY rtc_audit_logs_tenant_strict
  ON public.rtc_audit_logs
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()))
  WITH CHECK ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()));

-- ============================================================================
-- Carga inicial de referência (LC 214/2025 — Ano-Teste 2026)
-- Atualizada automaticamente via `scripts/sync-rtc-tables.mjs`
-- ============================================================================
INSERT INTO public.rtc_classificacoes_tributarias (
  codigo_cclasstrib, codigo_cst, descricao, tipo_aliquota,
  percentual_reducao_ibs, percentual_reducao_cbs,
  ind_redutor_bc, ind_tributacao_regular, ind_credito_presumido,
  fundamentacao_legal, vigencia_inicio, versao_rfb
) VALUES
  ('000001', '000', 'Situações tributadas integralmente pelo IBS e CBS', 'padrao', 0, 0, false, true, false, 'LC nº 214/2025, Art. 4º', '2026-01-01', 'seed-2026.1'),
  ('200003', '200', 'Vendas de produtos destinados à alimentação humana (Cesta Básica Nacional)', 'zero', 100, 100, false, false, false, 'LC nº 214/2025, Art. 125 e Anexo I', '2026-01-01', 'seed-2026.1'),
  ('200028', '200', 'Fornecimento dos serviços de educação relacionados no Anexo II', 'reduzida', 60, 60, false, false, false, 'LC nº 214/2025, Art. 129 e Anexo II', '2026-01-01', 'seed-2026.1'),
  ('200029', '200', 'Fornecimento dos serviços de saúde relacionados no Anexo III', 'reduzida', 60, 60, false, false, false, 'LC nº 214/2025, Art. 130 e Anexo III', '2026-01-01', 'seed-2026.1'),
  ('200030', '200', 'Venda dos dispositivos médicos e medicamentos relacionados nos Anexos IV e XIV', 'reduzida', 60, 60, false, false, false, 'LC nº 214/2025, Art. 131 e 133', '2026-01-01', 'seed-2026.1'),
  ('410001', '410', 'Fornecimento de bens e serviços com imunidade ou não incidência (Administração Pública Direta)', 'imune', 100, 100, false, false, false, 'CF/88 Art. 150, VI, a / LC nº 214/2025, Art. 6º', '2026-01-01', 'seed-2026.1')
ON CONFLICT (codigo_cclasstrib) DO NOTHING;

INSERT INTO public.rtc_aliquotas_referencia (
  esfera, codigo_ibge, uf, nome_ente, tributo, aliquota_referencia, ano_vigencia, versao_rfb
) VALUES
  ('uniao', NULL, NULL, 'União Federal (Ano-Teste EC 132/2023)', 'CBS', 0.9000, 2026, 'seed-2026.1'),
  ('uf', NULL, 'MT', 'Estado de Mato Grosso (Ano-Teste EC 132/2023)', 'IBS_UF', 0.1000, 2026, 'seed-2026.1')
ON CONFLICT DO NOTHING;
