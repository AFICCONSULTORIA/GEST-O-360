/**
 * Leitor e Extrator Inteligente de Notas Fiscais em PDF (DANFE e DANFSe v2.0)
 * Suporte a:
 * - DANFSe v2.0 da NFS-e Padrão Nacional (NT 008 / Reforma Tributária IBS/CBS)
 * - DANFE da NF-e Modelo 55 (NT 2026.010 da Reforma Tributária)
 *
 * Estratégia em 2 camadas:
 * 1. Extração vetorial fiel no navegador via `pdfjs-dist` com loader 3-níveis + leitura espacial 2D (X/Y)
 * 2. Fallback para IA Multimodal Gemini (`/api/extract-pdf`) quando o PDF for imagem escaneada
 */

import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore - Vite resolves ?url imports to local static asset path
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseFiscalNumber, roundCurrency } from './fiscalValidatorEngine';
import { getApiAuthHeaders } from '../lib/supabase';

if (typeof window !== 'undefined') {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      pdfWorkerUrl ||
      `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '6.5.438'}/build/pdf.worker.min.mjs`;
  } catch {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '6.5.438'}/build/pdf.worker.min.mjs`;
  }
}

export interface PdfTextToken {
  page: number;
  x: number;
  y: number;
  str: string;
}

export interface ExtractedFiscalPdf {
  docType: 'NFE_55' | 'NFSE_NACIONAL';
  chNFe?: string;
  chNFSe?: string;
  nNF?: string;
  serie?: string;
  dhEmi?: string;
  natOp?: string;
  cst?: string;
  cClassTrib?: string;
  issRetido?: boolean;
  cLocIncid?: string;
  emitter: {
    nome: string;
    cnpj?: string;
    ie?: string;
    municipio?: string;
    uf?: string;
  };
  recipient: {
    nome: string;
    cnpj?: string;
    cpf?: string;
    municipio?: string;
    uf?: string;
  };
  items: Array<{
    nItem: number;
    xProd: string;
    ncm?: string;
    cClassTrib?: string;
    vProd: number;
    vBC: number;
    pIBSUF?: number;
    vIBSUF?: number;
    pIBSMun?: number;
    vIBSMun?: number;
    pCBS?: number;
    vCBS?: number;
    pIS?: number;
    vIS?: number;
  }>;
  totals: {
    vProd: number;
    vNF: number;
    vIBSUF?: number;
    vIBSMun?: number;
    vCBS?: number;
    vIS?: number;
    vISSQN?: number;
    vISSRet?: number;
    vRetFederais?: number;
    vServ?: number;
    vDescIncond?: number;
    vDed?: number;
    vBCISS?: number;
    pAliqISS?: number;
    vBCReforma?: number;
    pAliqEfetUF?: number;
    pAliqEfetMun?: number;
    pAliqEfetCBS?: number;
    vLiq?: number;
  };
  xmlGenerated: string;
  source: 'ai_vision' | 'text_stream';
  rawText?: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = (error) => reject(error);
  });
}

/**
 * Reconstrói um XML estruturado canônico a partir dos dados reais extraídos do PDF
 */
export function buildXmlFromExtractedData(data: Partial<ExtractedFiscalPdf>): string {
  const isNFe = data.docType === 'NFE_55' || !data.docType;

  if (isNFe) {
    const rawKey = (data.chNFe || '').replace(/\D/g, '') || '35260100000000000191550010000012341234567890';
    const nNF = data.nNF || '1';
    const serie = data.serie || '1';
    const dhEmi = data.dhEmi || new Date().toISOString();
    const natOp = escapeXml(data.natOp || 'OPERAÇÃO EXTRAÍDA DE PDF');
    const emitNome = escapeXml(data.emitter?.nome || 'Emitente Extraído do DANFE');
    const emitCnpj = (data.emitter?.cnpj || '').replace(/\D/g, '') || '00000000000191';
    const destNome = escapeXml(data.recipient?.nome || 'Destinatário Extraído do DANFE');
    const destCnpj = (data.recipient?.cnpj || data.recipient?.cpf || '').replace(/\D/g, '') || '99999999000188';

    const items =
      data.items && data.items.length > 0
        ? data.items
        : [
            {
              nItem: 1,
              xProd: 'Item Extraído do DANFE',
              cClassTrib: data.cClassTrib || '000001',
              vProd: data.totals?.vProd || data.totals?.vNF || 0,
              vBC: data.totals?.vProd || data.totals?.vNF || 0,
              pIBSUF: 0,
              vIBSUF: data.totals?.vIBSUF || 0,
              pIBSMun: 0,
              vIBSMun: data.totals?.vIBSMun || 0,
              pCBS: 0,
              vCBS: data.totals?.vCBS || 0,
            },
          ];

    let itemsXml = '';
    let sumIBSUF = 0;
    let sumIBSMun = 0;
    let sumCBS = 0;
    let sumIS = 0;

    items.forEach((it, idx) => {
      const nItem = it.nItem || idx + 1;
      const vProd = parseFiscalNumber(it.vProd);
      const vBC = parseFiscalNumber(it.vBC || vProd);
      const pIBSUF = parseFiscalNumber(it.pIBSUF);
      const vIBSUF = parseFiscalNumber(it.vIBSUF);
      const pIBSMun = parseFiscalNumber(it.pIBSMun);
      const vIBSMun = parseFiscalNumber(it.vIBSMun);
      const pCBS = parseFiscalNumber(it.pCBS);
      const vCBS = parseFiscalNumber(it.vCBS);
      const pIS = parseFiscalNumber(it.pIS);
      const vIS = parseFiscalNumber(it.vIS);

      sumIBSUF += vIBSUF;
      sumIBSMun += vIBSMun;
      sumCBS += vCBS;
      sumIS += vIS;

      itemsXml += `
    <det nItem="${nItem}">
      <prod>
        <cProd>${nItem}</cProd>
        <xProd>${escapeXml(it.xProd || `Item ${nItem}`)}</xProd>
        ${it.ncm ? `<NCM>${it.ncm}</NCM>` : ''}
        <vProd>${vProd.toFixed(2)}</vProd>
      </prod>
      <imposto>
        <UB>
          <CST>${data.cst || '000'}</CST>
          <cClassTrib>${it.cClassTrib || data.cClassTrib || '000001'}</cClassTrib>
          <vBC>${vBC.toFixed(2)}</vBC>
          <pIBSUF>${pIBSUF.toFixed(2)}</pIBSUF>
          <vIBSUF>${vIBSUF.toFixed(2)}</vIBSUF>
          <pIBSMun>${pIBSMun.toFixed(2)}</pIBSMun>
          <vIBSMun>${vIBSMun.toFixed(2)}</vIBSMun>
          <pCBS>${pCBS.toFixed(2)}</pCBS>
          <vCBS>${vCBS.toFixed(2)}</vCBS>
        </UB>
        ${
          pIS > 0 || vIS > 0
            ? `<IS><vBCIS>${vBC.toFixed(2)}</vBCIS><pIS>${pIS.toFixed(2)}</pIS><vIS>${vIS.toFixed(2)}</vIS></IS>`
            : ''
        }
      </imposto>
    </det>`;
    });

    const vProdTotal = parseFiscalNumber(data.totals?.vProd || data.totals?.vNF || 0);
    const vNFTotal = parseFiscalNumber(data.totals?.vNF || vProdTotal);
    const vIBSUFTotal = parseFiscalNumber(data.totals?.vIBSUF) || roundCurrency(sumIBSUF);
    const vIBSMunTotal = parseFiscalNumber(data.totals?.vIBSMun) || roundCurrency(sumIBSMun);
    const vCBSTotal = parseFiscalNumber(data.totals?.vCBS) || roundCurrency(sumCBS);
    const vISTotal = parseFiscalNumber(data.totals?.vIS) || roundCurrency(sumIS);

    return `<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe${rawKey}" versao="5.00">
    <ide>
      <cUF>${rawKey.substring(0, 2) || '51'}</cUF>
      <cNF>${rawKey.substring(35, 43) || '12345678'}</cNF>
      <natOp>${natOp}</natOp>
      <mod>55</mod>
      <serie>${serie}</serie>
      <nNF>${nNF}</nNF>
      <dhEmi>${dhEmi}</dhEmi>
      <tpNF>1</tpNF>
      <idDest>1</idDest>
    </ide>
    <emit>
      <CNPJ>${emitCnpj}</CNPJ>
      <xNome>${emitNome}</xNome>
      ${data.emitter?.ie ? `<IE>${escapeXml(data.emitter.ie)}</IE>` : ''}
    </emit>
    <dest>
      <CNPJ>${destCnpj}</CNPJ>
      <xNome>${destNome}</xNome>
    </dest>
    ${itemsXml}
    <total>
      <ICMSTot>
        <vProd>${vProdTotal.toFixed(2)}</vProd>
        <vNF>${vNFTotal.toFixed(2)}</vNF>
      </ICMSTot>
      <UBTot>
        <vIBSUF>${vIBSUFTotal.toFixed(2)}</vIBSUF>
        <vIBSMun>${vIBSMunTotal.toFixed(2)}</vIBSMun>
        <vCBS>${vCBSTotal.toFixed(2)}</vCBS>
        ${vISTotal > 0 ? `<vIS>${vISTotal.toFixed(2)}</vIS>` : ''}
      </UBTot>
    </total>
  </infNFe>
