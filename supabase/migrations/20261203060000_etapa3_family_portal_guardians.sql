-- ==============================================================================
-- ETAPA 3 — PORTAL DOS PAIS (FAMÍLIA & ESCOLA): RESPONSÁVEIS, CÓDIGO E SESSÃO
-- Versão: 20261203060000
-- Objetivo (Decisão D2 — padrão recomendado):
--   1. Tabelas `education_guardians`, `education_guardian_students` (N:N),
--      `education_guardian_activation_codes` (uso único + validade) e
--      `education_guardian_sessions` (token revogável com expiração).
--   2. RPCs seguras (sem GRANT TO anon — invocadas via endpoint server-side):
--      - `generate_guardian_activation_code` (escola gera código único)
--      - `activate_guardian_access` (código + CPF da criança -> cria PIN + sessão)
--      - `login_guardian_session` (CPF do responsável + PIN -> sessão 12h + filhos)
--      - `revoke_guardian_session` ("Sair deste aparelho" revoga no servidor)
--      - `get_guardian_student_portal` (valida sessão + vínculo e retorna dados reais)
--      - `acknowledge_guardian_announcement` ("Ciente" autenticado por sessão)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. TABELAS DE RESPONSÁVEIS, VÍNCULOS, CÓDIGOS DE ATIVAÇÃO E SESSÕES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.education_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  cpf_clean TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  pin_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'bloqueado', 'inativo')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (institution_id, cpf_clean)
);

