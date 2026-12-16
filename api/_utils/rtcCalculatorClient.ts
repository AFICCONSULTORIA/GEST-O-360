/**
 * Cliente HTTP resiliente para a Calculadora Oficial RTC (Receita Federal / SERPRO)
 * Portaria Cotec nº 342/2026 — LC nº 214/2025
 *
 * Repositórios suportados:
 * - ReceitaFederal/calculadora-rtc-regime-regular  (RTC_CALCULATOR_URL)
 * - ReceitaFederal/calculadora-rtc-simples-nacional (RTC_SIMPLES_URL)
 * - ReceitaFederal/calculadora-rtc-gerador-danfse   (RTC_DANFSE_URL)
 *
 * Projetado com timeout estrito e fallback gracioso para nunca degradar
 * o fluxo de auditoria caso o container da RFB esteja offline ou não configurado.
 */

import type {
  RtcRegimeGeralRequest,
  RtcRegimeGeralResponse,
  RtcXmlDocType,
  RtcXmlSubtipo,
  RtcXmlValidationResult,
} from '../../src/types/rtc.js';

export interface RtcClientConfig {
  baseUrl: string;
  simplesUrl?: string;
  danfseUrl?: string;
  apiKey?: string;
  timeoutMs: number;
  engineVersion?: string;
  engineHash?: string;
}

export interface RtcClientCallResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  statusCode?: number;
  latencyMs: number;
  engineVersion?: string;
  engineHash?: string;
}

const DEFAULT_TIMEOUT_MS = 4500;

function normalizeBaseUrl(raw?: string): string {
  if (!raw) return '';
  return raw.trim().replace(/\/+$/, '');
}

export function getRtcClientConfig(): RtcClientConfig {
  const timeoutRaw = Number(process.env.RTC_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw >= 500 && timeoutRaw <= 25000
    ? timeoutRaw
    : DEFAULT_TIMEOUT_MS;

  return {
    baseUrl: normalizeBaseUrl(process.env.RTC_CALCULATOR_URL),
    simplesUrl: normalizeBaseUrl(process.env.RTC_SIMPLES_URL) || undefined,
    danfseUrl: normalizeBaseUrl(process.env.RTC_DANFSE_URL) || undefined,
    apiKey: process.env.RTC_API_KEY?.trim() || undefined,
    timeoutMs,
    engineVersion: process.env.RTC_ENGINE_VERSION?.trim() || undefined,
    engineHash: process.env.RTC_ENGINE_HASH?.trim() || undefined,
  };
}

export function isRtcCalculatorConfigured(config = getRtcClientConfig()): boolean {
  return Boolean(config.baseUrl);
}

function buildAuthHeaders(config: RtcClientConfig, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extra,
  };
  if (config.apiKey) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executa o cálculo oficial CBS / IBS / IS na API da Receita Federal.
 * Por padrão usa `/observabilidade/regime-geral` para retornar todos os erros por item
 * sem abortar no primeiro erro.
 */
export async function calculateRegimeGeral(
  payload: RtcRegimeGeralRequest,
  options: { observabilidade?: boolean; config?: RtcClientConfig } = {}
): Promise<RtcClientCallResult<RtcRegimeGeralResponse>> {
  const config = options.config ?? getRtcClientConfig();
  const startedAt = Date.now();

  if (!config.baseUrl) {
    return {
      ok: false,
      error: 'RTC_CALCULATOR_URL não configurada',
      latencyMs: 0,
    };
  }

  const endpoint = options.observabilidade === false
    ? `${config.baseUrl}/api/calculadora/regime-geral`
    : `${config.baseUrl}/api/calculadora/observabilidade/regime-geral`;

  try {
    const response = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: buildAuthHeaders(config, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
      config.timeoutMs
    );

    const latencyMs = Date.now() - startedAt;
    const engineVersion = response.headers.get('x-rtc-version') || config.engineVersion;
    const engineHash = response.headers.get('x-rtc-hash') || config.engineHash;

    if (!response.ok) {
      const errorText = (await response.text().catch(() => '')).slice(0, 500);
      return {
        ok: false,
        statusCode: response.status,
        error: errorText || `HTTP ${response.status} ao consultar Calculadora RTC`,
        latencyMs,
        engineVersion,
        engineHash,
      };
    }

    const data = (await response.json()) as RtcRegimeGeralResponse;
    return {
      ok: true,
      data,
      statusCode: response.status,
      latencyMs,
      engineVersion: data.versao || engineVersion,
      engineHash: data.hashMotor || engineHash,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? `Timeout (${config.timeoutMs}ms) ao conectar na Calculadora RTC`
        : err instanceof Error
          ? err.message
          : 'Erro desconhecido ao consultar Calculadora RTC',
      latencyMs,
    };
  }
}

/**
 * Valida XML fiscal contra os esquemas XSD oficiais da Reforma Tributária
 * via POST /api/calculadora/xml/validate?tipo=<tipo>&subtipo=<subtipo>
 */
export async function validateXmlOfficial(
  xml: string,
  tipo: RtcXmlDocType = 'nfe',
  subtipo: RtcXmlSubtipo = 'nota',
  config = getRtcClientConfig()
): Promise<RtcClientCallResult<RtcXmlValidationResult>> {
  const startedAt = Date.now();

  if (!config.baseUrl) {
    return {
      ok: false,
      error: 'RTC_CALCULATOR_URL não configurada',
      latencyMs: 0,
    };
  }

  const endpoint = `${config.baseUrl}/api/calculadora/xml/validate?tipo=${encodeURIComponent(tipo)}&subtipo=${encodeURIComponent(subtipo)}`;

  try {
    const response = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: buildAuthHeaders(config, { 'Content-Type': 'application/xml' }),
        body: xml,
      },
      config.timeoutMs
    );

    const latencyMs = Date.now() - startedAt;
    const engineVersion = response.headers.get('x-rtc-version') || config.engineVersion;
    const engineHash = response.headers.get('x-rtc-hash') || config.engineHash;

    if (response.ok) {
      return {
        ok: true,
        statusCode: response.status,
        latencyMs,
        engineVersion,
        engineHash,
        data: {
          valid: true,
          statusCode: response.status,
          errors: [],
          engineVersion,
        },
      };
    }

    if (response.status === 422) {
      const rawBody = await response.text().catch(() => '');
      const errors = parseXsdValidationErrors(rawBody);
      return {
        ok: true,
        statusCode: 422,
        latencyMs,
        engineVersion,
        engineHash,
        data: {
          valid: false,
          statusCode: 422,
          errors,
          engineVersion,
        },
      };
    }

    return {
      ok: false,
      statusCode: response.status,
      error: `HTTP ${response.status} ao validar XML contra XSD oficial`,
      latencyMs,
      engineVersion,
      engineHash,
    };
  } catch (err: unknown) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? `Timeout (${config.timeoutMs}ms) ao validar XML na Calculadora RTC`
        : err instanceof Error
          ? err.message
          : 'Erro desconhecido ao validar XML na Calculadora RTC',
      latencyMs,
    };
  }
}

