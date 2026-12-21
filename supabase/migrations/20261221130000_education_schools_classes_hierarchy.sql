-- ==============================================================================
-- HIERARQUIA MULTI-TENANT DE EDUCAÇÃO: MUNICÍPIO -> ESCOLA -> TURMA -> ALUNO/DOCENTE
-- Versão: 20261221130000
-- Objetivo:
--   1. Consolidar `public.edu_schools` como fonte única de escolas por município (`institution_id`).
--   2. Criar tabela oficial `public.edu_classes` (Turmas vinculadas à escola e ano letivo)
--      com chave única (institution_id, school_id, name, academic_year) para impedir
--      mistura de turmas homônimas entre escolas ou municípios distintos.
--   3. Vincular `school_id` e `class_id` em `education_students`, `education_enrollments`
--      e `edu_staff`, preservando retrocompatibilidade com `school_name`/`class_name`.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENRIQUECER public.edu_schools (FONTE ÚNICA DE ESCOLAS POR MUNICÍPIO)
-- ------------------------------------------------------------------------------
ALTER TABLE public.edu_schools
  ADD COLUMN IF NOT EXISTS inep_code TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ativa';

CREATE INDEX IF NOT EXISTS idx_edu_schools_institution
  ON public.edu_schools (institution_id, name);

ALTER TABLE public.edu_schools ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS edu_schools_staff_select ON public.edu_schools;
CREATE POLICY edu_schools_staff_select ON public.edu_schools
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.edu_staff st
      WHERE st.user_id = (SELECT auth.uid())
        AND st.institution_id = edu_schools.institution_id
        AND st.status <> 'inactive'
    )
  );

-- ------------------------------------------------------------------------------
-- 2. CRIAR TABELA OFICIAL public.edu_classes (TURMAS POR ESCOLA E ANO LETIVO)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.edu_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL,
  school_id UUID NOT NULL REFERENCES public.edu_schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'Ensino Fundamental',
  shift TEXT NOT NULL DEFAULT 'Matutino',
  academic_year INTEGER NOT NULL DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER,
  inep_code TEXT,
  capacity INTEGER,
  status TEXT NOT NULL DEFAULT 'ativa',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT edu_classes_unique_per_school_year UNIQUE (institution_id, school_id, name, academic_year)
);

CREATE INDEX IF NOT EXISTS idx_edu_classes_tenant_school_year
  ON public.edu_classes (institution_id, school_id, academic_year);

CREATE INDEX IF NOT EXISTS idx_edu_classes_school_id
  ON public.edu_classes (school_id);

ALTER TABLE public.edu_classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS edu_classes_tenant_strict ON public.edu_classes;
CREATE POLICY edu_classes_tenant_strict ON public.edu_classes
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

DROP POLICY IF EXISTS edu_classes_staff_select ON public.edu_classes;
CREATE POLICY edu_classes_staff_select ON public.edu_classes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.edu_staff st
      WHERE st.user_id = (SELECT auth.uid())
        AND st.institution_id = edu_classes.institution_id
        AND st.status <> 'inactive'
    )
  );

-- ------------------------------------------------------------------------------
-- 3. CHAVES ESTRANGEIRAS OPCIONAIS EM ALUNOS, MATRÍCULAS E CORPO DOCENTE
-- ------------------------------------------------------------------------------
ALTER TABLE public.education_students
  ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.edu_schools(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.edu_classes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_education_students_tenant_school_class
  ON public.education_students (institution_id, school_id, class_id);

ALTER TABLE public.education_enrollments
  ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.edu_classes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_education_enrollments_tenant_school_class
  ON public.education_enrollments (institution_id, school_id, class_id);

ALTER TABLE public.edu_staff
  ADD COLUMN IF NOT EXISTS school_id UUID REFERENCES public.edu_schools(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_edu_staff_tenant_school
  ON public.edu_staff (institution_id, school_id);

NOTIFY pgrst, 'reload schema';
