-- ============================================================================
-- MÓDULO EVENTOS: SISTEMA DE QR CODES COM MENSAGENS PERSONALIZADAS
-- Permite criar projetos/eventos com mensagem geral (coletiva) e ambientes
-- individuais exclusivos por pessoa, acessíveis publicamente via QR Code.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.event_qr_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  event_date TEXT,
  event_location TEXT,
  general_message TEXT NOT NULL DEFAULT '',
  sender_name TEXT,
  qr_call_to_action TEXT NOT NULL DEFAULT 'Aponte a câmera: tem um recado só para você',
  accent_color TEXT NOT NULL DEFAULT '#2563eb',
  show_general_message_on_cards BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  general_scan_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT event_qr_projects_slug_unique UNIQUE (slug)
);

CREATE TABLE IF NOT EXISTS public.event_qr_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.event_qr_projects(id) ON DELETE CASCADE,
  institution_id TEXT NOT NULL DEFAULT 'inst_1',
  slug TEXT NOT NULL,
  person_name TEXT NOT NULL,
  role_title TEXT NOT NULL DEFAULT '',
  creative_title TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  personal_message TEXT NOT NULL DEFAULT '',
  show_general_message BOOLEAN NOT NULL DEFAULT true,
  avatar_url TEXT,
  badge_icon TEXT NOT NULL DEFAULT 'sparkles',
  theme_color TEXT NOT NULL DEFAULT '#2563eb',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  scan_count INTEGER NOT NULL DEFAULT 0,
  last_scanned_at TIMESTAMPTZ,
  guest_reaction TEXT,
  guest_reply TEXT,
  guest_replied_at TIMESTAMPTZ,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT event_qr_cards_project_slug_unique UNIQUE (project_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_event_qr_projects_inst
  ON public.event_qr_projects (institution_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_event_qr_cards_project
  ON public.event_qr_cards (project_id, display_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_event_qr_cards_inst
  ON public.event_qr_cards (institution_id);

-- Segurança de tabela: acesso direto apenas para authenticated via RLS por tenant
REVOKE ALL ON TABLE public.event_qr_projects FROM anon;
REVOKE ALL ON TABLE public.event_qr_cards FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_qr_projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_qr_cards TO authenticated;

ALTER TABLE public.event_qr_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_qr_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS event_qr_projects_tenant_strict ON public.event_qr_projects;
CREATE POLICY event_qr_projects_tenant_strict
  ON public.event_qr_projects
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()))
  WITH CHECK ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()));

DROP POLICY IF EXISTS event_qr_cards_tenant_strict ON public.event_qr_cards;
CREATE POLICY event_qr_cards_tenant_strict
  ON public.event_qr_cards
  FOR ALL TO authenticated
  USING ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()))
  WITH CHECK ((SELECT public.is_super_admin()) OR institution_id = (SELECT public.get_current_user_institution_id()));

