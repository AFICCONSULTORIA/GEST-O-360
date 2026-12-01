-- ==============================================================================
-- FASE 0 — HARDENING DE SEGURANÇA (AMBIENTE DE SUPORTE GESTÃO 360)
-- Versão: 20261201020000
-- Objetivo:
--   1. Corrigir public.is_super_admin() para respeitar status bloqueado/inativo.
--   2. Proteger public.admin_users contra auto-promoção a Super Admin e escrita
--      indevida por usuários comuns (RLS + Trigger BEFORE INSERT/UPDATE/DELETE).
--   3. Tornar public.platform_audit_logs imutável (append-only) com autor
--      preenchido no banco via auth.uid()/JWT (sem confiar no navegador).
--   4. Fechar o bucket storage.buckets('support_attachments') para privado
--      (somente usuários autenticados; sem leitura/envio anônimo).
--   5. Restringir RLS de support_tickets, support_ticket_messages,
--      saas_support_tickets e saas_live_messages ao dono do chamado, admin da
--      prefeitura ou Super Admin (removendo backdoor LIKE '%afic%').
--
-- Idempotente e segura para rodar em branch de homologação antes da produção.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. HARDENING DE is_super_admin() (RESPEITA STATUS BLOQUEADO/INATIVO)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_app_role TEXT;
  v_is_blocked BOOLEAN := false;
  v_is_active_super BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  -- Se o usuário estiver explicitamente bloqueado/inativo/suspenso em admin_users,
  -- revoga imediatamente o poder de Super Admin, mesmo com app_metadata.role antigo.
  BEGIN
    SELECT EXISTS (
      SELECT 1
      FROM public.admin_users
      WHERE ((v_email <> '' AND LOWER(email) = v_email) OR id::text = v_uid::text)
        AND LOWER(trim(COALESCE(status, 'ativo'))) IN (
          'bloqueado', 'blocked', 'inativo', 'inactive', 'suspenso', 'suspended'
        )
    ) INTO v_is_blocked;
  EXCEPTION WHEN undefined_table THEN
    v_is_blocked := false;
  END;

  IF COALESCE(v_is_blocked, false) THEN
    RETURN false;
  END IF;

  v_app_role := LOWER(trim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '')));
  IF v_app_role IN ('super_admin', 'super admin', 'superadmin') THEN
    RETURN true;
  END IF;

  BEGIN
    SELECT EXISTS (
      SELECT 1
      FROM public.admin_users
      WHERE ((v_email <> '' AND LOWER(email) = v_email) OR id::text = v_uid::text)
        AND LOWER(trim(COALESCE(role, ''))) IN ('super_admin', 'super admin', 'superadmin')
        AND LOWER(trim(COALESCE(status, 'ativo'))) NOT IN (
          'bloqueado', 'blocked', 'inativo', 'inactive', 'suspenso', 'suspended'
        )
    ) INTO v_is_active_super;
  EXCEPTION WHEN undefined_table THEN
    v_is_active_super := false;
  END;

  RETURN COALESCE(v_is_active_super, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. HELPER is_tenant_admin() (ADMINISTRADOR ATIVO DA PREFEITURA)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_tenant_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_is_admin BOOLEAN := false;
BEGIN
  IF public.is_super_admin() THEN
    RETURN true;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));

  BEGIN
    SELECT EXISTS (
      SELECT 1
      FROM public.admin_users
      WHERE ((v_email <> '' AND LOWER(email) = v_email) OR id::text = v_uid::text)
        AND LOWER(trim(COALESCE(role, ''))) IN (
          'admin', 'administrador', 'prefeito', 'gestor', 'master'
        )
        AND LOWER(trim(COALESCE(status, 'ativo'))) NOT IN (
          'bloqueado', 'blocked', 'inativo', 'inactive', 'suspenso', 'suspended'
        )
    ) INTO v_is_admin;
  EXCEPTION WHEN undefined_table THEN
    v_is_admin := false;
  END;

  RETURN COALESCE(v_is_admin, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_tenant_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_tenant_admin() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. PROTEÇÃO CONTRA ESCALONAMENTO DE PRIVILÉGIO EM public.admin_users
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_protect_admin_users_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_super BOOLEAN;
  v_caller_inst TEXT;
  v_new_role TEXT;
  v_old_role TEXT;
BEGIN
  -- Operações internas de serviço (migrations / service_role) ou Super Admin ativo
  IF auth.role() = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_is_super := public.is_super_admin();
  IF v_is_super THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  -- Qualquer usuário que não seja administrador ativo da prefeitura não pode gravar
  IF NOT public.is_tenant_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores autorizados podem gerenciar usuários.'
      USING ERRCODE = '42501';
  END IF;

  v_caller_inst := public.get_current_user_institution_id();

  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_old_role := LOWER(trim(COALESCE(OLD.role, '')));
    IF v_old_role IN ('super_admin', 'super admin', 'superadmin') THEN
      RAISE EXCEPTION 'Acesso negado: apenas Super Admin pode alterar ou remover outro Super Admin.'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.institution_id IS DISTINCT FROM v_caller_inst THEN
      RAISE EXCEPTION 'Acesso negado: não é permitido alterar usuários de outra prefeitura.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new_role := LOWER(trim(COALESCE(NEW.role, '')));
    IF v_new_role IN ('super_admin', 'super admin', 'superadmin') THEN
      RAISE EXCEPTION 'Acesso negado: promoção para Super Admin é proibida fora do Super Admin ativo.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.institution_id IS DISTINCT FROM v_caller_inst THEN
      RAISE EXCEPTION 'Acesso negado: usuário deve pertencer à mesma prefeitura do administrador.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.trg_protect_admin_users_escalation() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_protect_admin_users_escalation() TO authenticated, service_role;

DO $$
DECLARE
  pol RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'admin_users') THEN
    REVOKE ALL ON TABLE public.admin_users FROM PUBLIC, anon;
    ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admin_users' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.admin_users', pol.policyname);
    END LOOP;

    -- Leitura: Super Admin ou usuários autenticados da mesma prefeitura
    CREATE POLICY admin_users_tenant_select ON public.admin_users
      FOR SELECT TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR institution_id = (SELECT public.get_current_user_institution_id())
      );

    -- Inserção: Super Admin ou Admin ativo da mesma prefeitura (bloqueado de criar super_admin)
    CREATE POLICY admin_users_tenant_insert ON public.admin_users
      FOR INSERT TO authenticated
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR (
          (SELECT public.is_tenant_admin())
          AND institution_id = (SELECT public.get_current_user_institution_id())
          AND LOWER(trim(COALESCE(role, ''))) NOT IN ('super_admin', 'super admin', 'superadmin')
        )
      );

    -- Atualização: Super Admin ou Admin ativo da mesma prefeitura (sem tocar em super_admin)
    CREATE POLICY admin_users_tenant_update ON public.admin_users
      FOR UPDATE TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR (
          (SELECT public.is_tenant_admin())
          AND institution_id = (SELECT public.get_current_user_institution_id())
          AND LOWER(trim(COALESCE(role, ''))) NOT IN ('super_admin', 'super admin', 'superadmin')
        )
      )
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR (
          (SELECT public.is_tenant_admin())
          AND institution_id = (SELECT public.get_current_user_institution_id())
          AND LOWER(trim(COALESCE(role, ''))) NOT IN ('super_admin', 'super admin', 'superadmin')
        )
      );

    -- Exclusão: Super Admin ou Admin ativo da mesma prefeitura (sem apagar super_admin)
    CREATE POLICY admin_users_tenant_delete ON public.admin_users
      FOR DELETE TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR (
          (SELECT public.is_tenant_admin())
          AND institution_id = (SELECT public.get_current_user_institution_id())
          AND LOWER(trim(COALESCE(role, ''))) NOT IN ('super_admin', 'super admin', 'superadmin')
        )
      );

    DROP TRIGGER IF EXISTS protect_admin_users_escalation ON public.admin_users;
    CREATE TRIGGER protect_admin_users_escalation
      BEFORE INSERT OR UPDATE OR DELETE ON public.admin_users
      FOR EACH ROW
      EXECUTE FUNCTION public.trg_protect_admin_users_escalation();
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. AUDITORIA IMUTÁVEL (APPEND-ONLY) EM public.platform_audit_logs
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_platform_audit_logs_enforce_actor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NOT NULL THEN
    v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));
    NEW.actor_id := v_uid::text;
    IF v_email <> '' THEN
      NEW.actor_email := v_email;
    END IF;
  END IF;
  NEW.created_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.trg_platform_audit_logs_enforce_actor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_platform_audit_logs_enforce_actor() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.trg_platform_audit_logs_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'platform_audit_logs é imutável (append-only): UPDATE e DELETE são proibidos.'
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.trg_platform_audit_logs_immutable() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.trg_platform_audit_logs_immutable() TO authenticated, service_role;

