-- ====================================================================
-- FIX: Remanejamento de Saldos - Multi-tenancy (institution_id)
-- Corrige registros legados salvos com institution_id = 'default' (antes
-- do envio explícito de institution_id no frontend) e adiciona índices
-- por institution_id para consultas com RLS estrito.
-- ====================================================================

UPDATE public.fin_remanejamento_origens
SET institution_id = 'inst_1'
WHERE institution_id IS NULL OR institution_id = 'default';

UPDATE public.fin_remanejamento_destinos
SET institution_id = 'inst_1'
WHERE institution_id IS NULL OR institution_id = 'default';

UPDATE public.fin_remanejamento_alocacoes
SET institution_id = 'inst_1'
WHERE institution_id IS NULL OR institution_id = 'default';

CREATE INDEX IF NOT EXISTS idx_fin_remanejamento_origens_inst
  ON public.fin_remanejamento_origens(institution_id);

CREATE INDEX IF NOT EXISTS idx_fin_remanejamento_destinos_inst
  ON public.fin_remanejamento_destinos(institution_id);

CREATE INDEX IF NOT EXISTS idx_fin_remanejamento_alocacoes_inst
  ON public.fin_remanejamento_alocacoes(institution_id);
