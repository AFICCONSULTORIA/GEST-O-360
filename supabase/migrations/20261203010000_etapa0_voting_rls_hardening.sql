-- ==============================================================================
-- ETAPA 0.1 — HARDENING DE RLS DA VOTAÇÃO ESCOLAR (`edu_voting_*`)
-- Versão: 20261203010000
-- ATENÇÃO: Execute o script de backup em `docs/ETAPA0-BACKUP-E-VERIFICACAO.md`
--          ANTES de aplicar esta migração em produção.
--
-- Objetivo:
--   1. Remover as 8 políticas antigas e permissivas (USING true / ALL public)
--      que anulavam as políticas restritivas via OR em produção.
--   2. Reforçar `edu_voting_votes_eligible_ballot_insert` exigindo status = 'open'
--      estrito (sem fallback COALESCE para 'open') na eleição e na escola.
--   3. Preservar as políticas seguras `*_tenant_write`, `*_tenant_admin`,
--      `*_anon_open_select` e `*_anon_active_select` com padrão InitPlan.
-- ==============================================================================

-- 1. Remover as 8 políticas antigas permissivas
DROP POLICY IF EXISTS "Acesso registro e gerenciamento votos" ON public.edu_voting_votes;
DROP POLICY IF EXISTS "Acesso público leitura votos apuração" ON public.edu_voting_votes;

DROP POLICY IF EXISTS "Acesso gerenciamento eleições" ON public.edu_voting_elections;
DROP POLICY IF EXISTS "Acesso público leitura eleições" ON public.edu_voting_elections;

DROP POLICY IF EXISTS "Acesso gerenciamento candidatos" ON public.edu_voting_candidates;
DROP POLICY IF EXISTS "Acesso público leitura candidatos" ON public.edu_voting_candidates;

DROP POLICY IF EXISTS "Acesso gerenciamento escolas votação" ON public.edu_voting_schools;
DROP POLICY IF EXISTS "Acesso público leitura escolas votação" ON public.edu_voting_schools;

-- 2. Garantir RLS habilitado e revogar acesso direto indevido
ALTER TABLE IF EXISTS public.edu_voting_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.edu_voting_elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.edu_voting_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.edu_voting_schools ENABLE ROW LEVEL SECURITY;

-- 3. Reforçar a política de inserção de voto anônimo (somente eleição e escola estritamente 'open')
DROP POLICY IF EXISTS "edu_voting_votes_eligible_ballot_insert" ON public.edu_voting_votes;
CREATE POLICY "edu_voting_votes_eligible_ballot_insert"
  ON public.edu_voting_votes
  FOR INSERT
  TO anon
  WITH CHECK (
    length(regexp_replace(COALESCE(voter_cpf_clean, ''), '\D', '', 'g')) = 11
    AND regexp_replace(COALESCE(voter_cpf_clean, ''), '\D', '', 'g') !~ '^0+$'
    AND length(trim(COALESCE(candidate_id, ''))) BETWEEN 1 AND 120
    AND length(trim(COALESCE(receipt_code, ''))) BETWEEN 4 AND 80
    AND EXISTS (
      SELECT 1
      FROM public.edu_voting_elections e
      WHERE e.id = edu_voting_votes.election_id
        AND e.status = 'open'
    )
    AND EXISTS (
      SELECT 1
      FROM public.edu_voting_schools s
      WHERE s.id = edu_voting_votes.school_id
        AND s.voting_status = 'open'
    )
  );

-- 4. Garantir políticas de gestão por tenant com InitPlan
DROP POLICY IF EXISTS "edu_voting_votes_tenant_admin" ON public.edu_voting_votes;
CREATE POLICY "edu_voting_votes_tenant_admin"
  ON public.edu_voting_votes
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

DROP POLICY IF EXISTS "edu_voting_elections_tenant_write" ON public.edu_voting_elections;
CREATE POLICY "edu_voting_elections_tenant_write"
  ON public.edu_voting_elections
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

DROP POLICY IF EXISTS "edu_voting_candidates_tenant_write" ON public.edu_voting_candidates;
CREATE POLICY "edu_voting_candidates_tenant_write"
  ON public.edu_voting_candidates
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

DROP POLICY IF EXISTS "edu_voting_schools_tenant_write" ON public.edu_voting_schools;
CREATE POLICY "edu_voting_schools_tenant_write"
  ON public.edu_voting_schools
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

-- Leitura anônima restrita apenas a eleições/escolas abertas e candidatos ativos
DROP POLICY IF EXISTS "edu_voting_elections_anon_open_select" ON public.edu_voting_elections;
CREATE POLICY "edu_voting_elections_anon_open_select"
  ON public.edu_voting_elections
  FOR SELECT
  TO anon
  USING (status = 'open');

DROP POLICY IF EXISTS "edu_voting_schools_anon_open_select" ON public.edu_voting_schools;
CREATE POLICY "edu_voting_schools_anon_open_select"
  ON public.edu_voting_schools
  FOR SELECT
  TO anon
  USING (voting_status = 'open');

DROP POLICY IF EXISTS "edu_voting_candidates_anon_active_select" ON public.edu_voting_candidates;
CREATE POLICY "edu_voting_candidates_anon_active_select"
  ON public.edu_voting_candidates
  FOR SELECT
  TO anon
  USING (
    COALESCE(active, true) = true
    AND EXISTS (
      SELECT 1
      FROM public.edu_voting_elections e
      WHERE e.id = edu_voting_candidates.election_id
        AND e.status = 'open'
    )
  );

NOTIFY pgrst, 'reload schema';
