/**
 * Testes de segurança — Etapa 0 (Produção: Votação, Storage e Certificados).
 *
 * Garante que:
 * 1. Nenhuma política efetiva em `edu_voting_*` tenha `USING (true)` ou `WITH CHECK (true)`
 *    em `ALL`, `INSERT`, `UPDATE` ou `DELETE`.
 * 2. `edu_voting_votes_eligible_ballot_insert` exija eleição e escola estritamente `open`.
 * 3. `creche_documents` seja privado e servido via `createSignedUrl` no frontend.
 * 4. `education_issued_certificates` não tenha leitura anônima direta e use a RPC
 *    `verify_issued_certificate` (com documento mascarado e sem `recipient_email`).
 * 5. `/api/verify-certificate` rejeite métodos != GET e códigos inválidos sem vazar erros.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROOT, buildSqlState, listSqlFiles } from '../helpers/sqlAudit';
import verifyCertificateHandler from '../../../api/verify-certificate';

const migrationFiles = listSqlFiles('supabase/migrations');
const effectiveState = buildSqlState(migrationFiles);

describe('Etapa 0.1 — Votação escolar (edu_voting_*) sem políticas permissivas', () => {
  it('nenhuma política efetiva em edu_voting_* tem USING (true) ou WITH CHECK (true) em escrita', () => {
    const offenders = [...effectiveState.policies.values()]
      .filter(
        (p) =>
          p.table.startsWith('edu_voting_') &&
          ['ALL', 'INSERT', 'UPDATE', 'DELETE'].includes(p.command) &&
          (p.usingTrue || p.checkTrue)
      )
      .map((p) => `${p.table}::${p.name} (${p.command})`);

    expect(offenders).toEqual([]);
  });

  it('nenhuma política efetiva em edu_voting_votes permite SELECT irrestrito com USING (true)', () => {
    const offenders = [...effectiveState.policies.values()]
      .filter((p) => p.table === 'edu_voting_votes' && p.usingTrue)
      .map((p) => `${p.table}::${p.name}`);

    expect(offenders).toEqual([]);
  });

  it('edu_voting_votes_eligible_ballot_insert exige eleição e escola estritamente open', () => {
    const sql = fs
      .readFileSync(
        path.join(ROOT, 'supabase/migrations/20261203010000_etapa0_voting_rls_hardening.sql'),
        'utf8'
      )
      .replace(/--.*$/gm, '');
    expect(/e\.status\s*=\s*'open'/i.test(sql)).toBe(true);
    expect(/s\.voting_status\s*=\s*'open'/i.test(sql)).toBe(true);
  });
});

describe('Etapa 0.2 — Storage (creche_documents privado e escrita por instituição)', () => {
  it('migração fecha creche_documents como privado e exige foldername por instituição', () => {
    const sql = fs
      .readFileSync(
        path.join(ROOT, 'supabase/migrations/20261203020000_etapa0_storage_rls_hardening.sql'),
        'utf8'
      )
      .replace(/--.*$/gm, '');
    expect(/UPDATE storage\.buckets[\s\S]*SET public = false[\s\S]*WHERE id = 'creche_documents'/i.test(sql)).toBe(true);
    expect(/storage\.foldername\(name\)\)\[1\]\s*=\s*\(SELECT public\.get_current_user_institution_id\(\)\)/i.test(sql)).toBe(true);
  });

  it('EducationCrecheAdmin não usa getPublicUrl em creche_documents', () => {
    const content = fs.readFileSync(
      path.join(ROOT, 'src/modules/Education/components/EducationCrecheAdmin.tsx'),
      'utf8'
    );
    expect(/creche_documents['"]\)[\s\S]*?getPublicUrl/.test(content)).toBe(false);
    expect(/creche_documents['"]\)[\s\S]*?createSignedUrl/.test(content)).toBe(true);
  });
});

describe('Etapa 0.3 — Certificados emitidos (RPC verify_issued_certificate e endpoint)', () => {
  it('remove leitura anônima direta e cria RPC verify_issued_certificate com rate limit e CPF mascarado', () => {
    const sql = fs
      .readFileSync(
        path.join(ROOT, 'supabase/migrations/20261203030000_etapa0_certificates_rpc_hardening.sql'),
        'utf8'
      )
      .replace(/--.*$/gm, '');
    expect(/DROP POLICY IF EXISTS "education_issued_certificates_anon_valid_select"/i.test(sql)).toBe(true);
    expect(/CREATE OR REPLACE FUNCTION public\.verify_issued_certificate/i.test(sql)).toBe(true);
    expect(/check_public_rpc_rate_limit/i.test(sql)).toBe(true);
    expect(/recipient_document_masked/i.test(sql)).toBe(true);
    expect(/recipient_email/i.test(sql)).toBe(false);
  });

  it('endpoint /api/verify-certificate rejeita método POST (405) e código curto (400)', async () => {
    const makeRes = () => {
      let status = 200;
      const res = {
        statusCode: 200,
        setHeader: () => undefined,
        end: () => undefined,
        status(code: number) {
          status = code;
          this.statusCode = code;
          return this;
        },
        json: () => undefined
      };
      return { res, getStatus: () => status };
    };

    const r1 = makeRes();
    await verifyCertificateHandler({ method: 'POST', url: '/api/verify-certificate?codigo=CERT-1' } as never, r1.res as never);
    expect(r1.getStatus()).toBe(405);

    const r2 = makeRes();
    await verifyCertificateHandler({ method: 'GET', url: '/api/verify-certificate?codigo=AB' } as never, r2.res as never);
    expect(r2.getStatus()).toBe(400);
  });
});
