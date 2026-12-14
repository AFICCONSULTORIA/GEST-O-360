-- ==============================================================================
-- LIMPEZA: remove cópias duplicadas de institutions.cert_links
-- Versão: 20261214030000
--   * __institutional_site → idêntico à coluna site_config (fonte oficial).
--   * __timbre_config      → legado; o timbre padrão já está em __timbres_list.
-- A linha da prefeitura é carregada em todas as telas; cada cópia trazia
-- imagens em Base64 (carrossel de popups e cabeçalho/rodapé do timbre).
-- Só remove quando a fonte oficial existe. Backup integral anterior em
-- public.backup_institutions_cert_links_20261214.
-- ==============================================================================

UPDATE public.institutions
SET cert_links = cert_links - '__institutional_site'
WHERE cert_links ? '__institutional_site'
  AND site_config IS NOT NULL
  AND jsonb_typeof(site_config) = 'object'
  AND site_config = cert_links->'__institutional_site';

UPDATE public.institutions
SET cert_links = cert_links - '__timbre_config'
WHERE cert_links ? '__timbre_config'
  AND jsonb_typeof(cert_links->'__timbres_list') = 'array'
  AND jsonb_array_length(cert_links->'__timbres_list') > 0
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(cert_links->'__timbres_list') t(v)
    WHERE t.v->>'id' = cert_links->'__timbre_config'->>'id'
  );
