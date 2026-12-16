import { describe, expect, it } from 'vitest';
import {
  buildLdoLoaIbsNote,
  simulateMunicipalIbsRevenue,
} from '../utils/ibsRevenueProjection';

describe('Projeção de Receita Municipal — ISS + Cota ICMS → IBS no Destino (2026–2033)', () => {
  it('projeta ganho arrecadatório para município consumidor em 2033', () => {
    const res = simulateMunicipalIbsRevenue({
      annualIssRevenue: 4_000_000,
      annualIcmsQuotaRevenue: 16_000_000,
      destinationShiftPct: 12,
      annualRealGrowthPct: 2,
      ibsMunicipalRatePct: 3.0,
    });

    expect(res.rows).toHaveLength(8);
    expect(res.baseTotalRevenue).toBe(20_000_000);
    // 2026–2028 sem impacto líquido de transição
    expect(res.rows[0].netReformDelta).toBe(0);
    expect(res.rows[2].netReformDelta).toBe(0);
    // 2033 com 100% IBS e 0% ISS/ICMS
    expect(res.finalYear2033.issResidual).toBe(0);
    expect(res.finalYear2033.icmsQuotaResidual).toBe(0);
    expect(res.finalYear2033.netReformDeltaPct).toBe(12);
    expect(res.riskLevel).toBe('ganho');
    expect(res.cumulativeDelta2026_2033).toBeGreaterThan(0);
  });

  it('sinaliza cenário de atenção fiscal para município produtor com efeito destino negativo', () => {
    const res = simulateMunicipalIbsRevenue({
      annualIssRevenue: 2_000_000,
      annualIcmsQuotaRevenue: 18_000_000,
      destinationShiftPct: -10,
      annualRealGrowthPct: 0,
      ibsMunicipalRatePct: 2.5,
    });

    expect(res.finalYear2033.netReformDeltaPct).toBe(-10);
    expect(res.finalYear2033.netReformDelta).toBe(-2_000_000);
    expect(res.riskLevel).toBe('atencao');
    expect(res.cumulativeDelta2026_2033).toBeLessThan(0);
  });

  it('gera nota técnica formatada para Anexo de Metas Fiscais da LDO/LOA', () => {
    const input = {
      annualIssRevenue: 3_000_000,
      annualIcmsQuotaRevenue: 12_000_000,
      destinationShiftPct: 8,
      annualRealGrowthPct: 2,
      ibsMunicipalRatePct: 3.0,
    };
    const res = simulateMunicipalIbsRevenue(input);
    const note = buildLdoLoaIbsNote('Prefeitura Municipal de Torixoréu', input, res);

    expect(note).toContain('Prefeitura Municipal de Torixoréu');
    expect(note).toContain('EC nº 132/2023');
    expect(note).toContain('LDO/LOA');
  });
});
