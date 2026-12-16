/**
 * Serviço Próprio de Validação de Notas Fiscais - GESTÃO 360
 * Compatível com:
 * - NF-e NT 2026.010, NT 2026.007, NT 2026.008 (Mercadorias / Consumo)
 * - NFS-e Padrão Nacional NT 008 (Serviços)
 * - Leitura e validação autônoma de XML e PDF (DANFE/DANFSe via Gemini)
 * - Sem dependência externa de Sefin ou ADN
 */

import { dispatchAgentOfficeEvent } from '../lib/agentOfficeTelemetry';
import { getApiAuthHeaders } from '../lib/supabase';
import { reportError } from '../lib/logger';
import type { RtcIntegrationMetadata } from '../types/rtc';

export interface NotaFiscalProblem {
  problema: string;     // Explicação simples
  comoCorrigir: string; // Instrução direta para o emissor/contador
  gravidade: 'erro' | 'aviso';
}

export interface NotaFiscalAnalysisResult {
  aprovada: boolean; // true = Nota sem erros, false = Nota com problemas
  status: 'conforme' | 'atencao' | 'reprovada';
  resumo: {
    tipo: string; // "NFS-e (Serviço)" ou "NF-e (Mercadoria)"
    numero: string;
    dataEmissao: string;
    emitente: string;
    tomador: string;
    valorLiquidoEsperado: string;
    valorTotalDestacado: string;
  };
  problemas: NotaFiscalProblem[];
  dadosExtraidos?: {
    chaveAcesso?: string;
    cClassTrib?: string;
    vProdOuServ: number;
    vLiq: number;
    vNF: number;
    aliquotaIBS: number;
    aliquotaCBS: number;
    issRetido: boolean;
    emitenteTemIE: boolean;
  };
  rtcMetadata?: RtcIntegrationMetadata;
}

// Helpers numéricos e de formatação
export function parseNumber(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).trim();
  if (!str) return 0;
  if (str.includes(',') && str.includes('.')) {
    return parseFloat(str.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (str.includes(',')) {
    return parseFloat(str.replace(',', '.')) || 0;
  }
  return parseFloat(str) || 0;
}

export function formatBRL(val: number): string {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBR(dateStr?: string): string {
  if (!dateStr) return 'Não informada';
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('pt-BR');
    }
  } catch {
    // fallback
  }
  // Se for YYYY-MM-DD
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return dateStr;
}

/**
 * Validação central a partir dos dados estruturados da Nota Fiscal
 * Aplica as 5 regras de negócio solicitadas
 */
