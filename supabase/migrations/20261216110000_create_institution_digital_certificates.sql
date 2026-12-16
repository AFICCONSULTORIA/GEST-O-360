-- ============================================================================
-- COFRE MULTI-TENANT DE CERTIFICADOS DIGITAIS A1 (e-CNPJ) POR PREFEITURA
-- Utilizado exclusivamente no servidor (mTLS) para consulta real no ADN NFS-e.
--
-- SEGURANÇA MÁXIMA:
-- - pfx_ciphertext e password_ciphertext são criptografados com AES-256-GCM.
-- - Acesso revogado para `anon` e `authenticated` no PostgREST: leitura/escrita
--   ocorrem SOMENTE via service_role nas rotas serverless autenticadas
--   (`api/institution-certificate.ts` e `api/consulta-nfse-chave.ts`).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.institution_digital_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL UNIQUE,
  cnpj TEXT,
  subject_name TEXT,
  issuer_name TEXT,
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  adn_env TEXT NOT NULL DEFAULT 'producao' CHECK (adn_env IN ('producao', 'homologacao')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  pfx_ciphertext TEXT NOT NULL,
  pfx_iv TEXT NOT NULL,
  pfx_auth_tag TEXT NOT NULL,
  password_ciphertext TEXT NOT NULL,
  password_iv TEXT NOT NULL,
  password_auth_tag TEXT NOT NULL,
  uploaded_by UUID,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_inst_digital_certs_active
  ON public.institution_digital_certificates (institution_id)
  WHERE is_active = true;

-- Bloqueio total no cliente (navegador): nenhum usuário pode ler o blob criptografado diretamente
REVOKE ALL ON TABLE public.institution_digital_certificates FROM anon, authenticated;
ALTER TABLE public.institution_digital_certificates ENABLE ROW LEVEL SECURITY;
