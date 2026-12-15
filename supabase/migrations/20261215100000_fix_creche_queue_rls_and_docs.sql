-- ============================================================================
-- FIX: Fila Única CMEI (creche_waiting_queue + creche_settings)
-- 1. Adiciona coluna required_documents (JSONB) em creche_settings para edição
--    dos documentos exigidos diretamente pelo módulo de Educação.
-- 2. Corrige RLS de creche_waiting_queue para incluir is_super_admin() na
--    gestão autenticada e permitir SELECT público (transparência TAC-MP) para
--    registros com status 'aguardando' ou 'convocado'.
-- ============================================================================

ALTER TABLE public.creche_settings
  ADD COLUMN IF NOT EXISTS required_documents JSONB NOT NULL DEFAULT '[
    "Certidão de Nascimento da criança",
    "Carteira de Vacinação atualizada",
    "Comprovante de Residência recente",
    "Comprovante de Renda/Trabalho",
    "Cartão do SUS da criança",
    "Comprovante do NIS / CadÚnico",
    "RG e CPF dos pais ou responsáveis",
    "Laudo médico (se houver deficiência)"
  ]'::jsonb;

GRANT SELECT ON TABLE public.creche_waiting_queue TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.creche_waiting_queue TO authenticated;
ALTER TABLE public.creche_waiting_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant isolation creche_waiting_queue" ON public.creche_waiting_queue;
DROP POLICY IF EXISTS "creche_waiting_queue_public_select" ON public.creche_waiting_queue;
DROP POLICY IF EXISTS "creche_waiting_queue_tenant_write" ON public.creche_waiting_queue;

CREATE POLICY "creche_waiting_queue_public_select"
  ON public.creche_waiting_queue
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('aguardando', 'convocado'));

CREATE POLICY "creche_waiting_queue_tenant_write"
  ON public.creche_waiting_queue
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