</NFe>`;
  }

  // NFS-e Padrão Nacional (DANFSe v2.0)
  const rawKey =
    (data.chNFSe || '').replace(/^NFSe?/i, '').replace(/[^0-9A-Za-z]/g, '') ||
    '51018031246098585000125000000000000126120000000000';
  const nNFSe = data.nNF || '1';
  const emitNome = escapeXml(data.emitter?.nome || 'Prestador Extraído do DANFSe');
  const emitCnpj = (data.emitter?.cnpj || '').replace(/\D/g, '') || '00000000000191';
  const destNome = escapeXml(data.recipient?.nome || 'Tomador Extraído do DANFSe');
  const destCnpj = (data.recipient?.cnpj || data.recipient?.cpf || '').replace(/\D/g, '') || '99999999000188';

  const vServ = parseFiscalNumber(data.totals?.vServ ?? data.totals?.vNF ?? 0);
  const vBCISS = parseFiscalNumber(data.totals?.vBCISS ?? vServ);
  const pAliqISS = parseFiscalNumber(data.totals?.pAliqISS ?? 0);
  const vISS = parseFiscalNumber(data.totals?.vISSQN ?? 0);
  const issRetido = Boolean(data.issRetido);
  const vISSRet = issRetido ? parseFiscalNumber(data.totals?.vISSRet ?? vISS) : 0;
  const vRetFederais = parseFiscalNumber(data.totals?.vRetFederais ?? 0);
  const vTotNF = parseFiscalNumber(data.totals?.vNF ?? vServ);
  const vLiq = parseFiscalNumber(
    data.totals?.vLiq ?? Math.max(0, vServ - vISSRet - vRetFederais)
  );

  const vBCReforma = parseFiscalNumber(data.totals?.vBCReforma ?? vServ);
  const pAliqEfetUF = parseFiscalNumber(data.totals?.pAliqEfetUF ?? 0);
  const pAliqEfetMun = parseFiscalNumber(data.totals?.pAliqEfetMun ?? 0);
  const pAliqEfetCBS = parseFiscalNumber(data.totals?.pAliqEfetCBS ?? 0);
  const vIBSUF = parseFiscalNumber(data.totals?.vIBSUF ?? 0);
  const vIBSMun = parseFiscalNumber(data.totals?.vIBSMun ?? 0);
  const vCBS = parseFiscalNumber(data.totals?.vCBS ?? 0);
  const cst = data.cst || '';
  const cClassTrib = data.cClassTrib || data.items?.[0]?.cClassTrib || '';
  const cLocIncid = data.cLocIncid || rawKey.substring(0, 7);

  return `<?xml version="1.0" encoding="UTF-8"?>
