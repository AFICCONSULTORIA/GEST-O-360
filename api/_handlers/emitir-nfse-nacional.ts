/**
 * Emissor Oficial de NFS-e Padrão Nacional (Sefin Nacional)
 * - mode: "preview_dps" -> Gera e valida o XML oficial da DPS v1.00 sem transmitir
 * - mode: "emit"        -> Assina a DPS com XMLDSig (Certificado A1) e transmite via mTLS
 *                          para https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse (Homologação)
 *                          ou https://sefin.nfse.gov.br/SefinNacional/nfse (Produção)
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
  validatePfxCertificate,
} from '../_utils/certVault.js';
import {
  buildOfficialDpsXml,
  compressDpsToGzipBase64,
  signDpsXmlWithPfx,
  type NfseDpsInput,
} from '../_utils/nfseDpsSigner.js';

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

function getSefinBaseUrl(ambiente: 'homologacao' | 'producao'): string {
  return ambiente === 'producao'
    ? 'https://sefin.nfse.gov.br'
    : 'https://sefin.producaorestrita.nfse.gov.br';
}

function postSefinMtls(
  urlStr: string,
  jsonBody: string,
  pfxBuffer: Buffer,
  passphrase: string,
  timeoutMs = 15000
): Promise<{ statusCode: number; body: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'POST',
        pfx: pfxBuffer,
        passphrase,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Content-Length': Buffer.byteLength(jsonBody, 'utf8'),
          'User-Agent': 'Gestao360-SefinNacional-Emitter/1.0',
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve({
            statusCode: res.statusCode || 500,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        );
      }
    );

    req.on('timeout', () => req.destroy(new Error('Timeout ao transmitir DPS para a Sefin Nacional.')));
    req.on('error', (err) => reject(err));
    req.write(jsonBody);
    req.end();
  });
}

async function persistEmissionRecord(record: Record<string, unknown>): Promise<void> {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return;

  try {
    await fetch(`${url}/rest/v1/nfse_emissions`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(record),
    });
  } catch {
    // Best-effort: não bloqueia retorno da nota autorizada se o log falhar
  }
}

function parseSefinErrors(rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    if (Array.isArray(parsed.erros) && parsed.erros.length > 0) {
      return parsed.erros
        .map((e: Record<string, unknown>) =>
          `${e.Codigo || e.codigo || ''}${e.Codigo || e.codigo ? ': ' : ''}${e.Descricao || e.descricao || e.mensagem || JSON.stringify(e)}`
        )
        .join(' | ');
    }
    if (typeof parsed.erro === 'string') return parsed.erro;
    if (typeof parsed.mensagem === 'string') return parsed.mensagem;
  } catch {
    // texto puro
  }
  return rawBody.slice(0, 400) || 'Erro desconhecido retornado pela Sefin Nacional.';
}

export default async function handler(req: NodeRequest, res: NodeResponse) {
  const allowedOrigin = resolveAllowedOrigin(req.headers?.origin);
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'anon')
    .split(',')[0]
    .trim();
  if (!(await checkRateLimitAsync(`emitir-nfse:${clientIp}`, 15, 60_000))) {
    return res.status(429).json({ error: 'Limite de emissões excedido. Aguarde um minuto.' });
  }

  const body = req.body || {};
  const mode = body.mode === 'preview_dps' ? 'preview_dps' : 'emit';
  const ambiente: 'homologacao' | 'producao' =
    body.ambiente === 'producao' ? 'producao' : 'homologacao';

  const dpsInput: NfseDpsInput = {
    ambiente,
    serie: String(body.serie || '1'),
    nDPS: Number(body.nDPS || 1),
    dataCompetencia: String(body.dataCompetencia || new Date().toISOString().slice(0, 10)),
    cLocEmi: String(body.cLocEmi || ''),
    cLocPrestacao: body.cLocPrestacao ? String(body.cLocPrestacao) : undefined,
    prestadorCpfCnpj: String(body.prestadorCpfCnpj || ''),
    prestadorIM: body.prestadorIM ? String(body.prestadorIM) : undefined,
    opSimpNac: (Number(body.opSimpNac) as 1 | 2 | 3) || 1,
    tomadorCpfCnpj: String(body.tomadorCpfCnpj || ''),
    tomadorNome: String(body.tomadorNome || ''),
    cTribNac: String(body.cTribNac || ''),
    cNBS: body.cNBS ? String(body.cNBS) : undefined,
    xDescServ: String(body.xDescServ || ''),
    valorServico: Number(body.valorServico || 0),
    aliquotaIss: Number(body.aliquotaIss || 0),
    issRetido: Boolean(body.issRetido),
    valorIrrf: Number(body.valorIrrf || 0),
    cst: body.cst ? String(body.cst) : undefined,
    cClassTrib: body.cClassTrib ? String(body.cClassTrib) : undefined,
  };

  if (
    !dpsInput.prestadorCpfCnpj.replace(/\D/g, '') ||
    !dpsInput.tomadorCpfCnpj.replace(/\D/g, '') ||
    !dpsInput.tomadorNome.trim() ||
    !dpsInput.cLocEmi.replace(/\D/g, '') ||
    !dpsInput.cTribNac.replace(/\D/g, '') ||
    !dpsInput.xDescServ.trim() ||
    dpsInput.valorServico <= 0
  ) {
    return res.status(400).json({
      ok: false,
      error:
        'Preencha os campos obrigatórios: CNPJ/CPF do Prestador e Tomador, Nome do Tomador, IBGE do Município, Código de Tributação Nacional (cTribNac), Descrição e Valor do Serviço.',
    });
  }

  const { dpsId, xml: unsignedDpsXml } = buildOfficialDpsXml(dpsInput);

  // Modo prévia: devolve o XML oficial da DPS v1.00 sem assinar nem transmitir
  if (mode === 'preview_dps') {
    return res.status(200).json({
      ok: true,
      mode: 'preview_dps',
      ambiente,
      dpsId,
      xmlDps: unsignedDpsXml,
    });
  }

  // Modo emissão real: exige autenticação JWT + Certificado Digital A1
  const auth = await verifySupabaseAuthHeader(req.headers?.authorization);
  if (!auth.ok || !auth.userId) {
    return res.status(auth.status || 401).json({
      ok: false,
      error: auth.error || 'Faça login no Gestão 360 para assinar e emitir NFS-e na Sefin Nacional.',
    });
  }

  const scope = await resolveCallerInstitutionScope(auth.userId, auth.email);
  const requestedInstId = typeof body.institutionId === 'string' ? body.institutionId.trim() : '';
  const institutionId = scope.isSuperAdmin
    ? requestedInstId || scope.institutionId || 'inst_1'
    : scope.institutionId || 'inst_1';

  // Resolve o Certificado A1: 1) avulso enviado na requisição (para prestadores externos) ou 2) cofre da Prefeitura
  let pfxBuffer: Buffer | null = null;
  let passphrase = '';

  const oneTimePfx = typeof body.oneTimePfxBase64 === 'string' ? body.oneTimePfxBase64.trim() : '';
  const oneTimePwd = typeof body.oneTimePassword === 'string' ? body.oneTimePassword : '';

  if (oneTimePfx) {
    const cleanB64 = oneTimePfx.includes(',') ? oneTimePfx.split(',')[1] : oneTimePfx;
    const buf = Buffer.from(cleanB64, 'base64');
    const check = validatePfxCertificate(buf, oneTimePwd);
    if (!check.valid) {
      return res.status(400).json({ ok: false, error: check.error });
    }
    pfxBuffer = buf;
    passphrase = oneTimePwd;
  } else {
    const instCert = await loadDecryptedInstitutionCertificate(institutionId);
    if (instCert) {
      pfxBuffer = instCert.pfxBuffer;
      passphrase = instCert.passphrase;
    }
  }

  if (!pfxBuffer) {
    return res.status(400).json({
      ok: false,
      configured: false,
      error:
        'Nenhum Certificado Digital A1 (e-CNPJ .pfx) encontrado para assinar a DPS. Cadastre o Certificado A1 da Prefeitura no Cofre ou anexe o .pfx do emitente abaixo.',
    });
  }

  const valorIss = dpsInput.issRetido ? dpsInput.valorServico * (dpsInput.aliquotaIss / 100) : 0;
  const valorLiquido = Math.max(0, dpsInput.valorServico - valorIss - (dpsInput.valorIrrf || 0));

  try {
    const signedXml = signDpsXmlWithPfx(unsignedDpsXml, pfxBuffer, passphrase);
    const dpsXmlGZipB64 = compressDpsToGzipBase64(signedXml);

    const sefinBase = getSefinBaseUrl(ambiente);
    const endpoint = `${sefinBase}/SefinNacional/nfse`;
    const sefinResp = await postSefinMtls(
      endpoint,
      JSON.stringify({ dpsXmlGZipB64 }),
      pfxBuffer,
      passphrase
    );

    if (sefinResp.statusCode === 200 || sefinResp.statusCode === 201) {
      const parsed = JSON.parse(sefinResp.body) as Record<string, unknown>;
      const nfseGzipB64 =
        typeof parsed.nfseXmlGZipB64 === 'string' ? parsed.nfseXmlGZipB64 : '';
      const xmlNfse = nfseGzipB64
        ? zlib.gunzipSync(Buffer.from(nfseGzipB64, 'base64')).toString('utf8')
        : '';
      const chaveAcesso =
        (typeof parsed.chaveAcesso === 'string' && parsed.chaveAcesso) ||
        xmlNfse.match(/Id="NFSe?([0-9A-Za-z]{50})"/)?.[1] ||
        '';
      const numeroNfse = xmlNfse.match(/<nNFSe>(\d+)<\/nNFSe>/)?.[1] || '';

      await persistEmissionRecord({
        institution_id: institutionId,
        ambiente,
        status: 'autorizada',
        dps_id: dpsId,
        dps_serie: dpsInput.serie,
        dps_numero: dpsInput.nDPS,
        chave_acesso: chaveAcesso || null,
        numero_nfse: numeroNfse || null,
        prestador_cnpj: dpsInput.prestadorCpfCnpj.replace(/\D/g, ''),
        prestador_nome: typeof body.prestadorNome === 'string' ? body.prestadorNome : null,
        tomador_cpf_cnpj: dpsInput.tomadorCpfCnpj.replace(/\D/g, ''),
        tomador_nome: dpsInput.tomadorNome,
        codigo_ibge_municipio: dpsInput.cLocEmi.replace(/\D/g, ''),
        codigo_trib_nac: dpsInput.cTribNac.replace(/\D/g, ''),
        codigo_nbs: dpsInput.cNBS?.replace(/\D/g, '') || null,
        descricao_servico: dpsInput.xDescServ,
        cst: dpsInput.cst || null,
        c_class_trib: dpsInput.cClassTrib || null,
        valor_servico: dpsInput.valorServico,
        aliquota_iss: dpsInput.aliquotaIss,
        iss_retido: dpsInput.issRetido,
        valor_irrf: dpsInput.valorIrrf || 0,
        valor_liquido: valorLiquido,
        xml_dps_assinado: signedXml,
        xml_nfse_autorizada: xmlNfse || null,
        created_by: auth.userId,
      });

      return res.status(200).json({
        ok: true,
        status: 'autorizada',
        ambiente,
        dpsId,
        chaveAcesso,
        numeroNfse,
        xmlNfse,
        xmlDpsAssinado: signedXml,
      });
    }

    const erroSefin = parseSefinErrors(sefinResp.body);

    await persistEmissionRecord({
      institution_id: institutionId,
      ambiente,
      status: 'rejeitada',
      dps_id: dpsId,
      dps_serie: dpsInput.serie,
      dps_numero: dpsInput.nDPS,
      prestador_cnpj: dpsInput.prestadorCpfCnpj.replace(/\D/g, ''),
      tomador_cpf_cnpj: dpsInput.tomadorCpfCnpj.replace(/\D/g, ''),
      tomador_nome: dpsInput.tomadorNome,
      codigo_ibge_municipio: dpsInput.cLocEmi.replace(/\D/g, ''),
      codigo_trib_nac: dpsInput.cTribNac.replace(/\D/g, ''),
      descricao_servico: dpsInput.xDescServ,
      valor_servico: dpsInput.valorServico,
      aliquota_iss: dpsInput.aliquotaIss,
      iss_retido: dpsInput.issRetido,
      valor_irrf: dpsInput.valorIrrf || 0,
      valor_liquido: valorLiquido,
      xml_dps_assinado: signedXml,
      erro_sefin: erroSefin,
      created_by: auth.userId,
    });

    return res.status(200).json({
      ok: false,
      status: 'rejeitada',
      httpStatus: sefinResp.statusCode,
      dpsId,
      error: `Sefin Nacional rejeitou a DPS (HTTP ${sefinResp.statusCode}): ${erroSefin}`,
      xmlDpsAssinado: signedXml,
    });
  } catch (err: unknown) {
    console.error('[emitir-nfse-nacional] Erro:', err instanceof Error ? err.message : 'Unknown');
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Erro interno ao assinar/emitir NFS-e Nacional.',
    });
  }
}
