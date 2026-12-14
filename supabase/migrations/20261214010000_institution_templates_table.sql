-- ==============================================================================
-- MÓDULO: MODELOS (TEMPLATES) — TABELA PRÓPRIA FORA DE institutions.cert_links
-- Versão: 20261214010000
-- Motivo (desempenho):
--   A biblioteca de modelos era gravada em `institutions.cert_links.__official_templates`
--   (com .docx em base64 e HTML com imagens embutidas), deixando a linha da prefeitura
--   com ~6 MB. Essa linha é carregada em toda abertura do sistema, o que deixava todas
--   as telas lentas. Os modelos passam a viver em `institution_templates`, carregados
--   apenas quando o módulo Modelos é aberto.
-- Etapas:
--   1. Backup integral de cert_links (tabela sem acesso pela API).
--   2. Tabela institution_templates com RLS por institution_id.
--   3. Cópia dos modelos existentes, preservando a ordem.
--   A remoção da chave antiga de cert_links fica na migração 20261214020000,
--   aplicada somente após a publicação do código que lê a nova tabela.
-- ==============================================================================

-- 1. Backup de cert_links (somente service_role; sem grants para anon/authenticated)
CREATE TABLE IF NOT EXISTS public.backup_institutions_cert_links_20261214 (
  institution_id TEXT PRIMARY KEY,
  cert_links JSONB,
  backed_up_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.backup_institutions_cert_links_20261214 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.backup_institutions_cert_links_20261214 FROM PUBLIC, anon, authenticated;

INSERT INTO public.backup_institutions_cert_links_20261214 (institution_id, cert_links)
SELECT id, cert_links FROM public.institutions
ON CONFLICT (institution_id) DO NOTHING;

-- 2. Tabela de modelos por prefeitura
CREATE TABLE IF NOT EXISTS public.institution_templates (
  institution_id TEXT NOT NULL,
  id TEXT NOT NULL,
  data JSONB NOT NULL,
  sort_order BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (institution_id, id)
);

CREATE INDEX IF NOT EXISTS idx_institution_templates_tenant_order
  ON public.institution_templates (institution_id, sort_order);

ALTER TABLE public.institution_templates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.institution_templates FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.institution_templates TO authenticated;

DROP POLICY IF EXISTS "institution_templates_tenant_strict" ON public.institution_templates;
CREATE POLICY "institution_templates_tenant_strict"
  ON public.institution_templates
  FOR ALL
  TO authenticated
  USING (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  )
  WITH CHECK (
    (SELECT public.is_super_admin())
    OR institution_id = (SELECT public.get_current_user_institution_id())
  );

-- 3. Cópia dos modelos existentes (ordem do array preservada em sort_order)
INSERT INTO public.institution_templates (institution_id, id, data, sort_order)
SELECT i.id, t.value->>'id', t.value, t.ordinality - 1
FROM public.institutions i
CROSS JOIN LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(i.cert_links->'__official_templates') = 'array'
       THEN i.cert_links->'__official_templates' ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(value, ordinality)
WHERE COALESCE(t.value->>'id', '') <> ''
ON CONFLICT (institution_id, id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