<CompNFSe xmlns="http://www.sped.fazenda.gov.br/nfse">
  <infNFSe Id="NFSe${rawKey}">
    <nNFSe>${escapeXml(nNFSe)}</nNFSe>
    <dhEmi>${data.dhEmi || new Date().toISOString()}</dhEmi>
    <cLocIncid>${cLocIncid}</cLocIncid>
    <prest>
      <CNPJ>${emitCnpj}</CNPJ>
      <xNome>${emitNome}</xNome>
    </prest>
    <toma>
      <CNPJ>${destCnpj}</CNPJ>
      <xNome>${destNome}</xNome>
    </toma>
    <serv>
      <xDescServ>${escapeXml(data.items?.[0]?.xProd || 'Serviços Extraídos do DANFSe')}</xDescServ>
      <valores>
        <vServ>${vServ.toFixed(2)}</vServ>
        <vDescIncond>${parseFiscalNumber(data.totals?.vDescIncond ?? 0).toFixed(2)}</vDescIncond>
        <vDed>${parseFiscalNumber(data.totals?.vDed ?? 0).toFixed(2)}</vDed>
        <vBCISS>${vBCISS.toFixed(2)}</vBCISS>
        <pAliqISS>${pAliqISS.toFixed(2)}</pAliqISS>
        <vISS>${vISS.toFixed(2)}</vISS>
        <vISSRet>${vISSRet.toFixed(2)}</vISSRet>
        <vRetFederais>${vRetFederais.toFixed(2)}</vRetFederais>
        <issRetido>${issRetido ? '1' : '0'}</issRetido>
        <vTotNF>${vTotNF.toFixed(2)}</vTotNF>
        <vLiq>${vLiq.toFixed(2)}</vLiq>
      </valores>
      <IBSCBS>
        ${cst ? `<CST>${escapeXml(cst)}</CST>` : ''}
        ${cClassTrib ? `<cClassTrib>${escapeXml(cClassTrib)}</cClassTrib>` : ''}
        <vBC>${vBCReforma.toFixed(2)}</vBC>
        <pAliqEfetMun>${pAliqEfetMun.toFixed(2)}</pAliqEfetMun>
        <vIBSMun>${vIBSMun.toFixed(2)}</vIBSMun>
        <pAliqEfetUF>${pAliqEfetUF.toFixed(2)}</pAliqEfetUF>
        <vIBSUF>${vIBSUF.toFixed(2)}</vIBSUF>
        <pAliqEfetCBS>${pAliqEfetCBS.toFixed(2)}</pAliqEfetCBS>
        <vCBS>${vCBS.toFixed(2)}</vCBS>
      </IBSCBS>
    </serv>
  </infNFSe>
