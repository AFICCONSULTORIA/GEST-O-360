/**
 * Consulta Real de NFS-e Padrão Nacional por Chave de Acesso (50 caracteres)
 * Integração oficial com o Ambiente de Dados Nacional (ADN / Sefin Nacional)
 * via mTLS com Certificado Digital ICP-Brasil A1 (.pfx em Base64).
 *
 * Variáveis de ambiente (SOMENTE SERVIDOR):
 * - NFSE_ADN_CERT_PFX_BASE64 : Conteúdo do arquivo .pfx/.p12 do e-CNPJ A1 em Base64
 * - NFSE_ADN_CERT_PASSWORD   : Senha do certificado A1
 * - NFSE_ADN_ENV             : "producao" (padrão) ou "homologacao"
 */

import https from 'node:https';
import zlib from 'node:zlib';
import {
  checkRateLimitAsync,
  resolveAllowedOrigin,
  verifySupabaseAuthHeader,
} from '../_utils/security.js';
import {
  loadDecryptedInstitutionCertificate,
  resolveCallerInstitutionScope,
} from '../_utils/certVault.js';

interface NodeRequest {
  method?: string;
  headers?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
  socket?: { remoteAddress?: string };
}

interface NodeResponse {
  setHeader: (name: string, value: string) => NodeResponse;
  status: (code: number) => NodeResponse;
  json: (payload: unknown) => NodeResponse;
  end: () => NodeResponse;
}

function getAdnBaseUrl(envOverride?: 'producao' | 'homologacao'): string {
  const env = (envOverride || process.env.NFSE_ADN_ENV || 'producao').trim().toLowerCase();
  return env === 'homologacao' || env === 'restrita'
    ? 'https://adn.producaorestrita.nfse.gov.br'
    : 'https://adn.nfse.gov.br';
}

function requestAdnMtls(
  urlStr: string,
  pfxBuffer: Buffer,
  passphrase: string,
  timeoutMs = 12000
): Promise<{ statusCode: number; body: string; contentType: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'GET',
        pfx: pfxBuffer,
        passphrase,
        headers: {
          Accept: 'application/json, application/xml, text/xml',
          'User-Agent': 'Gestao360-NFSe-ADN-Client/1.0',
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 500,
            body: Buffer.concat(chunks).toString('utf8'),
            contentType: String(res.headers['content-type'] || ''),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Timeout ao conectar no Ambiente de Dados Nacional (ADN).'));
    });
    req.on('error', (err) => reject(err));
    req.end();
  });
}

function extractXmlFromAdnPayload(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return null;

  // Caso o ADN retorne XML direto
  if (trimmed.startsWith('<')) {
    return trimmed;
  }

  // Caso retorne JSON com nfseXmlGZipB64 (padrão oficial Sefin Nacional / ADN)
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const gzipB64 =
      (typeof parsed.nfseXmlGZipB64 === 'string' && parsed.nfseXmlGZipB64) ||
      (typeof parsed.arquivoXmlGZipB64 === 'string' && parsed.arquivoXmlGZipB64) ||
      (typeof parsed.xmlGZipB64 === 'string' && parsed.xmlGZipB64);

    if (gzipB64) {
      const compressed = Buffer.from(gzipB64, 'base64');
      return zlib.gunzipSync(compressed).toString('utf8');
    }

    if (typeof parsed.xml === 'string' && parsed.xml.trim().startsWith('<')) {
      return parsed.xml.trim();
    }
  } catch {
    // Não é JSON válido
  }

  return null;
}

