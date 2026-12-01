import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROOT } from '../helpers/sqlAudit';
import {
  ALWAYS_BLOCKED_SUPPORT_MODULES,
  isModuleBlockedForSupport,
  sanitizeRequestedSupportModules
} from '../../lib/api/supportModuleMap';
import {
  SupportSession,
  getSessionRemainingSeconds,
  isSupportSessionCurrentlyActive
} from '../../lib/api/supportSessions';

const makeSession = (overrides: Partial<SupportSession> = {}): SupportSession => ({
  id: 'sess-1',
  case_id: 'case-1',
  institution_id: 'inst_1',
  agent_id: 'agent-1',
  agent_user_id: 'uid-agent',
  agent_name: 'Ana N1',
  requested_for_user_id: 'uid-user',
  level: 2,
  allowed_modules: ['fleet_fuel', 'education'],
  reason: 'Conferir erro de relatório',
  duration_minutes: 30,
  status: 'active',
  authorized_by_user_id: 'uid-user',
  authorized_at: '2026-12-01T15:00:00.000Z',
  expires_at: '2026-12-01T15:30:00.000Z',
  ended_at: null,
  ended_by_user_id: null,
  end_reason: null,
  created_at: '2026-12-01T14:59:00.000Z',
  updated_at: '2026-12-01T15:00:00.000Z',
  ...overrides
});

describe('Fase 3 — Bloqueio de módulos sensíveis e validade de sessão', () => {
  it('bloqueia permanentemente saúde, assistência social, votação, e-mails e Diário Oficial', () => {
    for (const blocked of ALWAYS_BLOCKED_SUPPORT_MODULES) {
      expect(isModuleBlockedForSupport(blocked)).toBe(true);
    }
    const sanitized = sanitizeRequestedSupportModules([
      'saude',
      'assistencia_social',
      'voting',
      'institutional_email',
      'diario_oficial',
      'fleet_fuel',
      'education'
    ]);
    expect(sanitized).toEqual(['fleet_fuel', 'education']);
  });

  it('encerra validade imediatamente após expirar ou quando status deixa de ser active', () => {
    const sess = makeSession();
    const beforeExpiry = new Date('2026-12-01T15:20:00.000Z');
    const afterExpiry = new Date('2026-12-01T15:30:01.000Z');

    expect(isSupportSessionCurrentlyActive(sess, beforeExpiry)).toBe(true);
    expect(getSessionRemainingSeconds(sess, beforeExpiry)).toBe(600);

    expect(isSupportSessionCurrentlyActive(sess, afterExpiry)).toBe(false);
    expect(getSessionRemainingSeconds(sess, afterExpiry)).toBe(0);

    expect(isSupportSessionCurrentlyActive(makeSession({ status: 'ended' }), beforeExpiry)).toBe(
      false
    );
  });
});

describe('Fase 3 — Migração SQL (support_can, support_sessions, support_audit)', () => {
  const migrationPath = path.join(
    ROOT,
    'supabase/migrations/20261201050000_phase3_assisted_sessions_and_support_can.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  const sqlNoComments = sql.replace(/--.*$/gm, '');

  it('define support_can() verificando agente ativo, instituição, módulo, nível e validade', () => {
    expect(/CREATE OR REPLACE FUNCTION public\.support_can\(/i.test(sqlNoComments)).toBe(true);
    expect(/s\.expires_at > timezone\('utc'::text, now\(\)\)/i.test(sqlNoComments)).toBe(true);
    expect(/v_mod = ANY\(s\.allowed_modules\)/i.test(sqlNoComments)).toBe(true);
    expect(/s\.institution_id = p_institution_id/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE OR REPLACE FUNCTION public\.support_can_table\(/i.test(sqlNoComments)).toBe(true);
  });

  it('impede auto-autorização pelo atendente e mantém support_audit append-only', () => {
    expect(/v_uid = OLD\.agent_user_id/i.test(sqlNoComments)).toBe(true);
    expect(/REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public\.support_audit/i.test(sqlNoComments)).toBe(
      true
    );
    expect(/CREATE TRIGGER prevent_support_audit_mutation/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE TRIGGER support_sessions_audit/i.test(sqlNoComments)).toBe(true);
  });
});
