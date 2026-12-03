-- ==============================================================================
-- ETAPA 4 — PORTAL DO ALUNO: AUTENTICAÇÃO SEGURA, MOEDAS ATÔMICAS E TRILHAS
-- Versão: 20261203070000
-- Objetivo:
--   1. Autenticação de alunos com PIN/senha em hash bcrypt (`pin_hash` via pgcrypto)
--      + troca obrigatória no primeiro acesso (`must_change_pin`).
--   2. RPCs seguras (sem GRANT TO anon):
--      - `set_student_pin_hash`
--      - `verify_student_pin_login`
--      - `spend_student_coins` (atômica no servidor, sem saldo negativo)
--      - `get_student_courses_for_class` (filtra trilhas por turma e instituição no servidor)
--   3. Política RLS para o aluno autenticado (`user_id = auth.uid()`) ler seu próprio perfil.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. COLUNAS DE PIN HASH E PRIMEIRO ACESSO EM public.education_students
-- ------------------------------------------------------------------------------
ALTER TABLE public.education_students
  ADD COLUMN IF NOT EXISTS pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS must_change_pin BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS pin_updated_at TIMESTAMPTZ;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'education_students' AND column_name = 'password'
  ) THEN
    ALTER TABLE public.education_students ALTER COLUMN password DROP NOT NULL;
    UPDATE public.education_students SET password = NULL WHERE password IS NOT NULL;
  END IF;
END $$;

DROP POLICY IF EXISTS education_students_self_select ON public.education_students;
CREATE POLICY education_students_self_select ON public.education_students
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- ------------------------------------------------------------------------------
-- 2. RPC: DEFINIR/ATUALIZAR PIN COM BCRYPT (USADA NO PROVISIONAMENTO E TROCA)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_student_pin_hash(
  p_student_id UUID,
  p_pin TEXT,
  p_must_change BOOLEAN DEFAULT true
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_clean_pin TEXT := trim(COALESCE(p_pin, ''));
  v_student RECORD;
BEGIN
  IF p_student_id IS NULL OR length(v_clean_pin) < 4 OR length(v_clean_pin) > 32 THEN
    RAISE EXCEPTION 'O PIN/senha do aluno deve ter entre 4 e 32 caracteres.';
  END IF;

  SELECT id, institution_id, user_id INTO v_student
  FROM public.education_students
  WHERE id = p_student_id;

  IF v_student.id IS NULL THEN
    RAISE EXCEPTION 'Aluno não encontrado.';
  END IF;

  IF auth.role() <> 'service_role'
     AND NOT public.is_super_admin()
     AND v_student.user_id IS DISTINCT FROM auth.uid()
     AND COALESCE(public.get_current_user_institution_id(), '') <> v_student.institution_id THEN
    RAISE EXCEPTION 'Acesso negado para alterar o PIN deste aluno.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.education_students
  SET
    pin_hash = crypt(v_clean_pin, gen_salt('bf')),
    must_change_pin = COALESCE(p_must_change, false),
    pin_updated_at = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_student_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_student_pin_hash(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_student_pin_hash(UUID, TEXT, BOOLEAN) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. RPC: VERIFICAÇÃO DE LOGIN DO ALUNO (MATRÍCULA + PIN BCRYPT NO SERVIDOR)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_student_pin_login(
  p_enrollment_code TEXT,
  p_pin TEXT,
  p_institution_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_code TEXT := UPPER(trim(COALESCE(p_enrollment_code, '')));
  v_pin TEXT := trim(COALESCE(p_pin, ''));
  v_student RECORD;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
    RAISE EXCEPTION 'Acesso restrito ao servidor de autenticação.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' OR length(v_pin) < 4 THEN
    RAISE EXCEPTION 'Matrícula ou PIN inválido.' USING ERRCODE = '42501';
  END IF;

  SELECT
    id, user_id, institution_id, name, enrollment_code, class_name,
    school_name, shift, level, title, xp, coins, streak_count,
    pin_hash, must_change_pin
  INTO v_student
  FROM public.education_students
  WHERE UPPER(trim(COALESCE(enrollment_code, ''))) = v_code
    AND (p_institution_id IS NULL OR institution_id = p_institution_id)
  LIMIT 1;

  IF v_student.id IS NULL OR v_student.pin_hash IS NULL THEN
    RAISE EXCEPTION 'Matrícula não encontrada ou sem PIN ativo.' USING ERRCODE = '42501';
  END IF;

  IF crypt(v_pin, v_student.pin_hash) <> v_student.pin_hash THEN
    RAISE EXCEPTION 'PIN incorreto.' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'id', v_student.id,
    'user_id', v_student.user_id,
    'institution_id', v_student.institution_id,
    'name', v_student.name,
    'enrollment_code', v_student.enrollment_code,
    'class_name', COALESCE(v_student.class_name, ''),
    'school_name', COALESCE(v_student.school_name, ''),
    'shift', COALESCE(v_student.shift, ''),
    'level', COALESCE(v_student.level, 1),
    'title', COALESCE(v_student.title, 'Explorador Aprendiz'),
    'xp', COALESCE(v_student.xp, 0),
    'coins', COALESCE(v_student.coins, 0),
    'streak', COALESCE(v_student.streak_count, 0),
    'must_change_pin', COALESCE(v_student.must_change_pin, false)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_student_pin_login(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_student_pin_login(TEXT, TEXT, TEXT) TO service_role;

-- ------------------------------------------------------------------------------
-- 4. RPC ATÔMICA: GASTAR MOEDAS DO ALUNO AUTENTICADO (SEM SALDO NEGATIVO)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.spend_student_coins(
  p_cost INTEGER,
  p_item_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_student_id UUID;
  v_remaining INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticação obrigatória para usar moedas.' USING ERRCODE = '42501';
  END IF;

  IF p_cost IS NULL OR p_cost <= 0 THEN
    RAISE EXCEPTION 'Custo inválido.';
  END IF;

  UPDATE public.education_students
  SET
    coins = coins - p_cost,
    updated_at = timezone('utc'::text, now())
  WHERE user_id = v_uid
    AND coins >= p_cost
  RETURNING id, coins INTO v_student_id, v_remaining;

  IF v_student_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Saldo insuficiente ou perfil de aluno não vinculado.'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'student_id', v_student_id,
    'remaining_coins', v_remaining,
    'item_code', p_item_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.spend_student_coins(INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_student_coins(INTEGER, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. RPC: TRILHAS/CURSOS FILTRADOS POR TURMA E INSTITUIÇÃO NO SERVIDOR
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_student_courses_for_class()
RETURNS SETOF public.edu_courses
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_inst TEXT;
  v_class TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  SELECT
    s.institution_id,
    COALESCE(
      (
        SELECT e.class_name
        FROM public.education_enrollments e
        WHERE e.student_id = s.id AND e.status = 'matriculado'
        ORDER BY e.academic_year DESC, e.created_at DESC
        LIMIT 1
      ),
      s.class_name,
      ''
    )
  INTO v_inst, v_class
  FROM public.education_students s
  WHERE s.user_id = v_uid
  LIMIT 1;

  IF v_inst IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT c.*
  FROM public.edu_courses c
  WHERE c.institution_id = v_inst
    AND (
      c.target_classes IS NULL
      OR cardinality(c.target_classes) = 0
      OR (v_class <> '' AND v_class = ANY(c.target_classes))
    )
  ORDER BY c.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_courses_for_class() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_courses_for_class() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
