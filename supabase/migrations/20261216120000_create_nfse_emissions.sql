-- ============================================================================
-- HISTÓRICO MULTI-TENANT DE EMISSÕES DE NFS-e PADRÃO NACIONAL (SEFIN NACIONAL)
-- Registra emissões (Homologação e Produção), XML da DPS assinada, XML da NFS-e
-- autorizada, chave de 50 dígitos e eventuais rejeições para auditoria fiscal.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.nfse_emissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  ambiente TEXT NOT NULL DEFAULT 'homologacao' CHECK (ambiente IN ('homologacao', 'producao')),
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'autorizada', 'rejeitada', 'cancelada')),
  dps_id TEXT,
  dps_serie TEXT NOT NULL DEFAULT '1',
  dps_numero BIGINT NOT NULL DEFAULT 1,
  chave_acesso TEXT,
  numero_nfse TEXT,
  prestador_cnpj TEXT NOT NULL,
  prestador_nome TEXT,
  tomador_cpf_cnpj TEXT NOT NULL,
  tomador_nome TEXT NOT NULL,
  codigo_ibge_municipio TEXT NOT NULL,
  codigo_trib_nac TEXT NOT NULL,
  codigo_nbs TEXT,
  descricao_servico TEXT NOT NULL,
  cst TEXT,
  c_class_trib TEXT,
  valor_servico NUMERIC(14, 2) NOT NULL,
  aliquota_iss NUMERIC(6, 2) NOT NULL DEFAULT 0,
  iss_retido BOOLEAN NOT NULL DEFAULT false,
  valor_irrf NUMERIC(14, 2) NOT NULL DEFAULT 0,
  valor_liquido NUMERIC(14, 2) NOT NULL DEFAULT 0,
  xml_dps_assinado TEXT,
  xml_nfse_autorizada TEXT,
  erro_sefin TEXT,
  created_by UUID DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_nfse_emissions_inst_created
  ON public.nfse_emissions (institution_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_nfse_emissions_inst_chave
  ON public.nfse_emissions (institution_id, chave_acesso)
  WHERE chave_acesso IS NOT NULL;

REVOKE ALL ON TABLE public.nfse_emissions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.nfse_emissions TO authenticated;
ALTER TABLE public.nfse_emissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nfse_emissions_tenant_strict ON public.nfse_emissions;
CREATE POLICY nfse_emissions_tenant_strict
  ON public.nfse_emissions
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()))
  WITH CHECK ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()));
