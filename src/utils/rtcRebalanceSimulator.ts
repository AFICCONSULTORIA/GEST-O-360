/**
 * Motor Matemático de Simulação de Reequilíbrio Econômico-Financeiro de Contratos
 * sob a Reforma Tributária do Consumo (EC nº 132/2023 e LC nº 214/2025)
 *
 * Finalidade GovTech:
 * Auxiliar gestores de contratos, procuradores e controle interno (Lei 14.133/2021, Art. 124, II, 'd')
 * a verificar se pedidos de aditivo/reequilíbrio por fornecedores em decorrência da transição
 * PIS/COFINS/ICMS/ISS -> CBS/IBS são tecnicamente procedentes, excessivos ou se cabe revisão
 * PARA BAIXO em favor do erário (ex: Cesta Básica, Saúde, Educação, Medicamentos).
 */

export type RtcContractOperationType = 'mercadoria' | 'servico';

export type RtcRebalanceVerdict =
  | 'DEFERIMENTO_TOTAL'
  | 'DEFERIMENTO_PARCIAL'
  | 'INDEFERIMENTO_REDUCAO_CARGA'
  | 'NEUTRO';

export interface RtcTransitionYearFactor {
  year: number;
  label: string;
  pisCofinsFactor: number; // 1 = 100% vigente, 0 = extinto
  icmsIssFactor: number;   // 1 = 100% vigente, 0 = extinto
  cbsReferenceRate: number; // % de referência cheia da União
  ibsReferenceRate: number; // % de referência cheia UF + Município
  isTestYear: boolean;
}

/**
 * Cronograma oficial de transição da EC nº 132/2023 e LC nº 214/2025 (2026–2033).
 * Alíquotas de referência padrão estimadas pela Receita Federal (~8,8% CBS + ~17,7% IBS = 26,5% IVA Dual).
 */
export const RTC_TRANSITION_SCHEDULE: RtcTransitionYearFactor[] = [
  { year: 2026, label: '2026 (Ano-Teste)', pisCofinsFactor: 1.0, icmsIssFactor: 1.0, cbsReferenceRate: 0.9, ibsReferenceRate: 0.1, isTestYear: true },
  { year: 2027, label: '2027 (CBS Plena)', pisCofinsFactor: 0.0, icmsIssFactor: 1.0, cbsReferenceRate: 8.8, ibsReferenceRate: 0.1, isTestYear: false },
  { year: 2028, label: '2028 (CBS Plena)', pisCofinsFactor: 0.0, icmsIssFactor: 1.0, cbsReferenceRate: 8.8, ibsReferenceRate: 0.1, isTestYear: false },
  { year: 2029, label: '2029 (10% IBS)', pisCofinsFactor: 0.0, icmsIssFactor: 0.9, cbsReferenceRate: 8.8, ibsReferenceRate: 1.77, isTestYear: false },
  { year: 2030, label: '2030 (20% IBS)', pisCofinsFactor: 0.0, icmsIssFactor: 0.8, cbsReferenceRate: 8.8, ibsReferenceRate: 3.54, isTestYear: false },
  { year: 2031, label: '2031 (30% IBS)', pisCofinsFactor: 0.0, icmsIssFactor: 0.7, cbsReferenceRate: 8.8, ibsReferenceRate: 5.31, isTestYear: false },
  { year: 2032, label: '2032 (40% IBS)', pisCofinsFactor: 0.0, icmsIssFactor: 0.6, cbsReferenceRate: 8.8, ibsReferenceRate: 7.08, isTestYear: false },
  { year: 2033, label: '2033 (IVA Pleno)', pisCofinsFactor: 0.0, icmsIssFactor: 0.0, cbsReferenceRate: 8.8, ibsReferenceRate: 17.7, isTestYear: false },
];