</CompNFSe>`;
}

/**
 * Carrega documento PDF usando fallback de 3 níveis (Worker local -> Worker em memória -> CDN unpkg)
 */
async function loadPdfDocumentResilient(arrayBuffer: ArrayBuffer) {
  try {
    const task1 = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer.slice(0)),
      useSystemFonts: true,
    });
    return await task1.promise;
  } catch (err1) {
    console.warn('[pdfFiscalReader] Tentativa 1 (worker local) falhou, ativando worker em memória:', err1);
  }

  try {
    // @ts-ignore - import dinâmico para execução in-thread sem depender de URL externa
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs');
    if (workerModule && typeof globalThis !== 'undefined') {
      (globalThis as Record<string, unknown>).pdfjsWorker = workerModule;
    }
    const task2 = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer.slice(0)),
      useSystemFonts: true,
    });
    return await task2.promise;
  } catch (err2) {
    console.warn('[pdfFiscalReader] Tentativa 2 (worker em memória) falhou, tentando CDN:', err2);
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '6.5.438'}/build/pdf.worker.min.mjs`;
  const task3 = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer.slice(0)),
    useSystemFonts: true,
  });
  return await task3.promise;
}

/**
 * Extrai tokens 2D (x, y, str) e texto ordenado de um PDF via `pdfjs-dist`
 */
export async function extractPdfTokensAndText(file: File): Promise<{
  tokens: PdfTextToken[];
  rawText: string;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await loadPdfDocumentResilient(arrayBuffer);

  const tokens: PdfTextToken[] = [];
  const pageTexts: string[] = [];
  const maxPages = Math.min(pdf.numPages, 10);

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    const linesMap = new Map<number, Array<{ x: number; str: string }>>();
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
      const x = Math.round(Number(transform[4]) || 0);
      const y = Math.round(Number(transform[5]) || 0);
      tokens.push({ page: pageNum, x, y, str: item.str.trim() });

      const yBucket = Math.round(y / 3) * 3;
      const bucket = linesMap.get(yBucket) || [];
      bucket.push({ x, str: item.str.trim() });
      linesMap.set(yBucket, bucket);
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const lines = sortedYs.map((y) => {
      const cells = (linesMap.get(y) || []).sort((a, b) => a.x - b.x);
      return cells.map((c) => c.str).join(' ');
    });
    pageTexts.push(lines.filter(Boolean).join('\n'));
  }

  return { tokens, rawText: pageTexts.join('\n') };
}

export async function extractTextFromPdfClientSide(file: File): Promise<string> {
  const { rawText } = await extractPdfTokensAndText(file);
  return rawText;
}

/**
 * Localiza um rótulo na página (por coordenadas X/Y) e retorna o texto posicionado
 * imediatamente ABAIXO dele na mesma coluna (essencial para tabelas multi-coluna do DANFSe v2.0).
 */
function findValueBelowLabel(
  tokens: PdfTextToken[],
  labelRegex: RegExp,
  options: { xTolerance?: number; maxYDelta?: number; minYDelta?: number; occurrence?: number } = {}
): string | undefined {
  const xTol = options.xTolerance ?? 32;
  const minDy = options.minYDelta ?? 4;
  const maxDy = options.maxYDelta ?? 24;
  const targetIdx = options.occurrence ?? 0;

  // Agrupa tokens contíguos na mesma linha e mesma célula para casar rótulos compostos
  const matches: PdfTextToken[] = [];
  for (const t of tokens) {
    if (labelRegex.test(t.str)) {
      matches.push(t);
    }
  }

  const labelToken = matches[targetIdx];
  if (!labelToken) return undefined;

  // Coleta todos os tokens na mesma página, imediatamente abaixo do rótulo e alinhados na coluna X
  const candidates = tokens
    .filter(
      (t) =>
        t.page === labelToken.page &&
        t.y < labelToken.y - minDy &&
        t.y >= labelToken.y - maxDy &&
        t.x >= labelToken.x - xTol &&
        t.x <= labelToken.x + 150
    )
    .sort((a, b) => b.y - a.y || a.x - b.x);

  if (candidates.length === 0) return undefined;

  // Pega apenas a linha mais próxima do rótulo
  const topY = candidates[0].y;
  const sameLine = candidates
    .filter((c) => Math.abs(c.y - topY) <= 4)
    .sort((a, b) => a.x - b.x);

  return sameLine.map((c) => c.str).join(' ').trim();
}

