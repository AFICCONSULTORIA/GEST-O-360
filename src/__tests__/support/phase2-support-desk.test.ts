import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROOT } from '../helpers/sqlAudit';
import {
  SupportCaseWithAssignment,
  filterSupportQueue,
  isCaseSlaAtRisk
} from '../../lib/api/supportDesk';

const makeCase = (
  overrides: Partial<SupportCaseWithAssignment> = {}
): SupportCaseWithAssignment => ({
  id: 'case-1',
  protocol: 'SUP-2026-AAA111',
  institution_id: 'inst_1',
  institution_name: 'Prefeitura Teste',
  requester_user_id: 'user-1',
  requester_admin_id: null,
  requester_name: 'Servidor Teste',
  requester_email: 'servidor@pref.gov.br',
  subject: 'Erro no boletim',
  description: 'Detalhes',
  category: 'bug',
  priority: 'alta',
  status: 'aberto',
  module: 'education',
  route_url: '/educacao',
  app_version: '0.0.18.58',
  browser_info: 'Chrome',
  last_error: null,
  attachment_path: null,
  sla_first_response_due_at: new Date(Date.now() + 20 * 60_000).toISOString(),
  sla_resolution_due_at: new Date(Date.now() + 5 * 60 * 60_000).toISOString(),
  first_response_at: null,
  resolved_at: null,
  rating: null,
  rating_comment: null,
  assigned_agent_id: null,
  assigned_agent_name: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  ...overrides
});

describe('Fase 2 — Filtros da fila e alerta de SLA', () => {
  const now = new Date('2026-12-01T15:00:00.000Z');
  const list: SupportCaseWithAssignment[] = [
    makeCase({
      id: 'c-unassigned',
      protocol: 'SUP-2026-000001',
      assigned_agent_id: null,
      sla_first_response_due_at: new Date('2026-12-01T15:30:00.000Z').toISOString()
    }),
    makeCase({
      id: 'c-mine',
      protocol: 'SUP-2026-000002',
      assigned_agent_id: 'agent-1',
      assigned_agent_name: 'Ana N1',
      status: 'em_atendimento',
      sla_first_response_due_at: new Date('2026-12-01T20:00:00.000Z').toISOString()
    }),
    makeCase({
      id: 'c-waiting',
      protocol: 'SUP-2026-000003',
      assigned_agent_id: 'agent-2',
      status: 'aguardando_usuario',
      sla_first_response_due_at: new Date('2026-12-01T20:00:00.000Z').toISOString()
    })
  ];

  it('filtra corretamente por meus, sem_dono, aguardando_usuario e busca textual', () => {
    expect(filterSupportQueue(list, 'meus', 'agent-1', '').map((c) => c.id)).toEqual(['c-mine']);
    expect(filterSupportQueue(list, 'sem_dono', 'agent-1', '').map((c) => c.id)).toEqual([
      'c-unassigned'
    ]);
    expect(filterSupportQueue(list, 'aguardando_usuario', 'agent-1', '').map((c) => c.id)).toEqual([
      'c-waiting'
    ]);
    expect(filterSupportQueue(list, 'todos', 'agent-1', '000002').map((c) => c.id)).toEqual([
      'c-mine'
    ]);
  });

  it('identifica corretamente chamados com SLA em risco (<= 60 min)', () => {
    expect(isCaseSlaAtRisk(list[0], now)).toBe(true);
    expect(isCaseSlaAtRisk(list[1], now)).toBe(false);
    expect(isCaseSlaAtRisk(makeCase({ status: 'resolvido' }), now)).toBe(false);
  });
});

describe('Fase 2 — Migração SQL (support_agents e support_internal_notes)', () => {
  const migrationPath = path.join(
    ROOT,
    'supabase/migrations/20261201040000_phase2_support_desk_agents_and_notes.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  const sqlNoComments = sql.replace(/--.*$/gm, '');

  it('cria support_agents fora de admin_users com perfis n1/n2/supervisor', () => {
    expect(/CREATE TABLE IF NOT EXISTS public\.support_agents/i.test(sqlNoComments)).toBe(true);
    expect(/CHECK\s*\(\s*role\s+IN\s*\('n1',\s*'n2',\s*'supervisor'\)\s*\)/i.test(sqlNoComments)).toBe(
      true
    );
    expect(/ALTER TABLE public\.support_agents ENABLE ROW LEVEL SECURITY/i.test(sqlNoComments)).toBe(
      true
    );
  });

  it('isola support_internal_notes em tabela separada acessível apenas a agentes ativos e Super Admin', () => {
    expect(/CREATE TABLE IF NOT EXISTS public\.support_internal_notes/i.test(sqlNoComments)).toBe(
      true
    );
    expect(
      /ALTER TABLE public\.support_internal_notes ENABLE ROW LEVEL SECURITY/i.test(sqlNoComments)
    ).toBe(true);
    expect(
      /CREATE POLICY support_internal_notes_select[^;]*is_active_support_agent/i.test(
        sqlNoComments
      )
    ).toBe(true);
    expect(
      /CREATE POLICY support_internal_notes_select[^;]*requester_user_id/i.test(sqlNoComments)
    ).toBe(false);
  });
});