-- ============================================================================
-- RPCs PÚBLICAS (SECURITY DEFINER) PARA LEITURA VIA QR CODE SEM EXIGIR LOGIN
-- Retornam apenas o projeto/cartão ativo correspondente ao slug escaneado.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_public_event_qr_experience(
  p_project_slug TEXT,
  p_card_slug TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project public.event_qr_projects%ROWTYPE;
  v_card public.event_qr_cards%ROWTYPE;
  v_proj_slug TEXT;
  v_c_slug TEXT;
BEGIN
  v_proj_slug := LOWER(TRIM(COALESCE(p_project_slug, '')));
  v_c_slug := NULLIF(LOWER(TRIM(COALESCE(p_card_slug, ''))), '');

  IF v_proj_slug = '' THEN
    RETURN NULL;
  END IF;

  SELECT *
    INTO v_project
    FROM public.event_qr_projects
   WHERE LOWER(slug) = v_proj_slug
     AND is_active = true
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_c_slug IS NOT NULL THEN
    SELECT *
      INTO v_card
      FROM public.event_qr_cards
     WHERE project_id = v_project.id
       AND LOWER(slug) = v_c_slug
       AND is_active = true
     LIMIT 1;

    IF NOT FOUND THEN
      RETURN NULL;
    END IF;

    UPDATE public.event_qr_cards
       SET scan_count = COALESCE(scan_count, 0) + 1,
           last_scanned_at = timezone('utc'::text, now())
     WHERE id = v_card.id;

    v_card.scan_count := COALESCE(v_card.scan_count, 0) + 1;

    RETURN jsonb_build_object(
      'mode', 'individual',
      'project', jsonb_build_object(
        'id', v_project.id,
        'slug', v_project.slug,
        'title', v_project.title,
        'subtitle', v_project.subtitle,
        'event_date', v_project.event_date,
        'event_location', v_project.event_location,
        'general_message', v_project.general_message,
        'sender_name', v_project.sender_name,
        'qr_call_to_action', v_project.qr_call_to_action,
        'accent_color', v_project.accent_color,
        'show_general_message_on_cards', v_project.show_general_message_on_cards
      ),
      'card', jsonb_build_object(
        'id', v_card.id,
        'slug', v_card.slug,
        'person_name', v_card.person_name,
        'role_title', v_card.role_title,
        'creative_title', v_card.creative_title,
        'tagline', v_card.tagline,
        'personal_message', v_card.personal_message,
        'show_general_message', v_card.show_general_message,
        'avatar_url', v_card.avatar_url,
        'badge_icon', v_card.badge_icon,
        'theme_color', v_card.theme_color,
        'scan_count', v_card.scan_count,
        'guest_reaction', v_card.guest_reaction,
        'guest_reply', v_card.guest_reply,
        'guest_replied_at', v_card.guest_replied_at
      )
    );
  ELSE
    UPDATE public.event_qr_projects
       SET general_scan_count = COALESCE(general_scan_count, 0) + 1
     WHERE id = v_project.id;

    RETURN jsonb_build_object(
      'mode', 'general',
      'project', jsonb_build_object(
        'id', v_project.id,
        'slug', v_project.slug,
        'title', v_project.title,
        'subtitle', v_project.subtitle,
        'event_date', v_project.event_date,
        'event_location', v_project.event_location,
        'general_message', v_project.general_message,
        'sender_name', v_project.sender_name,
        'qr_call_to_action', v_project.qr_call_to_action,
        'accent_color', v_project.accent_color,
        'show_general_message_on_cards', v_project.show_general_message_on_cards,
        'general_scan_count', COALESCE(v_project.general_scan_count, 0) + 1
      ),
      'card', NULL
    );
  END IF;
END;
$$;

-- Permite que o homenageado deixe uma reação e um recado de agradecimento no seu ambiente
CREATE OR REPLACE FUNCTION public.submit_public_event_card_reply(
  p_project_slug TEXT,
  p_card_slug TEXT,
  p_reaction TEXT DEFAULT NULL,
  p_reply TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card_id UUID;
  v_clean_reaction TEXT;
  v_clean_reply TEXT;
BEGIN
  v_clean_reaction := NULLIF(LEFT(TRIM(COALESCE(p_reaction, '')), 16), '');
  v_clean_reply := NULLIF(LEFT(TRIM(COALESCE(p_reply, '')), 500), '');

  SELECT c.id
    INTO v_card_id
    FROM public.event_qr_cards c
    JOIN public.event_qr_projects p ON p.id = c.project_id
   WHERE LOWER(p.slug) = LOWER(TRIM(COALESCE(p_project_slug, '')))
     AND LOWER(c.slug) = LOWER(TRIM(COALESCE(p_card_slug, '')))
     AND p.is_active = true
     AND c.is_active = true
   LIMIT 1;

  IF v_card_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.event_qr_cards
     SET guest_reaction = COALESCE(v_clean_reaction, guest_reaction),
         guest_reply = COALESCE(v_clean_reply, guest_reply),
         guest_replied_at = timezone('utc'::text, now()),
         updated_at = timezone('utc'::text, now())
   WHERE id = v_card_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_event_qr_experience(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_public_event_card_reply(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_event_qr_experience(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_public_event_card_reply(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