DO $$
DECLARE
  pol RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'platform_audit_logs') THEN
    REVOKE ALL ON TABLE public.platform_audit_logs FROM PUBLIC, anon;
    REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.platform_audit_logs FROM authenticated;
    GRANT SELECT, INSERT ON TABLE public.platform_audit_logs TO authenticated;
    ALTER TABLE public.platform_audit_logs ENABLE ROW LEVEL SECURITY;

    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'platform_audit_logs' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.platform_audit_logs', pol.policyname);
    END LOOP;

    CREATE POLICY platform_audit_logs_super_admin_select ON public.platform_audit_logs
      FOR SELECT TO authenticated
      USING ((SELECT public.is_super_admin()));

    CREATE POLICY platform_audit_logs_super_admin_insert ON public.platform_audit_logs
      FOR INSERT TO authenticated
      WITH CHECK ((SELECT public.is_super_admin()));

    DROP TRIGGER IF EXISTS enforce_platform_audit_actor ON public.platform_audit_logs;
    CREATE TRIGGER enforce_platform_audit_actor
      BEFORE INSERT ON public.platform_audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION public.trg_platform_audit_logs_enforce_actor();

    DROP TRIGGER IF EXISTS prevent_platform_audit_mutation ON public.platform_audit_logs;
    CREATE TRIGGER prevent_platform_audit_mutation
      BEFORE UPDATE OR DELETE ON public.platform_audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION public.trg_platform_audit_logs_immutable();
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 5. BUCKET support_attachments PRIVADO (SOMENTE AUTENTICADOS)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    UPDATE storage.buckets
    SET public = false
    WHERE id = 'support_attachments';
  END IF;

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

    CREATE POLICY support_attachments_authenticated_select ON storage.objects
      FOR SELECT TO authenticated
      USING (bucket_id = 'support_attachments');

    CREATE POLICY support_attachments_authenticated_insert ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'support_attachments');

    CREATE POLICY support_attachments_authenticated_delete ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'support_attachments'
        AND ((SELECT public.is_super_admin()) OR owner = (SELECT auth.uid()))
      );
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 6. ISOLAMENTO DE CHAMADOS POR DONO / ADMIN DA PREFEITURA / SUPER ADMIN
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_current_user_ticket_owner(p_user_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_email TEXT;
  v_match BOOLEAN := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR p_user_id IS NULL OR trim(p_user_id) = '' THEN
    RETURN false;
  END IF;

  IF p_user_id = v_uid::text THEN
    RETURN true;
  END IF;

  v_email := LOWER(trim(COALESCE(auth.jwt() ->> 'email', '')));
  IF v_email <> '' THEN
    BEGIN
      SELECT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE LOWER(email) = v_email
          AND id::text = p_user_id
      ) INTO v_match;
    EXCEPTION WHEN undefined_table THEN
      v_match := false;
    END;
  END IF;

  RETURN COALESCE(v_match, false);
