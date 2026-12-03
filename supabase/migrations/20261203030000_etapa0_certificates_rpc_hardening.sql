-- ==============================================================================
-- ETAPA 0.3 — HARDENING DE CERTIFICADOS EMITIDOS (`education_issued_certificates`)
-- Versão: 20261203030000
-- Objetivo:
--   1. Remover a política de leitura anônima direta
--      `education_issued_certificates_anon_valid_select`, que permitia listar
--      todos os certificados com CPF completo e e-mail do participante.
--   2. Criar a RPC `public.verify_issued_certificate(p_validation_hash TEXT)`
--      (SECURITY DEFINER, search_path fixo, rate limit) que devolve apenas
--      nome, tipo, data, status, dados do curso (via template) e documento
--      MASCARADO — sem nunca expor `recipient_email` nem CPF completo.
--   3. Acesso à RPC restrito a `authenticated` e `service_role` (validação
--      pública via endpoint `/api/verify-certificate`, sem abrir GRANT a anon).
-- ==============================================================================

DROP POLICY IF EXISTS "education_issued_certificates_anon_valid_select"
  ON public.education_issued_certificates;

CREATE OR REPLACE FUNCTION public.verify_issued_certificate(
  p_validation_hash TEXT
)
RETURNS TABLE (
  id UUID,
  institution_id TEXT,
  template_id UUID,
  validation_hash TEXT,
  recipient_name TEXT,
  recipient_document_masked TEXT,
  recipient_role TEXT,
  status TEXT,
  created_at TIMESTAMPTZ,
  course_title TEXT,
  event_type TEXT,
  workload_hours INTEGER,
  event_date_start TEXT,
  event_date_end TEXT,
  issuer_name TEXT,
  issuer_role TEXT,
  secretariat_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean TEXT;
BEGIN
  v_clean := UPPER(trim(COALESCE(p_validation_hash, '')));
  IF length(v_clean) < 4 OR length(v_clean) > 80 THEN
    RETURN;
  END IF;

  -- Rate limit distribuído (máximo 20 consultas por código/minuto)
  IF NOT public.check_public_rpc_rate_limit('verify_certificate', v_clean, 20, 60) THEN
    RAISE EXCEPTION 'Limite de consultas excedido. Aguarde um instante e tente novamente.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.institution_id,
    c.template_id,
    c.validation_hash,
    c.recipient_name,
    CASE
      WHEN length(regexp_replace(COALESCE(c.recipient_document, ''), '\D', '', 'g')) = 11 THEN
        '***.' || substr(regexp_replace(c.recipient_document, '\D', '', 'g'), 4, 3) || '.'
        || substr(regexp_replace(c.recipient_document, '\D', '', 'g'), 7, 3) || '-**'
      WHEN length(trim(COALESCE(c.recipient_document, ''))) > 4 THEN
        '****' || right(trim(c.recipient_document), 4)
      ELSE '***'
    END AS recipient_document_masked,
    COALESCE(c.recipient_role, 'participante')::TEXT,
    COALESCE(c.status, 'valido')::TEXT,
    c.created_at,
    t.title AS course_title,
    t.event_type,
    t.workload_hours,
    t.event_date_start::TEXT,
    t.event_date_end::TEXT,
    t.issuer_name,
    t.issuer_role,
    t.secretariat_name
  FROM public.education_issued_certificates c
  LEFT JOIN public.education_certificate_templates t
    ON t.id = c.template_id
  WHERE UPPER(c.validation_hash) = v_clean
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_issued_certificate(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_issued_certificate(TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
