-- ==============================================================================
-- FASE 4 — EDIÇÃO AUDITADA (NÍVEL 3), AÇÕES ESPECIAIS (NÍVEL 4) E RESUMO
-- Versão: 20261201060000
-- Objetivo:
--   1. Adicionar `resolution_summary` em `public.support_cases` para registrar
--      o resumo claro do que foi alterado ao concluir um chamado.
--   2. Reforçar `trg_support_sessions_guard()` para exigir:
--      - Nível 3: agente com perfil N2/Supervisor (ou Super Admin).
--      - Nível 4: agente Supervisor (ou Super Admin) E autorização obrigatória
--        de um Administrador da Prefeitura (`is_tenant_admin()`).
--   3. Criar RPC `public.log_support_audited_action()` para registrar alterações
--      auditadas com sessão, autor e campos alterados com mascaramento LGPD.
-- ==============================================================================

ALTER TABLE public.support_cases
  ADD COLUMN IF NOT EXISTS resolution_summary TEXT;

-- ------------------------------------------------------------------------------
-- Reforço da guarda de sessões para Níveis 3 e 4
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
    -- Valida perfil mínimo do agente para Níveis 3 e 4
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
    IF v_uid IS NOT NULL THEN
      NEW.agent_user_id := v_uid;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'pending' AND NEW.status = 'active' THEN
      IF v_uid IS NULL OR v_uid = OLD.agent_user_id THEN
        RAISE EXCEPTION 'O atendente não pode autorizar a própria sessão assistida.'
          USING ERRCODE = '42501';
      END IF;

      -- Nível 4 (Ação especial) exige obrigatoriamente Administrador da Prefeitura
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
      NEW.expires_at := timezone('utc'::text, now()) + make_interval(mins => COALESCE(NEW.duration_minutes, 30));
    END IF;

    IF NEW.status IN ('ended', 'rejected') AND OLD.status <> NEW.status THEN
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
-- RPC para registro estruturado de alterações auditadas (mascaramento LGPD)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_support_audited_action(
  p_session_id UUID,
  p_case_id UUID,
  p_institution_id TEXT,
  p_action TEXT,
  p_module_key TEXT,
  p_target_table TEXT DEFAULT NULL,
  p_target_record_id TEXT DEFAULT NULL,
  p_changed_fields JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_sanitized JSONB;
  v_audit_id UUID;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_super_admin() AND NOT public.is_active_support_agent() THEN
    RAISE EXCEPTION 'Acesso negado: apenas agentes de suporte ativos podem registrar auditoria.'
      USING ERRCODE = '42501';
  END IF;

  -- Remove chaves sensíveis antes de persistir no log imutável
  v_sanitized := COALESCE(p_changed_fields, '{}'::jsonb)
    - 'password'
    - 'senha'
    - 'tempPassword'
    - 'temporaryPassword'
    - 'token'
    - 'access_token'
    - 'refresh_token';

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  INSERT INTO public.support_audit (
    session_id,
    case_id,
    institution_id,
    actor_user_id,
    actor_email,
    action,
    module_key,
    target_table,
    target_record_id,
    changed_fields
  ) VALUES (
    p_session_id,
    p_case_id,
    p_institution_id,
    v_uid,
    NULLIF(v_email, ''),
    p_action,
    p_module_key,
    p_target_table,
    p_target_record_id,
    v_sanitized
  )
  RETURNING id INTO v_audit_id;

  RETURN v_audit_id;
END;
$$;

REVOKE ALL ON FUNCTION public.log_support_audited_action(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_support_audited_action(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
