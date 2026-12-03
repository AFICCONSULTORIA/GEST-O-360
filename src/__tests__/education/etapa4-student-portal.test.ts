import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

describe('Etapa 4 — Portal do Aluno', () => {
  const migrationSql = fs.readFileSync(
    path.join(ROOT, 'supabase/migrations/20261203070000_etapa4_student_portal_auth_and_rpcs.sql'),
    'utf-8'
  );
  const apiSrc = fs.readFileSync(
    path.join(ROOT, 'api/education/student-auth.ts'),
    'utf-8'
  );
  const educationSrc = fs.readFileSync(
    path.join(ROOT, 'src/lib/api/education.ts'),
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

  it('1. Migração cria pin_hash (bcrypt), must_change_pin, spend_student_coins atômica e filtro de trilhas no servidor sem GRANT TO anon', () => {
    expect(migrationSql).toContain('ADD COLUMN IF NOT EXISTS pin_hash TEXT');
    expect(migrationSql).toContain('ADD COLUMN IF NOT EXISTS must_change_pin BOOLEAN');
    expect(migrationSql).toContain("crypt(v_clean_pin, gen_salt('bf'))");
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.spend_student_coins');
    expect(migrationSql).toContain('WHERE user_id = v_uid');
    expect(migrationSql).toContain('AND coins >= p_cost');
    expect(migrationSql).toContain('CREATE OR REPLACE FUNCTION public.get_student_courses_for_class');
    expect(migrationSql).not.toMatch(/GRANT\s+EXECUTE[\s\S]*?TO\s+anon/i);
  });

  it('2. Endpoint api/education/student-auth.ts aplica rate limit, e-mail sintético @alunos.<inst>.local e não vaza error.message', () => {
    expect(apiSrc).toContain('check_public_rpc_rate_limit');
    expect(apiSrc).toContain('@alunos.');
    expect(apiSrc).toContain('verify_student_pin_login');
    expect(apiSrc).toContain('set_student_pin_hash');
    expect(apiSrc).toContain('signInWithPassword');
    expect(apiSrc).not.toContain('error.message');
  });

  it('3. Progresso e pontuação só por RPC: completeLesson e submitQuizAttempt não mentem sucesso quando RPC falha', () => {
    expect(educationSrc).not.toContain('Progresso salvo localmente com sucesso');
    expect(educationSrc).not.toContain('RPC submit_education_quiz falhou, tentando fallback direto');
    expect(educationSrc).toContain("supabase.rpc('spend_student_coins'");
  });

  it('4. PublicPortal usa loginStudentViaServer com PIN obrigatório e troca no primeiro acesso', () => {
    expect(publicPortalSrc).toContain('loginStudentViaServer');
    expect(publicPortalSrc).toContain('StudentFirstAccessPinModal');
    expect(publicPortalSrc).toContain('result.mustChangePin');
  });

  it('5. StudentPortal não chama awardStudent direto no navegador e mantém chat local desligado', () => {
    expect(studentPortalSrc).not.toContain('await awardStudent(');
    expect(studentPortalSrc).toContain('Chat direto com menor de idade desligado');
  });
});
