import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

describe('Prontidão Escolar — Portais de Educação (Aluno, Família e Professor)', () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261221120000_education_pilot_readiness.sql'),
    'utf-8'
  );
  const studentsMgrSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/components/EducationStudentsManager.tsx'),
    'utf-8'
  );
  const guardianModalSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/components/GuardianActivationModal.tsx'),
    'utf-8'
  );
  const teacherDashboardSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/TeacherDashboard.tsx'),
    'utf-8'
  );
  const teacherStudentMgrSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/TeacherStudentManager.tsx'),
    'utf-8'
  );
  const proficiencyEntrySrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/components/TeacherProficiencyEntry.tsx'),
    'utf-8'
  );
  const interventionPlanSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/TeacherInterventionPlan.tsx'),
    'utf-8'
  );
  const publicPortalSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/PublicPortal.tsx'),
    'utf-8'
  );
  const studentPortalSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/StudentPortal.tsx'),
    'utf-8'
  );
  const studentStoreSrc = fs.readFileSync(
    path.join(ROOT, 'src/modules/Education/components/StudentStore.tsx'),
    'utf-8'
  );

  it('1. Migration de gamificação cria RPCs atômicas com SECURITY DEFINER, search_path e sem GRANT TO anon', () => {
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.purchase_student_store_item');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.equip_student_avatar');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.record_student_daily_activity');
    expect(migrationSql).toContain('SET search_path = public, extensions, pg_temp');
    expect(migrationSql).not.toMatch(/GRANT\s+EXECUTE[\s\S]*?TO\s+anon/i);
  });

  it('2. Secretaria pode emitir e imprimir códigos de ativação dos pais com QR Code', () => {
    expect(studentsMgrSrc).toContain('GuardianActivationModal');
    expect(studentsMgrSrc).toContain('syncEnrollmentsForStudents');
    expect(guardianModalSrc).toContain('generateGuardianActivationCode');
    expect(guardianModalSrc).toContain('generateQrDataUrl');
  });

  it('3. Portal do Professor integra Diário de Classe e Comunicados e remove mocks fictícios', () => {
    expect(teacherDashboardSrc).toContain('EducationClassDiaryManager');
    expect(teacherDashboardSrc).toContain('SchoolAnnouncementsManager');
    expect(teacherDashboardSrc).toContain('staffService.updateStaff');
    expect(teacherStudentMgrSrc).not.toContain('Mariana Santos');
    expect(teacherStudentMgrSrc).not.toContain('MOCK_STUDENTS');
    expect(proficiencyEntrySrc).not.toContain('Escola Municipal Monteiro Lobato');
    expect(interventionPlanSrc).not.toContain('Prof. Carlos Andrade');
  });

  it('4. PublicPortal restaura sessão no F5, remove botão demo docente e oferece reset de senha', () => {
    expect(publicPortalSrc).toContain('supabase.auth.getSession');
    expect(publicPortalSrc).toContain('resetPasswordForEmail');
    expect(publicPortalSrc).not.toContain('Professor Demonstrativo');
    expect(publicPortalSrc).not.toContain('cadastre-se na aba ao lado');
  });

  it('5. StudentPortal e StudentStore usam turma real do banco e RPCs atômicas da nuvem', () => {
    expect(studentPortalSrc).toContain('profileData?.className');
    expect(studentPortalSrc).toContain('recordStudentDailyActivity');
    expect(studentStoreSrc).toContain('purchaseStudentStoreItem');
    expect(studentStoreSrc).toContain('equipStudentAvatar');
  });

  it('6. Hierarquia multi-tenant Município -> Escola -> Turma isolada por institution_id e sem fallback fictício em getEnrollments', () => {
    const hierarchySql = fs.readFileSync(
      path.join(ROOT, 'supabase/migrations/20261221130000_education_schools_classes_hierarchy.sql'),
      'utf-8'
    );
    const educationApiSrc = fs.readFileSync(
      path.join(ROOT, 'src/lib/api/education.ts'),
      'utf-8'
    );
    const staffAdminSrc = fs.readFileSync(
      path.join(ROOT, 'src/modules/Education/components/EducationStaffAdmin.tsx'),
      'utf-8'
    );
    expect(hierarchySql).toContain('CREATE TABLE IF NOT EXISTS public.edu_classes');
    expect(hierarchySql).toContain('UNIQUE (institution_id, school_id, name, academic_year)');
    expect(hierarchySql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(educationApiSrc).not.toContain("school_name: 'Escola Municipal Monteiro Lobato'");
    expect(staffAdminSrc).toContain('schoolStructureService.listSchools');
    expect(staffAdminSrc).not.toContain('VotingService.getSchools');
  });

  it('7. RLS de menor privilégio para edu_staff isola docentes apenas nas tabelas de Educação sem GRANT TO anon', () => {
    const staffRlsSql = fs.readFileSync(
      path.join(ROOT, 'supabase/migrations/20261221170000_education_staff_rls_policies.sql'),
      'utf-8'
    );
    const provisionSrc = fs.readFileSync(
      path.join(ROOT, 'api/education/provision-staff-account.ts'),
      'utf-8'
    );
    expect(staffRlsSql).toContain('CREATE OR REPLACE FUNCTION public.get_education_staff_institution_id');
    expect(staffRlsSql).toContain('education_class_diary_staff_rw');
    expect(staffRlsSql).toContain('education_attendance_staff_rw');
    expect(staffRlsSql).toContain('education_proficiencies_staff_rw');
    expect(staffRlsSql).toContain('education_announcements_staff_rw');
    expect(staffRlsSql).toContain('edu_courses_staff_rw');
    expect(staffRlsSql).not.toMatch(/GRANT\s+EXECUTE[\s\S]*?TO\s+anon/i);
    expect(provisionSrc).toContain('edu_institution_id');
  });
});
