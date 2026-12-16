/**
 * Cofre Criptográfico Multi-Tenant de Certificados A1 (e-CNPJ) por Prefeitura
 * - Criptografia autenticada AES-256-GCM (nativa Node.js `node:crypto`)
 * - Validação real de abertura de arquivo `.pfx`/`.p12` com senha via `node:tls`
 * - Persistência isolada por `institution_id` usando `SUPABASE_SERVICE_ROLE_KEY`
 */

import crypto from 'node:crypto';
import tls from 'node:tls';

export interface EncryptedBlob {
  ciphertext: string;
  iv: string;
  authTag: string;
}

export interface InstitutionCertMetadata {
  configured: boolean;
  institutionId: string;
  cnpj?: string | null;
  subjectName?: string | null;
  issuerName?: string | null;
  validUntil?: string | null;
  adnEnv: 'producao' | 'homologacao';
  isActive: boolean;
  lastUsedAt?: string | null;
  updatedAt?: string | null;
}

export interface DecryptedInstitutionCert {
  institutionId: string;
  pfxBuffer: Buffer;
  passphrase: string;
  adnEnv: 'producao' | 'homologacao';
  cnpj?: string | null;
}

export interface CallerInstitutionScope {
  institutionId: string | null;
  role: string;
  isSuperAdmin: boolean;
  canManageCertificate: boolean;
}

function getMasterKeyBuffer(): Buffer {
  const explicitKey = process.env.CERT_VAULT_MASTER_KEY?.trim();
  const fallbackKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const rawSecret = explicitKey || fallbackKey;

  if (!rawSecret) {
    throw new Error('CERT_VAULT_MASTER_KEY não configurada no servidor.');
  }

  // Deriva exatamente 32 bytes (256 bits) determinísticos via SHA-256
  return crypto.createHash('sha256').update(`gestao360-cert-vault-v1:${rawSecret}`).digest();
}

