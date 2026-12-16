-- ============================================================================
-- MANUTENÇÃO PROGRAMADA DE ABAS / MÓDULOS DO SISTEMA
-- Permite ao Superadmin colocar qualquer aba/módulo do Gestão 360 em modo de
-- manutenção com mensagem personalizada, previsão de retorno e escopo global
-- ou por município.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_module_maintenance (
  module_id TEXT PRIMARY KEY,
  is_under_maintenance BOOLEAN NOT NULL DEFAULT false,
  title TEXT NOT NULL DEFAULT 'Módulo em Manutenção',
  message TEXT NOT NULL DEFAULT 'Estamos realizando melhorias e ajustes técnicos nesta funcionalidade. Em breve ela estará disponível novamente.',
  estimated_return TIMESTAMPTZ,
  target_institutions TEXT[] NOT NULL DEFAULT '{}'::text[],
  allow_super_admin_bypass BOOLEAN NOT NULL DEFAULT true,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_platform_module_maintenance_active
  ON public.platform_module_maintenance (is_under_maintenance)
  WHERE is_under_maintenance = true;

REVOKE ALL ON TABLE public.platform_module_maintenance FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_module_maintenance TO authenticated;
ALTER TABLE public.platform_module_maintenance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS platform_module_maintenance_select ON public.platform_module_maintenance;
CREATE POLICY platform_module_maintenance_select
  ON public.platform_module_maintenance
  FOR SELECT TO authenticated
  USING ((SELECT public.is_super_admin()) OR is_under_maintenance = true);

DROP POLICY IF EXISTS platform_module_maintenance_super_admin_insert ON public.platform_module_maintenance;
CREATE POLICY platform_module_maintenance_super_admin_insert
  ON public.platform_module_maintenance
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_super_admin()));

DROP POLICY IF EXISTS platform_module_maintenance_super_admin_update ON public.platform_module_maintenance;
CREATE POLICY platform_module_maintenance_super_admin_update
  ON public.platform_module_maintenance
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

DROP POLICY IF EXISTS platform_module_maintenance_super_admin_delete ON public.platform_module_maintenance;
CREATE POLICY platform_module_maintenance_super_admin_delete
  ON public.platform_module_maintenance
  FOR DELETE TO authenticated
  USING ((SELECT public.is_super_admin()));
