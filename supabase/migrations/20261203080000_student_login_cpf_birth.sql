-- ==============================================================================
-- ETAPA 4B — LOGIN DO ALUNO POR CPF + DATA DE NASCIMENTO (VIA SERVIDOR)
-- Versão: 20261203080000
-- Objetivo:
--   Substituir o login por PIN do aluno por CPF + Data de Nascimento validados
--   exclusivamente no servidor (service_role) via RPC `verify_student_cpf_birth_login`.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.verify_student_cpf_birth_login(
  p_cpf TEXT,
  p_birth_date DATE,
  p_institution_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cpf_clean TEXT := regexp_replace(COALESCE(p_cpf, ''), '\D', '', 'g');
  v_student RECORD;
BEGIN
  IF length(v_cpf_clean) <> 11 OR p_birth_date IS NULL THEN
    RAISE EXCEPTION 'CPF ou data de nascimento inválido.' USING ERRCODE = '42501';
  END IF;

  SELECT
    id, user_id, institution_id, name, enrollment_code, class_name,
    school_name, shift, level, title, xp, coins, streak_count
  INTO v_student
  FROM public.education_students
  WHERE regexp_replace(COALESCE(cpf, ''), '\D', '', 'g') = v_cpf_clean
    AND birth_date = p_birth_date
    AND (p_institution_id IS NULL OR institution_id = p_institution_id)
  LIMIT 1;

  IF v_student.id IS NULL THEN
    RAISE EXCEPTION 'Aluno não encontrado. Confira o CPF e a data de nascimento.' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'id', v_student.id,
    'user_id', v_student.user_id,
    'institution_id', v_student.institution_id,
    'name', v_student.name,
    'enrollment_code', COALESCE(v_student.enrollment_code, ''),
    'class_name', COALESCE(v_student.class_name, ''),
    'school_name', COALESCE(v_student.school_name, ''),
    'shift', COALESCE(v_student.shift, ''),
    'level', COALESCE(v_student.level, 1),
    'title', COALESCE(v_student.title, 'Explorador Aprendiz'),
    'xp', COALESCE(v_student.xp, 0),
    'coins', COALESCE(v_student.coins, 0),
    'streak', COALESCE(v_student.streak_count, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verify_student_cpf_birth_login(TEXT, DATE, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_student_cpf_birth_login(TEXT, DATE, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
