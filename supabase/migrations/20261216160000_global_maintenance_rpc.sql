-- ============================================================================
-- RPC PÚBLICA DE STATUS DE MANUTENÇÃO GERAL DO SISTEMA (__all__)
-- Permite que visitantes não autenticados (anon) verifiquem se o sistema inteiro
-- está em manutenção geral, exibindo imediatamente o aviso de manutenção antes
-- mesmo da tela de login, sem expor registros internos da tabela.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_global_maintenance_status()
RETURNS TABLE (
  is_under_maintenance BOOLEAN,
  title TEXT,
  message TEXT,
  estimated_return TIMESTAMPTZ,
  target_institutions TEXT[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    m.is_under_maintenance,
    m.title,
    m.message,
    m.estimated_return,
    m.target_institutions
  FROM public.platform_module_maintenance AS m
  WHERE m.module_id = '__all__'
    AND m.is_under_maintenance = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_global_maintenance_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_global_maintenance_status() TO anon, authenticated;
