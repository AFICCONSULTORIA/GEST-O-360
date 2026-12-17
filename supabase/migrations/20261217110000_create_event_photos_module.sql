-- ============================================================================
-- MÓDULO EVENTOS: FOTOS DO EVENTO (ORGANIZAÇÃO, CHECKLISTS E MOLDURA PNG)
-- Armazena apenas metadados de organização, checklists e molduras PNG (700x930).
-- Nenhuma foto de participante/criança é enviada ou armazenada no servidor.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.event_photo_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.event_qr_projects(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL DEFAULT 'inst_1',

  -- Organização e responsáveis
  expected_audience INTEGER NOT NULL DEFAULT 0 CHECK (expected_audience >= 0),
  planned_photos INTEGER NOT NULL DEFAULT 0 CHECK (planned_photos >= 0),
  photographer_name TEXT NOT NULL DEFAULT '',
  printer_operator_name TEXT NOT NULL DEFAULT '',
  delivery_responsible_name TEXT NOT NULL DEFAULT '',

  -- Moldura ativa do evento (PNG transparente 700x930 em bucket privado)
  frame_storage_path TEXT,
  frame_file_name TEXT,
  frame_width INTEGER,
  frame_height INTEGER,
  frame_updated_at TIMESTAMPTZ,
  saved_frames JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Resultado final pós-evento
  delivered_photos INTEGER NOT NULL DEFAULT 0 CHECK (delivered_photos >= 0),
  sheets_used INTEGER NOT NULL DEFAULT 0 CHECK (sheets_used >= 0),
  total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  lessons_learned TEXT NOT NULL DEFAULT '',

  -- Auditoria
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

  CONSTRAINT event_photo_configs_project_unique UNIQUE (project_id)
);

CREATE TABLE IF NOT EXISTS public.event_photo_checklists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.event_qr_projects(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  phase TEXT NOT NULL CHECK (phase IN ('materiais', 'antes', 'durante', 'depois')),
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  checked BOOLEAN NOT NULL DEFAULT false,
  checked_by TEXT,
  checked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),

  CONSTRAINT event_photo_checklists_project_key_unique UNIQUE (project_id, item_key)
);

CREATE INDEX IF NOT EXISTS idx_event_photo_configs_inst
  ON public.event_photo_configs (institution_id, project_id);

CREATE INDEX IF NOT EXISTS idx_event_photo_checklists_project
  ON public.event_photo_checklists (project_id, phase, display_order);

CREATE INDEX IF NOT EXISTS idx_event_photo_checklists_inst
  ON public.event_photo_checklists (institution_id);

-- Segurança de tabela: acesso exclusivo a usuários autenticados via RLS por instituição/evento
REVOKE ALL ON TABLE public.event_photo_configs FROM anon;
REVOKE ALL ON TABLE public.event_photo_checklists FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_photo_configs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_photo_checklists TO authenticated;

ALTER TABLE public.event_photo_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_photo_checklists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS event_photo_configs_tenant_strict ON public.event_photo_configs;
CREATE POLICY event_photo_configs_tenant_strict
  ON public.event_photo_configs
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND EXISTS (
        SELECT 1
        FROM public.event_qr_projects p
        WHERE p.id = event_photo_configs.project_id
          AND p.institution_id = (SELECT public.get_current_user_institution_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND EXISTS (
        SELECT 1
        FROM public.event_qr_projects p
        WHERE p.id = event_photo_configs.project_id
          AND p.institution_id = (SELECT public.get_current_user_institution_id())
      )
    )
  );

DROP POLICY IF EXISTS event_photo_checklists_tenant_strict ON public.event_photo_checklists;
CREATE POLICY event_photo_checklists_tenant_strict
  ON public.event_photo_checklists
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND EXISTS (
        SELECT 1
        FROM public.event_qr_projects p
        WHERE p.id = event_photo_checklists.project_id
          AND p.institution_id = (SELECT public.get_current_user_institution_id())
      )
    )
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND EXISTS (
        SELECT 1
        FROM public.event_qr_projects p
        WHERE p.id = event_photo_checklists.project_id
          AND p.institution_id = (SELECT public.get_current_user_institution_id())
      )
    )
  );

-- ============================================================================
-- BUCKET PRIVADO PARA MOLDURAS PNG DOS EVENTOS (sem links públicos)
-- Prefixo obrigatório do objeto: <institution_id>/<project_id>/<arquivo>.png
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-photo-frames',
  'event-photo-frames',
  false,
  10485760,
  ARRAY['image/png']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/png'];

DROP POLICY IF EXISTS "event_photo_frames_tenant_select" ON storage.objects;
CREATE POLICY "event_photo_frames_tenant_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'event-photo-frames'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS "event_photo_frames_tenant_insert" ON storage.objects;
CREATE POLICY "event_photo_frames_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'event-photo-frames'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS "event_photo_frames_tenant_update" ON storage.objects;
CREATE POLICY "event_photo_frames_tenant_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'event-photo-frames'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  )
  WITH CHECK (
    bucket_id = 'event-photo-frames'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS "event_photo_frames_tenant_delete" ON storage.objects;
CREATE POLICY "event_photo_frames_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'event-photo-frames'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );
