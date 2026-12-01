import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROOT } from '../helpers/sqlAudit';
import specialActionHandler from '../../../api/support/special-action';

function makeMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    statusCode: 200,
    setHeader: () => undefined,
    end: (raw: string) => {
      body = raw ? JSON.parse(raw) : null;
    },
    status(code: number) {
      statusCode = code;
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
    }
  };
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>
  };
}

describe('Fase 4 — Endpoint api/support/special-action.ts', () => {
  it('rejeita requisições sem token Bearer com 401', async () => {
    const prevUrl = process.env.SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy-key';

    const mock = makeMockRes();
    await specialActionHandler(
      {
        method: 'POST',
        headers: {},
        body: { sessionId: 's1', institutionId: 'inst_1', action: 'unlock_user' }
      } as never,
      mock.res as never
    );

    process.env.SUPABASE_URL = prevUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;

    expect(mock.getStatus()).toBe(401);
  });

  it('rejeita métodos diferentes de POST com 405', async () => {
    const mock = makeMockRes();
    await specialActionHandler({ method: 'GET', headers: {} } as never, mock.res as never);
    expect(mock.getStatus()).toBe(405);
  });
});

describe('Fase 4 — Migração SQL (Níveis 3/4, mascaramento e resolution_summary)', () => {
  const migrationPath = path.join(
    ROOT,
    'supabase/migrations/20261201060000_phase4_audited_actions_and_resolution_summary.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  const sqlNoComments = sql.replace(/--.*$/gm, '');

  it('adiciona resolution_summary e exige is_tenant_admin() para autorizar Nível 4', () => {
    expect(/ADD COLUMN IF NOT EXISTS resolution_summary TEXT/i.test(sqlNoComments)).toBe(true);
    expect(/OLD\.level = 4 AND NOT public\.is_tenant_admin\(\)/i.test(sqlNoComments)).toBe(true);
    expect(/NEW\.level = 3 AND COALESCE\(v_agent_role, ''\) NOT IN \('n2', 'supervisor'\)/i.test(sqlNoComments)).toBe(true);
  });

  it('mascara chaves sensíveis na RPC log_support_audited_action()', () => {
    expect(/CREATE OR REPLACE FUNCTION public\.log_support_audited_action\(/i.test(sqlNoComments)).toBe(true);
    expect(/- 'password'[\s\S]*- 'senha'[\s\S]*- 'token'/i.test(sqlNoComments)).toBe(true);
    expect(/REVOKE ALL ON FUNCTION public\.log_support_audited_action/i.test(sqlNoComments)).toBe(true);
  });
});
