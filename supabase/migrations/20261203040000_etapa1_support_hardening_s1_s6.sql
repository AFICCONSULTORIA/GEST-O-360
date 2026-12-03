-- ==============================================================================
-- ETAPA 1 — HARDENING DO AMBIENTE DE SUPORTE (CORREÇÕES S1, S3, S5 e S6)
-- Versão: 20261203040000
-- Objetivo:
--   S1: Impedir burla de sessão assistida (máquina de estados fechada + campos
--       imutáveis após INSERT + expires_at/authorized_* gerenciados só no trigger).
--   S3: Isolar leitura/escrita do bucket privado `support_attachments` por
--       `institution_id` (1º segmento do caminho) + Super Admin + agentes com acesso.
--   S5: Exigir MFA (`auth.jwt() ->> 'aal' = 'aal2'`) para agentes com `require_mfa = true`.
--   S6: Restringir UPDATE do solicitante em `support_cases` apenas a `rating`,
--       `rating_comment` e `resolvido -> fechado`; calcular SLA no banco no INSERT.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- S5. EXIGIR MFA (AAL2) NAS FUNÇÕES DE AGENTE DE SUPORTE QUANDO require_mfa = true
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
  v_aal TEXT;
  v_exists BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_aal := LOWER(trim(COALESCE(auth.jwt() ->> 'aal', '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.support_agents a
    WHERE a.status = 'ativo'
      AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
      AND (COALESCE(a.require_mfa, true) = false OR v_aal = 'aal2')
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
  v_aal TEXT;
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
  v_aal := LOWER(trim(COALESCE(auth.jwt() ->> 'aal', '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.support_agents a
    WHERE a.status = 'ativo'
      AND a.role = 'supervisor'
      AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
      AND (COALESCE(a.require_mfa, true) = false OR v_aal = 'aal2')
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
  v_aal TEXT;
  v_allowed BOOLEAN := false;
BEGIN
  IF public.is_super_admin() THEN
    RETURN true;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL OR p_institution_id IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_aal := LOWER(trim(COALESCE(auth.jwt() ->> 'aal', '')));

  SELECT EXISTS (
    SELECT 1
    FROM public.support_agents a
    WHERE a.status = 'ativo'
      AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
      AND (COALESCE(a.require_mfa, true) = false OR v_aal = 'aal2')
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
-- S1. TRIGGER ESTRITO EM public.support_sessions (TRANSIÇÕES + IMUTABILIDADE)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_support_sessions_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_agent_role TEXT;
  v_case_inst TEXT;
  v_case_requester UUID;
  v_blocked_modules TEXT[] := ARRAY[
    'saude',
    'consultorio_medico',
    'assistencia_social',
    'voting',
    'institutional_email',
    'diario_oficial',
    'settings_roles'
  ];
  v_mod TEXT;
BEGIN
  v_uid := auth.uid();
  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  IF NEW.allowed_modules IS NOT NULL THEN
    FOREACH v_mod IN ARRAY NEW.allowed_modules LOOP
      IF LOWER(trim(v_mod)) = ANY(v_blocked_modules) THEN
        RAISE EXCEPTION 'Módulo bloqueado permanentemente para sessões assistidas: %', v_mod
          USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_super_admin() AND NEW.level >= 3 THEN
      SELECT a.role INTO v_agent_role
      FROM public.support_agents a
      WHERE a.status = 'ativo'
        AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
      LIMIT 1;

      IF NEW.level = 3 AND COALESCE(v_agent_role, '') NOT IN ('n2', 'supervisor') THEN
        RAISE EXCEPTION 'Nível 3 (Corrigir) exige perfil Técnico N2 ou Supervisor.'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.level = 4 AND COALESCE(v_agent_role, '') <> 'supervisor' THEN
        RAISE EXCEPTION 'Nível 4 (Ação especial) exige perfil Supervisor.'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    SELECT institution_id, requester_user_id
    INTO v_case_inst, v_case_requester
    FROM public.support_cases
    WHERE id = NEW.case_id;

    IF v_case_inst IS NULL THEN
      RAISE EXCEPTION 'Chamado de suporte não encontrado para abrir sessão assistida.';
    END IF;

    NEW.institution_id := v_case_inst;
    NEW.requested_for_user_id := v_case_requester;
    NEW.status := 'pending';
    NEW.authorized_by_user_id := NULL;
    NEW.authorized_at := NULL;
    NEW.expires_at := NULL;
    NEW.ended_at := NULL;
    NEW.ended_by_user_id := NULL;
    IF v_uid IS NOT NULL THEN
      NEW.agent_user_id := v_uid;
    END IF;

  ELSIF TG_OP = 'UPDATE' THEN
    -- (b) Campos estruturais são estritamente imutáveis após o INSERT
    IF NEW.level IS DISTINCT FROM OLD.level
       OR NEW.allowed_modules IS DISTINCT FROM OLD.allowed_modules
       OR NEW.duration_minutes IS DISTINCT FROM OLD.duration_minutes
       OR NEW.case_id IS DISTINCT FROM OLD.case_id
       OR NEW.institution_id IS DISTINCT FROM OLD.institution_id
       OR NEW.agent_user_id IS DISTINCT FROM OLD.agent_user_id
       OR NEW.requested_for_user_id IS DISTINCT FROM OLD.requested_for_user_id THEN
      RAISE EXCEPTION 'Campos estruturais da sessão assistida são imutáveis após a criação.'
        USING ERRCODE = '42501';
    END IF;

    -- (a) Máquina de estados estrita: apenas transições válidas são permitidas
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'pending' AND NEW.status IN ('active', 'rejected', 'ended'))
        OR (OLD.status = 'active' AND NEW.status IN ('ended', 'expired'))
      ) THEN
        RAISE EXCEPTION 'Transição de status inválida para sessão assistida: % -> %', OLD.status, NEW.status
          USING ERRCODE = '42501';
      END IF;
    END IF;

    -- (c) expires_at, authorized_by_user_id e authorized_at são definidos APENAS pelo trigger
    NEW.authorized_by_user_id := OLD.authorized_by_user_id;
    NEW.authorized_at := OLD.authorized_at;
    NEW.expires_at := OLD.expires_at;

    IF OLD.status = 'pending' AND NEW.status = 'active' THEN
      IF v_uid IS NULL OR v_uid = OLD.agent_user_id THEN
        RAISE EXCEPTION 'O atendente não pode autorizar a própria sessão assistida.'
          USING ERRCODE = '42501';
      END IF;

      IF OLD.level = 4 AND NOT public.is_tenant_admin() THEN
        RAISE EXCEPTION 'Ações especiais (Nível 4) exigem autorização de um Administrador da Prefeitura.'
          USING ERRCODE = '42501';
      END IF;

      IF OLD.level < 4 AND v_uid <> OLD.requested_for_user_id AND NOT public.is_tenant_admin() THEN
        RAISE EXCEPTION 'Somente o solicitante do chamado ou o administrador da prefeitura pode autorizar.'
          USING ERRCODE = '42501';
      END IF;

      NEW.authorized_by_user_id := v_uid;
      NEW.authorized_at := timezone('utc'::text, now());
      NEW.expires_at := timezone('utc'::text, now()) + make_interval(mins => COALESCE(OLD.duration_minutes, 30));
    END IF;

    IF NEW.status IN ('ended', 'rejected', 'expired') AND OLD.status <> NEW.status THEN
      NEW.ended_at := timezone('utc'::text, now());
      IF v_uid IS NOT NULL THEN
        NEW.ended_by_user_id := v_uid;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_sessions_guard() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_sessions_guard() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- S3. ISOLAMENTO POR INSTITUIÇÃO NO BUCKET PRIVADO `support_attachments`
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'storage'
        AND tablename = 'objects'
        AND (
          policyname ILIKE '%support_attachment%'
          OR COALESCE(qual, '') ILIKE '%support_attachments%'
          OR COALESCE(with_check, '') ILIKE '%support_attachments%'
        )
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
    END LOOP;

    CREATE POLICY support_attachments_scoped_select ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'support_attachments'
        AND (
          (SELECT public.is_super_admin())
          OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
          OR (SELECT public.support_agent_can_access_institution((storage.foldername(name))[1]))
        )
      );

    CREATE POLICY support_attachments_scoped_insert ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'support_attachments'
        AND (
          (SELECT public.is_super_admin())
          OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
          OR (SELECT public.support_agent_can_access_institution((storage.foldername(name))[1]))
        )
      );

    CREATE POLICY support_attachments_scoped_delete ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'support_attachments'
        AND (
          (SELECT public.is_super_admin())
          OR (
            owner = (SELECT auth.uid())
            AND (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
          )
        )
      );
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- S6. SLA CALCULADO NO BANCO + RESTRIÇÃO DE COLUNAS PARA SOLICITANTE EM support_cases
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
  v_now TIMESTAMPTZ := timezone('utc'::text, now());
  v_is_staff BOOLEAN;
  v_first_resp_min INTEGER;
  v_resolution_min INTEGER;
BEGIN
  v_uid := auth.uid();
  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_is_staff := (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
    OR public.is_super_admin()
    OR public.is_active_support_agent()
  );

  IF TG_OP = 'INSERT' THEN
    IF NEW.protocol IS NULL OR trim(NEW.protocol) = '' THEN
      NEW.protocol := 'SUP-' || to_char(v_now, 'YYYY') || '-'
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

    -- Calcula prazos de SLA exclusivamente no servidor a partir da prioridade
    CASE COALESCE(NEW.priority, 'media')
      WHEN 'critica' THEN v_first_resp_min := 15; v_resolution_min := 240;
      WHEN 'alta' THEN v_first_resp_min := 60; v_resolution_min := 480;
      WHEN 'baixa' THEN v_first_resp_min := 480; v_resolution_min := 7200;
      ELSE v_first_resp_min := 240; v_resolution_min := 2880;
    END CASE;

    NEW.sla_first_response_due_at := v_now + make_interval(mins => v_first_resp_min);
    NEW.sla_resolution_due_at := v_now + make_interval(mins => v_resolution_min);

    IF NOT v_is_staff THEN
      NEW.status := 'aberto';
      NEW.assigned_agent_id := NULL;
      NEW.assigned_agent_name := NULL;
      NEW.first_response_at := NULL;
      NEW.resolved_at := NULL;
      NEW.resolution_summary := NULL;
    END IF;

  ELSIF TG_OP = 'UPDATE' THEN
    IF NOT v_is_staff THEN
      -- Solicitante comum só pode avaliar (`rating`, `rating_comment`) e fechar (`resolvido -> fechado`)
      IF NEW.institution_id IS DISTINCT FROM OLD.institution_id
         OR NEW.requester_user_id IS DISTINCT FROM OLD.requester_user_id
         OR NEW.protocol IS DISTINCT FROM OLD.protocol
         OR NEW.priority IS DISTINCT FROM OLD.priority
         OR NEW.sla_first_response_due_at IS DISTINCT FROM OLD.sla_first_response_due_at
         OR NEW.sla_resolution_due_at IS DISTINCT FROM OLD.sla_resolution_due_at
         OR NEW.first_response_at IS DISTINCT FROM OLD.first_response_at
         OR NEW.assigned_agent_id IS DISTINCT FROM OLD.assigned_agent_id
         OR NEW.assigned_agent_name IS DISTINCT FROM OLD.assigned_agent_name
         OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
         OR NEW.resolution_summary IS DISTINCT FROM OLD.resolution_summary THEN
        RAISE EXCEPTION 'Acesso negado: apenas a equipe de suporte pode alterar dados de gestão e SLA do chamado.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT (OLD.status = 'resolvido' AND NEW.status = 'fechado') THEN
          RAISE EXCEPTION 'O solicitante só pode encerrar o chamado após ele ser marcado como resolvido.'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := v_now;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_cases_defaults() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_cases_defaults() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