END;
$$;

REVOKE ALL ON FUNCTION public.is_current_user_ticket_owner(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_ticket_owner(TEXT) TO authenticated, service_role;

DO $$
DECLARE
  pol RECORD;
BEGIN
  -- 6.1 public.support_tickets
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'support_tickets') THEN
    REVOKE ALL ON TABLE public.support_tickets FROM PUBLIC, anon;
    ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'support_tickets' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.support_tickets', pol.policyname);
    END LOOP;

    CREATE POLICY support_tickets_scoped_select ON public.support_tickets
      FOR SELECT TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR (
          institution_id = (SELECT public.get_current_user_institution_id())
          AND (
            (SELECT public.is_tenant_admin())
            OR (SELECT public.is_current_user_ticket_owner(user_id))
          )
        )
      );

    CREATE POLICY support_tickets_scoped_insert ON public.support_tickets
      FOR INSERT TO authenticated
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR (
          institution_id = (SELECT public.get_current_user_institution_id())
          AND (SELECT public.is_current_user_ticket_owner(user_id))
        )
      );

    CREATE POLICY support_tickets_scoped_update ON public.support_tickets
      FOR UPDATE TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR (
          institution_id = (SELECT public.get_current_user_institution_id())
          AND (
            (SELECT public.is_tenant_admin())
            OR (SELECT public.is_current_user_ticket_owner(user_id))
          )
        )
      )
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR (
          institution_id = (SELECT public.get_current_user_institution_id())
          AND (
            (SELECT public.is_tenant_admin())
            OR (SELECT public.is_current_user_ticket_owner(user_id))
          )
        )
      );

    CREATE POLICY support_tickets_super_admin_delete ON public.support_tickets
      FOR DELETE TO authenticated
      USING ((SELECT public.is_super_admin()));
  END IF;

  -- 6.2 public.support_ticket_messages
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'support_ticket_messages') THEN
    REVOKE ALL ON TABLE public.support_ticket_messages FROM PUBLIC, anon;
    ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;

    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'support_ticket_messages' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.support_ticket_messages', pol.policyname);
    END LOOP;

    CREATE POLICY support_ticket_messages_scoped_select ON public.support_ticket_messages
      FOR SELECT TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR EXISTS (
          SELECT 1
          FROM public.support_tickets t
          WHERE t.id = support_ticket_messages.ticket_id
            AND t.institution_id = (SELECT public.get_current_user_institution_id())
            AND (
              (SELECT public.is_tenant_admin())
              OR (SELECT public.is_current_user_ticket_owner(t.user_id))
            )
        )
      );

    CREATE POLICY support_ticket_messages_scoped_insert ON public.support_ticket_messages
      FOR INSERT TO authenticated
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR EXISTS (
          SELECT 1
          FROM public.support_tickets t
          WHERE t.id = support_ticket_messages.ticket_id
            AND t.institution_id = (SELECT public.get_current_user_institution_id())
            AND (
              (SELECT public.is_tenant_admin())
              OR (SELECT public.is_current_user_ticket_owner(t.user_id))
            )
        )
      );
  END IF;

  -- 6.3 public.saas_support_tickets (remove backdoor LIKE '%afic%')
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'saas_support_tickets') THEN
    REVOKE ALL ON TABLE public.saas_support_tickets FROM PUBLIC, anon;
    ALTER TABLE public.saas_support_tickets ENABLE ROW LEVEL SECURITY;

    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saas_support_tickets' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.saas_support_tickets', pol.policyname);
    END LOOP;

    CREATE POLICY saas_support_tickets_scoped_all ON public.saas_support_tickets
      FOR ALL TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR LOWER(COALESCE(requester_email, '')) = LOWER(COALESCE((SELECT auth.jwt()) ->> 'email', ''))
        OR (
          (SELECT public.is_tenant_admin())
          AND institution_id::text = (SELECT public.get_current_user_institution_id())
        )
      )
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR LOWER(COALESCE(requester_email, '')) = LOWER(COALESCE((SELECT auth.jwt()) ->> 'email', ''))
        OR (
          (SELECT public.is_tenant_admin())
          AND institution_id::text = (SELECT public.get_current_user_institution_id())
        )
      );
  END IF;

  -- 6.4 public.saas_live_messages (remove backdoor LIKE '%afic%')
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'saas_live_messages') THEN
    REVOKE ALL ON TABLE public.saas_live_messages FROM PUBLIC, anon;
    ALTER TABLE public.saas_live_messages ENABLE ROW LEVEL SECURITY;

    FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'saas_live_messages' LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.saas_live_messages', pol.policyname);
    END LOOP;

    CREATE POLICY saas_live_messages_scoped_all ON public.saas_live_messages
      FOR ALL TO authenticated
      USING (
        (SELECT public.is_super_admin())
        OR EXISTS (
          SELECT 1
          FROM public.saas_support_tickets t
          WHERE t.id = saas_live_messages.ticket_id
            AND (
              LOWER(COALESCE(t.requester_email, '')) = LOWER(COALESCE((SELECT auth.jwt()) ->> 'email', ''))
              OR (
                (SELECT public.is_tenant_admin())
                AND t.institution_id::text = (SELECT public.get_current_user_institution_id())
              )
            )
        )
      )
      WITH CHECK (
        (SELECT public.is_super_admin())
        OR EXISTS (
          SELECT 1
          FROM public.saas_support_tickets t
          WHERE t.id = saas_live_messages.ticket_id
            AND (
              LOWER(COALESCE(t.requester_email, '')) = LOWER(COALESCE((SELECT auth.jwt()) ->> 'email', ''))
              OR (
                (SELECT public.is_tenant_admin())
                AND t.institution_id::text = (SELECT public.get_current_user_institution_id())
              )
            )
        )
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- ==============================================================================
-- ROTEIRO DE REVERSÃO (ROLLBACK — USAR APENAS EM CASO DE INCIDENTE)
-- ==============================================================================
-- 1. Remover triggers da Fase 0:
--    DROP TRIGGER IF EXISTS protect_admin_users_escalation ON public.admin_users;
--    DROP TRIGGER IF EXISTS enforce_platform_audit_actor ON public.platform_audit_logs;
--    DROP TRIGGER IF EXISTS prevent_platform_audit_mutation ON public.platform_audit_logs;
-- 2. Reaplicar apenas as políticas anteriores da migração
--    20261126040000_phase3_single_source_of_truth_and_prod_rls.sql caso necessário.
-- 3. NÃO reabrir o bucket support_attachments como público nem restaurar
--    credenciais hardcoded no frontend.
-- ==============================================================================
