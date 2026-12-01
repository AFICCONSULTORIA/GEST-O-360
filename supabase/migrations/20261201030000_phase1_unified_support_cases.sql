-- ==============================================================================
-- FASE 1 — CHAMADOS UNIFICADOS (AMBIENTE DE SUPORTE GESTÃO 360)
-- Versão: 20261201030000
-- Objetivo:
--   1. Criar tabelas unificadas `public.support_cases` e `public.support_messages`
--      substituindo os fluxos paralelos antigos com protocolo automático,
--      contexto técnico sanitizado e prazos de SLA.
--   2. Garantir preenchimento automático e seguro de autor e tenant via triggers.
--   3. Aplicar RLS estrito (InitPlan) isolando chamados por dono / admin da
--      prefeitura / Super Admin.
--   4. Habilitar Realtime para troca de mensagens instantânea.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.support_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocol TEXT NOT NULL UNIQUE,
  institution_id TEXT NOT NULL,
  institution_name TEXT,
  requester_user_id UUID NOT NULL,
  requester_admin_id TEXT,
  requester_name TEXT NOT NULL,
  requester_email TEXT,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'duvida'
    CHECK (category IN ('duvida', 'bug', 'solicitacao', 'acesso', 'outro')),
  priority TEXT NOT NULL DEFAULT 'media'
    CHECK (priority IN ('baixa', 'media', 'alta', 'critica')),
  status TEXT NOT NULL DEFAULT 'aberto'
    CHECK (status IN ('aberto', 'em_atendimento', 'aguardando_usuario', 'resolvido', 'fechado')),
  module TEXT,
  route_url TEXT,
  app_version TEXT,
  browser_info TEXT,
  last_error TEXT,
  attachment_path TEXT,
  sla_first_response_due_at TIMESTAMPTZ,
  sla_resolution_due_at TIMESTAMPTZ,
  first_response_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  rating SMALLINT CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  rating_comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.support_cases(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL,
  sender_user_id UUID,
  sender_type TEXT NOT NULL DEFAULT 'user'
    CHECK (sender_type IN ('user', 'agent', 'system')),
  sender_name TEXT NOT NULL,
  content TEXT NOT NULL,
  attachment_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_cases_institution_created
  ON public.support_cases (institution_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_cases_requester_created
  ON public.support_cases (requester_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_cases_status_priority
  ON public.support_cases (status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_messages_case_created
  ON public.support_messages (case_id, created_at ASC);

-- ------------------------------------------------------------------------------
-- Triggers de integridade (protocolo, autor autenticado, tenant e SLA)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_support_cases_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_inst TEXT;
BEGIN
  v_uid := auth.uid();
  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  IF TG_OP = 'INSERT' THEN
    IF NEW.protocol IS NULL OR trim(NEW.protocol) = '' THEN
      NEW.protocol := 'SUP-' || to_char(timezone('utc'::text, now()), 'YYYY') || '-'
        || UPPER(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    END IF;

    IF v_uid IS NOT NULL THEN
      NEW.requester_user_id := v_uid;
      IF COALESCE(trim(NEW.requester_email), '') = '' AND v_email <> '' THEN
        NEW.requester_email := v_email;
      END IF;
      IF NOT public.is_super_admin() THEN
        v_inst := public.get_current_user_institution_id();
        IF v_inst IS NOT NULL AND trim(v_inst) <> '' THEN
          NEW.institution_id := v_inst;
        END IF;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_cases_defaults() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_cases_defaults() TO authenticated, service_role;

DROP TRIGGER IF EXISTS support_cases_defaults ON public.support_cases;
CREATE TRIGGER support_cases_defaults
  BEFORE INSERT OR UPDATE ON public.support_cases
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_cases_defaults();

CREATE OR REPLACE FUNCTION public.trg_support_messages_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_case_inst TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL THEN
    NEW.sender_user_id := v_uid;
    IF NOT public.is_super_admin() AND NEW.sender_type = 'agent' THEN
      NEW.sender_type := 'user';
    END IF;
  END IF;

  SELECT institution_id INTO v_case_inst
  FROM public.support_cases
  WHERE id = NEW.case_id;

  IF v_case_inst IS NOT NULL THEN
    NEW.institution_id := v_case_inst;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_messages_defaults() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_messages_defaults() TO authenticated, service_role;

DROP TRIGGER IF EXISTS support_messages_defaults ON public.support_messages;
CREATE TRIGGER support_messages_defaults
  BEFORE INSERT ON public.support_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_messages_defaults();

CREATE OR REPLACE FUNCTION public.trg_support_messages_touch_case()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.support_cases
  SET
    updated_at = timezone('utc'::text, now()),
    first_response_at = CASE
      WHEN NEW.sender_type = 'agent' AND first_response_at IS NULL
        THEN timezone('utc'::text, now())
      ELSE first_response_at
    END
  WHERE id = NEW.case_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_messages_touch_case() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_messages_touch_case() TO authenticated, service_role;

DROP TRIGGER IF EXISTS support_messages_touch_case ON public.support_messages;
CREATE TRIGGER support_messages_touch_case
  AFTER INSERT ON public.support_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_messages_touch_case();

-- ------------------------------------------------------------------------------
-- RLS estrito (InitPlan) — sem acesso anônimo
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.support_cases FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.support_messages FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_cases TO authenticated;
GRANT SELECT, INSERT ON TABLE public.support_messages TO authenticated;

ALTER TABLE public.support_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_cases_select ON public.support_cases;
CREATE POLICY support_cases_select ON public.support_cases
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND (
        requester_user_id = (SELECT auth.uid())
        OR (SELECT public.is_tenant_admin())
      )
    )
  );

DROP POLICY IF EXISTS support_cases_insert ON public.support_cases;
CREATE POLICY support_cases_insert ON public.support_cases
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND requester_user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS support_cases_update ON public.support_cases;
CREATE POLICY support_cases_update ON public.support_cases
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND (
        requester_user_id = (SELECT auth.uid())
        OR (SELECT public.is_tenant_admin())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND (
        requester_user_id = (SELECT auth.uid())
        OR (SELECT public.is_tenant_admin())
      )
    )
  );

DROP POLICY IF EXISTS support_messages_select ON public.support_messages;
CREATE POLICY support_messages_select ON public.support_messages
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR EXISTS (
      SELECT 1
      FROM public.support_cases c
      WHERE c.id = support_messages.case_id
        AND c.institution_id = (SELECT public.get_current_user_institution_id())
        AND (
          c.requester_user_id = (SELECT auth.uid())
          OR (SELECT public.is_tenant_admin())
        )
    )
  );

DROP POLICY IF EXISTS support_messages_insert ON public.support_messages;
CREATE POLICY support_messages_insert ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR EXISTS (
      SELECT 1
      FROM public.support_cases c
      WHERE c.id = support_messages.case_id
        AND c.institution_id = (SELECT public.get_current_user_institution_id())
        AND (
          c.requester_user_id = (SELECT auth.uid())
          OR (SELECT public.is_tenant_admin())
        )
    )
  );

-- ------------------------------------------------------------------------------
-- Realtime idempotente
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_cases;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;

  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_messages;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

NOTIFY pgrst, 'reload schema';
