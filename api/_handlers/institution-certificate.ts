/**
 * Gestão Segura do Certificado Digital A1 (e-CNPJ) por Prefeitura (Multi-Tenant)
 * - GET    : Retorna somente metadados seguros (nunca retorna o .pfx nem a senha)
 * - POST   : Valida o .pfx com a senha (tls.createSecureContext), criptografa com AES-256-GCM e salva
 * - DELETE : Revoga/remove o certificado A1 da Prefeitura
 */

import {
  checkRateLimitAsync,
  isPayloadTooLarge,
  resolveAllowedOrigin,
  verifySupabaseAuthHeader,
} from '../_utils/security.js';
import {
  deleteInstitutionCertificate,
  getInstitutionCertificateMetadata,
  resolveCallerInstitutionScope,
  upsertInstitutionCertificate,
  validatePfxCertificate,
} from '../_utils/certVault.js';

interface NodeRequest {
  method?: string;
  headers?: Record<string, string | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown>;
  socket?: { remoteAddress?: string };
}

interface NodeResponse {
  setHeader: (name: string, value: string) => NodeResponse;
  status: (code: number) => NodeResponse;
  json: (payload: unknown) => NodeResponse;
  end: () => NodeResponse;
}

export default async function handler(req: NodeRequest, res: NodeResponse) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
    .split(',')[0]
    .trim();
  if (!(await checkRateLimitAsync(`institution-cert:${clientIp}`, 20, 60_000))) {
    return res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto.' });
  }

  const auth = await verifySupabaseAuthHeader(req.headers?.authorization);
  if (!auth.ok || !auth.userId) {
    return res.status(auth.status || 401).json({ error: auth.error || 'Autenticação obrigatória.' });
  }

  const scope = await resolveCallerInstitutionScope(auth.userId, auth.email);

  const requestedInstId =
    (typeof req.body?.institutionId === 'string' && req.body.institutionId.trim()) ||
    (typeof req.query?.institutionId === 'string' && req.query.institutionId.trim()) ||
    '';

  const targetInstitutionId = scope.isSuperAdmin
    ? requestedInstId || scope.institutionId || 'inst_1'
    : scope.institutionId;

  if (!targetInstitutionId) {
    return res.status(403).json({ error: 'Não foi possível identificar a Prefeitura vinculada ao seu usuário.' });
  }

  try {
    if (req.method === 'GET') {
      const metadata = await getInstitutionCertificateMetadata(targetInstitutionId);
      return res.status(200).json({ ok: true, certificate: metadata, canManage: scope.canManageCertificate });
    }

    if (!scope.canManageCertificate) {
      return res.status(403).json({
        error: 'Apenas administradores, gestores financeiros ou contadores da Prefeitura podem configurar o Certificado A1.',
      });
    }

    if (req.method === 'POST') {
      const pfxBase64Raw = typeof req.body?.pfxBase64 === 'string' ? req.body.pfxBase64.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const cnpj = typeof req.body?.cnpj === 'string' ? req.body.cnpj : undefined;
      const subjectName = typeof req.body?.subjectName === 'string' ? req.body.subjectName : undefined;
      const validUntil = typeof req.body?.validUntil === 'string' ? req.body.validUntil : undefined;
      const adnEnv = req.body?.adnEnv === 'homologacao' ? 'homologacao' : 'producao';

      if (!pfxBase64Raw || !password) {
        return res.status(400).json({ error: 'Envie o arquivo .pfx/.p12 e a senha do Certificado Digital A1.' });
      }

      if (isPayloadTooLarge(pfxBase64Raw, 750_000)) {
        return res.status(413).json({ error: 'Certificado .pfx excede o tamanho máximo permitido (512 KB).' });
      }

      const cleanBase64 = pfxBase64Raw.includes(',') ? pfxBase64Raw.split(',')[1] : pfxBase64Raw;
      const pfxBuffer = Buffer.from(cleanBase64, 'base64');

      // Valida abertura real do .pfx com a senha antes de criptografar e salvar
      const validation = validatePfxCertificate(pfxBuffer, password);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      const saved = await upsertInstitutionCertificate({
        institutionId: targetInstitutionId,
        pfxBase64: cleanBase64,
        password,
        cnpj,
        subjectName,
        validUntil,
        adnEnv,
        uploadedBy: auth.userId,
      });

      return res.status(200).json({ ok: true, certificate: saved });
    }

    if (req.method === 'DELETE') {
      await deleteInstitutionCertificate(targetInstitutionId);
      return res.status(200).json({
        ok: true,
        certificate: {
          configured: false,
          institutionId: targetInstitutionId,
          adnEnv: 'producao',
          isActive: false,
        },
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err: unknown) {
    console.error('[institution-certificate] Erro:', err instanceof Error ? err.message : 'Unknown');
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Erro interno ao gerenciar Certificado Digital A1.',
    });
  }
}
