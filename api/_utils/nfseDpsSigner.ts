/**
 * Montador oficial do XML da DPS (Declaração de Prestação de Serviços — v1.00)
 * e Assinador Digital XMLDSig (ICP-Brasil A1 .pfx) para o Emissor Nacional (Sefin Nacional).
 *
 * Referência: Manual de Integração Sistema Nacional NFS-e / NT 008 (Reforma Tributária)
 */

import zlib from 'node:zlib';
import forge from 'node-forge';
import { SignedXml } from 'xml-crypto';

export interface NfseDpsInput {
  ambiente: 'homologacao' | 'producao';
  serie: string;
  nDPS: number;
  dataCompetencia: string; // YYYY-MM-DD
  cLocEmi: string;         // Código IBGE 7 dígitos do município emitente
  cLocPrestacao?: string;  // Código IBGE 7 dígitos do local da prestação (padrão = cLocEmi)
  prestadorCpfCnpj: string;
  prestadorIM?: string;
  opSimpNac?: 1 | 2 | 3;   // 1=Não Optante, 2=MEI, 3=ME/EPP
  tomadorCpfCnpj: string;
  tomadorNome: string;
  cTribNac: string;        // 6 dígitos (ex: 040101 para Medicina e Biomedicina)
  cNBS?: string;           // 9 dígitos (ex: 123012200)
  xDescServ: string;
  valorServico: number;
  aliquotaIss: number;     // ex: 3.00
  issRetido: boolean;
  valorIrrf?: number;
  cst?: string;
  cClassTrib?: string;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function onlyDigits(raw?: string): string {
  return (raw || '').replace(/\D/g, '');
}

/**
 * Monta o identificador oficial da DPS (45 caracteres após prefixo "DPS"):
 * "DPS" + cLocEmi(7) + tpInsc(1: 1=CPF, 2=CNPJ) + insc(14) + serie(5) + nDPS(15)
 */
export function buildOfficialDpsId(params: {
  cLocEmi: string;
  prestadorCpfCnpj: string;
  serie: string;
  nDPS: number;
}): string {
  const cLoc = onlyDigits(params.cLocEmi).padStart(7, '0').slice(0, 7);
  const doc = onlyDigits(params.prestadorCpfCnpj);
  const tpInsc = doc.length <= 11 ? '1' : '2';
  const insc14 = doc.padStart(14, '0').slice(-14);
  const serie5 = onlyDigits(params.serie || '1').padStart(5, '0').slice(-5);
  const nDps15 = String(Math.max(1, Math.floor(params.nDPS || 1)))
    .padStart(15, '0')
    .slice(-15);

  return `DPS${cLoc}${tpInsc}${insc14}${serie5}${nDps15}`;
}

function formatDhEmiBrazil(date = new Date()): string {
  // Converte para UTC-3 (Brasília) no formato exigido pela Sefin Nacional: YYYY-MM-DDTHH:mm:ss-03:00
  const brMs = date.getTime() - 3 * 60 * 60 * 1000;
  const br = new Date(brMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${br.getUTCFullYear()}-${pad(br.getUTCMonth() + 1)}-${pad(br.getUTCDate())}T${pad(br.getUTCHours())}:${pad(br.getUTCMinutes())}:${pad(br.getUTCSeconds())}-03:00`;
}

/**
 * Gera o XML oficial da DPS (v1.00) pronto para assinatura XMLDSig e envio à Sefin Nacional.
 */
export function buildOfficialDpsXml(input: NfseDpsInput): { dpsId: string; xml: string } {
  const cLocEmi = onlyDigits(input.cLocEmi).padStart(7, '0').slice(0, 7);
  const cLocPrest = onlyDigits(input.cLocPrestacao || cLocEmi).padStart(7, '0').slice(0, 7);
  const prestDoc = onlyDigits(input.prestadorCpfCnpj);
  const tomaDoc = onlyDigits(input.tomadorCpfCnpj);
  const serie = onlyDigits(input.serie || '1') || '1';
  const nDPS = Math.max(1, Math.floor(input.nDPS || 1));
  const cTribNac = onlyDigits(input.cTribNac).padStart(6, '0').slice(0, 6);
  const cNBS = onlyDigits(input.cNBS);
  const tpAmb = input.ambiente === 'producao' ? '1' : '2';
  const opSimpNac = input.opSimpNac ?? 1;
  const tpRetISSQN = input.issRetido ? '2' : '1'; // 1=Não Retido, 2=Retido pelo Tomador
  const dCompet = /^\d{4}-\d{2}-\d{2}$/.test(input.dataCompetencia)
    ? input.dataCompetencia
    : new Date().toISOString().slice(0, 10);

  const dpsId = buildOfficialDpsId({
    cLocEmi,
    prestadorCpfCnpj: prestDoc,
    serie,
    nDPS,
  });

  const prestTag = prestDoc.length <= 11 ? `<CPF>${prestDoc}</CPF>` : `<CNPJ>${prestDoc}</CNPJ>`;
  const tomaTag = tomaDoc.length <= 11 ? `<CPF>${tomaDoc}</CPF>` : `<CNPJ>${tomaDoc}</CNPJ>`;

  const tribFedBlock =
    input.valorIrrf && input.valorIrrf > 0
      ? `<tribFed><vRetIRRF>${input.valorIrrf.toFixed(2)}</vRetIRRF></tribFed>`
      : '';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00">
  <infDPS Id="${dpsId}">
    <tpAmb>${tpAmb}</tpAmb>
    <dhEmi>${formatDhEmiBrazil()}</dhEmi>
    <verAplic>Gestao360_1.0</verAplic>
    <serie>${serie}</serie>
    <nDPS>${nDPS}</nDPS>
    <dCompet>${dCompet}</dCompet>
    <tpEmit>1</tpEmit>
    <cLocEmi>${cLocEmi}</cLocEmi>
    <prest>
      ${prestTag}
      ${input.prestadorIM ? `<IM>${escapeXml(input.prestadorIM.trim())}</IM>` : ''}
      <regTrib>
        <opSimpNac>${opSimpNac}</opSimpNac>
        <regEspTrib>0</regEspTrib>
      </regTrib>
    </prest>
    <toma>
      ${tomaTag}
      <xNome>${escapeXml(input.tomadorNome.trim().slice(0, 150))}</xNome>
    </toma>
    <serv>
      <locPrest>
        <cLocPrestacao>${cLocPrest}</cLocPrestacao>
      </locPrest>
      <cServ>
        <cTribNac>${cTribNac}</cTribNac>
        <xDescServ>${escapeXml(input.xDescServ.trim().slice(0, 2000))}</xDescServ>
        ${cNBS ? `<cNBS>${cNBS.slice(0, 9)}</cNBS>` : ''}
      </cServ>
    </serv>
    <valores>
      <vServPrest>
        <vServ>${Math.max(0, Number(input.valorServico) || 0).toFixed(2)}</vServ>
      </vServPrest>
      <trib>
        <tribMun>
          <tribISSQN>1</tribISSQN>
          <tpRetISSQN>${tpRetISSQN}</tpRetISSQN>
          ${input.aliquotaIss > 0 ? `<pAliq>${input.aliquotaIss.toFixed(2)}</pAliq>` : ''}
        </tribMun>
        ${tribFedBlock}
        <totTrib>
          <indTotTrib>0</indTotTrib>
        </totTrib>
      </trib>
    </valores>
  </infDPS>
</DPS>`;

  return { dpsId, xml };
}

/**
 * Extrai chave privada PEM e certificado X.509 PEM de um buffer PKCS#12 (.pfx/.p12) usando node-forge.
 */
export function extractPemFromPfx(
  pfxBuffer: Buffer,
  passphrase: string
): { privateKeyPem: string; certPem: string; certBase64Clean: string } {
  const pfxDer = pfxBuffer.toString('binary');
  const pfxAsn1 = forge.asn1.fromDer(pfxDer);
  const p12 = forge.pkcs12.pkcs12FromAsn1(pfxAsn1, false, passphrase);

  const keyBags = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
    forge.pki.oids.pkcs8ShroudedKeyBag
  ];
  const fallbackKeyBags = p12.getBags({ bagType: forge.pki.oids.keyBag })[
    forge.pki.oids.keyBag
  ];
  const keyObj = keyBags?.[0]?.key || fallbackKeyBags?.[0]?.key;

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag];
  const certObj = certBags?.[0]?.cert;

