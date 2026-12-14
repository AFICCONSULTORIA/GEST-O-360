-- ==============================================================================
-- LIMPEZA: remove a biblioteca de modelos de institutions.cert_links
-- Versão: 20261214020000
-- Pré-requisitos:
--   * Migração 20261214010000 aplicada (backup + public.institution_templates).
--   * Código que lê os modelos de public.institution_templates já publicado.
-- Efeito: a linha de cada prefeitura (carregada em toda abertura do sistema)
--         deixa de carregar os modelos (.docx em base64 e HTML com imagens).
-- Segurança: só remove a chave quando todos os modelos da prefeitura existem
--            na nova tabela com conteúdo idêntico. Backup integral em
--            public.backup_institutions_cert_links_20261214.
-- ==============================================================================

UPDATE public.institutions i
SET cert_links = i.cert_links - '__official_templates'
WHERE i.cert_links ? '__official_templates'
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(i.cert_links->'__official_templates') = 'array'
           THEN i.cert_links->'__official_templates' ELSE '[]'::jsonb END
    ) AS t(value)
    WHERE COALESCE(t.value->>'id', '') <> ''
      AND NOT EXISTS (
        SELECT 1 FROM public.institution_templates it
        WHERE it.institution_id = i.id
          AND it.id = t.value->>'id'
          AND it.data = t.value
      )
  );