CREATE TABLE IF NOT EXISTS public.education_guardian_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL,
  guardian_id UUID NOT NULL REFERENCES public.education_guardians(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.education_students(id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Responsável',
  is_primary BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (guardian_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.education_guardian_activation_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL,
  student_id UUID NOT NULL REFERENCES public.education_students(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  code_hint TEXT NOT NULL,
  guardian_name TEXT,
  relationship TEXT NOT NULL DEFAULT 'Responsável',
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  used_by_guardian_id UUID REFERENCES public.education_guardians(id) ON DELETE SET NULL,
  created_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.education_guardian_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL,
  guardian_id UUID NOT NULL REFERENCES public.education_guardians(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  device_label TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_edu_guardian_students_guardian ON public.education_guardian_students (guardian_id);
CREATE INDEX IF NOT EXISTS idx_edu_guardian_students_student ON public.education_guardian_students (student_id);
CREATE INDEX IF NOT EXISTS idx_edu_guardian_sessions_guardian ON public.education_guardian_sessions (guardian_id);
CREATE INDEX IF NOT EXISTS idx_edu_guardian_codes_student ON public.education_guardian_activation_codes (student_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'education_announcement_acks'
  ) THEN
    ALTER TABLE public.education_announcement_acks
      ADD COLUMN IF NOT EXISTS guardian_id UUID REFERENCES public.education_guardians(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. RLS ISOLADO POR INSTITUIÇÃO (PADRÃO INITPLAN)
-- ------------------------------------------------------------------------------
ALTER TABLE public.education_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.education_guardian_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.education_guardian_activation_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.education_guardian_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS edu_guardians_tenant_access ON public.education_guardians;
CREATE POLICY edu_guardians_tenant_access ON public.education_guardians
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

DROP POLICY IF EXISTS edu_guardian_students_tenant_access ON public.education_guardian_students;
CREATE POLICY edu_guardian_students_tenant_access ON public.education_guardian_students
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

DROP POLICY IF EXISTS edu_guardian_codes_tenant_access ON public.education_guardian_activation_codes;
CREATE POLICY edu_guardian_codes_tenant_access ON public.education_guardian_activation_codes
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

DROP POLICY IF EXISTS edu_guardian_sessions_admin_select ON public.education_guardian_sessions;
CREATE POLICY edu_guardian_sessions_admin_select ON public.education_guardian_sessions
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      (SELECT public.is_tenant_admin())
      AND institution_id = (SELECT public.get_current_user_institution_id())
    )
  );

-- ------------------------------------------------------------------------------
-- 3. RPC: ESCOLA GERA CÓDIGO DE ATIVAÇÃO DE USO ÚNICO PARA O RESPONSÁVEL
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_guardian_activation_code(
  p_student_id UUID,
  p_guardian_name TEXT DEFAULT NULL,
  p_relationship TEXT DEFAULT 'Responsável',
  p_valid_hours INTEGER DEFAULT 72
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_student RECORD;
  v_user_inst TEXT;
  v_raw_code TEXT;
  v_code_hash TEXT;
  v_expires TIMESTAMPTZ;
  v_hours INTEGER := GREATEST(1, LEAST(COALESCE(p_valid_hours, 72), 720));
BEGIN
  SELECT id, institution_id, name INTO v_student
  FROM public.education_students
  WHERE id = p_student_id;

  IF v_student.id IS NULL THEN
    RAISE EXCEPTION 'Aluno não encontrado.';
  END IF;

  v_user_inst := public.get_current_user_institution_id();
  IF auth.role() <> 'service_role'
     AND NOT public.is_super_admin()
     AND COALESCE(v_user_inst, '') <> v_student.institution_id THEN
    RAISE EXCEPTION 'Acesso negado para gerar código de ativação nesta instituição.'
      USING ERRCODE = '42501';
  END IF;

  v_raw_code := 'FAM-'
    || UPPER(substr(encode(gen_random_bytes(3), 'hex'), 1, 4))
    || '-'
    || UPPER(substr(encode(gen_random_bytes(3), 'hex'), 1, 4));
  v_code_hash := encode(digest(v_raw_code, 'sha256'), 'hex');
  v_expires := timezone('utc'::text, now()) + make_interval(hours => v_hours);

  INSERT INTO public.education_guardian_activation_codes (
    institution_id,
    student_id,
    code_hash,
    code_hint,
    guardian_name,
    relationship,
    expires_at,
    created_by_user_id
  ) VALUES (
    v_student.institution_id,
    v_student.id,
    v_code_hash,
    substr(v_raw_code, 1, 8) || '-****',
    NULLIF(trim(COALESCE(p_guardian_name, '')), ''),
    COALESCE(NULLIF(trim(p_relationship), ''), 'Responsável'),
    v_expires,
    auth.uid()
  );

  RETURN jsonb_build_object(
    'activation_code', v_raw_code,
    'student_id', v_student.id,
    'student_name', v_student.name,
    'expires_at', v_expires
  );
END;
$$;

REVOKE ALL ON FUNCTION public.generate_guardian_activation_code(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_guardian_activation_code(UUID, TEXT, TEXT, INTEGER) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. RPC: ATIVAÇÃO DE PRIMEIRO ACESSO (CÓDIGO + CPF DA CRIANÇA -> PIN + SESSÃO)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.activate_guardian_access(
  p_activation_code TEXT,
  p_child_cpf TEXT,
  p_guardian_name TEXT,
  p_guardian_cpf TEXT,
  p_pin TEXT,
  p_phone TEXT DEFAULT NULL,
  p_device_label TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_code_clean TEXT := UPPER(trim(COALESCE(p_activation_code, '')));
  v_code_hash TEXT;
  v_child_cpf_clean TEXT := regexp_replace(COALESCE(p_child_cpf, ''), '\D', '', 'g');
  v_guardian_cpf_clean TEXT := regexp_replace(COALESCE(p_guardian_cpf, ''), '\D', '', 'g');
  v_pin_clean TEXT := trim(COALESCE(p_pin, ''));
  v_code_row RECORD;
  v_student RECORD;
  v_guardian_id UUID;
  v_session_token TEXT;
  v_session_hash TEXT;
  v_expires TIMESTAMPTZ := timezone('utc'::text, now()) + interval '12 hours';
  v_students JSONB;
BEGIN
  IF length(v_code_clean) < 6 OR length(v_child_cpf_clean) <> 11 OR length(v_guardian_cpf_clean) <> 11 THEN
    RAISE EXCEPTION 'Dados inválidos para ativação do acesso.';
  END IF;
  IF length(v_pin_clean) < 4 OR length(v_pin_clean) > 32 THEN
    RAISE EXCEPTION 'O PIN/senha deve ter entre 4 e 32 caracteres.';
  END IF;

  v_code_hash := encode(digest(v_code_clean, 'sha256'), 'hex');

  SELECT * INTO v_code_row
  FROM public.education_guardian_activation_codes
  WHERE code_hash = v_code_hash
    AND used_at IS NULL
    AND expires_at > timezone('utc'::text, now())
  LIMIT 1;

  IF v_code_row.id IS NULL THEN
    RAISE EXCEPTION 'Código de ativação inválido, já utilizado ou expirado.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, institution_id, name, cpf, class_name, birth_date
  INTO v_student
  FROM public.education_students
  WHERE id = v_code_row.student_id;

  IF v_student.id IS NULL OR regexp_replace(COALESCE(v_student.cpf, ''), '\D', '', 'g') <> v_child_cpf_clean THEN
    RAISE EXCEPTION 'CPF da criança não confere com o código de ativação informado.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.education_guardians (
    institution_id, full_name, cpf_clean, phone, pin_hash, status
  ) VALUES (
    v_student.institution_id,
    COALESCE(NULLIF(trim(p_guardian_name), ''), v_code_row.guardian_name, 'Responsável'),
    v_guardian_cpf_clean,
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    crypt(v_pin_clean, gen_salt('bf')),
    'ativo'
  )
  ON CONFLICT (institution_id, cpf_clean) DO UPDATE
  SET
    full_name = COALESCE(NULLIF(trim(EXCLUDED.full_name), ''), public.education_guardians.full_name),
    phone = COALESCE(EXCLUDED.phone, public.education_guardians.phone),
    pin_hash = EXCLUDED.pin_hash,
    status = 'ativo',
    updated_at = timezone('utc'::text, now())
  RETURNING id INTO v_guardian_id;

  INSERT INTO public.education_guardian_students (
    institution_id, guardian_id, student_id, relationship
  ) VALUES (
    v_student.institution_id,
    v_guardian_id,
    v_student.id,
    COALESCE(v_code_row.relationship, 'Responsável')
  )
  ON CONFLICT (guardian_id, student_id) DO NOTHING;

  UPDATE public.education_guardian_activation_codes
  SET used_at = timezone('utc'::text, now()),
      used_by_guardian_id = v_guardian_id
  WHERE id = v_code_row.id;

  v_session_token := encode(gen_random_bytes(32), 'hex');
  v_session_hash := encode(digest(v_session_token, 'sha256'), 'hex');

  INSERT INTO public.education_guardian_sessions (
    institution_id, guardian_id, token_hash, device_label, expires_at
  ) VALUES (
    v_student.institution_id, v_guardian_id, v_session_hash, NULLIF(trim(COALESCE(p_device_label, '')), ''), v_expires
  );

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'student_id', s.id,
    'student_name', s.name,
    'class_name', COALESCE(e.class_name, s.class_name, ''),
    'school_name', COALESCE(e.school_name, s.school_name, ''),
    'shift', COALESCE(e.shift, s.shift, ''),
    'relationship', gs.relationship,
    'institution_id', s.institution_id
  ) ORDER BY s.name), '[]'::jsonb)
  INTO v_students
  FROM public.education_guardian_students gs
  JOIN public.education_students s ON s.id = gs.student_id
  LEFT JOIN LATERAL (
    SELECT class_name, school_name, shift
    FROM public.education_enrollments en
    WHERE en.student_id = s.id
    ORDER BY en.academic_year DESC, en.created_at DESC
    LIMIT 1
  ) e ON true
  WHERE gs.guardian_id = v_guardian_id;

  RETURN jsonb_build_object(
    'session_token', v_session_token,
    'expires_at', v_expires,
    'guardian', jsonb_build_object(
      'id', v_guardian_id,
      'name', COALESCE(NULLIF(trim(p_guardian_name), ''), v_code_row.guardian_name, 'Responsável'),
      'institution_id', v_student.institution_id
    ),
    'students', v_students
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_guardian_access(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_guardian_access(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. RPC: LOGIN DO RESPONSÁVEL (CPF + PIN -> SESSÃO REVOGÁVEL 12H + FILHOS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.login_guardian_session(
  p_guardian_cpf TEXT,
  p_pin TEXT,
  p_institution_id TEXT DEFAULT NULL,
  p_device_label TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_cpf_clean TEXT := regexp_replace(COALESCE(p_guardian_cpf, ''), '\D', '', 'g');
  v_pin_clean TEXT := trim(COALESCE(p_pin, ''));
  v_guardian RECORD;
  v_session_token TEXT;
  v_session_hash TEXT;
  v_expires TIMESTAMPTZ := timezone('utc'::text, now()) + interval '12 hours';
  v_students JSONB;
BEGIN
  IF length(v_cpf_clean) <> 11 OR length(v_pin_clean) < 4 THEN
    RAISE EXCEPTION 'CPF ou PIN inválido.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_guardian
  FROM public.education_guardians g
  WHERE g.cpf_clean = v_cpf_clean
    AND g.status = 'ativo'
    AND (p_institution_id IS NULL OR g.institution_id = p_institution_id)
  ORDER BY g.updated_at DESC
  LIMIT 1;

  IF v_guardian.id IS NULL OR crypt(v_pin_clean, v_guardian.pin_hash) <> v_guardian.pin_hash THEN
    RAISE EXCEPTION 'CPF ou PIN incorreto.' USING ERRCODE = '42501';
  END IF;

  v_session_token := encode(gen_random_bytes(32), 'hex');
  v_session_hash := encode(digest(v_session_token, 'sha256'), 'hex');

  INSERT INTO public.education_guardian_sessions (
    institution_id, guardian_id, token_hash, device_label, expires_at
  ) VALUES (
    v_guardian.institution_id, v_guardian.id, v_session_hash, NULLIF(trim(COALESCE(p_device_label, '')), ''), v_expires
  );

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'student_id', s.id,
    'student_name', s.name,
    'class_name', COALESCE(e.class_name, s.class_name, ''),
    'school_name', COALESCE(e.school_name, s.school_name, ''),
    'shift', COALESCE(e.shift, s.shift, ''),
    'relationship', gs.relationship,
    'institution_id', s.institution_id
  ) ORDER BY s.name), '[]'::jsonb)
  INTO v_students
  FROM public.education_guardian_students gs
  JOIN public.education_students s ON s.id = gs.student_id
  LEFT JOIN LATERAL (
    SELECT class_name, school_name, shift
    FROM public.education_enrollments en
    WHERE en.student_id = s.id
    ORDER BY en.academic_year DESC, en.created_at DESC
    LIMIT 1
  ) e ON true
  WHERE gs.guardian_id = v_guardian.id;

  RETURN jsonb_build_object(
    'session_token', v_session_token,
    'expires_at', v_expires,
    'guardian', jsonb_build_object(
      'id', v_guardian.id,
      'name', v_guardian.full_name,
      'institution_id', v_guardian.institution_id
    ),
    'students', v_students
  );
END;
$$;

REVOKE ALL ON FUNCTION public.login_guardian_session(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.login_guardian_session(TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. RPC: REVOGAÇÃO DE SESSÃO ("SAIR DESTE APARELHO")
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revoke_guardian_session(p_session_token TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF COALESCE(trim(p_session_token), '') = '' THEN
    RETURN false;
  END IF;
  v_hash := encode(digest(trim(p_session_token), 'sha256'), 'hex');
  UPDATE public.education_guardian_sessions
  SET revoked_at = timezone('utc'::text, now())
  WHERE token_hash = v_hash AND revoked_at IS NULL;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_guardian_session(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_guardian_session(TEXT) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. RPC: LEITURA DO PORTAL DO ALUNO (VALIDA SESSÃO + VÍNCULO EM GUARDIAN_STUDENTS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_guardian_student_portal(
  p_session_token TEXT,
  p_student_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_hash TEXT;
  v_session RECORD;
  v_link RECORD;
  v_student RECORD;
  v_enrollment RECORD;
  v_proficiencies JSONB;
  v_grades JSONB;
  v_attendance JSONB;
  v_announcements JSONB;
  v_acks JSONB;
BEGIN
  IF COALESCE(trim(p_session_token), '') = '' OR p_student_id IS NULL THEN
    RAISE EXCEPTION 'Sessão do responsável obrigatória.' USING ERRCODE = '42501';
  END IF;

  v_hash := encode(digest(trim(p_session_token), 'sha256'), 'hex');

  SELECT s.id, s.guardian_id, s.institution_id, g.full_name AS guardian_name, g.status AS guardian_status
  INTO v_session
  FROM public.education_guardian_sessions s
  JOIN public.education_guardians g ON g.id = s.guardian_id
  WHERE s.token_hash = v_hash
    AND s.revoked_at IS NULL
    AND s.expires_at > timezone('utc'::text, now())
    AND g.status = 'ativo'
  LIMIT 1;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Sessão expirada ou inválida. Faça login novamente.' USING ERRCODE = '42501';
  END IF;

  SELECT gs.id, gs.relationship
  INTO v_link
  FROM public.education_guardian_students gs
  WHERE gs.guardian_id = v_session.guardian_id
    AND gs.student_id = p_student_id
    AND gs.institution_id = v_session.institution_id
  LIMIT 1;

  IF v_link.id IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: aluno não vinculado a este responsável.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.education_guardian_sessions
  SET last_seen_at = timezone('utc'::text, now())
  WHERE id = v_session.id;

  SELECT id, institution_id, name, enrollment_code, class_name, school_name, shift, birth_date
  INTO v_student
  FROM public.education_students
  WHERE id = p_student_id;

  SELECT *
  INTO v_enrollment
  FROM public.education_enrollments
  WHERE student_id = p_student_id
    AND institution_id = v_session.institution_id
  ORDER BY academic_year DESC, created_at DESC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(row_to_json(p) ORDER BY p.bimester, p.subject), '[]'::jsonb)
  INTO v_proficiencies
  FROM public.education_proficiencies p
  WHERE p.institution_id = v_session.institution_id
    AND (
      p.student_id = p_student_id
      OR (v_enrollment.id IS NOT NULL AND p.enrollment_id = v_enrollment.id)
    );

  SELECT COALESCE(jsonb_agg(row_to_json(g) ORDER BY g.bimester, g.subject), '[]'::jsonb)
  INTO v_grades
  FROM public.education_grades g
  WHERE v_enrollment.id IS NOT NULL
    AND g.enrollment_id = v_enrollment.id;

  SELECT COALESCE(jsonb_agg(row_to_json(a) ORDER BY a.date DESC), '[]'::jsonb)
  INTO v_attendance
  FROM public.education_attendance a
  WHERE v_enrollment.id IS NOT NULL
    AND a.enrollment_id = v_enrollment.id;

  SELECT COALESCE(jsonb_agg(row_to_json(ann) ORDER BY ann.created_at DESC), '[]'::jsonb)
  INTO v_announcements
  FROM public.education_announcements ann
  WHERE ann.institution_id = v_session.institution_id
    AND (
      (ann.target_class IS NULL AND ann.target_student_id IS NULL)
      OR ann.target_student_id = p_student_id
      OR (
        COALESCE(v_enrollment.class_name, v_student.class_name, '') <> ''
        AND ann.target_class = COALESCE(v_enrollment.class_name, v_student.class_name)
      )
    );

  SELECT COALESCE(jsonb_agg(row_to_json(ack)), '[]'::jsonb)
  INTO v_acks
  FROM public.education_announcement_acks ack
  WHERE ack.student_id = p_student_id
    AND ack.institution_id = v_session.institution_id;

  RETURN jsonb_build_object(
    'student', row_to_json(v_student),
    'enrollment', CASE WHEN v_enrollment.id IS NOT NULL THEN row_to_json(v_enrollment) ELSE NULL END,
    'proficiencies', v_proficiencies,
    'grades', v_grades,
    'attendance', v_attendance,
    'announcements', v_announcements,
    'acknowledgements', v_acks
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_guardian_student_portal(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_guardian_student_portal(TEXT, UUID) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 8. RPC: "CIENTE" DE COMUNICADO COM SESSÃO E VÍNCULO VALIDADOS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.acknowledge_guardian_announcement(
  p_session_token TEXT,
  p_student_id UUID,
  p_announcement_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_hash TEXT;
  v_session RECORD;
  v_link RECORD;
  v_now TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  IF COALESCE(trim(p_session_token), '') = '' OR p_student_id IS NULL OR p_announcement_id IS NULL THEN
    RAISE EXCEPTION 'Parâmetros obrigatórios ausentes.' USING ERRCODE = '42501';
  END IF;

  v_hash := encode(digest(trim(p_session_token), 'sha256'), 'hex');

  SELECT s.id, s.guardian_id, s.institution_id, g.full_name AS guardian_name
  INTO v_session
  FROM public.education_guardian_sessions s
  JOIN public.education_guardians g ON g.id = s.guardian_id
  WHERE s.token_hash = v_hash
    AND s.revoked_at IS NULL
    AND s.expires_at > v_now
    AND g.status = 'ativo'
  LIMIT 1;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Sessão expirada ou inválida.' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_link
  FROM public.education_guardian_students
  WHERE guardian_id = v_session.guardian_id
    AND student_id = p_student_id
    AND institution_id = v_session.institution_id
  LIMIT 1;

  IF v_link.id IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: aluno não vinculado a este responsável.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.education_announcement_acks (
    institution_id,
    announcement_id,
    student_id,
    guardian_id,
    guardian_name,
    acknowledged_at
  ) VALUES (
    v_session.institution_id,
    p_announcement_id,
    p_student_id,
    v_session.guardian_id,
    v_session.guardian_name,
    v_now
  )
  ON CONFLICT (announcement_id, student_id) DO UPDATE
  SET
    guardian_id = EXCLUDED.guardian_id,
    guardian_name = EXCLUDED.guardian_name,
    acknowledged_at = EXCLUDED.acknowledged_at;

  RETURN jsonb_build_object(
    'ok', true,
    'announcement_id', p_announcement_id,
    'student_id', p_student_id,
    'guardian_name', v_session.guardian_name,
    'acknowledged_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.acknowledge_guardian_announcement(TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acknowledge_guardian_announcement(TEXT, UUID, UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