function parseBrMoneyAfterLabel(text: string, labelPattern: RegExp): number | undefined {
  const match = text.match(labelPattern);
  if (!match || !match[1]) return undefined;
  return parseFiscalNumber(match[1]);
}

function parseBrDateToIso(raw?: string): string | undefined {
  if (!raw) return undefined;
  const m = raw.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  if (!m) return undefined;
  return `${m[3]}-${m[2]}-${m[1]}T${m[4] || '12:00:00'}-03:00`;
}

/**
 * Parser determinístico especializado em DANFSe v2.0 (Padrão Nacional) e DANFE NF-e 55.
 * Usa leitura espacial 2D (quando `tokens` estão disponíveis) + fallback por regex multi-linha.
 */
export function parseFiscalPdfText(
  rawText: string,
  tokens: PdfTextToken[] = []
): Partial<ExtractedFiscalPdf> | null {
  const text = rawText.replace(/\r/g, '').trim();
  if (text.length < 30) return null;

  const compactDigits = text.replace(/\s+/g, '');
  const chNFSe =
    text.match(/\b\d{50}\b/)?.[0] ||
    compactDigits.match(/CHAVEDEACESSODANFS-?e[^0-9]*(\d{50})/i)?.[1];
  const chNFe =
    !chNFSe
      ? text.match(/\b\d{44}\b/)?.[0] ||
        text.replace(/[^\d]/g, ' ').match(/\b\d{44}\b/)?.[0]
      : undefined;

  const isNFSe =
    Boolean(chNFSe) ||
    /DANFSe|NFS-e|ISSQN|PRESTADOR\s*\/\s*FORNECEDOR|TOMADOR\s*\/\s*ADQUIRENTE/i.test(text);

  const cnpjMatches = text.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g) || [];

  const getSpatialMoney = (regex: RegExp): number | undefined => {
    if (tokens.length === 0) return undefined;
    const val = findValueBelowLabel(tokens, regex);
    if (!val) return undefined;
    const m = val.match(/R?\$?\s*([\d.]+,\d{2})/) || val.match(/([\d.]+,\d{2})\s*%/);
    return m ? parseFiscalNumber(m[1]) : undefined;
  };

  if (isNFSe) {
    const nNF =
      findValueBelowLabel(tokens, /^N[ÚU]MERO\s+DA\s+NFS-?e$/i)?.match(/\d+/)?.[0] ||
      text.match(/N[ÚU]MERO\s+DA\s+NFS-?e[\s\S]{0,120}?\n\s*(\d{1,15})\b/i)?.[1] ||
      text.match(/N[ÚU]MERO\s+DA\s+NFS-?e[\s\S]{0,80}?\b(\d{1,15})\b/i)?.[1] ||
      (chNFSe ? String(parseInt(chNFSe.substring(23, 36), 10) || '1') : undefined);

    const dhEmiRaw =
      findValueBelowLabel(tokens, /DATA\s+E\s+HORA\s+DA\s+EMISS[ÃA]O\s+DA\s+NFS-?e/i) ||
      text.match(/(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})/)?.[1] ||
      text.match(/COMPET[ÊE]NCIA\s+DA\s+NFS-?e[\s\S]{0,100}?(\d{2}\/\d{2}\/\d{4})/i)?.[1];

    const prestBlock = text.match(/PRESTADOR\s*\/\s*FORNECEDOR([\s\S]*?)TOMADOR\s*\/\s*ADQUIRENTE/i)?.[1] || '';
    const tomaBlock = text.match(/TOMADOR\s*\/\s*ADQUIRENTE([\s\S]*?)(?:DESTINAT[ÁA]RIO|INTERMEDI[ÁA]RIO|SERVI[ÇC]O\s+PRESTADO)/i)?.[1] || '';

    const extractNomeFromBlock = (block: string, occ: number, fallback: string): string => {
      const spatial = findValueBelowLabel(tokens, /Nome\s*\/\s*Nome\s+Empresarial/i, {
        occurrence: occ,
        xTolerance: 20,
      });
      if (spatial && spatial.length > 2) return spatial;
      const m = block.match(/Nome\s*\/\s*Nome\s+Empresarial[^\n]*\n\s*([^\n]+)/i);
      if (m?.[1]) return m[1].replace(/\s{2,}.*$/, '').trim();
      return fallback;
    };

    const emitNome = extractNomeFromBlock(prestBlock, 0, 'Prestador Extraído do DANFSe');
    const tomaNome = extractNomeFromBlock(tomaBlock, 1, 'Tomador Extraído do DANFSe');
    const emitCnpj = prestBlock.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/)?.[0] || cnpjMatches[0];
    const tomaCnpj = tomaBlock.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/)?.[0] || cnpjMatches[1];

    const descServ =
      text.match(/Descri[çc][ãa]o\s+do\s+Servi[çc]o\s*\n([\s\S]{5,350}?)(?=\nTRIBUTA[ÇC][ÃA]O)/i)?.[1]
        ?.replace(/\s+/g, ' ')
        .trim() || 'Serviços Extraídos do DANFSe';

    // CST / cClassTrib
    const spatialCstClass = findValueBelowLabel(tokens, /CST\s*\/\s*cClassTrib/i);
    const cstClassMatch =
      spatialCstClass?.match(/(\d{3})\s*\/\s*(\d{6})/) ||
      text.match(/CST\s*\/\s*cClassTrib[\s\S]{0,160}?(\d{3})\s*\/\s*(\d{6})/i) ||
      text.match(/\b(\d{3})\s*\/\s*(\d{6})\b/);
    const cst = cstClassMatch?.[1];
    const cClassTrib = cstClassMatch?.[2];

    const cLocIncid =
      text.match(/C[óo]digo\s+IBGE\s+Incid[êe]ncia[\s\S]{0,120}?\b(\d{7})\b/i)?.[1] ||
      (chNFSe ? chNFSe.substring(0, 7) : undefined);

    // ISSQN
    const vBCISS =
      getSpatialMoney(/^BC\s+ISSQN$/i) ??
      parseBrMoneyAfterLabel(text, /BC\s+ISSQN[\s\S]{0,120}?R\$\s*([\d.,]+)/i);
    const pAliqISS =
      getSpatialMoney(/Al[íi]quota\s+Aplicada/i) ??
      parseBrMoneyAfterLabel(text, /Al[íi]quota\s+Aplicada[\s\S]{0,120}?([\d.,]+)\s*%/i);
    const vISSQN =
      getSpatialMoney(/ISSQN\s+Apurado/i) ??
      parseBrMoneyAfterLabel(text, /ISSQN\s+Apurado[\s\S]{0,120}?R\$\s*([\d.,]+)/i);
    const retIssRaw =
      findValueBelowLabel(tokens, /Reten[çc][ãa]o\s+do\s+ISSQN/i) ||
      text.match(/Reten[çc][ãa]o\s+do\s+ISSQN[\s\S]{0,120}?(N[ãa]o\s+Retido|Retido)/i)?.[1] ||
      '';
    const issRetido = /retido/i.test(retIssRaw) && !/n[ãa]o\s+retido/i.test(retIssRaw);

    // IBS / CBS
    const vBCReforma =
      getSpatialMoney(/Base\s+de\s+C[áa]lculo\s+Ap[óo]s\s+Exclus/i) ??
      parseBrMoneyAfterLabel(
        text,
        /Base\s+de\s+C[áa]lculo\s+Ap[óo]s\s+Exclus[õo]es\s+e\s+Redu[çc][õo]es[\s\S]{0,140}?R\$\s*([\d.,]+)/i
      );
    const pAliqEfetMun =
      getSpatialMoney(/Al[íi]q\.\s*Efetiva\s+Municipal/i) ??
      parseBrMoneyAfterLabel(text, /Al[íi]q\.\s*Efetiva\s+Municipal\s*-\s*IBS[\s\S]{0,120}?([\d.,]+)\s*%/i);
    const vIBSMun =
      getSpatialMoney(/Valor\s+Apurado\s+Municipal/i) ??
      parseBrMoneyAfterLabel(text, /Valor\s+Apurado\s+Municipal\s*-\s*IBS[\s\S]{0,120}?R\$\s*([\d.,]+)/i);
    const pAliqEfetUF =
      getSpatialMoney(/Al[íi]q\.\s*Efetiva\s+Estadual/i) ??
      parseBrMoneyAfterLabel(text, /Al[íi]q\.\s*Efetiva\s+Estadual\s*-\s*IBS[\s\S]{0,120}?([\d.,]+)\s*%/i);
    const vIBSUF =
      getSpatialMoney(/Valor\s+Apurado\s+Estadual/i) ??
      getSpatialMoney(/Valor\s+Total\s+Apurado\s*-\s*IBS/i) ??
      parseBrMoneyAfterLabel(text, /Valor\s+Apurado\s+Estadual\s*-\s*IBS[\s\S]{0,120}?R\$\s*([\d.,]+)/i);
    const pAliqEfetCBS =
      getSpatialMoney(/Al[íi]quota\s+Efetiva\s*-\s*CBS/i) ??
      parseBrMoneyAfterLabel(text, /Al[íi]quota\s+Efetiva\s*-\s*CBS[\s\S]{0,120}?([\d.,]+)\s*%/i);
    const vCBS =
      getSpatialMoney(/Valor\s+Total\s+Apurado\s*-\s*CBS/i) ??
      parseBrMoneyAfterLabel(text, /Valor\s+Total\s+Apurado\s*-\s*CBS[\s\S]{0,120}?R\$\s*([\d.,]+)/i);

    // Totais da NFS-e
    const vServ =
      getSpatialMoney(/VALOR\s+DA\s+OPERA[ÇC][ÃA]O\s*\/\s*SERVI[ÇC]O/i) ??
      parseBrMoneyAfterLabel(text, /VALOR\s+DA\s+OPERA[ÇC][ÃA]O\s*\/\s*SERVI[ÇC]O[\s\S]{0,140}?R\$\s*([\d.,]+)/i) ??
      vBCISS;
    const vRetFederais =
      getSpatialMoney(/Total\s+das\s+Reten[çc][õo]es/i) ??
      getSpatialMoney(/^IRRF$/i) ??
      parseBrMoneyAfterLabel(text, /Total\s+das\s+Reten[çc][õo]es[\s\S]{0,140}?R\$\s*([\d.,]+)/i) ??
      parseBrMoneyAfterLabel(text, /IRRF[\s\S]{0,100}?R\$\s*([\d.,]+)/i) ??
      0;
    const vLiq =
      getSpatialMoney(/VALOR\s+L[ÍI]QUIDO\s+DA\s+NFS-?e\s*\+\s*IBS\/CBS/i) ??
      getSpatialMoney(/^VALOR\s+L[ÍI]QUIDO\s+DA\s+NFS-?e$/i) ??
      parseBrMoneyAfterLabel(text, /VALOR\s+L[ÍI]QUIDO\s+DA\s+NFS-?e\s*\+\s*IBS\/CBS[\s\S]{0,120}?R\$\s*([\d.,]+)/i) ??
      parseBrMoneyAfterLabel(text, /VALOR\s+L[ÍI]QUIDO\s+DA\s+NFS-?e[\s\S]{0,120}?R\$\s*([\d.,]+)/i);

    if (!vServ && !chNFSe && !emitCnpj) {
      return null;
    }

    const finalVServ = vServ ?? 0;

    return {
      docType: 'NFSE_NACIONAL',
      chNFSe,
      nNF: nNF || '1',
      dhEmi: parseBrDateToIso(dhEmiRaw),
      cst,
      cClassTrib,
      issRetido,
      cLocIncid,
      emitter: { nome: emitNome, cnpj: emitCnpj },
      recipient: { nome: tomaNome, cnpj: tomaCnpj },
      items: [
        {
          nItem: 1,
          xProd: descServ,
          cClassTrib,
          vProd: finalVServ,
          vBC: vBCReforma ?? finalVServ,
          pIBSUF: pAliqEfetUF ?? 0,
          vIBSUF: vIBSUF ?? 0,
          pIBSMun: pAliqEfetMun ?? 0,
          vIBSMun: vIBSMun ?? 0,
          pCBS: pAliqEfetCBS ?? 0,
          vCBS: vCBS ?? 0,
        },
      ],
      totals: {
        vProd: finalVServ,
        vServ: finalVServ,
        vNF: finalVServ,
        vBCISS: vBCISS ?? finalVServ,
        pAliqISS: pAliqISS ?? 0,
        vISSQN: vISSQN ?? 0,
        vISSRet: issRetido ? vISSQN ?? 0 : 0,
        vRetFederais,
        vBCReforma: vBCReforma ?? finalVServ,
        pAliqEfetUF: pAliqEfetUF ?? 0,
        pAliqEfetMun: pAliqEfetMun ?? 0,
        pAliqEfetCBS: pAliqEfetCBS ?? 0,
        vIBSUF: vIBSUF ?? 0,
        vIBSMun: vIBSMun ?? 0,
        vCBS: vCBS ?? 0,
        vLiq: vLiq ?? Math.max(0, finalVServ - (issRetido ? vISSQN ?? 0 : 0) - vRetFederais),
      },
    };
  }

  // DANFE NF-e Modelo 55
  const vNF =
    getSpatialMoney(/VALOR\s+TOTAL\s+DA\s+NOTA/i) ??
    parseBrMoneyAfterLabel(text, /VALOR\s+TOTAL\s+DA\s+NOTA[\s\S]{0,120}?([\d.]+,\d{2})/i) ??
    parseBrMoneyAfterLabel(text, /VALOR\s+TOTAL\s+DOS\s+PRODUTOS[\s\S]{0,120}?([\d.]+,\d{2})/i);
  const nNF =
    text.match(/N[º°o.]\s*0*(\d{1,9})/i)?.[1] ||
    (chNFe ? String(parseInt(chNFe.substring(25, 34), 10) || '1') : undefined);

  if (!vNF && !chNFe) return null;

  return {
    docType: 'NFE_55',
    chNFe,
    nNF: nNF || '1',
    emitter: { nome: 'Emitente Extraído do DANFE', cnpj: cnpjMatches[0] },
    recipient: { nome: 'Destinatário Extraído do DANFE', cnpj: cnpjMatches[1] },
    items: [
      {
        nItem: 1,
        xProd: 'Mercadorias Extraídas do DANFE',
        vProd: vNF ?? 0,
        vBC: vNF ?? 0,
      },
    ],
    totals: {
      vProd: vNF ?? 0,
      vNF: vNF ?? 0,
    },
  };
}

