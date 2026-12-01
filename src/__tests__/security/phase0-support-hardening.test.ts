/**
 * Testes de regressão de segurança — Fase 0 (Ambiente de Suporte Gestão 360).
 *
 * Garante que:
 * 1. Nenhuma senha fixa (ex.: gestao123@) ou bypass de login hardcoded volte ao frontend.
 * 2. Anexos de suporte não usem URL pública sem autenticação.
 * 3. A migração SQL da Fase 0 mantenha as travas críticas de banco:
 *    - proteção contra escalonamento a Super Admin em admin_users;
 *    - is_super_admin() respeitando status bloqueado/inativo;
 *    - platform_audit_logs imutável (append-only) com autor via auth.uid();
 *    - bucket support_attachments privado;
 *    - isolamento de chamados de suporte por usuário/prefeitura.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROOT } from '../helpers/sqlAudit';

const walkSourceFiles = (dir: string, acc: string[] = []): string[] => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      walkSourceFiles(full, acc);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
};

const relPath = (filePath: string) => path.relative(ROOT, filePath).replace(/\\/g, '/');

describe('Fase 0 — Credenciais hardcoded e bypass de autenticação', () => {
  it('nenhum arquivo de produção em src/ contém a senha literal gestao123@', () => {
    const files = walkSourceFiles(path.join(ROOT, 'src'));
    const offenders = files
      .filter(f => fs.readFileSync(f, 'utf8').includes('gestao123@'))
      .map(relPath);
    expect(offenders).toEqual([]);
  });

  it('Login.tsx, PublicPortal.tsx, staffService.ts e education.ts não têm bypass hardcoded da conta AFIC', () => {
    const targets = [
      'src/components/Login.tsx',
      'src/modules/Education/PublicPortal.tsx',
      'src/modules/Education/services/staffService.ts',
      'src/lib/api/education.ts'
    ];
    for (const rel of targets) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(content.includes('aficconsultoria@gmail.com'), `${rel} ainda referencia aficconsultoria@gmail.com`).toBe(false);
    }
  });
});

describe('Fase 0 — Bucket privado support_attachments no frontend', () => {
  it('módulos de suporte não expõem anexos via getPublicUrl', () => {
    const targets = [
      'src/modules/Support/index.tsx',
      'src/modules/SaaSControlCenter/SaaSControlCenterSupport.tsx'
    ];
    for (const rel of targets) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(/support_attachments['"]\)\.getPublicUrl/.test(content), `${rel} usa getPublicUrl em support_attachments`).toBe(false);
      expect(/support_attachments['"]\)[\s\S]*?createSignedUrl/.test(content), `${rel} deve usar createSignedUrl`).toBe(true);
    }
  });
});

describe('Fase 0 — Migração SQL de hardening de segurança', () => {
  const migrationPath = path.join(
    ROOT,
    'supabase/migrations/20261201020000_phase0_support_security_hardening.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  it('is_super_admin() bloqueia usuários com status bloqueado/inativo/suspenso', () => {
    expect(/CREATE OR REPLACE FUNCTION public\.is_super_admin\(\)/i.test(sql)).toBe(true);
    expect(/bloqueado[\s\S]*blocked[\s\S]*inativo[\s\S]*inactive/i.test(sql)).toBe(true);
  });

  it('admin_users possui RLS restrito + trigger bloqueando escalonamento para super_admin', () => {
    expect(/CREATE TRIGGER protect_admin_users_escalation/i.test(sql)).toBe(true);
    expect(/CREATE POLICY admin_users_tenant_insert/i.test(sql)).toBe(true);
    expect(/CREATE POLICY admin_users_tenant_update/i.test(sql)).toBe(true);
    expect(/NOT IN \('super_admin', 'super admin', 'superadmin'\)/i.test(sql)).toBe(true);
  });

  it('platform_audit_logs é imutável (append-only) e força autor via auth.uid()', () => {
    expect(/REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public\.platform_audit_logs/i.test(sql)).toBe(true);
    expect(/CREATE TRIGGER enforce_platform_audit_actor/i.test(sql)).toBe(true);
    expect(/CREATE TRIGGER prevent_platform_audit_mutation/i.test(sql)).toBe(true);
    expect(/NEW\.actor_id\s*:=\s*v_uid::text/i.test(sql)).toBe(true);
  });

  it('bucket support_attachments é marcado como privado e restrito a authenticated', () => {
    expect(/UPDATE storage\.buckets[\s\S]*SET public = false[\s\S]*WHERE id = 'support_attachments'/i.test(sql)).toBe(true);
    expect(/CREATE POLICY support_attachments_authenticated_select ON storage\.objects[\s\S]*TO authenticated/i.test(sql)).toBe(true);
    expect(/CREATE POLICY support_attachments_authenticated_insert ON storage\.objects[\s\S]*TO authenticated/i.test(sql)).toBe(true);
  });

  it('tabelas de chamados isolam acesso por dono/admin e não usam backdoor LIKE %afic%', () => {
    const sqlNoComments = sql.replace(/--.*$/gm, '');
    expect(/CREATE POLICY support_tickets_scoped_select/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE POLICY support_ticket_messages_scoped_select/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE POLICY saas_support_tickets_scoped_all/i.test(sqlNoComments)).toBe(true);
    expect(/CREATE POLICY saas_live_messages_scoped_all/i.test(sqlNoComments)).toBe(true);
    expect(/LIKE\s+'%afic%'/i.test(sqlNoComments)).toBe(false);
  });
});