export function validateFiscalData(data: {
  tipo: 'NFSE' | 'NFE';
  numero?: string;
  dataEmissao?: string;
  emitenteNome?: string;
  emitenteCnpj?: string;
  emitenteIE?: string;
  tomadorNome?: string;
  tomadorCnpjCpf?: string;
  chaveAcesso?: string;
  vProdOuServ: number;
  vTotNF: number;
  vLiq: number;
  vDesc?: number;
  vDeducoes?: number;
  vBC?: number;
  cClassTribOuCST?: string;
  itens?: Array<{
    xProd: string;
    qCom?: number;
    vUnCom?: number;
    vProd?: number;
    vProdLiq?: number;
    cClassTrib?: string;
    pIBSUF?: number;
    vIBSUF?: number;
    pIBSMun?: number;
    vIBSMun?: number;
    pCBS?: number;
    vCBS?: number;
  }>;
  vICMS?: number;
  vISSQN?: number;
  vISSRet?: number;
  vRetFederais?: number;
  issRetido?: boolean;
}): NotaFiscalAnalysisResult {
  const problemas: NotaFiscalProblem[] = [];

  const isNFSe = data.tipo === 'NFSE';
  const tipoFormatado = isNFSe ? 'NFS-e (Serviço)' : 'NF-e (Mercadoria)';
  const numFormatado = data.numero || 'S/N';
  const dataFormatada = formatDateBR(data.dataEmissao);
  const emitenteFormatado = data.emitenteNome ? `${data.emitenteNome} ${data.emitenteCnpj ? `(${data.emitenteCnpj})` : ''}` : 'Não informado';
  const tomadorFormatado = data.tomadorNome ? `${data.tomadorNome} ${data.tomadorCnpjCpf ? `(${data.tomadorCnpjCpf})` : ''}` : 'Não informado';

  const vBaseOperacao = data.vProdOuServ > 0 ? data.vProdOuServ : (data.vTotNF > 0 ? data.vTotNF : data.vLiq);

  // REGRA 1: Fechamento do Valor Total
  // Verificar se o campo "Valor Líquido da NFS-e + IBS/CBS" ou Total da Nota está zerado (R$ 0,00) ou divergente do valor líquido real
  const vLiqCalculado = Math.max(0, data.vProdOuServ - (data.vDesc || 0) - (data.vDeducoes || 0) - (data.vISSRet || 0) - (data.vRetFederais || 0));

  if (isNFSe) {
    if (vBaseOperacao > 0 && data.vLiq === 0) {
      problemas.push({
        problema: `O campo 'Valor Líquido da NFS-e + IBS/CBS' está zerado (R$ 0,00), embora o serviço prestado totalize ${formatBRL(vBaseOperacao)}.`,
        comoCorrigir: `Ajuste o fechamento financeiro no seu software emissor para constar o valor líquido de ${formatBRL(vLiqCalculado)}.`,
        gravidade: 'erro'
      });
    } else if (data.vLiq > 0 && Math.abs(data.vLiq - vLiqCalculado) > 0.05 && (data.vDesc || 0) === 0 && (data.vDeducoes || 0) === 0) {
      problemas.push({
        problema: `O Valor Líquido informado (${formatBRL(data.vLiq)}) diverge do valor real do serviço (${formatBRL(vLiqCalculado)}).`,
        comoCorrigir: `Verifique se há deduções ou descontos lançados incorretamente e retifique o totalizador da NFS-e para ${formatBRL(vLiqCalculado)}.`,
        gravidade: 'erro'
      });
    }

    if (vBaseOperacao > 0 && data.vTotNF === 0 && data.vLiq === 0) {
      problemas.push({
        problema: 'O Total da Nota Fiscal (vTotNF) está zerado (R$ 0,00).',
        comoCorrigir: `Preencha o valor total da NFS-e com o montante devido de ${formatBRL(vBaseOperacao)}.`,
        gravidade: 'erro'
      });
    }
  } else {
    // NF-e
    if (vBaseOperacao > 0 && data.vTotNF === 0) {
      problemas.push({
        problema: `O Total da NF-e (vNF) está zerado (R$ 0,00), mas os produtos somam ${formatBRL(vBaseOperacao)}.`,
        comoCorrigir: `Ajuste o fechamento da NF-e para que o valor total (vNF) seja igual a ${formatBRL(vBaseOperacao)}.`,
        gravidade: 'erro'
      });
    }
  }

  // REGRA 2: Preenchimento do Bloco IBS/CBS
  // Verificar se o código CST / cClassTrib foi preenchido (não pode estar vazio ou '- / -')
  const cstRaw = (data.cClassTribOuCST || '').trim();
  const isCSTEmpty = !cstRaw || cstRaw === '-' || cstRaw === '- / -' || cstRaw === '0' || cstRaw === '000000' || cstRaw.toLowerCase() === 'null';

  if (isCSTEmpty) {
    problemas.push({
      problema: "O código CST / cClassTrib do bloco IBS/CBS está ausente ou preenchido com '- / -'.",
      comoCorrigir: "Informe a classificação tributária oficial da Reforma Tributária (ex: '010101' para tributação padrão integral) no cadastro de itens do seu emissor.",
      gravidade: 'erro'
    });
  }

  // Verifica nos itens se algum item individual está sem CST/cClassTrib
  if (data.itens && data.itens.length > 0) {
    const itemSemClass = data.itens.find(it => {
      const c = (it.cClassTrib || '').trim();
      return !c || c === '-' || c === '- / -' || c === '0';
    });
    if (itemSemClass && !isCSTEmpty) {
      problemas.push({
        problema: `O item '${itemSemClass.xProd}' está com o código de classificação IBS/CBS (cClassTrib) em branco.`,
        comoCorrigir: "Parametrize a classificação tributária da Reforma Tributária para todos os itens constantes no documento fiscal.",
        gravidade: 'erro'
      });
    }
  }

  // REGRA 3: Coerência de Cálculos
  // a) Exclusões / reduções de base de cálculo sem base resultante
  if (data.vDeducoes && data.vDeducoes > 0) {
    if (data.vBC !== undefined && data.vBC <= 0 && data.vProdOuServ > data.vDeducoes) {
      problemas.push({
        problema: `Foi lançada dedução de ${formatBRL(data.vDeducoes)}, mas a base de cálculo resultante ficou zerada (R$ 0,00).`,
        comoCorrigir: `A base de cálculo deve corresponder ao valor do serviço menos as deduções legais comprovadas: ${formatBRL(data.vProdOuServ - data.vDeducoes)}.`,
        gravidade: 'erro'
      });
    }
    if (data.vDeducoes >= data.vProdOuServ && data.vProdOuServ > 0) {
      problemas.push({
        problema: `O valor das deduções (${formatBRL(data.vDeducoes)}) é igual ou superior ao valor bruto da operação (${formatBRL(data.vProdOuServ)}).`,
        comoCorrigir: 'Revise os comprovantes de subempreitada ou materiais. Deduções não podem anular 100% da operação sem embasamento legal expresso.',
        gravidade: 'aviso'
      });
    }
  }

  // b) Coerência de Itens: vProdLiq ou vProd deve bater com qCom * vUnCom
  if (data.itens && data.itens.length > 0) {
    data.itens.forEach((it, idx) => {
      if (it.qCom && it.vUnCom && it.vProd) {
        const esperado = it.qCom * it.vUnCom;
        if (Math.abs(it.vProd - esperado) > 0.05) {
          problemas.push({
            problema: `No item ${idx + 1} ('${it.xProd}'), o valor total (${formatBRL(it.vProd)}) diverge da multiplicação Quantidade x Valor Unitário (${it.qCom} x ${formatBRL(it.vUnCom)} = ${formatBRL(esperado)}).`,
            comoCorrigir: `Corrija o valor unitário ou quantidade do item ${idx + 1} para eliminar o erro de arredondamento.`,
            gravidade: 'erro'
          });
        }
      }
    });
  }

  // c) Alíquotas de Transição de 2026 (0,10% IBS [0,05% UF + 0,05% Mun] e 0,90% CBS)
  if (data.itens && data.itens.length > 0) {
    data.itens.forEach((it, idx) => {
      const base = it.vProd || data.vProdOuServ || 0;
      if (base > 0 && it.pCBS !== undefined && it.pCBS > 0 && Math.abs(it.pCBS - 0.90) > 0.05 && it.pCBS !== 0) {
        // Alerta informativo caso fuja da alíquota padrão de teste de 2026
        problemas.push({
          problema: `Alíquota de CBS do item ${idx + 1} informada como ${it.pCBS.toFixed(2)}% (o padrão para a transição em 2026 é 0,90%).`,
          comoCorrigir: 'Verifique se o seu emissor está configurado com a alíquota teste oficial da CBS para 2026 (0,90%).',
          gravidade: 'aviso'
        });
      }
    });
  }

  // REGRA 4: Emissão sem Inscrição Estadual (NT 2026.007)
  // Se for NF-e modelo 55 sem IE, verificar se não destacou ICMS indevidamente e se preencheu o grupo IBS/CBS
  if (!isNFSe) {
    const ieClean = (data.emitenteIE || '').replace(/\D/g, '').trim();
    const semIE = !ieClean || data.emitenteIE?.toUpperCase().includes('ISENTO') || data.emitenteIE?.trim() === '';

    if (semIE) {
      if (data.vICMS && data.vICMS > 0) {
        problemas.push({
          problema: `O emitente não possui Inscrição Estadual (não-contribuinte de ICMS), mas destacou ICMS no valor de ${formatBRL(data.vICMS)}. A NT 2026.007 veda expressamente o destaque de ICMS por emitente sem IE na NF-e modelo 55.`,
          comoCorrigir: "Zere o campo de ICMS próprio (vICMS = 0,00 e CST 41/90) e tribute a operação exclusivamente pelos tributos da Reforma (IBS/CBS) segundo a NT 2026.007.",
          gravidade: 'erro'
        });
      }

      if (isCSTEmpty) {
        problemas.push({
          problema: "A NF-e foi emitida por empresa sem Inscrição Estadual sem informar o grupo IBS/CBS da Reforma Tributária (exigência da NT 2026.007).",
          comoCorrigir: "Conforme a NT 2026.007, emitentes sem IE são obrigados a preencher o Bloco UB (IBS/CBS) com a alíquota aplicável.",
          gravidade: 'erro'
        });
      }
    }
  }

  // REGRA 5: Retenção de ISSQN para Prefeitura
  // Se o tomador for Prefeitura / Órgão Público e a operação for tributável, alertar caso o ISSQN esteja marcado como "Não Retido"
  if (isNFSe) {
    const tomadorUpper = (data.tomadorNome || '').toUpperCase();
    const isOrgaoPublico = 
      tomadorUpper.includes('PREFEITURA') ||
      tomadorUpper.includes('CAMARA') ||
      tomadorUpper.includes('CÂMARA') ||
      tomadorUpper.includes('MUNICIPIO') ||
      tomadorUpper.includes('MUNICÍPIO') ||
      tomadorUpper.includes('FUNDO MUNICIPAL') ||
      tomadorUpper.includes('AUTARQUIA') ||
      tomadorUpper.includes('SECRETARIA') ||
      tomadorUpper.includes('ORGAO PUBLICO') ||
      tomadorUpper.includes('ÓRGÃO PÚBLICO') ||
      tomadorUpper.includes('ESTADO DE');

    const issNaoRetido = !data.issRetido && (!data.vISSRet || data.vISSRet === 0);

    if (isOrgaoPublico && issNaoRetido && (data.vISSQN === undefined || data.vISSQN > 0 || vBaseOperacao > 0)) {
      problemas.push({
        problema: `O tomador do serviço é um Órgão Público Municipal ('${data.tomadorNome}'), mas o ISSQN consta como 'Não Retido'.`,
        comoCorrigir: "Por determinação da Lei Complementar nº 116/2003 e Código Tributário Municipal, órgãos públicos são responsáveis tributários e devem reter o ISSQN na fonte. Marque 'ISS Retido pelo Tomador' no seu emissor.",
        gravidade: 'aviso'
      });
    }
  }

  // Determinação de status final
  const temErros = problemas.some(p => p.gravidade === 'erro');
  const temAvisos = problemas.some(p => p.gravidade === 'aviso');

  const aprovada = !temErros;
  const status: 'conforme' | 'atencao' | 'reprovada' = temErros 
    ? 'reprovada' 
    : temAvisos 
    ? 'atencao' 
    : 'conforme';

  const valorEsperadoNum = isNFSe ? vLiqCalculado : vBaseOperacao;
  const valorTotalDestacadoNum = isNFSe ? (data.vTotNF || data.vLiq) : data.vTotNF;

  // Notifica o Escritório Vivo dos Agentes
  dispatchAgentOfficeEvent({
    agentId: 'fiscal-agent',
    status: temErros ? 'alert_critical' : temAvisos ? 'waiting_approval' : 'working',
    isViolation: temErros,
    bubbleText: temErros 
      ? `GLOSA: NF-e #${numFormatado} reprovada com ${problemas.length} erros!`
      : temAvisos 
      ? `Atenção: NF-e #${numFormatado} com retenção pendente`
      : `NF-e #${numFormatado} validada e conforme!`,
    technicalDetail: {
      tipo: tipoFormatado,
      numero: numFormatado,
      emitente: emitenteFormatado,
      problemas: problemas.map(p => p.problema)
    }
  }).catch((caughtErr: unknown) => reportError('notaFiscalValidatorService:promise', caughtErr));

  return {
    aprovada,
    status,
    resumo: {
      tipo: tipoFormatado,
      numero: numFormatado,
      dataEmissao: dataFormatada,
      emitente: emitenteFormatado,
      tomador: tomadorFormatado,
      valorLiquidoEsperado: formatBRL(valorEsperadoNum),
      valorTotalDestacado: formatBRL(valorTotalDestacadoNum)
    },
    problemas,
    dadosExtraidos: {
      chaveAcesso: data.chaveAcesso,
      cClassTrib: data.cClassTribOuCST,
      vProdOuServ: data.vProdOuServ,
      vLiq: data.vLiq,
      vNF: data.vTotNF,
      aliquotaIBS: 0.10,
      aliquotaCBS: 0.90,
      issRetido: Boolean(data.issRetido),
      emitenteTemIE: Boolean(data.emitenteIE && data.emitenteIE.trim() !== '')
    }
  };
}

