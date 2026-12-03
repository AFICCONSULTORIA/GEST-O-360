import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

describe('Etapa 1 — Hardening do Suporte (S1 a S10)', () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261203040000_etapa1_support_hardening_s1_s6.sql'),
    'utf-8'
  );
  const specialActionSrc = fs.readFileSync(
    path.join(ROOT, 'api/support/special-action.ts'),
    'utf-8'
  );

  it('S1: trg_support_sessions_guard impõe máquina de estados fechada e bloqueia alteração de colunas estruturais', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.trg_support_sessions_guard()');
    expect(migrationSql).toContain('Transição de status inválida');
    expect(migrationSql).toContain('NEW.case_id IS DISTINCT FROM OLD.case_id');
    expect(migrationSql).toContain('NEW.level IS DISTINCT FROM OLD.level');
    expect(migrationSql).toContain('NEW.allowed_modules IS DISTINCT FROM OLD.allowed_modules');
    expect(migrationSql).toContain('NEW.expires_at := OLD.expires_at');
  });

  it('S2 & S8: api/support/special-action.ts exige caseId, rate limit, supervisor ativo, aprovação distinta, paginação e verificação de auditoria', () => {
    expect(specialActionSrc).toContain('check_public_rpc_rate_limit');
    expect(specialActionSrc).toContain('!caseId');
    expect(specialActionSrc).toContain(".from('support_agents')");
    expect(specialActionSrc).toContain(".eq('role', 'supervisor')");
    expect(specialActionSrc).toContain(".eq('case_id', caseId)");
    expect(specialActionSrc).toContain('sessionRow.authorized_by_user_id === actor.id');
    expect(specialActionSrc).toContain('listUsers({');
    expect(specialActionSrc).toContain('perPage: 200');
    expect(specialActionSrc).toContain('if (auditErr)');
  });

  it('S3: bucket support_attachments restringe SELECT e INSERT por institution_id no prefixo do caminho', () => {
    expect(migrationSql).toContain('CREATE POLICY support_attachments_scoped_select ON storage.objects');
    expect(migrationSql).toContain('CREATE POLICY support_attachments_scoped_insert ON storage.objects');
    expect(migrationSql).toContain("(storage.foldername(name))[1] = (SELECT public.get_current_user_institution_id())");
    expect(migrationSql).toContain("public.support_agent_can_access_institution((storage.foldername(name))[1])");
  });

  it('S4: copy de sessão assistida reflete escopo real (Orientação + Ações Especiais Auditadas)', () => {
    const modalSrc = fs.readFileSync(
      path.join(ROOT, 'src/modules/SupportDesk/components/RequestAssistedSessionModal.tsx'),
      'utf-8'
    );
    const bannerSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/support/AssistedSessionBanner.tsx'),
      'utf-8'
    );
    expect(modalSrc).toContain('Orientação + Ações Especiais Auditadas');
    expect(bannerSrc).toContain('Orientação + Ações Especiais Auditadas');
  });

  it('S5: funções SQL exigem AAL2 quando require_mfa = true e SupportDesk inclui SupportMfaGate', () => {
    expect(migrationSql).toContain("COALESCE(a.require_mfa, true) = false OR v_aal = 'aal2'");
    const deskSrc = fs.readFileSync(path.join(ROOT, 'src/modules/SupportDesk/index.tsx'), 'utf-8');
    expect(deskSrc).toContain('SupportMfaGate');
    expect(deskSrc).toContain('getAuthenticatorAssuranceLevel');
  });

  it('S6: support_cases calcula SLA no banco e bloqueia edição indevida pelo solicitante', () => {
    expect(migrationSql).toContain("WHEN 'critica' THEN v_first_resp_min := 15; v_resolution_min := 240;");
    expect(migrationSql).toContain('NEW.priority IS DISTINCT FROM OLD.priority');
    expect(migrationSql).toContain('NEW.sla_first_response_due_at IS DISTINCT FROM OLD.sla_first_response_due_at');
    expect(migrationSql).toContain("NOT (OLD.status = 'resolvido' AND NEW.status = 'fechado')");
  });

  it('S7: SupportDesk assina Realtime na fila de support_cases', () => {
    const deskSrc = fs.readFileSync(path.join(ROOT, 'src/modules/SupportDesk/index.tsx'), 'utf-8');
    expect(deskSrc).toContain('subscribeToSupportDeskQueue');
  });

  it('S9: clientes de API do suporte não expõem error.message cru ao usuário', () => {
    const files = [
      'src/lib/api/supportCases.ts',
      'src/lib/api/supportDesk.ts',
      'src/lib/api/supportSessions.ts',
      'src/lib/api/supportAudit.ts'
    ];
    for (const rel of files) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      expect(src, `${rel} não deve interpolar error.message`).not.toMatch(/\$\{error\??\.message/);
      expect(src, `${rel} não deve retornar error.message direto`).not.toMatch(/error:\s*error\.message/);
    }
  });

  it('S10: TeacherDashboard usa TeacherSupportPanel real em vez de managers mockados', () => {
    const teacherSrc = fs.readFileSync(
      path.join(ROOT, 'src/modules/Education/TeacherDashboard.tsx'),
      'utf-8'
    );
    expect(teacherSrc).toContain('TeacherSupportPanel');
    expect(teacherSrc).not.toContain('SupportTicketsManager');
    expect(teacherSrc).not.toContain('SupportArticlesManager');
    expect(teacherSrc).not.toContain('SupportCommunityManager');
    expect(teacherSrc).not.toContain('SupportTutorialsManager');
  });
});
