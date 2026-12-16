/**
 * Contratos de dados oficiais da Calculadora RTC (Reforma Tributária do Consumo)
 * Receita Federal do Brasil / SERPRO — Portaria Cotec nº 342/2026 (LC nº 214/2025)
 *
 * Compatível com os repositórios oficiais:
 * - ReceitaFederal/calculadora-rtc-regime-regular
 * - ReceitaFederal/calculadora-rtc-simples-nacional
 * - ReceitaFederal/calculadora-rtc-gerador-danfse
 */

export type RtcEngineSource = 'rfb_rtc_api' | 'local_fallback';

export type RtcRegimeType = 'regime_regular' | 'simples_nacional';

export type RtcXmlDocType = 'nfe' | 'nfce' | 'nfse' | 'cte' | 'bpe';

export type RtcXmlSubtipo = 'grupo' | 'nota';

export interface RtcImpostoSeletivoInput {
  cst: string;
  cClassTrib: string;
  baseCalculo: number;
  quantidade?: number;
  unidade?: string;
  impostoInformado?: number;
}

export interface RtcTributacaoRegularInput {
  cst: string;
  cClassTrib: string;
}

export interface RtcOperacaoItemInput {
  numero: number;
  ncm?: string;
  nbs?: string;
  cst: string;
  cClassTrib: string;
  baseCalculo: number;
  quantidade: number;
  unidade: string;
  tributacaoRegular?: RtcTributacaoRegularInput;
  impostoSeletivo?: RtcImpostoSeletivoInput;
}

/**
 * Payload oficial para POST /api/calculadora/regime-geral
 * e POST /api/calculadora/observabilidade/regime-geral
 */
export interface RtcRegimeGeralRequest {
  id: string;
  versao: string;
  dataHoraEmissao: string;
  municipio: number; // Código IBGE 7 dígitos
  uf: string;        // Sigla UF (ex: 'MT', 'SP', 'RS')
  itens: RtcOperacaoItemInput[];
}

export interface RtcTributoDetalhe {
  aliquota?: number;
  aliquotaEfetiva?: number;
  reducaoAliquota?: number;
  baseCalculo?: number;
  valor?: number;
  fundamentacaoLegal?: string;
}

export interface RtcItemResultado {
  numero: number;
  cst?: string;
  cClassTrib?: string;
  ibsUf?: RtcTributoDetalhe;
  ibsMun?: RtcTributoDetalhe;
  cbs?: RtcTributoDetalhe;
  impostoSeletivo?: RtcTributoDetalhe;
  erros?: Array<{
    codigo?: string;
    mensagem: string;
    campo?: string;
  }>;
}

export interface RtcRegimeGeralResponse {
  id?: string;
  versao?: string;
  hashMotor?: string;
  objetos?: RtcItemResultado[];
  itens?: RtcItemResultado[];
  total?: {
    vBCIBSCBS?: number;
    vIBSUF?: number;
    vIBSMun?: number;
    vIBS?: number;
    vCBS?: number;
    vIS?: number;
  };
  erros?: Array<{
    codigo?: string;
    mensagem: string;
    item?: number;
  }>;
}

export interface RtcXmlValidationResult {
  valid: boolean;
  statusCode: number;
  errors: Array<{
    line?: number;
    column?: number;
    message: string;
  }>;
  engineVersion?: string;
}

export interface RtcClassificacaoTributaria {
  codigo_cclasstrib: string;
  codigo_cst: string;
  descricao: string;
  tipo_aliquota: string | null;
  percentual_reducao_ibs: number;
  percentual_reducao_cbs: number;
  ind_redutor_bc: boolean;
  ind_tributacao_regular: boolean;
  ind_credito_presumido: boolean;
  fundamentacao_legal: string | null;
  vigencia_inicio: string | null;
  vigencia_fim: string | null;
  versao_rfb: string | null;
}

export interface RtcAliquotaReferencia {
  esfera: 'uniao' | 'uf' | 'municipio';
  codigo_ibge: string | null;
  uf: string | null;
  nome_ente: string;
  tributo: 'CBS' | 'IBS_UF' | 'IBS_MUN';
  aliquota_referencia: number;
  ano_vigencia: number;
  versao_rfb: string | null;
}

export interface RtcIntegrationMetadata {
  engineSource: RtcEngineSource;
  engineVersion?: string;
  engineHash?: string;
  xsdValidated: boolean;
  xsdValid?: boolean;
  calculationExecuted: boolean;
  fallbackReason?: string;
  latencyMs?: number;
}