/**
 * Consulta endpoints de Dados Abertos da Calculadora RTC (CST, cClassTrib, alíquotas, NCM, NBS).
 */
export async function fetchDadosAbertos<T = unknown>(
  resourcePath: string,
  config = getRtcClientConfig()
): Promise<RtcClientCallResult<T>> {
  const startedAt = Date.now();
  if (!config.baseUrl) {
    return { ok: false, error: 'RTC_CALCULATOR_URL não configurada', latencyMs: 0 };
  }

  const cleanPath = resourcePath.replace(/^\/+/, '');
  const endpoint = `${config.baseUrl}/api/calculadora/dados-abertos/${cleanPath}`;

  try {
    const response = await fetchWithTimeout(
      endpoint,
      { method: 'GET', headers: buildAuthHeaders(config) },
      config.timeoutMs
    );
    const latencyMs = Date.now() - startedAt;
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        error: `HTTP ${response.status} em dados-abertos/${cleanPath}`,
        latencyMs,
      };
    }
    const data = (await response.json()) as T;
    return {
      ok: true,
      data,
      statusCode: response.status,
      latencyMs,
      engineVersion: response.headers.get('x-rtc-version') || config.engineVersion,
      engineHash: response.headers.get('x-rtc-hash') || config.engineHash,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao consultar dados abertos RTC',
      latencyMs: Date.now() - startedAt,
    };
  }
}

/**
 * Verifica a disponibilidade do motor RTC para healthcheck/monitoramento.
 */
export async function checkRtcHealth(config = getRtcClientConfig()): Promise<{
  configured: boolean;
  online: boolean;
  latencyMs: number;
  engineVersion?: string;
  engineHash?: string;
  error?: string;
}> {
  if (!config.baseUrl) {
    return { configured: false, online: false, latencyMs: 0 };
  }
  const probe = await fetchDadosAbertos('aliquota-uniao', config);
  return {
    configured: true,
    online: probe.ok,
    latencyMs: probe.latencyMs,
    engineVersion: probe.engineVersion,
    engineHash: probe.engineHash,
    error: probe.ok ? undefined : probe.error,
  };
}

function parseXsdValidationErrors(rawBody: string): RtcXmlValidationResult['errors'] {
  if (!rawBody) {
    return [{ message: 'XML rejeitado pelo esquema XSD oficial da Reforma Tributária.' }];
  }
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    if (Array.isArray(parsed.erros)) {
      return parsed.erros.map((item: Record<string, unknown>) => ({
        line: typeof item.linha === 'number' ? item.linha : typeof item.line === 'number' ? item.line : undefined,
        column: typeof item.coluna === 'number' ? item.coluna : typeof item.column === 'number' ? item.column : undefined,
        message: String(item.mensagem || item.message || item.detail || 'Erro de esquema XSD'),
      }));
    }
    if (typeof parsed.detail === 'string' || typeof parsed.message === 'string') {
      return [{ message: String(parsed.detail || parsed.message) }];
    }
  } catch {
    // Corpo retornado em texto puro pelo validador XSD
  }
  return [{ message: rawBody.slice(0, 400) }];
}

function extractXmlTag(tag: string, src: string): string {
  const m = src.match(new RegExp(`<(?:[a-zA-Z0-9]+:)?${tag}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9]+:)?${tag}>`, 'i'));
  return m ? m[1].trim() : '';
}

function parseDecimal(val: string): number {
  if (!val) return 0;
  const normalized = val.includes(',') && val.includes('.')
    ? val.replace(/\./g, '').replace(',', '.')
    : val.replace(',', '.');
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

const UF_BY_IBGE_PREFIX: Record<string, string> = {
  '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
  '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL', '28': 'SE', '29': 'BA',
  '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP',
  '41': 'PR', '42': 'SC', '43': 'RS',
  '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF',
};

/**
 * Constrói um payload compatível com `POST /api/calculadora/observabilidade/regime-geral`
 * a partir de um XML de NF-e (Modelo 55) ou NFS-e Padrão Nacional.
 * Retorna `null` se o XML não tiver município IBGE válido ou itens com base de cálculo.
 */
export function buildRtcPayloadFromXml(xml: string): RtcRegimeGeralRequest | null {
  const isNFSe = xml.includes('CompNFSe') || xml.includes('infNFSe') || xml.includes('nNFSe');

  const rawMunicipio = isNFSe
    ? (extractXmlTag('cLocPrestacao', xml) || extractXmlTag('cLocIncid', xml) || extractXmlTag('cLocEmi', xml))
    : (extractXmlTag('cMunFGIBS', xml) || extractXmlTag('cMun', extractXmlTag('enderDest', xml) || xml) || extractXmlTag('cMunFG', xml));

  const municipioNum = Number.parseInt(rawMunicipio.replace(/\D/g, ''), 10);
  if (!Number.isFinite(municipioNum) || String(municipioNum).length !== 7) {
    return null;
  }

  const ufFromXml = isNFSe
    ? extractXmlTag('UF', extractXmlTag('toma', xml) || xml)
    : extractXmlTag('UF', extractXmlTag('enderDest', xml) || xml);
  const uf = (ufFromXml || UF_BY_IBGE_PREFIX[String(municipioNum).slice(0, 2)] || 'MT').toUpperCase().slice(0, 2);

  const rawDhEmi = extractXmlTag('dhEmi', xml) || new Date().toISOString();
  const dataHoraEmissao = rawDhEmi.includes('T') ? rawDhEmi : `${rawDhEmi.slice(0, 10)}T12:00:00-03:00`;

  const itens: RtcRegimeGeralRequest['itens'] = [];

  if (isNFSe) {
    const vServ = parseDecimal(extractXmlTag('vServ', xml));
    const vBC = parseDecimal(extractXmlTag('vBC', extractXmlTag('IBSCBS', xml) || xml)) || vServ;
    const cClassTrib = extractXmlTag('cClassTrib', xml) || '000001';
    const cst = extractXmlTag('CST', extractXmlTag('IBSCBS', xml) || xml) || '000';
    const nbs = extractXmlTag('cNBS', xml) || undefined;

    if (vBC > 0) {
      itens.push({
        numero: 1,
        nbs,
        cst,
        cClassTrib,
        baseCalculo: vBC,
        quantidade: 1,
        unidade: 'UN',
      });
    }
  } else {
    const detRegex = /<(?:[a-zA-Z0-9]+:)?det\b[^>]*>([\s\S]*?)<\/(?:[a-zA-Z0-9]+:)?det>/gi;
    let match: RegExpExecArray | null;
    let index = 1;
    while ((match = detRegex.exec(xml)) !== null) {
      const detBlock = match[1];
      const ibsCbsBlock = extractXmlTag('IBSCBS', detBlock);
      const vProd = parseDecimal(extractXmlTag('vProd', detBlock));
      const vBC = parseDecimal(extractXmlTag('vBC', ibsCbsBlock || detBlock)) || vProd;
      if (vBC <= 0) {
        index += 1;
        continue;
      }
      const ncm = extractXmlTag('NCM', detBlock) || undefined;
      const cst = extractXmlTag('CST', ibsCbsBlock) || '000';
      const cClassTrib = extractXmlTag('cClassTrib', ibsCbsBlock || detBlock) || '000001';
      const quantidade = parseDecimal(extractXmlTag('qCom', detBlock)) || 1;
      const unidade = extractXmlTag('uCom', detBlock) || 'UN';

      itens.push({
        numero: index,
        ncm,
        cst,
        cClassTrib,
        baseCalculo: vBC,
        quantidade,
        unidade,
      });
      index += 1;
    }
  }

  if (itens.length === 0) {
    return null;
  }

  const docId = (extractXmlTag('chNFe', xml) || extractXmlTag('nNFSe', xml) || `g360-${Date.now()}`).slice(0, 64);

  return {
    id: docId,
    versao: '0.0.1',
    dataHoraEmissao,
    municipio: municipioNum,
    uf,
    itens,
  };
}
