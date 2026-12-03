import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

describe('Etapa 2 — Base de dados da Educação', () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261203050000_etapa2_education_foundation.sql'),
    'utf-8'
  );
  const staffServiceSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/services/staffService.ts'),
    'utf-8'
  );
  const educationApiSrc = fs.readFileSync(
    path.join(ROOT, 'src/lib/api/education.ts'),
    'utf-8'
  );

  it('1. Migração cria RPC revisável sync_education_enrollments_for_year com arquivamento seguro de órfãs', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.sync_education_enrollments_for_year');
    expect(migrationSql).toContain('education_enrollments_orphans_archive');
    expect(migrationSql).toContain('REVOKE ALL ON FUNCTION public.sync_education_enrollments_for_year');
    expect(migrationSql).toContain('FROM PUBLIC, anon');
  });

  it('2. Cadastro do aluno unificado em education_students e sem consultas a edu_students em education.ts', () => {
    expect(migrationSql).toContain('ALTER TABLE public.education_students');
    expect(migrationSql).toContain('DEPRECATED (Etapa 2)');
    expect(educationApiSrc).not.toContain(".from('edu_students')");
    expect(educationApiSrc).toContain(".from('education_students')");
  });

  it('3. Conteúdo pedagógico garante institution_id NOT NULL em cursos, módulos, aulas e questões', () => {
    for (const table of ['edu_courses', 'edu_modules', 'edu_lessons', 'edu_quiz_questions']) {
      expect(migrationSql).toContain(`ALTER TABLE public.${table}`);
      expect(migrationSql).toContain('ALTER COLUMN institution_id SET NOT NULL');
    }
  });

  it('4. Login do professor usa Supabase Auth sem senha padrão 123 nem cache de staff em localStorage', () => {
    expect(staffServiceSrc).toContain('supabase.auth.signInWithPassword');
    expect(staffServiceSrc).not.toContain("'123'");
    expect(staffServiceSrc).not.toContain('gestao360_staff');
    expect(staffServiceSrc).toContain('/api/education/provision-staff-account');

    const provisionApiSrc = fs.readFileSync(
      path.join(ROOT, 'api/education/provision-staff-account.ts'),
      'utf-8'
    );
    expect(provisionApiSrc).toContain('auth.admin.createUser');
    expect(provisionApiSrc).toContain('user_id: authUserId');
  });

  it('5. Dados de demonstração removidos do caminho de produção dos portais', () => {
    expect(educationApiSrc).toContain('export const DEFAULT_DEMO_STUDENTS: StudentData[] = [];');

    const studentPortalSrc = fs.readFileSync(
      path.join(ROOT, 'src/modules/Education/StudentPortal.tsx'),
      'utf-8'
    );
    expect(studentPortalSrc).not.toContain('mockTeachers');
    expect(studentPortalSrc).not.toContain('DEFAULT_DEMO_STUDENTS');
    expect(studentPortalSrc).not.toContain("localStorage.getItem('edu_student_id') || '2'");

    const publicPortalSrc = fs.readFileSync(
      path.join(ROOT, 'src/modules/Education/PublicPortal.tsx'),
      'utf-8'
    );
    expect(publicPortalSrc).not.toContain('MOCK_COURSES');
    expect(publicPortalSrc).not.toContain('MOCK_QUESTIONS');

    for (const rel of [
      'src/modules/Education/components/StudentDashboard.tsx',
      'src/modules/Education/components/StudentLessonPlayer.tsx',
      'src/modules/Education/components/StudentQuizPlayer.tsx',
      'src/modules/Education/components/StudentAssessments.tsx'
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      expect(src, `${rel} não deve usar ID padrão '2'`).not.toContain("|| '2'");
    }
  });
});
