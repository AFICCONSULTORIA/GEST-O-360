-- ============================================================================
-- MÓDULO EVENTOS: FOTOS DO EVENTO (ORGANIZAÇÃO, CHECKLISTS, MOLDURA E LOTE)
-- Armazena metadados, checklists, molduras PNG (700x930) e fotos do lote em
-- bucket privado (sem links públicos), permitindo fotografar no celular e
-- organizar/imprimir no computador com acesso estrito por instituição/evento.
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

-- ============================================================================
-- FOTOS DO LOTE (SINCRONIZAÇÃO CELULAR -> COMPUTADOR EM BUCKET PRIVADO)
-- Sem links públicos; acesso restrito a autenticados com acesso ao evento.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.event_photo_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.event_qr_projects(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  natural_width INTEGER NOT NULL DEFAULT 0 CHECK (natural_width >= 0),
  natural_height INTEGER NOT NULL DEFAULT 0 CHECK (natural_height >= 0),
  offset_x DOUBLE PRECISION NOT NULL DEFAULT 0,
  offset_y DOUBLE PRECISION NOT NULL DEFAULT 0,
  zoom DOUBLE PRECISION NOT NULL DEFAULT 1 CHECK (zoom >= 1 AND zoom <= 3),
  copies INTEGER NOT NULL DEFAULT 1 CHECK (copies >= 1 AND copies <= 100),
  uploaded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_event_photo_items_project
  ON public.event_photo_items (project_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_event_photo_items_inst
  ON public.event_photo_items (institution_id);

REVOKE ALL ON TABLE public.event_photo_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_photo_items TO authenticated;

ALTER TABLE public.event_photo_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS event_photo_items_tenant_strict ON public.event_photo_items;
CREATE POLICY event_photo_items_tenant_strict
  ON public.event_photo_items
  FOR ALL TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR (
      institution_id = (SELECT public.get_current_user_institution_id())
      AND EXISTS (
        SELECT 1
        FROM public.event_qr_projects p
        WHERE p.id = event_photo_items.project_id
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
        WHERE p.id = event_photo_items.project_id
          AND p.institution_id = (SELECT public.get_current_user_institution_id())
      )
    )
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-photos-private',
  'event-photos-private',
  false,
  15728640,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 15728640,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif'];

DROP POLICY IF EXISTS "event_photos_private_tenant_select" ON storage.objects;
CREATE POLICY "event_photos_private_tenant_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'event-photos-private'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS "event_photos_private_tenant_insert" ON storage.objects;
CREATE POLICY "event_photos_private_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'event-photos-private'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS "event_photos_private_tenant_update" ON storage.objects;
CREATE POLICY "event_photos_private_tenant_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'event-photos-private'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  )
  WITH CHECK (
    bucket_id = 'event-photos-private'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

DROP POLICY IF EXISTS "event_photos_private_tenant_delete" ON storage.objects;
CREATE POLICY "event_photos_private_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'event-photos-private'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

