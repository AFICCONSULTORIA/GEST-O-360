-- ==============================================================================
-- PRONTIDÃO ESCOLA PILOTO — GAMIFICAÇÃO PERSISTENTE NO SUPABASE (PORTAL DO ALUNO)
-- Versão: 20261221120000
-- Objetivo:
--   1. Persistir avatar, inventário, escudos de ofensiva e datas de atividade em
--      `public.education_students` (sincronizado entre celular e computador).
--   2. RPCs atômicas seguras (SECURITY DEFINER, sem GRANT TO anon):
--      - `purchase_student_store_item` (compra de avatar ou escudo sem saldo negativo)
--      - `equip_student_avatar` (equipa avatar já adquirido no inventário)
--      - `record_student_daily_activity` (registra dia de estudo e calcula ofensiva)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. COLUNAS DE GAMIFICAÇÃO E PREFERÊNCIAS EM public.education_students
-- ------------------------------------------------------------------------------
ALTER TABLE public.education_students
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS inventory TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS streak_freezes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS activity_dates TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

-- ------------------------------------------------------------------------------
-- 2. RPC ATÔMICA: COMPRA DE ITEM NA LOJA DO ALUNO (AVATAR OU ESCUDO DE OFENSIVA)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purchase_student_store_item(
  p_item_id TEXT,
  p_price INTEGER,
  p_item_type TEXT,
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item_id TEXT := trim(COALESCE(p_item_id, ''));
  v_item_type TEXT := lower(trim(COALESCE(p_item_type, '')));
  v_student RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória para usar a loja.' USING ERRCODE = '42501';
  END IF;

  IF p_price IS NULL OR p_price <= 0 OR p_price > 100000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Preço inválido.');
  END IF;

  IF v_item_type NOT IN ('avatar', 'freeze') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tipo de item inválido.');
  END IF;

  IF v_item_type = 'avatar' AND v_item_id = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Identificador do avatar obrigatório.');
  END IF;

  IF v_item_type = 'avatar' THEN
    SELECT id, coins, inventory, avatar_url, streak_freezes
    INTO v_student
    FROM public.education_students
    WHERE user_id = v_uid
    FOR UPDATE;

    IF v_student.id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Perfil de aluno não vinculado.');
    END IF;

    IF v_item_id = ANY(COALESCE(v_student.inventory, '{}'::TEXT[])) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Você já possui este avatar.');
    END IF;

    IF COALESCE(v_student.coins, 0) < p_price THEN
      RETURN jsonb_build_object('success', false, 'error', 'Saldo insuficiente de moedas.');
    END IF;

    UPDATE public.education_students
    SET
      coins = coins - p_price,
      inventory = array_append(COALESCE(inventory, '{}'::TEXT[]), v_item_id),
      avatar_url = COALESCE(NULLIF(trim(COALESCE(p_avatar_url, '')), ''), avatar_url),
      updated_at = timezone('utc'::text, now())
    WHERE id = v_student.id
    RETURNING coins, inventory, avatar_url, streak_freezes
    INTO v_student.coins, v_student.inventory, v_student.avatar_url, v_student.streak_freezes;

    RETURN jsonb_build_object(
      'success', true,
      'coins', v_student.coins,
      'inventory', v_student.inventory,
      'avatar_url', COALESCE(v_student.avatar_url, ''),
      'streak_freezes', v_student.streak_freezes
    );
  END IF;

  -- Tipo 'freeze' (Escudo de Sequência)
  UPDATE public.education_students
  SET
    coins = coins - p_price,
    streak_freezes = COALESCE(streak_freezes, 0) + 1,
    updated_at = timezone('utc'::text, now())
  WHERE user_id = v_uid
    AND COALESCE(coins, 0) >= p_price
  RETURNING id, coins, inventory, avatar_url, streak_freezes
  INTO v_student;

  IF v_student.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Saldo insuficiente ou perfil não vinculado.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'coins', v_student.coins,
    'inventory', COALESCE(v_student.inventory, '{}'::TEXT[]),
    'avatar_url', COALESCE(v_student.avatar_url, ''),
    'streak_freezes', v_student.streak_freezes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_student_store_item(TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_student_store_item(TEXT, INTEGER, TEXT, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. RPC ATÔMICA: EQUIPAR AVATAR DO INVENTÁRIO DO ALUNO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.equip_student_avatar(
  p_item_id TEXT,
  p_avatar_url TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item_id TEXT := trim(COALESCE(p_item_id, ''));
  v_student RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória para alterar o avatar.' USING ERRCODE = '42501';
  END IF;

  SELECT id, inventory
  INTO v_student
  FROM public.education_students
  WHERE user_id = v_uid;

  IF v_student.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Perfil de aluno não vinculado.');
  END IF;

  IF v_item_id <> '' AND NOT (v_item_id = ANY(COALESCE(v_student.inventory, '{}'::TEXT[]))) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Avatar não encontrado no seu inventário.');
  END IF;

  UPDATE public.education_students
  SET
    avatar_url = NULLIF(trim(COALESCE(p_avatar_url, '')), ''),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_student.id;

  RETURN jsonb_build_object(
    'success', true,
    'avatar_url', COALESCE(NULLIF(trim(COALESCE(p_avatar_url, '')), ''), '')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.equip_student_avatar(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equip_student_avatar(TEXT, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. RPC ATÔMICA: REGISTRAR ATIVIDADE DIÁRIA E OFENSIVA DO ALUNO
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_student_daily_activity(
  p_activity_date TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_date_str TEXT := trim(COALESCE(p_activity_date, ''));
  v_target_date DATE;
  v_last_date DATE;
  v_diff INTEGER;
  v_student RECORD;
  v_new_streak INTEGER;
  v_new_freezes INTEGER;
  v_dates TEXT[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória para registrar atividade.' USING ERRCODE = '42501';
  END IF;

  IF v_date_str !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Data de atividade inválida.');
  END IF;

  v_target_date := v_date_str::DATE;

  SELECT id, streak_count, streak_freezes, last_activity_date, activity_dates
  INTO v_student
  FROM public.education_students
  WHERE user_id = v_uid
  FOR UPDATE;

  IF v_student.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Perfil de aluno não vinculado.');
  END IF;

  v_dates := COALESCE(v_student.activity_dates, '{}'::TEXT[]);
  IF v_date_str = ANY(v_dates) THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_recorded', true,
      'streak_count', COALESCE(v_student.streak_count, 0),
      'streak_freezes', COALESCE(v_student.streak_freezes, 0),
      'activity_dates', v_dates,
      'last_activity_date', v_student.last_activity_date
    );
  END IF;

  v_new_freezes := COALESCE(v_student.streak_freezes, 0);
  v_new_streak := COALESCE(v_student.streak_count, 0);

  IF v_student.last_activity_date IS NOT NULL AND v_student.last_activity_date ~ '^\d{4}-\d{2}-\d{2}$' THEN
    v_last_date := v_student.last_activity_date::DATE;
    v_diff := v_target_date - v_last_date;
    IF v_diff = 1 THEN
      v_new_streak := v_new_streak + 1;
    ELSIF v_diff = 2 AND v_new_freezes > 0 THEN
      v_new_freezes := v_new_freezes - 1;
      v_new_streak := v_new_streak + 1;
    ELSIF v_diff <= 0 THEN
      v_new_streak := GREATEST(v_new_streak, 1);
    ELSE
      v_new_streak := 1;
    END IF;
  ELSE
    v_new_streak := GREATEST(v_new_streak, 0) + 1;
  END IF;

  v_dates := array_append(v_dates, v_date_str);
  IF cardinality(v_dates) > 60 THEN
    v_dates := v_dates[(cardinality(v_dates) - 59):cardinality(v_dates)];
  END IF;

  UPDATE public.education_students
  SET
    streak_count = v_new_streak,
    streak_freezes = v_new_freezes,
    last_activity_date = v_date_str,
    activity_dates = v_dates,
    updated_at = timezone('utc'::text, now())
  WHERE id = v_student.id;

  RETURN jsonb_build_object(
    'success', true,
    'already_recorded', false,
    'streak_count', v_new_streak,
    'streak_freezes', v_new_freezes,
    'activity_dates', v_dates,
    'last_activity_date', v_date_str
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_student_daily_activity(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_student_daily_activity(TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
