-- ==============================================================================
-- MÓDULO: ARQUIVO MUNICIPAL — GOVERNANÇA NA NUVEM (LOCK, LIXEIRA, AUDITORIA E SESSÕES)
-- Versão: 20261208010000
-- Objetivo:
--   1. Persistir no Supabase o estado multiusuário de bloqueio de edição
--      (`locked_by_id`, `locked_by_name`, `locked_at`), soft-delete (`deleted_at`,
--      `deleted_by_id`, `deleted_by_name`) e metadados estendidos (`meta_json`).
--   2. Criar trilha de auditoria imutável (`institutional_drive_audit_logs`)
--      compartilhada entre todos os servidores da prefeitura (TCE / LAI / LGPD).
--   3. Registrar sessões temporárias do Google Docs/Planilhas
--      (`institutional_drive_edit_sessions`) para revogação automática após expiração.
-- ==============================================================================

-- 1. Colunas de governança em institutional_drive_files
ALTER TABLE public.institutional_drive_files
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by_id TEXT,
  ADD COLUMN IF NOT EXISTS deleted_by_name TEXT,
  ADD COLUMN IF NOT EXISTS locked_by_id TEXT,
  ADD COLUMN IF NOT EXISTS locked_by_name TEXT,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS meta_json JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_inst_drive_files_deleted
  ON public.institutional_drive_files (institution_id, deleted_at)
  WHERE deleted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inst_drive_files_locked
  ON public.institutional_drive_files (institution_id, locked_by_id)
  WHERE locked_by_id IS NOT NULL;

-- 2. Tabela de auditoria imutável do Arquivo Municipal
CREATE TABLE IF NOT EXISTS public.institutional_drive_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  file_id UUID REFERENCES public.institutional_drive_files(id) ON DELETE SET NULL,
  actor_id TEXT,
  actor_name TEXT NOT NULL DEFAULT 'Servidor Público',
  actor_dept TEXT NOT NULL DEFAULT 'Servidor Municipal',
  action TEXT NOT NULL,
  file_name TEXT NOT NULL,
  protocol TEXT,
  detail TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT 'Web · Gestão 360',
  is_denied BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inst_drive_audit_tenant_created
  ON public.institutional_drive_audit_logs (institution_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inst_drive_audit_file
  ON public.institutional_drive_audit_logs (institution_id, file_id)
  WHERE file_id IS NOT NULL;

ALTER TABLE public.institutional_drive_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.institutional_drive_audit_logs FROM PUBLIC, anon;
GRANT SELECT, INSERT ON TABLE public.institutional_drive_audit_logs TO authenticated;

DROP POLICY IF EXISTS "institutional_drive_audit_logs_tenant_strict" ON public.institutional_drive_audit_logs;
CREATE POLICY "institutional_drive_audit_logs_tenant_strict"
  ON public.institutional_drive_audit_logs
  FOR ALL
  TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

-- 3. Registro de sessões temporárias de edição Google Docs / Planilhas
CREATE TABLE IF NOT EXISTS public.institutional_drive_edit_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  drive_file_id TEXT NOT NULL,
  permission_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inst_drive_edit_sessions_active
  ON public.institutional_drive_edit_sessions (institution_id, expires_at)
  WHERE revoked_at IS NULL;

ALTER TABLE public.institutional_drive_edit_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.institutional_drive_edit_sessions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.institutional_drive_edit_sessions TO authenticated;

DROP POLICY IF EXISTS "institutional_drive_edit_sessions_tenant_strict" ON public.institutional_drive_edit_sessions;
CREATE POLICY "institutional_drive_edit_sessions_tenant_strict"
  ON public.institutional_drive_edit_sessions
  FOR ALL
  TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

NOTIFY pgrst, 'reload schema';
