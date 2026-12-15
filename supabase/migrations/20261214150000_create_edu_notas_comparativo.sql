-- ============================================================================
-- NOTAS OFICIAIS DA EDUCAÇÃO MUNICIPAL & COMPARATIVOS (IDEB, SAEB, ICA, VAAR)
-- Permite registrar resultados reais por ano e comparar Município x Anos x
-- Metas x Referências Estadual (MT) e Nacional, com isolamento multi-tenant.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.edu_premiacoes_notas_municipio (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  ano INTEGER NOT NULL,
  esfera_referencia TEXT NOT NULL DEFAULT 'municipio' CHECK (esfera_referencia IN ('municipio', 'meta', 'estado_mt', 'brasil')),
  label_referencia TEXT,
  ideb_anos_iniciais NUMERIC,
  ideb_anos_finais NUMERIC,
  ica_alfabetizacao_pct NUMERIC,
  selo_educacao_mt_pts NUMERIC,
  saeb_lp_2ano NUMERIC,
  saeb_mat_2ano NUMERIC,
  saeb_lp_5ano NUMERIC,
  saeb_mat_5ano NUMERIC,
  saeb_lp_9ano NUMERIC,
  saeb_mat_9ano NUMERIC,
  participacao_saeb_pct NUMERIC,
  aprovacao_pct NUMERIC,
  reprovacao_pct NUMERIC,
  abandono_pct NUMERIC,
  vaar_habilitado BOOLEAN,
  vaar_valor_repassado NUMERIC,
  fonte_dados TEXT,
  observacoes TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_premiacoes_notas_mun_unique UNIQUE (institution_id, ano, esfera_referencia)
);

CREATE INDEX IF NOT EXISTS idx_edu_prem_notas_mun_inst
  ON public.edu_premiacoes_notas_municipio(institution_id, ano DESC);

REVOKE ALL ON TABLE public.edu_premiacoes_notas_municipio FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.edu_premiacoes_notas_municipio TO authenticated;
ALTER TABLE public.edu_premiacoes_notas_municipio ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS edu_premiacoes_notas_municipio_tenant_strict ON public.edu_premiacoes_notas_municipio;
CREATE POLICY edu_premiacoes_notas_municipio_tenant_strict
  ON public.edu_premiacoes_notas_municipio
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()))
  WITH CHECK ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()));
