-- ==============================================================================
-- RLS DE MENOR PRIVILÉGIO PARA PROFESSORES/COORDENADORES (edu_staff)
-- Versão: 20261221170000
-- Objetivo:
--   1. Criar função `public.get_education_staff_institution_id()` que retorna a
--      `institution_id` do educador ativo (`edu_staff.user_id = auth.uid()`).
--      NÃO altera `get_current_user_institution_id()` global, garantindo que
--      professores puros NÃO ganhem acesso a tabelas de Finanças, Frotas, RH ou Admin.
--   2. Conceder políticas RLS isoladas por `institution_id` exclusivamente nas
--      tabelas operacionais do módulo de Educação para contas `edu_staff`.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. FUNÇÃO AUXILIAR ISOLADA PARA DOCENTES (SECURITY DEFINER + search_path)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_education_staff_institution_id()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_inst TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  -- Fonte rápida opcional gravada no servidor em app_metadata
  v_inst := NULLIF(trim(COALESCE(auth.jwt() -> 'app_metadata' ->> 'edu_institution_id', '')), '');
  IF v_inst IS NOT NULL THEN
    RETURN v_inst;
  END IF;

  SELECT NULLIF(trim(st.institution_id), '')
  INTO v_inst
  FROM public.edu_staff st
  WHERE st.user_id = v_uid
    AND st.status <> 'inactive'
  LIMIT 1;

  RETURN v_inst;
END;
$$;

REVOKE ALL ON FUNCTION public.get_education_staff_institution_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_education_staff_institution_id() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. POLÍTICAS RLS DE LEITURA PARA ALUNOS E MATRÍCULAS (MESMA INSTITUIÇÃO)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS education_students_staff_select ON public.education_students;
CREATE POLICY education_students_staff_select ON public.education_students
  FOR SELECT TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS education_enrollments_staff_select ON public.education_enrollments;
CREATE POLICY education_enrollments_staff_select ON public.education_enrollments
  FOR SELECT TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()));

-- ------------------------------------------------------------------------------
-- 3. POLÍTICAS RLS OPERACIONAIS PARA DIÁRIO, CHAMADA, SAEB, AVISOS E INTERVENÇÃO
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS education_class_diary_staff_rw ON public.education_class_diary;
CREATE POLICY education_class_diary_staff_rw ON public.education_class_diary
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS education_attendance_staff_rw ON public.education_attendance;
CREATE POLICY education_attendance_staff_rw ON public.education_attendance
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS education_proficiencies_staff_rw ON public.education_proficiencies;
CREATE POLICY education_proficiencies_staff_rw ON public.education_proficiencies
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS education_announcements_staff_rw ON public.education_announcements;
CREATE POLICY education_announcements_staff_rw ON public.education_announcements
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS education_intervention_plans_staff_rw ON public.education_intervention_plans;
CREATE POLICY education_intervention_plans_staff_rw ON public.education_intervention_plans
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

-- ------------------------------------------------------------------------------
-- 4. POLÍTICAS RLS PARA TRILHAS, MÓDULOS, AULAS E QUIZZES
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS edu_courses_staff_rw ON public.edu_courses;
CREATE POLICY edu_courses_staff_rw ON public.edu_courses
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS edu_modules_staff_rw ON public.edu_modules;
CREATE POLICY edu_modules_staff_rw ON public.edu_modules
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS edu_lessons_staff_rw ON public.edu_lessons;
CREATE POLICY edu_lessons_staff_rw ON public.edu_lessons
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

DROP POLICY IF EXISTS edu_quiz_questions_staff_rw ON public.edu_quiz_questions;
CREATE POLICY edu_quiz_questions_staff_rw ON public.edu_quiz_questions
  FOR ALL TO authenticated
  USING (institution_id = (SELECT public.get_education_staff_institution_id()))
  WITH CHECK (institution_id = (SELECT public.get_education_staff_institution_id()));

NOTIFY pgrst, 'reload schema';
