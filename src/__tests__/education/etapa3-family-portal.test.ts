import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildRealReportCardFromPortalData,
  GuardianPortalResponse
} from '../../lib/api/familyPortal';

const ROOT = process.cwd();

describe('Etapa 3 — Portal dos Pais (Família & Escola)', () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261203060000_etapa3_family_portal_guardians.sql'),
    'utf-8'
  );
  const apiSrc = fs.readFileSync(
    path.join(ROOT, 'api/education/family-portal.ts'),
    'utf-8'
  );
  const educationSrc = fs.readFileSync(
    path.join(ROOT, 'src/lib/api/education.ts'),
    'utf-8'
  );
  const publicFamilySrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/PublicFamilyPortal.tsx'),
    'utf-8'
  );

  it('1. Migração cria tabelas de responsáveis, vínculo N:N, códigos de ativação e sessões revogáveis com RLS', () => {
    for (const table of [
      'education_guardians',
      'education_guardian_students',
      'education_guardian_activation_codes',
      'education_guardian_sessions'
    ]) {
      expect(migrationSql).toContain(`CREATE TABLE IF NOT EXISTS public.${table}`);
      expect(migrationSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
    }
  });

  it('2. RPCs do Portal dos Pais validam sessão + vínculo e não concedem GRANT EXECUTE TO anon', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.get_guardian_student_portal');
    expect(migrationSql).toContain('Sessão expirada ou inválida');
    expect(migrationSql).toContain('Acesso negado: aluno não vinculado a este responsável');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.acknowledge_guardian_announcement');
    expect(migrationSql).not.toMatch(/GRANT\s+EXECUTE[\s\S]*?TO\s+anon/i);
  });

  it('3. Endpoint api/education/family-portal.ts aplica rate limit, exige sessão e não vaza error.message', () => {
    expect(apiSrc).toContain('check_public_rpc_rate_limit');
    expect(apiSrc).toContain("rpc('get_guardian_student_portal'");
    expect(apiSrc).toContain("rpc('acknowledge_guardian_announcement'");
    expect(apiSrc).toContain("rpc('revoke_guardian_session'");
    expect(apiSrc).not.toContain('error.message');
  });

  it('4. Boletim sem lançamentos não inventa notas, conceitos, pareceres ou professores', () => {
    const emptyPortal: GuardianPortalResponse = {
      student: {
        id: 'st-1',
        institution_id: 'inst_1',
        name: 'Maria Clara',
        class_name: '3º Ano A',
        school_name: 'E.M. Centro',
        shift: 'Matutino'
      },
      enrollment: null,
      proficiencies: [],
      grades: [],
      attendance: [],
      announcements: [],
      acknowledgements: []
    };

    const report = buildRealReportCardFromPortalData(emptyPortal);
    expect(report.subjects).toHaveLength(0);
    expect(report.opinions).toHaveLength(0);
    expect(report.overallAverage).toBe(0);
    expect(report.totalAbsences).toBe(0);
    expect(report.finalStatus).toBe('Ainda não há lançamentos');
    expect(report.overallProficiency).toBeUndefined();
  });

  it('5. education.ts removeu fallbacks fictícios de boletim e comunicados', () => {
    expect(educationSrc).not.toContain('defaultQualitativeProgression');
    expect(educationSrc).not.toContain('defaultDescriptiveBySubject');
    expect(educationSrc).not.toContain('fallbackAnnouncements');
  });

  it('6. PublicFamilyPortal usa GuardianAuthCard, controla expiração de sessão e oferece Sair deste aparelho', () => {
    expect(publicFamilySrc).toContain('GuardianAuthCard');
    expect(publicFamilySrc).toContain('logoutGuardianSession');
    expect(publicFamilySrc).toContain('Sair deste aparelho');
    expect(publicFamilySrc).toContain('guardianSessionToken={session.sessionToken}');
  });
});