export interface RtcRebalanceInput {
  contractValue: number;
  operationType: RtcContractOperationType;
  targetYear: number;
  // Carga tributária anterior (em % sobre o preço)
  legacyPisCofinsRate: number; // ex: 3.65% (Lucro Presumido) ou 9.25% (Lucro Real)
  legacyIcmsOrIssRate: number; // ex: 5% ISS ou 17% ICMS
  // Aproveitamento de créditos não-cumulativos na cadeia pelo fornecedor (0 a 80%)
  supplierCreditRatioPct: number;
  // Classificação oficial RFB (cClassTrib)
  cClassTrib: string;
  cClassTribDescription?: string;
  reducaoIbsPct: number; // 0, 60 ou 100
  reducaoCbsPct: number; // 0, 60 ou 100
  // Pleito do fornecedor (em % de aumento solicitado no aditivo)
  supplierRequestedIncreasePct: number;
}

export interface RtcYearlyProjection {
  year: number;
  label: string;
  legacyBurdenPct: number;
  newBurdenPct: number;
  netDeltaPct: number;
  estimatedContractValue: number;
}

export interface RtcRebalanceResult {
  targetYear: number;
  baseContractValue: number;
  legacyEffectiveBurdenPct: number;
  newEffectiveBurdenPct: number;
  netTaxDeltaPct: number; // positivo = aumento real de carga; negativo = redução real de carga
  recommendedNewValue: number;
  recommendedDeltaValue: number;
  supplierRequestedValue: number;
  supplierRequestedDeltaValue: number;
  potentialPublicSavings: number; // Economia gerada para o Município frente ao pedido do fornecedor
  verdict: RtcRebalanceVerdict;
  verdictTitle: string;
  verdictSummary: string;
  legalBasis: string;
  projections: RtcYearlyProjection[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function computeEffectiveRatesForYear(
  input: RtcRebalanceInput,
  factor: RtcTransitionYearFactor
): { legacyEffective: number; newEffective: number } {
  const creditRetention = Math.max(0, Math.min(0.85, input.supplierCreditRatioPct / 100));

  // Carga antiga (antes da reforma): PIS/COFINS + ICMS/ISS
  const fullLegacyBurden = input.legacyPisCofinsRate + input.legacyIcmsOrIssRate;

  // Ano-teste 2026: CBS 0,9% e IBS 0,1% são compensáveis com PIS/COFINS (LC 214/2025, Art. 348)
  // Portanto o impacto líquido real em 2026 é 0% para contribuintes regulares adimplentes.
  if (factor.isTestYear) {
    return {
      legacyEffective: round2(fullLegacyBurden),
      newEffective: round2(fullLegacyBurden),
    };
  }

  // Parcela residual dos tributos antigos durante a transição
  const residualLegacy =
    input.legacyPisCofinsRate * factor.pisCofinsFactor +
    input.legacyIcmsOrIssRate * factor.icmsIssFactor;

  // Alíquotas nominais reduzidas pelo cClassTrib oficial (ex: 60% saúde/educação, 100% cesta básica)
  const effectiveCbsNominal = factor.cbsReferenceRate * (1 - Math.max(0, Math.min(100, input.reducaoCbsPct)) / 100);
  const effectiveIbsNominal = factor.ibsReferenceRate * (1 - Math.max(0, Math.min(100, input.reducaoIbsPct)) / 100);

  // Não-cumulatividade plena (LC 214/2025): fornecedor abate créditos financeiros de insumos
  const netIvaDual = (effectiveCbsNominal + effectiveIbsNominal) * (1 - creditRetention);

  return {
    legacyEffective: round2(fullLegacyBurden),
    newEffective: round2(residualLegacy + netIvaDual),
  };
}

/**
 * Executa a simulação completa de reequilíbrio contratual sob a Reforma Tributária.
 */
export function simulateContractRebalance(input: RtcRebalanceInput): RtcRebalanceResult {
  const baseValue = Math.max(0, Number(input.contractValue) || 0);
  const requestedPct = Number(input.supplierRequestedIncreasePct) || 0;

  const projections: RtcYearlyProjection[] = RTC_TRANSITION_SCHEDULE.map((factor) => {
    const { legacyEffective, newEffective } = computeEffectiveRatesForYear(input, factor);
    const delta = round2(newEffective - legacyEffective);
    return {
      year: factor.year,
      label: factor.label,
      legacyBurdenPct: legacyEffective,
      newBurdenPct: newEffective,
      netDeltaPct: delta,
      estimatedContractValue: round2(baseValue * (1 + delta / 100)),
    };
  });

  const targetProj =
    projections.find((p) => p.year === input.targetYear) ??
    projections.find((p) => p.year === 2027) ??
    projections[0];

  const netTaxDeltaPct = targetProj.netDeltaPct;
  const recommendedNewValue = targetProj.estimatedContractValue;
  const recommendedDeltaValue = round2(recommendedNewValue - baseValue);

  const supplierRequestedValue = round2(baseValue * (1 + requestedPct / 100));
  const supplierRequestedDeltaValue = round2(supplierRequestedValue - baseValue);

  // Economia potencial = quanto a Prefeitura deixa de pagar a mais comparando o pleito vs o cálculo técnico
  const potentialPublicSavings = round2(Math.max(0, supplierRequestedValue - recommendedNewValue));

  let verdict: RtcRebalanceVerdict;
  let verdictTitle: string;
  let verdictSummary: string;

  if (targetProj.year === 2026 && requestedPct > 0.05) {
    verdict = 'INDEFERIMENTO_REDUCAO_CARGA';
    verdictTitle = 'Indeferimento Recomendado — Ano-Teste 2026 Compensável';
    verdictSummary =
      'Em 2026 as alíquotas-teste (0,9% CBS e 0,1% IBS) são integralmente compensáveis com PIS/COFINS (LC nº 214/2025, Art. 348). Não há fato gerador de desequilíbrio econômico-financeiro para aditivo.';
  } else if (netTaxDeltaPct < -0.1) {
    verdict = 'INDEFERIMENTO_REDUCAO_CARGA';
    verdictTitle = 'Indeferimento & Revisão em Favor do Erário (Redução Tributária)';
    verdictSummary = `Com o cClassTrib ${input.cClassTrib} e a não-cumulatividade plena, a carga tributária líquida cai ${Math.abs(netTaxDeltaPct).toFixed(2)} p.p. em ${targetProj.year}. Além de indeferir o aumento pleiteado, recomenda-se notificar o contratado para reequilíbrio redutivo em favor do Município (Lei 14.133/2021, Art. 134).`;
  } else if (Math.abs(netTaxDeltaPct) <= 0.1 && requestedPct <= 0.1) {
    verdict = 'NEUTRO';
    verdictTitle = 'Impacto Tributário Neutro';
    verdictSummary = `A variação líquida estimada (${netTaxDeltaPct.toFixed(2)} p.p.) é residual em ${targetProj.year}, mantendo-se o valor contratual vigente sem necessidade de termo aditivo.`;
  } else if (requestedPct <= netTaxDeltaPct + 0.15) {
    verdict = 'DEFERIMENTO_TOTAL';
    verdictTitle = 'Pleito Compatível com o Impacto Tributário Real';
    verdictSummary = `O reajuste solicitado (${requestedPct.toFixed(2)}%) está dentro do limite técnico apurado (+${netTaxDeltaPct.toFixed(2)}%) para ${targetProj.year}, observando o aproveitamento de créditos da LC nº 214/2025.`;
  } else {
    verdict = 'DEFERIMENTO_PARCIAL';
    verdictTitle = 'Pleito Excessivo — Recomenda-se Deferimento Parcial';
    verdictSummary = `O fornecedor pleiteou +${requestedPct.toFixed(2)}%, mas o impacto líquido real descontando créditos não-cumulativos e reduções do cClassTrib ${input.cClassTrib} é de +${netTaxDeltaPct.toFixed(2)}%. A glosa técnica evita sobrepreço estimado em R$ ${potentialPublicSavings.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`;
  }

  const legalBasis =
    'Lei Federal nº 14.133/2021 (Arts. 124, II, "d" e 134 — Fato do Príncipe / Alteração Tributária) c/c EC nº 132/2023 e Lei Complementar nº 214/2025 (IBS/CBS).';

  return {
    targetYear: targetProj.year,
    baseContractValue: baseValue,
    legacyEffectiveBurdenPct: targetProj.legacyBurdenPct,
    newEffectiveBurdenPct: targetProj.newBurdenPct,
    netTaxDeltaPct,
    recommendedNewValue,
    recommendedDeltaValue,
    supplierRequestedValue,
    supplierRequestedDeltaValue,
    potentialPublicSavings,
    verdict,
    verdictTitle,
    verdictSummary,
    legalBasis,
    projections,
  };
}

/**
 * Gera texto formal de Nota Técnica pronto para colar no despacho/processo administrativo.
 */
export function buildRebalanceTechnicalNote(
  contractMeta: { number?: string; vendorName?: string; object?: string; institutionName?: string },
  input: RtcRebalanceInput,
  result: RtcRebalanceResult
): string {
  const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return [
    `NOTA TÉCNICA DE ANÁLISE DE REEQUILÍBRIO TRIBUTÁRIO (REFORMA TRIBUTÁRIA — LC Nº 214/2025)`,
    `=======================================================================================`,
    `Órgão: ${contractMeta.institutionName || 'Prefeitura Municipal'}`,
    `Contrato: ${contractMeta.number || 'Simulação Avulsa'} | Contratada: ${contractMeta.vendorName || 'Fornecedor'}`,
    `Objeto: ${contractMeta.object || 'Contrato Continuado'}`,
    ``,
    `1. PARÂMETROS TRIBUTÁRIOS APURADOS (ANO-BASE ${result.targetYear})`,
    `   • Tipo de Operação: ${input.operationType === 'servico' ? 'Prestação de Serviços (ISS -> IBS/CBS)' : 'Fornecimento de Mercadorias (ICMS -> IBS/CBS)'}`,
    `   • Classificação Oficial RFB (cClassTrib): ${input.cClassTrib}${input.cClassTribDescription ? ` — ${input.cClassTribDescription}` : ''}`,
    `   • Redução de Alíquota LC 214/2025: ${input.reducaoIbsPct}% IBS / ${input.reducaoCbsPct}% CBS`,
    `   • Carga Tributária Anterior: ${result.legacyEffectiveBurdenPct.toFixed(2)}% | Carga Líquida Projetada (${result.targetYear}): ${result.newEffectiveBurdenPct.toFixed(2)}%`,
    `   • Impacto Tributário Líquido Real: ${result.netTaxDeltaPct >= 0 ? '+' : ''}${result.netTaxDeltaPct.toFixed(2)} p.p.`,
    ``,
    `2. CONFRONTO FINANCEIRO`,
    `   • Valor Atual do Contrato: ${fmt(result.baseContractValue)}`,
    `   • Valor Pleiteado pela Contratada (+${input.supplierRequestedIncreasePct.toFixed(2)}%): ${fmt(result.supplierRequestedValue)}`,
    `   • Valor Técnico Recomendado (${result.netTaxDeltaPct >= 0 ? '+' : ''}${result.netTaxDeltaPct.toFixed(2)}%): ${fmt(result.recommendedNewValue)}`,
    `   • Economia / Glosa Preventiva ao Erário: ${fmt(result.potentialPublicSavings)}`,
    ``,
    `3. CONCLUSÃO / PARECER TÉCNICO`,
    `   • ${result.verdictTitle.toUpperCase()}`,
    `   • ${result.verdictSummary}`,
    ``,
    `4. FUNDAMENTAÇÃO LEGAL`,
    `   • ${result.legalBasis}`,
  ].join('\n');
}