export default async function handler(req: NodeRequest, res: NodeResponse) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
    .split(',')[0]
    .trim();
  if (!(await checkRateLimitAsync(`consulta-nfse-chave:${clientIp}`, 15, 60_000))) {
    return res.status(429).json({ error: 'Limite de consultas excedido. Aguarde um minuto.' });
  }

  const rawChave = typeof req.body?.chave === 'string' ? req.body.chave : '';
  const cleanChave = rawChave.replace(/^NFSe?/i, '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();

  if (cleanChave.length !== 50) {
    return res.status(400).json({
      ok: false,
      error: `A chave de acesso da NFS-e Padrão Nacional deve possuir exatamente 50 caracteres (recebido: ${cleanChave.length}).`,
    });
  }

  // 1. Resolve qual Prefeitura (institution_id) está realizando a consulta
  let resolvedInstitutionId =
    typeof req.body?.institutionId === 'string' && req.body.institutionId.trim()
      ? req.body.institutionId.trim()
      : '';

  if (req.headers?.authorization) {
    const auth = await verifySupabaseAuthHeader(req.headers.authorization);
    if (auth.ok && auth.userId) {
      const scope = await resolveCallerInstitutionScope(auth.userId, auth.email);
      if (!scope.isSuperAdmin && scope.institutionId) {
        resolvedInstitutionId = scope.institutionId;
      } else if (!resolvedInstitutionId && scope.institutionId) {
        resolvedInstitutionId = scope.institutionId;
      }
    }
  }

  // 2. Busca primeiro o Certificado A1 exclusivo desta Prefeitura no Cofre Criptografado
  let pfxBuffer: Buffer | null = null;
  let passphrase = '';
  let adnEnv: 'producao' | 'homologacao' | undefined;
  let certOrigin: 'institution_vault' | 'global_env' = 'institution_vault';

  if (resolvedInstitutionId) {
    const instCert = await loadDecryptedInstitutionCertificate(resolvedInstitutionId);
    if (instCert) {
      pfxBuffer = instCert.pfxBuffer;
      passphrase = instCert.passphrase;
      adnEnv = instCert.adnEnv;
    }
  }

  // 3. Fallback opcional para variável de ambiente global (se configurada)
  if (!pfxBuffer) {
    const envPfxBase64 = process.env.NFSE_ADN_CERT_PFX_BASE64?.trim();
    if (envPfxBase64) {
      pfxBuffer = Buffer.from(envPfxBase64, 'base64');
      passphrase = process.env.NFSE_ADN_CERT_PASSWORD ?? '';
      certOrigin = 'global_env';
    }
  }

  if (!pfxBuffer) {
    return res.status(200).json({
      ok: false,
      configured: false,
      institutionId: resolvedInstitutionId || null,
      reason:
        'Nenhum Certificado Digital A1 (e-CNPJ) está cadastrado para esta Prefeitura no Cofre Seguro. Cadastre o arquivo .pfx da Prefeitura abaixo para consultar o XML real direto no ADN da Receita Federal.',
      portalUrl: 'https://www.nfse.gov.br/ConsultaPublica',
    });
  }

  try {
    const adnBase = getAdnBaseUrl(adnEnv);
    const endpoint = `${adnBase}/nfse/${encodeURIComponent(cleanChave)}`;

    const response = await requestAdnMtls(endpoint, pfxBuffer, passphrase);

    if (response.statusCode === 200) {
      const xml = extractXmlFromAdnPayload(response.body);
      if (xml) {
        return res.status(200).json({
          ok: true,
          configured: true,
          source: 'adn_nfse_nacional',
          certOrigin,
          institutionId: resolvedInstitutionId || null,
          chave: cleanChave,
          xml,
        });
      }
      return res.status(502).json({
        ok: false,
        configured: true,
        error: 'O ADN respondeu com sucesso, mas não foi possível extrair o XML da NFS-e.',
      });
    }

    if (response.statusCode === 404) {
      return res.status(200).json({
        ok: false,
        configured: true,
        error: 'NFS-e não encontrada no Ambiente de Dados Nacional (ADN) para a chave informada.',
      });
    }

    if (response.statusCode === 401 || response.statusCode === 403) {
      return res.status(200).json({
        ok: false,
        configured: true,
        error:
          'Acesso negado pelo ADN (401/403). Verifique se o certificado A1 configurado é válido e pertence ao Município/Tomador ou Emitente da nota.',
      });
    }

    return res.status(200).json({
      ok: false,
      configured: true,
      error: `ADN retornou status HTTP ${response.statusCode} ao consultar a chave.`,
    });
  } catch (err: unknown) {
    console.error('[consulta-nfse-chave] Erro mTLS ADN:', err instanceof Error ? err.message : 'Unknown');
    return res.status(200).json({
      ok: false,
      configured: true,
      error:
        err instanceof Error
          ? `Falha na conexão segura (mTLS) com o ADN: ${err.message}`
          : 'Falha ao consultar o Ambiente de Dados Nacional (ADN).',
    });
  }
}
