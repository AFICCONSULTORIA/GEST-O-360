-- ==============================================================================
-- ETAPA 2 — BASE DE DADOS DA EDUCAÇÃO
-- Versão: 20261203050000
-- Objetivo:
--   1. RPC revisável `sync_education_enrollments_for_year` para matricular todos
--      os alunos reais de `education_students` no ano letivo 2026 e arquivar/limpar
--      as matrículas órfãs com backup automático.
--   2. Unificar o cadastro do aluno em `public.education_students` (adicionando
--      colunas de vínculo e gamificação e marcando `edu_students` como legada).
--   3. Garantir `institution_id NOT NULL` no conteúdo pedagógico (`edu_courses`,
--      `edu_modules`, `edu_lessons`, `edu_quiz_questions`), atribuindo `'inst_1'`
--      aos registros sem instituição.
--   4. Vincular `public.edu_staff` ao Supabase Auth (`user_id`), remover senhas
--      em texto plano da tabela e garantir política RLS para leitura do próprio perfil.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. UNIFICAÇÃO DO CADASTRO DO ALUNO EM public.education_students
-- ------------------------------------------------------------------------------
ALTER TABLE public.education_students
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS school_name TEXT,
  ADD COLUMN IF NOT EXISTS shift TEXT DEFAULT 'Matutino',
  ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coins INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS streak INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS streak_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_activity_date DATE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_education_students_user_id
  ON public.education_students (user_id)
  WHERE user_id IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'edu_students'
  ) THEN
    COMMENT ON TABLE public.edu_students IS
      'DEPRECATED (Etapa 2): cadastro oficial e gamificação unificados em public.education_students.';
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. CONTEÚDO PEDAGÓGICO SEMPRE COM institution_id (NUNCA NULO)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'edu_courses') THEN
    UPDATE public.edu_courses
    SET institution_id = 'inst_1'
    WHERE institution_id IS NULL OR trim(institution_id) = '';

    ALTER TABLE public.edu_courses
      ALTER COLUMN institution_id SET DEFAULT 'inst_1',
      ALTER COLUMN institution_id SET NOT NULL;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'edu_modules') THEN
    UPDATE public.edu_modules m
    SET institution_id = COALESCE(
      NULLIF(trim(m.institution_id), ''),
      (SELECT c.institution_id FROM public.edu_courses c WHERE c.id = m.course_id),
      'inst_1'
    )
    WHERE m.institution_id IS NULL OR trim(m.institution_id) = '';

    ALTER TABLE public.edu_modules
      ALTER COLUMN institution_id SET DEFAULT 'inst_1',
      ALTER COLUMN institution_id SET NOT NULL;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'edu_lessons') THEN
    UPDATE public.edu_lessons l
    SET institution_id = COALESCE(
      NULLIF(trim(l.institution_id), ''),
      (SELECT m.institution_id FROM public.edu_modules m WHERE m.id = l.module_id),
      'inst_1'
    )
    WHERE l.institution_id IS NULL OR trim(l.institution_id) = '';

    ALTER TABLE public.edu_lessons
      ALTER COLUMN institution_id SET DEFAULT 'inst_1',
      ALTER COLUMN institution_id SET NOT NULL;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'edu_quiz_questions') THEN
    UPDATE public.edu_quiz_questions q
    SET institution_id = COALESCE(
      NULLIF(trim(q.institution_id), ''),
      (SELECT l.institution_id FROM public.edu_lessons l WHERE l.id = q.lesson_id),
      'inst_1'
    )
    WHERE q.institution_id IS NULL OR trim(q.institution_id) = '';

    ALTER TABLE public.edu_quiz_questions
      ALTER COLUMN institution_id SET DEFAULT 'inst_1',
      ALTER COLUMN institution_id SET NOT NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. VÍNCULO DE PROFESSORES/COORDENADORES (edu_staff) COM SUPABASE AUTH
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'edu_staff') THEN
    ALTER TABLE public.edu_staff
      ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_edu_staff_user_id
      ON public.edu_staff (user_id)
      WHERE user_id IS NOT NULL;

    -- Garante institution_id preenchido em registros antigos de edu_staff
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'edu_staff' AND column_name = 'institution_id'
    ) THEN
      UPDATE public.edu_staff
      SET institution_id = 'inst_1'
      WHERE institution_id IS NULL OR trim(institution_id) = '';
    END IF;

    -- Remove obrigatoriedade e senhas em texto plano caso a coluna legada exista
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'edu_staff' AND column_name = 'password'
    ) THEN
      ALTER TABLE public.edu_staff ALTER COLUMN password DROP NOT NULL;
      UPDATE public.edu_staff SET password = NULL WHERE password IS NOT NULL;
    END IF;

    -- Garante que o professor autenticado consiga ler seu próprio perfil em edu_staff
    DROP POLICY IF EXISTS edu_staff_self_select ON public.edu_staff;
    CREATE POLICY edu_staff_self_select ON public.edu_staff
      FOR SELECT TO authenticated
      USING (
        user_id = (SELECT auth.uid())
        OR LOWER(email) = LOWER(COALESCE((SELECT auth.jwt()) ->> 'email', ''))
      );
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 4. TABELA DE ARQUIVO PARA MATRÍCULAS ÓRFÃS + RPC REVISÁVEL DE MATRÍCULA 2026
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.education_enrollments_orphans_archive (
  id UUID,
  institution_id TEXT,
  student_id UUID,
  student_name TEXT,
  school_id UUID,
  school_name TEXT,
  class_name TEXT,
  shift TEXT,
  academic_year INTEGER,
  status TEXT,
  origin_creche_queue_id UUID,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.education_enrollments_orphans_archive ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS edu_enrollments_orphans_admin_only ON public.education_enrollments_orphans_archive;
CREATE POLICY edu_enrollments_orphans_admin_only ON public.education_enrollments_orphans_archive
  FOR SELECT TO authenticated
  USING ((SELECT public.is_super_admin()));

CREATE OR REPLACE FUNCTION public.sync_education_enrollments_for_year(
  p_institution_id TEXT DEFAULT 'inst_1',
  p_academic_year INTEGER DEFAULT 2026,
  p_default_school_name TEXT DEFAULT 'Rede Municipal de Ensino',
  p_default_shift TEXT DEFAULT 'Matutino',
  p_archive_orphans BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_total_students INTEGER := 0;
  v_created INTEGER := 0;
  v_orphan_count INTEGER := 0;
  v_orphans_archived INTEGER := 0;
BEGIN
  IF auth.role() <> 'service_role'
     AND current_user NOT IN ('postgres', 'supabase_admin')
     AND NOT public.is_super_admin()
     AND NOT (
       public.is_tenant_admin()
       AND public.get_current_user_institution_id() = p_institution_id
     ) THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores podem sincronizar matrículas em lote.'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_total_students
  FROM public.education_students s
  WHERE s.institution_id = p_institution_id;

  SELECT COUNT(*) INTO v_orphan_count
  FROM public.education_enrollments e
  WHERE e.institution_id = p_institution_id
    AND NOT EXISTS (
      SELECT 1 FROM public.education_students s WHERE s.id = e.student_id
    );

  IF p_archive_orphans AND v_orphan_count > 0 THEN
    INSERT INTO public.education_enrollments_orphans_archive (
      id, institution_id, student_id, student_name, school_id, school_name,
      class_name, shift, academic_year, status, origin_creche_queue_id,
      created_at, updated_at
    )
    SELECT
      e.id, e.institution_id, e.student_id, e.student_name, e.school_id, e.school_name,
      e.class_name, e.shift, e.academic_year, e.status, e.origin_creche_queue_id,
      e.created_at, e.updated_at
    FROM public.education_enrollments e
    WHERE e.institution_id = p_institution_id
      AND NOT EXISTS (
        SELECT 1 FROM public.education_students s WHERE s.id = e.student_id
      );

    GET DIAGNOSTICS v_orphans_archived = ROW_COUNT;

    DELETE FROM public.education_enrollments e
    WHERE e.institution_id = p_institution_id
      AND NOT EXISTS (
        SELECT 1 FROM public.education_students s WHERE s.id = e.student_id
      );
  END IF;

  INSERT INTO public.education_enrollments (
    institution_id,
    student_id,
    student_name,
    school_name,
    class_name,
    shift,
    academic_year,
    status
  )
  SELECT
    s.institution_id,
    s.id,
    s.name,
    COALESCE(NULLIF(trim(s.school_name), ''), p_default_school_name),
    COALESCE(NULLIF(trim(s.class_name), ''), 'Turma a Definir'),
    COALESCE(NULLIF(trim(s.shift), ''), p_default_shift),
    p_academic_year,
    'matriculado'
  FROM public.education_students s
  WHERE s.institution_id = p_institution_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.education_enrollments e
      WHERE e.institution_id = s.institution_id
        AND e.student_id = s.id
        AND e.academic_year = p_academic_year
    );

  GET DIAGNOSTICS v_created = ROW_COUNT;

  RETURN jsonb_build_object(
    'institution_id', p_institution_id,
    'academic_year', p_academic_year,
    'total_students', v_total_students,
    'enrollments_created', v_created,
    'orphan_count_before', v_orphan_count,
    'orphans_archived', v_orphans_archived
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sync_education_enrollments_for_year(TEXT, INTEGER, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_education_enrollments_for_year(TEXT, INTEGER, TEXT, TEXT, BOOLEAN) TO authenticated, service_role;

-- Para executar a sincronização das matrículas 2026 após revisar a migração:
-- 1) Modo somente matrícula (mantém órfãs intactas):
--    SELECT public.sync_education_enrollments_for_year('inst_1', 2026, 'Rede Municipal de Ensino', 'Matutino', false);
-- 2) Modo completo (arquiva as 7 órfãs em education_enrollments_orphans_archive e matricula os 401 alunos):
--    SELECT public.sync_education_enrollments_for_year('inst_1', 2026, 'Rede Municipal de Ensino', 'Matutino', true);

NOTIFY pgrst, 'reload schema';
