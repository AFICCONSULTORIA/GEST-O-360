-- ==============================================================================
-- MÓDULO: BANCO DE ARQUIVOS — ÁRVORE ÚNICA DE PASTAS (ESTILO GOOGLE DRIVE)
-- Versão: 20261201010000
-- Objetivo:
--   1. Unificar "Secretarias" (folder_category, texto fixo) e "Pastas
--      personalizadas" (folder_id) em uma única árvore de pastas.
--   2. Garantir, por instituição, uma pasta RAIZ para cada secretaria padrão
--      (mesma lista de DEFAULT_ROOT_FOLDERS em src/modules/DriveFiles/lib/driveTree.ts).
--   3. Backfill: arquivos sem folder_id passam a apontar para a pasta raiz cujo
--      nome corresponde a folder_category (fallback "Geral").
--   4. folder_category é mantida apenas por compatibilidade (NÃO removida).
-- Idempotente: pode ser executada mais de uma vez sem efeitos colaterais.
-- Sem novas políticas: a RLS estrita por institution_id (InitPlan com
-- (SELECT public.is_super_admin()) / (SELECT public.get_current_user_institution_id()))
-- definida em 20261127010000 continua valendo para ambas as tabelas.
-- ==============================================================================

-- 1. Índice único de nomes entre pastas irmãs (parent_id NULL tratado via COALESCE)
CREATE UNIQUE INDEX IF NOT EXISTS uq_inst_drive_folders_sibling_name
  ON public.institutional_drive_folders (
    institution_id,
    COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(trim(name))
  );

-- 2. Pastas raiz padrão (secretarias) por instituição
WITH default_roots (name, color) AS (
  VALUES
    ('Geral', 'slate'),
    ('Frotas & Abastecimento', 'amber'),
    ('Educação', 'violet'),
    ('Saúde', 'rose'),
    ('Contabilidade & Finanças', 'emerald'),
    ('Licitações & Contratos', 'blue'),
    ('Leis & Decretos', 'cyan'),
    ('RH & Servidores', 'blue')
),
tenants AS (
  SELECT i.id AS institution_id FROM public.institutions i
  UNION
  SELECT DISTINCT f.institution_id FROM public.institutional_drive_files f
)
INSERT INTO public.institutional_drive_folders (institution_id, name, parent_id, color, created_by_name)
SELECT t.institution_id, d.name, NULL, d.color, 'Sistema'
FROM tenants t
CROSS JOIN default_roots d
ON CONFLICT DO NOTHING;

-- 3a. Backfill: arquivo sem pasta -> pasta raiz com o mesmo nome da categoria
UPDATE public.institutional_drive_files f
SET folder_id = r.id,
    updated_at = now()
FROM public.institutional_drive_folders r
WHERE f.folder_id IS NULL
  AND r.institution_id = f.institution_id
  AND r.parent_id IS NULL
  AND lower(trim(r.name)) = lower(trim(COALESCE(NULLIF(f.folder_category, ''), 'Geral')));

-- 3b. Backfill: categorias sem pasta correspondente -> raiz "Geral"
UPDATE public.institutional_drive_files f
SET folder_id = r.id,
    updated_at = now()
FROM public.institutional_drive_folders r
WHERE f.folder_id IS NULL
  AND r.institution_id = f.institution_id
  AND r.parent_id IS NULL
  AND lower(trim(r.name)) = 'geral';

NOTIFY pgrst, 'reload schema';