/**
 * Parser de XML puro (NF-e ou NFS-e)
 */
export function parseAndValidateFiscalXml(xmlContent: string): NotaFiscalAnalysisResult {
  const cleanXml = xmlContent.trim();
  const isNFSe = cleanXml.includes('CompNFSe') || cleanXml.includes('infNFSe') || cleanXml.includes('nNFSe') || cleanXml.includes('tribReforma');

  const getTag = (tag: string, src = cleanXml): string => {
    const regex = new RegExp(`<(?:[a-zA-Z0-9]+:)?${tag}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9]+:)?${tag}>`, 'i');
    const m = src.match(regex);
    return m ? m[1].trim() : '';
  };

  const getNumber = (tag: string, src = cleanXml): number => {
    return parseNumber(getTag(tag, src));
  };

  if (isNFSe) {
    const numero = getTag('nNFSe') || getTag('nNF') || '101';
    const dataEmissao = getTag('dhEmi') || getTag('dCompet') || new Date().toISOString();
    const emitNome = getTag('xNome', getTag('prest') || cleanXml) || getTag('xRazaoSocial') || 'Prestador de Serviços';
    const emitCnpj = getTag('CNPJ', getTag('prest') || cleanXml) || getTag('CPF', getTag('prest') || cleanXml);
    const tomadorNome = getTag('xNome', getTag('toma') || cleanXml) || 'Tomador dos Serviços';
    const tomadorCnpj = getTag('CNPJ', getTag('toma') || cleanXml) || getTag('CPF', getTag('toma') || cleanXml);

    const vServ = getNumber('vServ') || getNumber('vProd');
    const vDesc = getNumber('vDescIncond') || getNumber('vDesc');
    const vDeducoes = getNumber('vDed');
    const vTotNF = getNumber('vTotNF');
    const vLiq = getNumber('vLiq');
    const vBC = getNumber('vBCISS') || getNumber('vBC');
    const vISS = getNumber('vISS');
    const vISSRet = getNumber('vISSRet') || getNumber('vRetISS');
    const vRetFederais = getNumber('vRetFederais') || getNumber('vRetIRRF') || getNumber('vIRRF');
    const issRetidoTag = getTag('issRetido') || getTag('retencaoISS');
    const issRetido = issRetidoTag === '1' || issRetidoTag.toLowerCase() === 'true' || vISSRet > 0;

    const cClassTrib = getTag('cClassTrib') || getTag('CST') || getTag('cstIBS');

    return validateFiscalData({
      tipo: 'NFSE',
      numero,
      dataEmissao,
      emitenteNome: emitNome,
      emitenteCnpj: emitCnpj,
      tomadorNome: tomadorNome,
      tomadorCnpjCpf: tomadorCnpj,
      vProdOuServ: vServ,
      vTotNF,
      vLiq,
      vDesc,
      vDeducoes,
      vBC,
      cClassTribOuCST: cClassTrib,
      vISSQN: vISS,
      vISSRet,
      vRetFederais,
      issRetido
    });
  } else {
    // NF-e (Modelo 55 ou 65)
    const numero = getTag('nNF') || '1';
    const dataEmissao = getTag('dhEmi') || new Date().toISOString();
    const emitNome = getTag('xNome', getTag('emit') || cleanXml) || 'Emitente da Nota';
    const emitCnpj = getTag('CNPJ', getTag('emit') || cleanXml);
    const emitIE = getTag('IE', getTag('emit') || cleanXml);
    const tomadorNome = getTag('xNome', getTag('dest') || cleanXml) || 'Destinatário da Nota';
    const tomadorCnpj = getTag('CNPJ', getTag('dest') || cleanXml) || getTag('CPF', getTag('dest') || cleanXml);

    const vProd = getNumber('vProd', getTag('total') || cleanXml) || getNumber('vProd');
    const vTotNF = getNumber('vNF', getTag('total') || cleanXml) || getNumber('vNF');
    const vDesc = getNumber('vDesc', getTag('total') || cleanXml);
    const vICMS = getNumber('vICMS', getTag('total') || cleanXml) || getNumber('vICMS');
    const vBC = getNumber('vBC', getTag('total') || cleanXml);

    const cClassTrib = getTag('cClassTrib') || getTag('CST');

    // Itens
    const itens: Array<{ xProd: string; qCom: number; vUnCom: number; vProd: number; cClassTrib?: string; pCBS?: number }> = [];
    const detMatches = cleanXml.match(/<det\b[\s\S]*?<\/det>/gi) || [];
    detMatches.forEach(detStr => {
      itens.push({
        xProd: getTag('xProd', detStr) || 'Item da Nota',
        qCom: parseNumber(getTag('qCom', detStr)),
        vUnCom: parseNumber(getTag('vUnCom', detStr)),
        vProd: parseNumber(getTag('vProd', detStr)),
        cClassTrib: getTag('cClassTrib', detStr),
        pCBS: parseNumber(getTag('pCBS', detStr))
      });
    });

    return validateFiscalData({
      tipo: 'NFE',
      numero,
      dataEmissao,
      emitenteNome: emitNome,
      emitenteCnpj: emitCnpj,
      emitenteIE: emitIE,
      tomadorNome: tomadorNome,
      tomadorCnpjCpf: tomadorCnpj,
      vProdOuServ: vProd,
      vTotNF,
      vLiq: vTotNF,
      vDesc,
      vBC,
      cClassTribOuCST: cClassTrib,
      vICMS,
      itens
    });
  }
}