/**
 * Função Principal de Leitura de Nota Fiscal em PDF
 */
export async function readFiscalPdf(
  file: File,
  _apiKeyOverride?: string
): Promise<ExtractedFiscalPdf> {
  // 1. Extração vetorial real via pdfjs-dist (loader 3-níveis + leitura espacial 2D)
  let rawText = '';
  try {
    const extracted = await extractPdfTokensAndText(file);
    rawText = extracted.rawText;
    const localParsed = parseFiscalPdfText(rawText, extracted.tokens);
    if (
      localParsed &&
      (localParsed.totals?.vNF ||
        localParsed.totals?.vServ ||
        localParsed.chNFSe ||
        localParsed.chNFe)
    ) {
      const xmlGenerated = buildXmlFromExtractedData(localParsed);
      return {
        docType: localParsed.docType || 'NFE_55',
        chNFe: localParsed.chNFe,
        chNFSe: localParsed.chNFSe,
        nNF: localParsed.nNF,
        serie: localParsed.serie,
        dhEmi: localParsed.dhEmi,
        natOp: localParsed.natOp,
        cst: localParsed.cst,
        cClassTrib: localParsed.cClassTrib,
        issRetido: localParsed.issRetido,
        cLocIncid: localParsed.cLocIncid,
        emitter: localParsed.emitter || { nome: 'Emitente Extraído do PDF' },
        recipient: localParsed.recipient || { nome: 'Destinatário Extraído do PDF' },
        items: localParsed.items || [],
        totals: localParsed.totals || { vProd: 0, vNF: 0 },
        xmlGenerated,
        source: 'text_stream',
        rawText,
      };
    }
  } catch (err) {
    console.warn('[pdfFiscalReader] Falha na extração vetorial local, tentando IA multimodal:', err);
  }

  // 2. Fallback para PDF escaneado (imagem): OCR Multimodal via /api/extract-pdf
  const base64Pdf = await fileToBase64(file);
  const authHeaders = await getApiAuthHeaders();
  const response = await fetch('/api/extract-pdf', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      mode: 'fiscal_reader',
      base64Data: base64Pdf,
    }),
  });

  if (response.ok) {
    const parsed = (await response.json()) as Partial<ExtractedFiscalPdf>;
    const xmlGenerated = buildXmlFromExtractedData(parsed);

    return {
      docType: parsed.docType === 'NFSE_NACIONAL' ? 'NFSE_NACIONAL' : 'NFE_55',
      chNFe: parsed.chNFe,
      chNFSe: parsed.chNFSe,
      nNF: parsed.nNF,
      serie: parsed.serie,
      dhEmi: parsed.dhEmi,
      natOp: parsed.natOp,
      cst: parsed.cst,
      cClassTrib: parsed.cClassTrib,
      issRetido: parsed.issRetido,
      emitter: parsed.emitter || { nome: 'Emitente Extraído do PDF' },
      recipient: parsed.recipient || { nome: 'Destinatário Extraído do PDF' },
      items: Array.isArray(parsed.items) ? parsed.items : [],
      totals: parsed.totals || { vProd: 0, vNF: 0 },
      xmlGenerated,
      source: 'ai_vision',
      rawText,
    };
  }

  throw new Error(
    'Este PDF parece ser uma imagem escaneada sem camada de texto. Faça login para ativar a leitura por IA ou envie o arquivo XML da nota fiscal.'
  );
}
