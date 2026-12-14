-- ====================================================================
-- Remanejamento de Saldos: Separação por Competência Mensal (YYYY-MM)
-- Permite histórico mensal independente de saldos de origem, demandas
-- de destino e alocações realizadas, preservando os registros atuais
-- na competência vigente.
-- ====================================================================

ALTER TABLE public.fin_remanejamento_origens
  ADD COLUMN IF NOT EXISTS competence_month TEXT NOT NULL DEFAULT to_char(timezone('America/Sao_Paulo', now()), 'YYYY-MM');

ALTER TABLE public.fin_remanejamento_destinos
  ADD COLUMN IF NOT EXISTS competence_month TEXT NOT NULL DEFAULT to_char(timezone('America/Sao_Paulo', now()), 'YYYY-MM');

ALTER TABLE public.fin_remanejamento_alocacoes
  ADD COLUMN IF NOT EXISTS competence_month TEXT NOT NULL DEFAULT to_char(timezone('America/Sao_Paulo', now()), 'YYYY-MM');

CREATE INDEX IF NOT EXISTS idx_fin_remanejamento_origens_inst_month
  ON public.fin_remanejamento_origens(institution_id, competence_month);

CREATE INDEX IF NOT EXISTS idx_fin_remanejamento_destinos_inst_month
  ON public.fin_remanejamento_destinos(institution_id, competence_month);

CREATE INDEX IF NOT EXISTS idx_fin_remanejamento_alocacoes_inst_month
  ON public.fin_remanejamento_alocacoes(institution_id, competence_month);
