/**
 * Motor de Projeção de Arrecadação Municipal — Transição ISS + Cota-Parte ICMS → IBS no Destino
 * Base legal: EC nº 132/2023 (Arts. 125–131 do ADCT) e LC nº 214/2025
 *
 * Apoia a Secretaria de Finanças na elaboração do Anexo de Metas Fiscais (LDO/LOA)
 * e no monitoramento da migração do princípio da origem para o princípio do destino.
 */

export interface IbsRevenueProjectionInput {
  annualIssRevenue: number;           // Arrecadação anual de ISS próprio (R$)
  annualIcmsQuotaRevenue: number;     // Cota-parte anual de ICMS (R$)
  destinationShiftPct: number;        // Efeito líquido do princípio do destino (-30% a +40%)
  annualRealGrowthPct: number;        // Crescimento real anual da atividade econômica (%)
  ibsMunicipalRatePct: number;        // Alíquota de referência IBS Municipal estimada (%)
}

export interface IbsRevenueYearRow {
  year: number;
  label: string;
  legacySharePct: number;             // % remanescente de ISS/ICMS
  ibsSharePct: number;                // % de entrada do IBS
  issResidual: number;
  icmsQuotaResidual: number;
  ibsDestinationRevenue: number;
  totalProjectedRevenue: number;
  baselineNoReform: number;
  netReformDelta: number;
  netReformDeltaPct: number;
}

export interface IbsRevenueProjectionResult {
  baseTotalRevenue: number;
  rows: IbsRevenueYearRow[];
  finalYear2033: IbsRevenueYearRow;
  cumulativeDelta2026_2033: number;
  riskLevel: 'ganho' | 'neutro' | 'atencao';
  executiveSummary: string;
}

const MUNICIPAL_TRANSITION_WEIGHTS: Array<{
  year: number;
  label: string;
  legacyFactor: number;
  ibsFactor: number;
}> = [
  { year: 2026, label: '2026 (Teste)', legacyFactor: 1.0, ibsFactor: 0.0 },
  { year: 2027, label: '2027', legacyFactor: 1.0, ibsFactor: 0.0 },
  { year: 2028, label: '2028', legacyFactor: 1.0, ibsFactor: 0.0 },
  { year: 2029, label: '2029 (10% IBS)', legacyFactor: 0.9, ibsFactor: 0.1 },
  { year: 2030, label: '2030 (20% IBS)', legacyFactor: 0.8, ibsFactor: 0.2 },
  { year: 2031, label: '2031 (30% IBS)', legacyFactor: 0.7, ibsFactor: 0.3 },
  { year: 2032, label: '2032 (40% IBS)', legacyFactor: 0.6, ibsFactor: 0.4 },
  { year: 2033, label: '2033 (IBS Pleno)', legacyFactor: 0.0, ibsFactor: 1.0 },
];

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function simulateMunicipalIbsRevenue(
  input: IbsRevenueProjectionInput
): IbsRevenueProjectionResult {
  const issBase = Math.max(0, Number(input.annualIssRevenue) || 0);
  const icmsBase = Math.max(0, Number(input.annualIcmsQuotaRevenue) || 0);
  const baseTotalRevenue = round2(issBase + icmsBase);

  const destinationMultiplier = 1 + (Number(input.destinationShiftPct) || 0) / 100;
  const growthRate = (Number(input.annualRealGrowthPct) || 0) / 100;

  let cumulativeDelta = 0;

  const rows: IbsRevenueYearRow[] = MUNICIPAL_TRANSITION_WEIGHTS.map((step, idx) => {
    const growthFactor = Math.pow(1 + growthRate, idx);
    const issPotential = issBase * growthFactor;
    const icmsPotential = icmsBase * growthFactor;
    const baselineNoReform = round2(issPotential + icmsPotential);

    const issResidual = round2(issPotential * step.legacyFactor);
    const icmsQuotaResidual = round2(icmsPotential * step.legacyFactor);

    // Nova receita IBS Municipal no destino substitui proporcionalmente ISS + Cota ICMS,
    // modulada pelo efeito do princípio do destino (consumo local + serviços digitais/cartões).
    const ibsDestinationRevenue = round2(
      baselineNoReform * step.ibsFactor * destinationMultiplier
    );

    const totalProjectedRevenue = round2(issResidual + icmsQuotaResidual + ibsDestinationRevenue);
    const netReformDelta = round2(totalProjectedRevenue - baselineNoReform);
    const netReformDeltaPct =
      baselineNoReform > 0 ? round2((netReformDelta / baselineNoReform) * 100) : 0;

    cumulativeDelta = round2(cumulativeDelta + netReformDelta);

    return {
      year: step.year,
      label: step.label,
      legacySharePct: round2(step.legacyFactor * 100),
      ibsSharePct: round2(step.ibsFactor * 100),
      issResidual,
      icmsQuotaResidual,
      ibsDestinationRevenue,
      totalProjectedRevenue,
      baselineNoReform,
      netReformDelta,
      netReformDeltaPct,
    };
  });

  const finalYear2033 = rows[rows.length - 1];
  const riskLevel: IbsRevenueProjectionResult['riskLevel'] =
    finalYear2033.netReformDeltaPct > 1.5
      ? 'ganho'
      : finalYear2033.netReformDeltaPct < -1.5
      ? 'atencao'
      : 'neutro';

  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const executiveSummary =
    riskLevel === 'ganho'
      ? `Com a migração para o princípio do destino (+${input.destinationShiftPct.toFixed(1)}%), a receita municipal estimada em 2033 alcança ${fmt(finalYear2033.totalProjectedRevenue)} (+${finalYear2033.netReformDeltaPct.toFixed(1)}% frente ao cenário sem reforma), acumulando ganho de ${fmt(cumulativeDelta)} entre 2026 e 2033.`
      : riskLevel === 'atencao'
      ? `Cenário de atenção fiscal: a transição para o destino (${input.destinationShiftPct.toFixed(1)}%) projeta retração de ${finalYear2033.netReformDeltaPct.toFixed(1)}% em 2033 (${fmt(finalYear2033.netReformDelta)}/ano). Recomenda-se reforçar fiscalização cadastral de NF-e/NFS-e no destino e provisão na LDO.`
      : `Cenário de estabilidade arrecadatória: a transição ISS/ICMS → IBS Municipal mantém equilíbrio fiscal em 2033 (${fmt(finalYear2033.totalProjectedRevenue)}), exigindo atualização contínua da base cadastral de prestadores e tomadores.`;

  return {
    baseTotalRevenue,
    rows,
    finalYear2033,
    cumulativeDelta2026_2033: cumulativeDelta,
    riskLevel,
    executiveSummary,
  };
}

