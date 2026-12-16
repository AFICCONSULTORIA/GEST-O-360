-- ============================================================================
-- RANKING TOP 3 DO MINI-GAME DA TELA DE MANUTENÇÃO
-- Armazena as melhores pontuações com nome do jogador (funciona tanto para
-- usuários autenticados quanto para visitantes na tela de manutenção geral).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.maintenance_minigame_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'global',
  player_name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 999999),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_maintenance_minigame_scores_ranking
  ON public.maintenance_minigame_scores (institution_id, score DESC, created_at ASC);

REVOKE ALL ON TABLE public.maintenance_minigame_scores FROM anon;
REVOKE ALL ON TABLE public.maintenance_minigame_scores FROM authenticated;
ALTER TABLE public.maintenance_minigame_scores ENABLE ROW LEVEL SECURITY;

-- Consulta segura do Top 3 (retorna apenas nome, pontuação e data)
CREATE OR REPLACE FUNCTION public.get_maintenance_minigame_top3(
  p_institution_id TEXT DEFAULT 'global'
)
RETURNS TABLE (
  id UUID,
  player_name TEXT,
  score INTEGER,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    s.id,
    s.player_name,
    s.score,
    s.created_at
  FROM public.maintenance_minigame_scores AS s
  WHERE s.institution_id = COALESCE(NULLIF(TRIM(p_institution_id), ''), 'global')
  ORDER BY s.score DESC, s.created_at ASC
  LIMIT 3;
$$;

-- Registro seguro de pontuação com sanitização de nome e limite de valor
CREATE OR REPLACE FUNCTION public.submit_maintenance_minigame_score(
  p_player_name TEXT,
  p_score INTEGER,
  p_institution_id TEXT DEFAULT 'global'
)
RETURNS TABLE (
  id UUID,
  player_name TEXT,
  score INTEGER,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
  v_inst TEXT;
  v_score INTEGER;
BEGIN
  v_name := LEFT(TRIM(REGEXP_REPLACE(COALESCE(p_player_name, ''), '\s+', ' ', 'g')), 40);
  v_inst := COALESCE(NULLIF(TRIM(p_institution_id), ''), 'global');
  v_score := LEAST(GREATEST(COALESCE(p_score, 0), 0), 999999);

  IF LENGTH(v_name) >= 2 AND v_score > 0 THEN
    INSERT INTO public.maintenance_minigame_scores (institution_id, player_name, score)
    VALUES (v_inst, v_name, v_score);
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.player_name,
    s.score,
    s.created_at
  FROM public.maintenance_minigame_scores AS s
  WHERE s.institution_id = v_inst
  ORDER BY s.score DESC, s.created_at ASC
  LIMIT 3;
END;
$$;

REVOKE ALL ON FUNCTION public.get_maintenance_minigame_top3(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_maintenance_minigame_score(TEXT, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_maintenance_minigame_top3(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_maintenance_minigame_score(TEXT, INTEGER, TEXT) TO anon, authenticated;
