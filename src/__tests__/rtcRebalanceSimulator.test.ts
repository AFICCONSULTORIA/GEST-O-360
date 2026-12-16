import { describe, expect, it } from 'vitest';
import {
  buildRebalanceTechnicalNote,
  simulateContractRebalance,
} from '../utils/rtcRebalanceSimulator';

describe('Simulador de Reequilíbrio Econômico-Financeiro (Reforma Tributária LC 214/2025)', () => {
  it('recomenda indeferimento no ano-teste 2026 pois CBS/IBS são compensáveis com PIS/COFINS', () => {
    const res = simulateContractRebalance({
      contractValue: 500000,
      operationType: 'servico',
      targetYear: 2026,
      legacyPisCofinsRate: 3.65,
      legacyIcmsOrIssRate: 5,
      supplierCreditRatioPct: 20,
      cClassTrib: '000001',
      reducaoIbsPct: 0,
      reducaoCbsPct: 0,
      supplierRequestedIncreasePct: 5,
    });

    expect(res.netTaxDeltaPct).toBe(0);
    expect(res.verdict).toBe('INDEFERIMENTO_REDUCAO_CARGA');
    expect(res.recommendedNewValue).toBe(500000);
    expect(res.potentialPublicSavings).toBe(25000);
  });

  it('identifica redução de carga tributária em Cesta Básica / Merenda (cClassTrib 200003) em 2033', () => {
    const res = simulateContractRebalance({
      contractValue: 1000000,
      operationType: 'mercadoria',
      targetYear: 2033,
      legacyPisCofinsRate: 9.25,
      legacyIcmsOrIssRate: 12,
      supplierCreditRatioPct: 30,
      cClassTrib: '200003',
      reducaoIbsPct: 100,
      reducaoCbsPct: 100,
      supplierRequestedIncreasePct: 6,
    });

    expect(res.newEffectiveBurdenPct).toBe(0);
    expect(res.netTaxDeltaPct).toBe(-21.25);
    expect(res.verdict).toBe('INDEFERIMENTO_REDUCAO_CARGA');
    expect(res.recommendedNewValue).toBeLessThan(1000000);
    expect(res.potentialPublicSavings).toBeGreaterThan(250000);
  });

  it('recomenda deferimento parcial e calcula economia ao erário quando o pleito supera o impacto real', () => {
    const res = simulateContractRebalance({
      contractValue: 400000,
      operationType: 'servico',
      targetYear: 2027,
      legacyPisCofinsRate: 3.65,
      legacyIcmsOrIssRate: 5,
      supplierCreditRatioPct: 30,
      cClassTrib: '000001',
      reducaoIbsPct: 0,
      reducaoCbsPct: 0,
      supplierRequestedIncreasePct: 12,
    });

    expect(res.verdict).toBe('DEFERIMENTO_PARCIAL');
    expect(res.netTaxDeltaPct).toBeGreaterThan(0);
    expect(res.netTaxDeltaPct).toBeLessThan(12);
    expect(res.potentialPublicSavings).toBeGreaterThan(0);
    expect(res.projections).toHaveLength(8);
  });

  it('recomenda deferimento total quando o pleito está dentro do impacto técnico apurado', () => {
    const res = simulateContractRebalance({
      contractValue: 200000,
      operationType: 'servico',
      targetYear: 2027,
      legacyPisCofinsRate: 3.65,
      legacyIcmsOrIssRate: 5,
      supplierCreditRatioPct: 10,
      cClassTrib: '000001',
      reducaoIbsPct: 0,
      reducaoCbsPct: 0,
      supplierRequestedIncreasePct: 3.5,
    });

    expect(res.verdict).toBe('DEFERIMENTO_TOTAL');
    expect(res.recommendedNewValue).toBeGreaterThan(200000);
  });

  it('gera nota técnica formal citando Lei 14.133/2021, LC 214/2025 e cClassTrib', () => {
    const input = {
      contractValue: 300000,
      operationType: 'mercadoria' as const,
      targetYear: 2027,
      legacyPisCofinsRate: 9.25,
      legacyIcmsOrIssRate: 17,
      supplierCreditRatioPct: 25,
      cClassTrib: '200030',
      cClassTribDescription: 'Medicamentos e dispositivos médicos',
      reducaoIbsPct: 60,
      reducaoCbsPct: 60,
      supplierRequestedIncreasePct: 8,
    };
    const res = simulateContractRebalance(input);
    const note = buildRebalanceTechnicalNote(
      {
        number: 'CT-045/2026',
        vendorName: 'DISTRIBUIDORA HOSPITALAR LTDA',
        object: 'Aquisição de medicamentos básicos',
        institutionName: 'Prefeitura Municipal de Torixoréu',
      },
      input,
      res
    );

    expect(note).toContain('CT-045/2026');
    expect(note).toContain('200030');
    expect(note).toContain('14.133/2021');
    expect(note).toContain('214/2025');
  });
});
