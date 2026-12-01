-- ==============================================================================
-- FASE 2 — CENTRAL DE ATENDIMENTO (EQUIPE, FILA E NOTAS INTERNAS)
-- Versão: 20261201040000
-- Objetivo:
--   1. Criar `public.support_agents` fora de `admin_users` (perfis n1, n2,
--      supervisor) para que o atendente trabalhe SEM ser Super Admin.
--   2. Adicionar atribuição de atendente em `public.support_cases`.
--   3. Criar `public.support_internal_notes` em tabela separada com RLS estrito
--      que garante que o usuário comum NUNCA leia nem escreva notas internas.
--   4. Atualizar RLS de `support_cases` e `support_messages` (e trigger de
--      mensagens) para permitir atendimento por agentes ativos dentro das
--      prefeituras permitidas.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.support_agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'n1' CHECK (role IN ('n1', 'n2', 'supervisor')),
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo', 'bloqueado')),
  allowed_institution_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  require_mfa BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_agents_lower_email
  ON public.support_agents (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_support_agents_status_role
  ON public.support_agents (status, role);

ALTER TABLE public.support_cases
  ADD COLUMN IF NOT EXISTS assigned_agent_id UUID REFERENCES public.support_agents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_agent_name TEXT;

CREATE INDEX IF NOT EXISTS idx_support_cases_assigned_agent
  ON public.support_cases (assigned_agent_id, status);

CREATE TABLE IF NOT EXISTS public.support_internal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.support_cases(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL,
  author_agent_id UUID REFERENCES public.support_agents(id) ON DELETE SET NULL,
  author_user_id UUID,
  author_name TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_internal_notes_case_created
  ON public.support_internal_notes (case_id, created_at ASC);

-- ------------------------------------------------------------------------------
-- Funções auxiliares da equipe de suporte (SECURITY DEFINER + search_path)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_support_agent()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_exists BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.support_agents a
    WHERE a.status = 'ativo'
      AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
  ) INTO v_exists;

  RETURN COALESCE(v_exists, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_support_agent() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_support_agent() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_support_supervisor()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_exists BOOLEAN := false;
BEGIN
  IF public.is_super_admin() THEN
    RETURN true;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.support_agents a
    WHERE a.status = 'ativo'
      AND a.role = 'supervisor'
      AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
  ) INTO v_exists;

  RETURN COALESCE(v_exists, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_support_supervisor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_support_supervisor() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.support_agent_can_access_institution(p_institution_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_allowed BOOLEAN := false;
BEGIN
  IF public.is_super_admin() THEN
    RETURN true;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.support_agents a
    WHERE a.status = 'ativo'
      AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
      AND (
        COALESCE(cardinality(a.allowed_institution_ids), 0) = 0
        OR p_institution_id = ANY(a.allowed_institution_ids)
      )
  ) INTO v_allowed;

  RETURN COALESCE(v_allowed, false);
END;
$$;

REVOKE ALL ON FUNCTION public.support_agent_can_access_institution(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_agent_can_access_institution(TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- Atualiza trigger de mensagens para permitir sender_type = 'agent' a agentes ativos
-- ------------------------------------------------------------------------------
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
    IF NOT public.is_super_admin() AND NOT public.is_active_support_agent() AND NEW.sender_type = 'agent' THEN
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

-- Trigger para preencher autor e institution_id em notas internas
CREATE OR REPLACE FUNCTION public.trg_support_internal_notes_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_case_inst TEXT;
  v_agent_id UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL THEN
    NEW.author_user_id := v_uid;
    v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));
    SELECT id INTO v_agent_id
    FROM public.support_agents
    WHERE status = 'ativo'
      AND (user_id = v_uid OR (v_email <> '' AND LOWER(email) = v_email))
    LIMIT 1;
    IF v_agent_id IS NOT NULL THEN
      NEW.author_agent_id := v_agent_id;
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

REVOKE ALL ON FUNCTION public.trg_support_internal_notes_defaults() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_internal_notes_defaults() TO authenticated, service_role;

DROP TRIGGER IF EXISTS support_internal_notes_defaults ON public.support_internal_notes;
CREATE TRIGGER support_internal_notes_defaults
  BEFORE INSERT ON public.support_internal_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_internal_notes_defaults();

-- ------------------------------------------------------------------------------
-- RLS estrito (InitPlan) para support_agents, support_internal_notes, cases e messages
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.support_agents FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.support_internal_notes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.support_agents TO authenticated;
GRANT SELECT, INSERT ON TABLE public.support_internal_notes TO authenticated;

ALTER TABLE public.support_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_internal_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_agents_select ON public.support_agents;
CREATE POLICY support_agents_select ON public.support_agents
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (SELECT public.is_active_support_agent())
  );

DROP POLICY IF EXISTS support_agents_manage ON public.support_agents;
CREATE POLICY support_agents_manage ON public.support_agents
  FOR ALL TO authenticated
  USING ((SELECT public.is_support_supervisor()))
  WITH CHECK ((SELECT public.is_support_supervisor()));

-- Notas internas: SOMENTE Super Admin ou agente ativo com acesso à prefeitura do chamado
DROP POLICY IF EXISTS support_internal_notes_select ON public.support_internal_notes;
CREATE POLICY support_internal_notes_select ON public.support_internal_notes
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      (SELECT public.is_active_support_agent())
      AND EXISTS (
        SELECT 1
        FROM public.support_cases c
        WHERE c.id = support_internal_notes.case_id
          AND (SELECT public.support_agent_can_access_institution(c.institution_id))
      )
    )
  );

DROP POLICY IF EXISTS support_internal_notes_insert ON public.support_internal_notes;
CREATE POLICY support_internal_notes_insert ON public.support_internal_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (
      (SELECT public.is_active_support_agent())
      AND EXISTS (
        SELECT 1
        FROM public.support_cases c
        WHERE c.id = support_internal_notes.case_id
          AND (SELECT public.support_agent_can_access_institution(c.institution_id))
      )
    )
  );

-- Atualiza políticas de support_cases e support_messages para incluir agentes ativos
DROP POLICY IF EXISTS support_cases_select ON public.support_cases;
CREATE POLICY support_cases_select ON public.support_cases
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (SELECT public.support_agent_can_access_institution(institution_id))
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND (
        requester_user_id = (SELECT auth.uid())
        OR (SELECT public.is_tenant_admin())
      )
    )
  );

DROP POLICY IF EXISTS support_cases_update ON public.support_cases;
CREATE POLICY support_cases_update ON public.support_cases
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (SELECT public.support_agent_can_access_institution(institution_id))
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
    OR (SELECT public.support_agent_can_access_institution(institution_id))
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
        AND (
          (SELECT public.support_agent_can_access_institution(c.institution_id))
          OR (
            c.institution_id = (SELECT public.get_current_user_institution_id())
            AND (
              c.requester_user_id = (SELECT auth.uid())
              OR (SELECT public.is_tenant_admin())
            )
          )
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
        AND (
          (SELECT public.support_agent_can_access_institution(c.institution_id))
          OR (
            c.institution_id = (SELECT public.get_current_user_institution_id())
            AND (
              c.requester_user_id = (SELECT auth.uid())
              OR (SELECT public.is_tenant_admin())
            )
          )
        )
    )
  );

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_internal_notes;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

NOTIFY pgrst, 'reload schema';
