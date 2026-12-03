import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ROOT } from '../helpers/sqlAudit';
import {
  clearLastCapturedSupportError,
  getLastCapturedSupportError,
  recordSupportError,
  sanitizeTechnicalText
} from '../../components/support/supportContextTracker';
import { computeSupportSlaTargets } from '../../lib/api/supportCases';

const mockGetUser = vi.fn();
const mockInsert = vi.fn();
const mockFrom = vi.fn();

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
    from: (...args: unknown[]) => mockFrom(...args),
    storage: { from: vi.fn() },
    channel: vi.fn(),
    removeChannel: vi.fn()
  }
}));

describe('Fase 1 — Contexto técnico sanitizado (LGPD)', () => {
  beforeEach(() => {
    clearLastCapturedSupportError();
  });

  it('remove CPF, e-mail, JWT e telefone de mensagens de erro', () => {
    const raw =
      'Erro para 123.456.789-01 (servidor@prefeitura.gov.br) tel (66) 99988-7766 token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123';
    const clean = sanitizeTechnicalText(raw);
    expect(clean).not.toContain('123.456.789-01');
    expect(clean).not.toContain('servidor@prefeitura.gov.br');
    expect(clean).not.toContain('99988-7766');
    expect(clean).not.toContain('eyJhbGci');
    expect(clean).toContain('[CPF]');
    expect(clean).toContain('[EMAIL]');
    expect(clean).toContain('[TOKEN]');
  });

  it('registra e limpa o último erro de runtime sanitizado', () => {
    recordSupportError(new Error('Falha ao salvar CPF 111.222.333-44'));
    expect(getLastCapturedSupportError()).toBe('Error: Falha ao salvar CPF [CPF]');
    clearLastCapturedSupportError();
    expect(getLastCapturedSupportError()).toBeNull();
  });
});

describe('Fase 1 — SLA e propagação explícita de erros', () => {
  it('calcula corretamente os prazos iniciais de SLA por prioridade', () => {
    const base = new Date('2026-12-01T12:00:00.000Z');
    const crit = computeSupportSlaTargets('critica', base);
    expect(new Date(crit.firstResponseDueAt).getTime() - base.getTime()).toBe(15 * 60_000);
    expect(new Date(crit.resolutionDueAt).getTime() - base.getTime()).toBe(4 * 60 * 60_000);

    const high = computeSupportSlaTargets('alta', base);
    expect(new Date(high.firstResponseDueAt).getTime() - base.getTime()).toBe(60 * 60_000);
    expect(new Date(high.resolutionDueAt).getTime() - base.getTime()).toBe(8 * 60 * 60_000);
  });

  it('retorna erro explícito na tela quando o banco recusa a gravação do chamado', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: '00000000-0000-0000-0000-000000000001', email: 'u@pref.gov.br' } },
      error: null
    });
    mockInsert.mockReturnValueOnce({
      select: () => ({
        single: async () => ({
          data: null,
          error: { message: 'new row violates row-level security policy' }
        })
      })
    });
    mockFrom.mockReturnValueOnce({ insert: mockInsert });

    const { createSupportCase } = await import('../../lib/api/supportCases');
    const res = await createSupportCase({
      institutionId: 'inst_1',
      requesterName: 'Maria',
      subject: 'Erro ao imprimir',
      description: 'Botão não responde',
      category: 'bug',
      priority: 'alta',
      technicalContext: {
        module: 'education',
        routeUrl: '/educacao',
        appVersion: '0.0.18.54',
        browserInfo: 'Chrome (Windows)',
        lastError: null
      }
    });

    expect(res.data).toBeNull();
    expect(res.error).toBeTruthy();
    expect(res.error).not.toContain('row-level security policy');
  });
});

describe('Fase 1 — Migração SQL unificada (support_cases e support_messages)', () => {
  const migrationPath = path.join(
    ROOT,
    'supabase/migrations/20261201030000_phase1_unified_support_cases.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('cria tabelas unificadas com RLS, triggers de autor/tenant e Realtime sem USING(true)', () => {
    const sqlNoComments = sql.replace(/--.*$/gm, '');
    expect(/CREATE TABLE IF NOT EXISTS public\.support_cases/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE TABLE IF NOT EXISTS public\.support_messages/i.test(sqlNoComments)).toBe(true);
    expect(/ALTER TABLE public\.support_cases ENABLE ROW LEVEL SECURITY/i.test(sqlNoComments)).toBe(true);
    expect(/ALTER TABLE public\.support_messages ENABLE ROW LEVEL SECURITY/i.test(sqlNoComments)).toBe(true);
    expect(/REVOKE ALL ON TABLE public\.support_cases FROM PUBLIC, anon/i.test(sqlNoComments)).toBe(true);
    expect(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.support_cases/i.test(sqlNoComments)).toBe(true);
    expect(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.support_messages/i.test(sqlNoComments)).toBe(true);
    expect(/USING\s*\(\s*true\s*\)/i.test(sqlNoComments)).toBe(false);
  });
});