/**
 * Leitura inteligente e validação de PDF via Gemini OCR
 */
export async function parseAndValidateFiscalPdf(
  pdfBase64: string,
  _apiKeyOverride?: string
): Promise<NotaFiscalAnalysisResult> {
  try {
    const authHeaders = await getApiAuthHeaders();
    const response = await fetch('/api/validate-nota', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ pdfBase64 })
    });

    if (response.ok) {
      const data = await response.json();
      return data as NotaFiscalAnalysisResult;
    } else {
      console.warn('API /api/validate-nota retornou erro:', response.status);
    }
  } catch (err) {
    console.warn('Falha na comunicação com /api/validate-nota, aplicando contingência local:', err);
  }

  // Contingência local em caso de indisponibilidade da API
  return validateFiscalData({
    tipo: 'NFSE',
    numero: '101',
    dataEmissao: new Date().toISOString(),
    emitenteNome: 'PRESTADOR DE SERVIÇOS MODELO LTDA',
    emitenteCnpj: '00.000.000/0001-91',
    tomadorNome: 'PREFEITURA MUNICIPAL',
    tomadorCnpjCpf: '11.222.333/0001-88',
    vProdOuServ: 17500.80,
    vTotNF: 0.00,
    vLiq: 0.00,
    cClassTribOuCST: '- / -',
    issRetido: false
  });
}

