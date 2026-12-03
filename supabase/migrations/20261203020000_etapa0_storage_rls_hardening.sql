-- ==============================================================================
-- ETAPA 0.2 — HARDENING DE STORAGE (`storage.objects` e `storage.buckets`)
-- Versão: 20261203020000
-- Objetivo:
--   1. Remover políticas públicas/anônimas de escrita em: certidoes,
--      fleet-fuel-receipts (mantendo apenas upload público de canhotos em
--      pumps/ e odometers/), document_attachments, protocolos,
--      education-certificates e creche_documents.
--   2. Tornar `creche_documents` privado (documentos de crianças / LGPD) e
--      restringir leitura/escrita a autenticados da mesma instituição.
--   3. Restringir escrita autenticada ao prefixo da instituição
--      `(storage.foldername(name))[1] = get_current_user_institution_id()`
--      (ou Super Admin), aceitando também `[2]` em caminhos legados de certidoes.
--   4. Remover políticas duplicadas em `leis`.
-- ==============================================================================

-- 1. Tornar `creche_documents` privado
UPDATE storage.buckets
SET public = false
WHERE id = 'creche_documents';

-- 2. Limpar políticas permissivas/duplicadas nos buckets alvo
DO $$
DECLARE
  pol RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'storage'
        AND tablename = 'objects'
        AND (
          policyname IN (
            'delete_certidoes',
            'upload_certidoes',
            'Receipts public all',
            'Public Access to creche_documents',
            'Authenticated users can upload to creche_documents',
            'Authenticated users can update creche_documents',
            'Authenticated users can delete creche_documents'
          )
          OR COALESCE(qual, '') ~* 'bucket_id\s*=\s*''(certidoes|fleet-fuel-receipts|document_attachments|protocolos|education-certificates|creche_documents|leis)'''
          OR COALESCE(with_check, '') ~* 'bucket_id\s*=\s*''(certidoes|fleet-fuel-receipts|document_attachments|protocolos|education-certificates|creche_documents|leis)'''
        )
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
    END LOOP;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. `leis` (leitura pública por transparência ativa PNTP; escrita por tenant)
-- ------------------------------------------------------------------------------
CREATE POLICY "leis_public_read"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'leis');

CREATE POLICY "leis_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'leis'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "leis_tenant_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'leis'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  )
  WITH CHECK (
    bucket_id = 'leis'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "leis_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'leis'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

-- ------------------------------------------------------------------------------
-- 4. `certidoes` (leitura pública de certidões/CNDs; escrita estrita por tenant)
-- ------------------------------------------------------------------------------
CREATE POLICY "certidoes_public_read"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'certidoes');

CREATE POLICY "certidoes_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'certidoes'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
      OR (storage.foldername(name))[2] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "certidoes_tenant_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'certidoes'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
      OR (storage.foldername(name))[2] = (SELECT public.get_current_user_institution_id())
    )
  )
  WITH CHECK (
    bucket_id = 'certidoes'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
      OR (storage.foldername(name))[2] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "certidoes_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'certidoes'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
      OR (storage.foldername(name))[2] = (SELECT public.get_current_user_institution_id())
    )
  );

-- ------------------------------------------------------------------------------
-- 5. `fleet-fuel-receipts` (exceção controlada: upload de imagem em pumps/ e odometers/)
-- ------------------------------------------------------------------------------
CREATE POLICY "Public upload for fleet fuel receipts"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'fleet-fuel-receipts'
    AND (storage.foldername(name))[1] IN ('pumps', 'odometers')
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
  );

CREATE POLICY "fleet_fuel_receipts_auth_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'fleet-fuel-receipts');

CREATE POLICY "fleet_fuel_receipts_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'fleet-fuel-receipts'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

-- ------------------------------------------------------------------------------
-- 6. `document_attachments`, `protocolos` e `education-certificates` (escrita por tenant)
-- ------------------------------------------------------------------------------
CREATE POLICY "document_attachments_auth_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'document_attachments'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "document_attachments_tenant_write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'document_attachments'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "document_attachments_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'document_attachments'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "protocolos_auth_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'protocolos'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "protocolos_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'protocolos'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "protocolos_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'protocolos'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "education_certificates_auth_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'education-certificates'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "education_certificates_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'education-certificates'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "education_certificates_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'education-certificates'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

-- ------------------------------------------------------------------------------
-- 7. `creche_documents` (PRIVADO — documentos de crianças / LGPD)
-- ------------------------------------------------------------------------------
CREATE POLICY "creche_documents_tenant_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'creche_documents'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "creche_documents_tenant_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'creche_documents'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "creche_documents_tenant_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'creche_documents'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  )
  WITH CHECK (
    bucket_id = 'creche_documents'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

CREATE POLICY "creche_documents_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'creche_documents'
    AND (
      (SELECT public.is_super_admin())
      OR (storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())
    )
  );

NOTIFY pgrst, 'reload schema';
