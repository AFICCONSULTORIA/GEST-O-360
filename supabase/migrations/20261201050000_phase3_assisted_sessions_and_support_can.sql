-- ==============================================================================
-- FASE 3 — SESSÃO ASSISTIDA, AUTORIZAÇÃO, support_can() E AUDITORIA IMUTÁVEL
-- Versão: 20261201050000
-- Objetivo:
--   1. Criar mapa explícito tabela -> módulo (`public.support_table_module_map`).
--      Tabela não mapeada ou marcada como bloqueada nunca é liberada ao suporte.
--   2. Criar `public.support_sessions` com autorização explícita do usuário,
--      prazo (padrão 30 min), níveis 1..4 e encerramento imediato.
--   3. Criar `public.support_audit` imutável (append-only) com registro
--      automático por trigger de todo ciclo de vida da sessão.
--   4. Criar `public.support_can(institution_id, module, action)` e
--      `public.support_can_table(institution_id, table_name, action)`.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. MAPA TABELA -> MÓDULO (BLOQUEIO POR PADRÃO PARA NÃO MAPEADAS / SENSÍVEIS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_table_module_map (
  table_name TEXT PRIMARY KEY,
  module_key TEXT NOT NULL,
  is_blocked BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.support_table_module_map (table_name, module_key, is_blocked, notes)
VALUES
  -- Sempre bloqueados (LGPD sensível / soberania / segurança)
  ('admin_users', 'settings_roles', true, 'Cargos e permissões nunca alterados pelo suporte'),
  ('platform_audit_logs', 'platform_audit', true, 'Auditoria imutável da plataforma'),
  ('saude_patients', 'saude', true, 'Sigilo médico / prontuário bloqueado'),
  ('saude_records', 'saude', true, 'Prontuário PEP SOAP bloqueado'),
  ('assistencia_social_families', 'assistencia_social', true, 'Dados sensíveis CRAS/CREAS bloqueados'),
  ('edu_voting_votes', 'voting', true, 'Votação escolar inviolável'),
  ('edu_voting_voters', 'voting', true, 'Base de eleitores bloqueada'),
  ('institutional_emails', 'institutional_email', true, 'Conteúdo de e-mails bloqueado'),
  ('diario_oficial_editions', 'diario_oficial', true, 'Publicação oficial bloqueada'),
  -- Módulos autorizáveis mediante sessão assistida
  ('education_students', 'education', false, 'Gestão escolar - alunos'),
  ('education_employees', 'education', false, 'Gestão escolar - servidores'),
  ('education_enrollments', 'education', false, 'Gestão escolar - matrículas'),
  ('education_certificates', 'education', false, 'Certificados escolares'),
  ('fleet_vehicles', 'fleet_fuel', false, 'Frotas - veículos'),
  ('fleet_fuel_logs', 'fleet_fuel', false, 'Frotas - abastecimentos'),
  ('contracts', 'contracts', false, 'Contratos administrativos'),
  ('orders', 'orders', false, 'Compras e pedidos'),
  ('protocols', 'protocol', false, 'Protocolo geral'),
  ('patrimonio', 'patrimonio', false, 'Patrimônio municipal'),
  ('document_records', 'doc_numbers', false, 'Numeração oficial'),
  ('institutional_drive_files', 'drive_files', false, 'Banco de Arquivos'),
  ('institutional_drive_folders', 'drive_files', false, 'Pastas do Banco de Arquivos')
ON CONFLICT (table_name) DO UPDATE
SET
  module_key = EXCLUDED.module_key,
  is_blocked = EXCLUDED.is_blocked,
  notes = EXCLUDED.notes,
  updated_at = timezone('utc'::text, now());

REVOKE ALL ON TABLE public.support_table_module_map FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.support_table_module_map TO authenticated;
ALTER TABLE public.support_table_module_map ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_table_module_map_read ON public.support_table_module_map;
CREATE POLICY support_table_module_map_read ON public.support_table_module_map
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (SELECT public.is_active_support_agent())
    OR (SELECT public.is_tenant_admin())
  );

-- ------------------------------------------------------------------------------
-- 2. SESSÕES ASSISTIDAS (`public.support_sessions`)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.support_cases(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL,
  agent_id UUID REFERENCES public.support_agents(id) ON DELETE SET NULL,
  agent_user_id UUID NOT NULL,
  agent_name TEXT NOT NULL,
  requested_for_user_id UUID NOT NULL,
  level SMALLINT NOT NULL CHECK (level IN (1, 2, 3, 4)),
  allowed_modules TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  reason TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes >= 5 AND duration_minutes <= 60),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'rejected', 'expired', 'ended')),
  authorized_by_user_id UUID,
  authorized_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  ended_by_user_id UUID,
  end_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_sessions_agent_active
  ON public.support_sessions (agent_user_id, institution_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_support_sessions_user_status
  ON public.support_sessions (requested_for_user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_sessions_case
  ON public.support_sessions (case_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. AUDITORIA IMUTÁVEL DE SUPORTE (`public.support_audit` — APPEND-ONLY)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES public.support_sessions(id) ON DELETE SET NULL,
  case_id UUID REFERENCES public.support_cases(id) ON DELETE SET NULL,
  institution_id TEXT NOT NULL,
  actor_user_id UUID,
  actor_email TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  module_key TEXT,
  target_table TEXT,
  target_record_id TEXT,
  changed_fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_audit_institution_created
  ON public.support_audit (institution_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_audit_session
  ON public.support_audit (session_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.trg_support_audit_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'support_audit é imutável (append-only): UPDATE e DELETE são proibidos.'
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_audit_immutable() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_audit_immutable() TO authenticated, service_role;

DROP TRIGGER IF EXISTS prevent_support_audit_mutation ON public.support_audit;
CREATE TRIGGER prevent_support_audit_mutation
  BEFORE UPDATE OR DELETE ON public.support_audit
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_audit_immutable();

-- ------------------------------------------------------------------------------
-- 4. TRIGGER DE GUARDA E AUDITORIA DE `public.support_sessions`
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_support_sessions_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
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

  -- Regra fixa: nenhum módulo sensível bloqueado pode ser autorizado em sessão assistida
  IF NEW.allowed_modules IS NOT NULL THEN
    FOREACH v_mod IN ARRAY NEW.allowed_modules LOOP
      IF LOWER(trim(v_mod)) = ANY(v_blocked_modules) THEN
        RAISE EXCEPTION 'Módulo bloqueado permanentemente para sessões assistidas: %', v_mod
          USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;

  IF TG_OP = 'INSERT' THEN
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
    -- Impede que o próprio atendente autorize a própria sessão
    IF OLD.status = 'pending' AND NEW.status = 'active' THEN
      IF v_uid IS NULL OR v_uid = OLD.agent_user_id THEN
        RAISE EXCEPTION 'O atendente não pode autorizar a própria sessão assistida.'
          USING ERRCODE = '42501';
      END IF;
      IF v_uid <> OLD.requested_for_user_id AND NOT public.is_tenant_admin() THEN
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

DROP TRIGGER IF EXISTS support_sessions_guard ON public.support_sessions;
CREATE TRIGGER support_sessions_guard
  BEFORE INSERT OR UPDATE ON public.support_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_sessions_guard();

CREATE OR REPLACE FUNCTION public.trg_support_sessions_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_action TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'SESSION_REQUESTED';
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    v_action := 'SESSION_' || UPPER(NEW.status);
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.support_audit (
    session_id,
    case_id,
    institution_id,
    actor_user_id,
    actor_email,
    action,
    changed_fields
  ) VALUES (
    NEW.id,
    NEW.case_id,
    NEW.institution_id,
    auth.uid(),
    LOWER(trim(COALESCE(auth.jwt() ->> 'email', ''))),
    v_action,
    jsonb_build_object(
      'level', NEW.level,
      'allowed_modules', NEW.allowed_modules,
      'duration_minutes', NEW.duration_minutes,
      'status', NEW.status,
      'end_reason', NEW.end_reason
    )
  );

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_support_sessions_audit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_support_sessions_audit() TO authenticated, service_role;

DROP TRIGGER IF EXISTS support_sessions_audit ON public.support_sessions;
CREATE TRIGGER support_sessions_audit
  AFTER INSERT OR UPDATE ON public.support_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_support_sessions_audit();

-- ------------------------------------------------------------------------------
-- 5. FUNÇÕES CENTRAIS DE AUTORIZAÇÃO NO BANCO: support_can() e support_can_table()
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.support_can(
  p_institution_id TEXT,
  p_module TEXT,
  p_action TEXT DEFAULT 'read'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_agent_role TEXT;
  v_mod TEXT;
  v_min_level SMALLINT;
  v_has_session BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR p_institution_id IS NULL OR p_module IS NULL THEN
    RETURN false;
  END IF;

  v_mod := LOWER(trim(p_module));
  IF v_mod IN (
    'saude',
    'consultorio_medico',
    'assistencia_social',
    'voting',
    'institutional_email',
    'diario_oficial',
    'settings_roles'
  ) THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  SELECT a.role INTO v_agent_role
  FROM public.support_agents a
  WHERE a.status = 'ativo'
    AND (a.user_id = v_uid OR (v_email <> '' AND LOWER(a.email) = v_email))
    AND (
      COALESCE(cardinality(a.allowed_institution_ids), 0) = 0
      OR p_institution_id = ANY(a.allowed_institution_ids)
    )
  LIMIT 1;

  IF v_agent_role IS NULL THEN
    RETURN false;
  END IF;

  IF p_action = 'read' THEN
    v_min_level := 2;
  ELSIF p_action = 'write' THEN
    IF v_agent_role NOT IN ('n2', 'supervisor') THEN
      RETURN false;
    END IF;
    v_min_level := 3;
  ELSIF p_action = 'special' THEN
    IF v_agent_role <> 'supervisor' THEN
      RETURN false;
    END IF;
    v_min_level := 4;
  ELSE
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.support_sessions s
    WHERE s.agent_user_id = v_uid
      AND s.institution_id = p_institution_id
      AND s.status = 'active'
      AND s.expires_at IS NOT NULL
      AND s.expires_at > timezone('utc'::text, now())
      AND s.level >= v_min_level
      AND v_mod = ANY(s.allowed_modules)
  ) INTO v_has_session;

  RETURN COALESCE(v_has_session, false);
END;
$$;

REVOKE ALL ON FUNCTION public.support_can(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_can(TEXT, TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.support_can_table(
  p_institution_id TEXT,
  p_table_name TEXT,
  p_action TEXT DEFAULT 'read'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_module TEXT;
  v_blocked BOOLEAN;
BEGIN
  SELECT module_key, is_blocked
  INTO v_module, v_blocked
  FROM public.support_table_module_map
  WHERE table_name = LOWER(trim(COALESCE(p_table_name, '')));

  -- Tabela não mapeada ou bloqueada = acesso negado por padrão
  IF v_module IS NULL OR COALESCE(v_blocked, true) THEN
    RETURN false;
  END IF;

  RETURN public.support_can(p_institution_id, v_module, p_action);
END;
$$;

REVOKE ALL ON FUNCTION public.support_can_table(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.support_can_table(TEXT, TEXT, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. RLS ESTRITO (INITPLAN) PARA support_sessions e support_audit
-- ------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.support_sessions FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.support_audit FROM PUBLIC, anon;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.support_audit FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_sessions TO authenticated;
GRANT SELECT, INSERT ON TABLE public.support_audit TO authenticated;

ALTER TABLE public.support_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_sessions_select ON public.support_sessions;
CREATE POLICY support_sessions_select ON public.support_sessions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR agent_user_id = (SELECT auth.uid())
    OR requested_for_user_id = (SELECT auth.uid())
    OR (
      (SELECT public.is_tenant_admin())
      AND institution_id = (SELECT public.get_current_user_institution_id())
    )
    OR (SELECT public.support_agent_can_access_institution(institution_id))
  );

DROP POLICY IF EXISTS support_sessions_insert ON public.support_sessions;
CREATE POLICY support_sessions_insert ON public.support_sessions
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (
      (SELECT public.is_active_support_agent())
      AND (SELECT public.support_agent_can_access_institution(institution_id))
    )
  );

DROP POLICY IF EXISTS support_sessions_update ON public.support_sessions;
CREATE POLICY support_sessions_update ON public.support_sessions
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR agent_user_id = (SELECT auth.uid())
    OR requested_for_user_id = (SELECT auth.uid())
    OR (
      (SELECT public.is_tenant_admin())
      AND institution_id = (SELECT public.get_current_user_institution_id())
    )
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR agent_user_id = (SELECT auth.uid())
    OR requested_for_user_id = (SELECT auth.uid())
    OR (
      (SELECT public.is_tenant_admin())
      AND institution_id = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS support_audit_select ON public.support_audit;
CREATE POLICY support_audit_select ON public.support_audit
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (SELECT public.is_support_supervisor())
    OR (
      (SELECT public.is_tenant_admin())
      AND institution_id = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS support_audit_insert ON public.support_audit;
CREATE POLICY support_audit_insert ON public.support_audit
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (SELECT public.is_active_support_agent())
  );

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.support_sessions;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

NOTIFY pgrst, 'reload schema';