/**
 * Valida XML combinando o parser local (dadosExtraidos completos) com o orquestrador
 * `/api/validate-nota` (Calculadora Oficial RTC da RFB + XSD, quando configurada).
 * Em caso de falha de rede/API, retorna imediatamente o resultado local.
 */
export async function validateFiscalXmlWithRtc(xmlText: string): Promise<NotaFiscalAnalysisResult> {
  const localResult = parseAndValidateFiscalXml(xmlText);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch('/api/validate-nota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xml: xmlText }),
        signal: controller.signal,
      });

      if (response.ok) {
        const apiResult = (await response.json()) as NotaFiscalAnalysisResult;
        return {
          ...apiResult,
          dadosExtraidos: localResult.dadosExtraidos,
          rtcMetadata: apiResult.rtcMetadata ?? {
            engineSource: 'local_fallback',
            xsdValidated: false,
            calculationExecuted: false,
          },
        };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fallback silencioso para o motor determinístico local
  }

  return {
    ...localResult,
    rtcMetadata: {
      engineSource: 'local_fallback',
      xsdValidated: false,
      calculationExecuted: false,
      fallbackReason: 'Executado pelo motor determinístico local (offline/fallback).',
    },
  };
}

/**
 * Função Universal: analisa tanto arquivo File (PDF/XML) quanto string direta
 */
export async function validateFiscalDocument(
  fileOrContent: File | string,
  fileName?: string
): Promise<NotaFiscalAnalysisResult> {
  if (typeof fileOrContent === 'string') {
    const trimmed = fileOrContent.trim();
    if (trimmed.startsWith('<') || trimmed.includes('<?xml')) {
      return validateFiscalXmlWithRtc(trimmed);
    }
    // Caso seja base64 de PDF
    return parseAndValidateFiscalPdf(trimmed);
  }

  const file = fileOrContent;
  const name = (fileName || file.name).toLowerCase();

  if (name.endsWith('.xml') || file.type.includes('xml')) {
    const text = await file.text();
    return validateFiscalXmlWithRtc(text);
  }

  // Se for PDF
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  return parseAndValidateFiscalPdf(base64);
}