  if (!keyObj || !certObj) {
    throw new Error('Não foi possível extrair a chave privada e o certificado X.509 do arquivo .pfx.');
  }

  const privateKeyPem = forge.pki.privateKeyToPem(keyObj);
  const certPem = forge.pki.certificateToPem(certObj);
  const certBase64Clean = certPem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');

  return { privateKeyPem, certPem, certBase64Clean };
}

/**
 * Assina a tag `<infDPS>` do XML da DPS com XMLDSig (enveloped-signature + exc-c14n + RSA-SHA1)
 * conforme especificação da Sefin Nacional.
 */
export function signDpsXmlWithPfx(
  dpsXml: string,
  pfxBuffer: Buffer,
  passphrase: string
): string {
  const { privateKeyPem, certPem } = extractPemFromPfx(pfxBuffer, passphrase);

  const sig = new SignedXml({
    privateKey: privateKeyPem,
    publicCert: certPem,
    canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
  });

  sig.addReference({
    xpath: "//*[local-name(.)='infDPS']",
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/2001/10/xml-exc-c14n#',
    ],
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
  });

  sig.computeSignature(dpsXml, {
    location: { reference: "//*[local-name(.)='infDPS']", action: 'after' },
  });

  return sig.getSignedXml();
}

/**
 * Compacta o XML assinado em GZip + Base64 (`dpsXmlGZipB64`) exigido pela API Sefin Nacional.
 */
export function compressDpsToGzipBase64(signedXml: string): string {
  return zlib.gzipSync(Buffer.from(signedXml, 'utf8')).toString('base64');
}