export function buildLdoLoaIbsNote(
  institutionName: string | undefined,
  input: IbsRevenueProjectionInput,
  result: IbsRevenueProjectionResult
): string {
  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return [
    `NOTA TÉCNICA DE PROJEÇÃO ARRECADATÓRIA — TRANSIÇÃO ISS/ICMS → IBS MUNICIPAL (2026–2033)`,
    `=====================================================================================`,
    `Ente: ${institutionName || 'Município'} | Base Legal: EC nº 132/2023 e LC nº 214/2025`,
    `Base Atual Informada: ISS ${fmt(input.annualIssRevenue)} + Cota-Parte ICMS ${fmt(input.annualIcmsQuotaRevenue)} = ${fmt(result.baseTotalRevenue)}/ano`,
    `Parâmetros: Efeito Destino ${input.destinationShiftPct >= 0 ? '+' : ''}${input.destinationShiftPct.toFixed(1)}% | Crescimento Real ${input.annualRealGrowthPct.toFixed(1)}% a.a. | Alíquota Ref. IBS Mun ${input.ibsMunicipalRatePct.toFixed(2)}%`,
    ``,
    `PROJEÇÃO 2033 (IBS PLENO):`,
    `• Receita Projetada 2033: ${fmt(result.finalYear2033.totalProjectedRevenue)}`,
    `• Cenário Sem Reforma 2033: ${fmt(result.finalYear2033.baselineNoReform)}`,
    `• Impacto Líquido Anual (2033): ${result.finalYear2033.netReformDelta >= 0 ? '+' : ''}${fmt(result.finalYear2033.netReformDelta)} (${result.finalYear2033.netReformDeltaPct >= 0 ? '+' : ''}${result.finalYear2033.netReformDeltaPct.toFixed(1)}%)`,
    `• Impacto Acumulado (2026–2033): ${result.cumulativeDelta2026_2033 >= 0 ? '+' : ''}${fmt(result.cumulativeDelta2026_2033)}`,
    ``,
    `SÍNTESE PARA ANEXO DE METAS FISCAIS (LDO/LOA):`,
    result.executiveSummary,
  ].join('\n');
}
