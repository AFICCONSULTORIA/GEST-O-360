/**
 * Download do PDF oficial do DANFSe direto da Sefin Nacional (mTLS com Certificado A1)
 * GET /api/danfse-pdf?chave=<50-caracteres>&ambiente=homologacao|producao&institutionId=...
 */

import https from 'node:https';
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
  query?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface NodeResponse {
  setHeader: (name: string, value: string) => NodeResponse;
  status: (code: number) => NodeResponse;
  json: (payload: unknown) => NodeResponse;
  send?: (body: Buffer | string) => NodeResponse;
  end: (body?: Buffer | string) => NodeResponse;
}

function fetchDanfsePdfMtls(
  urlStr: string,
  pfxBuffer: Buffer,
  passphrase: string,
  timeoutMs = 15000
): Promise<{ statusCode: number; body: Buffer }> {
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
        headers: { Accept: 'application/pdf' },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve({ statusCode: res.statusCode || 500, body: Buffer.concat(chunks) })
        );
      }
    );
    req.on('timeout', () => req.destroy(new Error('Timeout ao baixar DANFSe da Sefin Nacional.')));
    req.on('error', (err) => reject(err));
    req.end();
  });
}

export default async function handler(req: NodeRequest, res: NodeResponse) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
    .split(',')[0]
    .trim();
  if (!(await checkRateLimitAsync(`danfse-pdf:${clientIp}`, 20, 60_000))) {
    return res.status(429).json({ error: 'Limite excedido. Aguarde um minuto.' });
  }

  const auth = await verifySupabaseAuthHeader(req.headers?.authorization);
  if (!auth.ok || !auth.userId) {
    return res.status(auth.status || 401).json({ error: auth.error || 'Autenticação obrigatória.' });
  }

  const rawChave = typeof req.query?.chave === 'string' ? req.query.chave : '';
  const chave = rawChave.replace(/^NFSe?/i, '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (chave.length !== 50) {
    return res.status(400).json({ error: 'Chave de acesso da NFS-e deve possuir 50 caracteres.' });
  }

  const scope = await resolveCallerInstitutionScope(auth.userId, auth.email);
  const reqInst = typeof req.query?.institutionId === 'string' ? req.query.institutionId.trim() : '';
  const institutionId = scope.isSuperAdmin
    ? reqInst || scope.institutionId || 'inst_1'
    : scope.institutionId || 'inst_1';

  const instCert = await loadDecryptedInstitutionCertificate(institutionId);
  if (!instCert) {
    return res.status(400).json({ error: 'Certificado A1 da Prefeitura não encontrado no Cofre.' });
  }

  const ambiente = req.query?.ambiente === 'producao' ? 'producao' : instCert.adnEnv;
  const sefinBase =
    ambiente === 'producao'
      ? 'https://sefin.nfse.gov.br'
      : 'https://sefin.producaorestrita.nfse.gov.br';

  try {
    const pdfResp = await fetchDanfsePdfMtls(
      `${sefinBase}/danfse/${encodeURIComponent(chave)}`,
      instCert.pfxBuffer,
      instCert.passphrase
    );

    if (pdfResp.statusCode !== 200) {
      return res.status(pdfResp.statusCode).json({
        error: `Sefin Nacional retornou HTTP ${pdfResp.statusCode} ao gerar o DANFSe PDF.`,
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="DANFSe-${chave}.pdf"`);
    res.status(200);
    if (res.send) return res.send(pdfResp.body);
    return res.end(pdfResp.body);
  } catch (err: unknown) {
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Erro ao baixar DANFSe oficial.',
    });
  }
}