export function encryptSecret(plaintext: string): EncryptedBlob {
  const key = getMasterKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

export function decryptSecret(blob: EncryptedBlob): string {
  const key = getMasterKeyBuffer();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(blob.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(blob.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(blob.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Valida se o buffer `.pfx`/`.p12` é um PKCS#12 íntegro e se a senha informada o desbloqueia.
 */
export function validatePfxCertificate(
  pfxBuffer: Buffer,
  passphrase: string
): { valid: boolean; error?: string } {
  if (!pfxBuffer || pfxBuffer.length < 128) {
    return { valid: false, error: 'Arquivo .pfx/.p12 inválido ou vazio.' };
  }
  if (pfxBuffer.length > 512_000) {
    return { valid: false, error: 'Arquivo .pfx/.p12 excede o limite máximo de 512 KB.' };
  }

  try {
    tls.createSecureContext({
      pfx: pfxBuffer,
      passphrase,
    });
    return { valid: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.toLowerCase().includes('mac verify failure') || msg.toLowerCase().includes('bad decrypt')) {
      return { valid: false, error: 'Senha do certificado digital A1 incorreta.' };
    }
    return {
      valid: false,
      error: 'Não foi possível abrir o certificado A1. Verifique se o arquivo é um .pfx/.p12 válido e se a senha está correta.',
    };
  }
}

function getSupabaseAdminConfig(): { url: string; serviceKey: string } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não configuradas no servidor.');
  }
  return { url, serviceKey };
}

function adminHeaders(serviceKey: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...extra,
  };
}

/**
 * Resolve no servidor a qual prefeitura (`institution_id`) e perfil o usuário autenticado pertence.
 */
export async function resolveCallerInstitutionScope(
  userId: string,
  userEmail?: string
): Promise<CallerInstitutionScope> {
  const superAdminEmail = (process.env.VITE_SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const isEnvSuperAdmin = Boolean(superAdminEmail && userEmail && userEmail.toLowerCase() === superAdminEmail);

  try {
    const { url, serviceKey } = getSupabaseAdminConfig();
    const resp = await fetch(
      `${url}/rest/v1/admin_users?id=eq.${encodeURIComponent(userId)}&select=institution_id,role&limit=1`,
      { method: 'GET', headers: adminHeaders(serviceKey) }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as Array<{ institution_id?: string | null; role?: string | null }>;
      const row = rows[0];
      const role = String(row?.role || 'servidor').toLowerCase();
      const isSuperAdmin = isEnvSuperAdmin || role === 'super_admin' || role === 'superadmin';
      const canManageCertificate =
        isSuperAdmin || ['admin', 'administrador', 'prefeito', 'secretario', 'financas', 'contador', 'controlador'].some((r) => role.includes(r));

      return {
        institutionId: row?.institution_id || null,
        role,
        isSuperAdmin,
        canManageCertificate,
      };
    }
  } catch {
    // Fallback para super admin por e-mail caso a tabela não responda
  }

  return {
    institutionId: null,
    role: isEnvSuperAdmin ? 'super_admin' : 'servidor',
    isSuperAdmin: isEnvSuperAdmin,
    canManageCertificate: isEnvSuperAdmin,
  };
}

export async function getInstitutionCertificateMetadata(
  institutionId: string
): Promise<InstitutionCertMetadata> {
  const { url, serviceKey } = getSupabaseAdminConfig();
  const resp = await fetch(
    `${url}/rest/v1/institution_digital_certificates?institution_id=eq.${encodeURIComponent(institutionId)}&select=institution_id,cnpj,subject_name,issuer_name,valid_until,adn_env,is_active,last_used_at,updated_at&limit=1`,
    { method: 'GET', headers: adminHeaders(serviceKey) }
  );

  if (!resp.ok) {
    throw new Error(`Falha ao consultar metadados do certificado (HTTP ${resp.status}).`);
  }

  const rows = (await resp.json()) as Array<{
    institution_id: string;
    cnpj?: string | null;
    subject_name?: string | null;
    issuer_name?: string | null;
    valid_until?: string | null;
    adn_env?: 'producao' | 'homologacao';
    is_active?: boolean;
    last_used_at?: string | null;
    updated_at?: string | null;
  }>;

  const row = rows[0];
  if (!row || !row.is_active) {
    return {
      configured: false,
      institutionId,
      adnEnv: 'producao',
      isActive: false,
    };
  }

  return {
    configured: true,
    institutionId: row.institution_id,
    cnpj: row.cnpj ?? null,
    subjectName: row.subject_name ?? null,
    issuerName: row.issuer_name ?? null,
    validUntil: row.valid_until ?? null,
    adnEnv: row.adn_env === 'homologacao' ? 'homologacao' : 'producao',
    isActive: Boolean(row.is_active),
    lastUsedAt: row.last_used_at ?? null,
    updatedAt: row.updated_at ?? null,
  };
}

export async function upsertInstitutionCertificate(params: {
  institutionId: string;
  pfxBase64: string;
  password: string;
  cnpj?: string;
  subjectName?: string;
  validUntil?: string;
  adnEnv?: 'producao' | 'homologacao';
  uploadedBy?: string;
}): Promise<InstitutionCertMetadata> {
  const { url, serviceKey } = getSupabaseAdminConfig();

  const pfxEnc = encryptSecret(params.pfxBase64);
  const pwdEnc = encryptSecret(params.password);
  const nowIso = new Date().toISOString();

  const payload = {
    institution_id: params.institutionId,
    cnpj: params.cnpj?.replace(/\D/g, '').slice(0, 14) || null,
    subject_name: params.subjectName?.trim().slice(0, 160) || null,
    valid_until: params.validUntil || null,
    adn_env: params.adnEnv === 'homologacao' ? 'homologacao' : 'producao',
    is_active: true,
    pfx_ciphertext: pfxEnc.ciphertext,
    pfx_iv: pfxEnc.iv,
    pfx_auth_tag: pfxEnc.authTag,
    password_ciphertext: pwdEnc.ciphertext,
    password_iv: pwdEnc.iv,
    password_auth_tag: pwdEnc.authTag,
    uploaded_by: params.uploadedBy || null,
    updated_at: nowIso,
  };

  const resp = await fetch(
    `${url}/rest/v1/institution_digital_certificates?on_conflict=institution_id`,
    {
      method: 'POST',
      headers: adminHeaders(serviceKey, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(payload),
    }
  );

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(`Falha ao salvar certificado no cofre (HTTP ${resp.status}): ${errBody.slice(0, 160)}`);
  }

  return getInstitutionCertificateMetadata(params.institutionId);
}

export async function deleteInstitutionCertificate(institutionId: string): Promise<void> {
  const { url, serviceKey } = getSupabaseAdminConfig();
  const resp = await fetch(
    `${url}/rest/v1/institution_digital_certificates?institution_id=eq.${encodeURIComponent(institutionId)}`,
    { method: 'DELETE', headers: adminHeaders(serviceKey) }
  );
  if (!resp.ok) {
    throw new Error(`Falha ao remover certificado (HTTP ${resp.status}).`);
  }
}

export async function loadDecryptedInstitutionCertificate(
  institutionId: string
): Promise<DecryptedInstitutionCert | null> {
  try {
    const { url, serviceKey } = getSupabaseAdminConfig();
    const resp = await fetch(
      `${url}/rest/v1/institution_digital_certificates?institution_id=eq.${encodeURIComponent(institutionId)}&is_active=eq.true&select=institution_id,cnpj,adn_env,pfx_ciphertext,pfx_iv,pfx_auth_tag,password_ciphertext,password_iv,password_auth_tag&limit=1`,
      { method: 'GET', headers: adminHeaders(serviceKey) }
    );
    if (!resp.ok) return null;

    const rows = (await resp.json()) as Array<{
      institution_id: string;
      cnpj?: string | null;
      adn_env?: 'producao' | 'homologacao';
      pfx_ciphertext: string;
      pfx_iv: string;
      pfx_auth_tag: string;
      password_ciphertext: string;
      password_iv: string;
      password_auth_tag: string;
    }>;

    const row = rows[0];
    if (!row) return null;

    const pfxBase64 = decryptSecret({
      ciphertext: row.pfx_ciphertext,
      iv: row.pfx_iv,
      authTag: row.pfx_auth_tag,
    });
    const passphrase = decryptSecret({
      ciphertext: row.password_ciphertext,
      iv: row.password_iv,
      authTag: row.password_auth_tag,
    });

    // Atualiza last_used_at em background (best-effort)
    fetch(
      `${url}/rest/v1/institution_digital_certificates?institution_id=eq.${encodeURIComponent(institutionId)}`,
      {
        method: 'PATCH',
        headers: adminHeaders(serviceKey, { Prefer: 'return=minimal' }),
        body: JSON.stringify({ last_used_at: new Date().toISOString() }),
      }
    ).catch(() => {});

    return {
      institutionId: row.institution_id,
      pfxBuffer: Buffer.from(pfxBase64, 'base64'),
      passphrase,
      adnEnv: row.adn_env === 'homologacao' ? 'homologacao' : 'producao',
      cnpj: row.cnpj ?? null,
    };
  } catch {
    return null;
  }
}
