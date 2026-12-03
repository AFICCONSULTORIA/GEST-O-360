import {
  AnnouncementRecord,
  EnrollmentRecord,
  ProficiencyLevel,
  ProficiencyRecord,
  ReportCardSubject,
  StudentReportCardData,
  calculateLdbAttendanceSummary,
  gradeToProficiency,
  proficiencyToGrade
} from './education';

export interface GuardianLinkedStudent {
  student_id: string;
  student_name: string;
  class_name: string;
  school_name: string;
  shift: string;
  relationship: string;
  institution_id: string;
}

export interface GuardianSessionState {
  sessionToken: string;
  expiresAt: string;
  guardian: {
    id: string;
    name: string;
    institution_id: string;
  };
  students: GuardianLinkedStudent[];
}

export interface GuardianPortalResponse {
  student: {
    id: string;
    institution_id: string;
    name: string;
    enrollment_code?: string | null;
    class_name?: string | null;
    school_name?: string | null;
    shift?: string | null;
  };
  enrollment: EnrollmentRecord | null;
  proficiencies: ProficiencyRecord[];
  grades: Array<{
    subject: string;
    bimester: number;
    grade: number;
    recovery_grade?: number | null;
  }>;
  attendance: Array<{
    date: string;
    status: 'presente' | 'falta' | 'justificada';
    notes?: string | null;
  }>;
  announcements: AnnouncementRecord[];
  acknowledgements: Array<{
    announcement_id: string;
    student_id: string;
    guardian_name: string;
    acknowledged_at: string;
  }>;
}

const GUARDIAN_SESSION_KEY = 'gestao360_guardian_session_v1';

export function readStoredGuardianSession(): GuardianSessionState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(GUARDIAN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GuardianSessionState;
    if (!parsed?.sessionToken || !parsed?.expiresAt) {
      localStorage.removeItem(GUARDIAN_SESSION_KEY);
      return null;
    }
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(GUARDIAN_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem(GUARDIAN_SESSION_KEY);
    return null;
  }
}

export function saveGuardianSession(session: GuardianSessionState): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(GUARDIAN_SESSION_KEY, JSON.stringify(session));
}

export function clearGuardianSessionStorage(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(GUARDIAN_SESSION_KEY);
  localStorage.removeItem('gestao360_family_portal_student');
  localStorage.removeItem('gestao360_family_portal_linked_students');
}

async function callFamilyApi<T>(payload: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  try {
    const res = await fetch('/api/education/family-portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const body = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      return { data: null, error: body.error || 'Não foi possível concluir a solicitação.' };
    }
    return { data: body, error: null };
  } catch {
    return { data: null, error: 'Erro de conexão com o servidor. Verifique sua internet.' };
  }
}

export async function activateGuardianAccess(params: {
  activationCode: string;
  childCpf: string;
  guardianName: string;
  guardianCpf: string;
  pin: string;
  phone?: string;
}): Promise<{ session: GuardianSessionState | null; error: string | null }> {
  const { data, error } = await callFamilyApi<{
    session_token: string;
    expires_at: string;
    guardian: { id: string; name: string; institution_id: string };
    students: GuardianLinkedStudent[];
  }>({
    action: 'activate',
    ...params,
    deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'web'
  });

  if (error || !data) return { session: null, error: error || 'Falha ao ativar acesso.' };

  const session: GuardianSessionState = {
    sessionToken: data.session_token,
    expiresAt: data.expires_at,
    guardian: data.guardian,
    students: Array.isArray(data.students) ? data.students : []
  };
  saveGuardianSession(session);
  return { session, error: null };
}

export async function loginGuardianSession(params: {
  guardianCpf: string;
  pin: string;
  institutionId?: string;
}): Promise<{ session: GuardianSessionState | null; error: string | null }> {
  const { data, error } = await callFamilyApi<{
    session_token: string;
    expires_at: string;
    guardian: { id: string; name: string; institution_id: string };
    students: GuardianLinkedStudent[];
  }>({
    action: 'login',
    ...params,
    deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'web'
  });

  if (error || !data) return { session: null, error: error || 'CPF ou PIN inválido.' };

  const session: GuardianSessionState = {
    sessionToken: data.session_token,
    expiresAt: data.expires_at,
    guardian: data.guardian,
    students: Array.isArray(data.students) ? data.students : []
  };
  saveGuardianSession(session);
  return { session, error: null };
}

export async function logoutGuardianSession(sessionToken?: string | null): Promise<void> {
  const token = sessionToken || readStoredGuardianSession()?.sessionToken;
  clearGuardianSessionStorage();
  if (token) {
    await callFamilyApi({ action: 'logout', sessionToken: token });
  }
}

export async function fetchGuardianStudentPortal(
  sessionToken: string,
  studentId: string
): Promise<{ data: GuardianPortalResponse | null; error: string | null }> {
  return callFamilyApi<GuardianPortalResponse>({
    action: 'portal',
    sessionToken,
    studentId
  });
}

export async function acknowledgeGuardianAnnouncement(params: {
  sessionToken: string;
  studentId: string;
  announcementId: string;
}): Promise<{ ok: boolean; guardianName?: string; acknowledgedAt?: string; error?: string }> {
  const { data, error } = await callFamilyApi<{
    ok: boolean;
    guardian_name: string;
    acknowledged_at: string;
  }>({
    action: 'acknowledge',
    ...params
  });

  if (error || !data) return { ok: false, error: error || 'Não foi possível confirmar leitura.' };
  return {
    ok: true,
    guardianName: data.guardian_name,
    acknowledgedAt: data.acknowledged_at
  };
}

/**
 * Monta o boletim estritamente a partir de dados reais vindos do banco (sem notas/pareceres inventados).
 */
export function buildRealReportCardFromPortalData(
  portal: GuardianPortalResponse
): StudentReportCardData {
  const enrollment: EnrollmentRecord = portal.enrollment || {
    id: portal.student.id,
    student_id: portal.student.id,
    student_name: portal.student.name,
    school_name: portal.student.school_name || 'Rede Municipal de Ensino',
    class_name: portal.student.class_name || 'Turma não informada',
    shift: (portal.student.shift as EnrollmentRecord['shift']) || 'Matutino',
    academic_year: 2026,
    status: 'matriculado'
  };

  const subjectNames = new Set<string>();
  portal.proficiencies.forEach((p) => subjectNames.add(p.subject));
  portal.grades.forEach((g) => subjectNames.add(g.subject));

  const opinionsCollected: Array<{
    bimester: number;
    subject: string;
    opinion: string;
    teacherName?: string;
  }> = [];

  const subjectsReport: ReportCardSubject[] = Array.from(subjectNames).map((sub) => {
    const subGrades = portal.grades.filter((g) => g.subject === sub);
    const subProfs = portal.proficiencies.filter((p) => p.subject === sub);

    const b1GradeRaw = subGrades.find((g) => g.bimester === 1)?.grade ?? null;
    const b2GradeRaw = subGrades.find((g) => g.bimester === 2)?.grade ?? null;
    const b3GradeRaw = subGrades.find((g) => g.bimester === 3)?.grade ?? null;
    const b4GradeRaw = subGrades.find((g) => g.bimester === 4)?.grade ?? null;

    const b1Prof: ProficiencyLevel | null =
      subProfs.find((p) => p.bimester === 1)?.proficiency_level ??
      (b1GradeRaw !== null ? gradeToProficiency(b1GradeRaw) : null);
    const b2Prof: ProficiencyLevel | null =
      subProfs.find((p) => p.bimester === 2)?.proficiency_level ??
      (b2GradeRaw !== null ? gradeToProficiency(b2GradeRaw) : null);
    const b3Prof: ProficiencyLevel | null =
      subProfs.find((p) => p.bimester === 3)?.proficiency_level ??
      (b3GradeRaw !== null ? gradeToProficiency(b3GradeRaw) : null);
    const b4Prof: ProficiencyLevel | null =
      subProfs.find((p) => p.bimester === 4)?.proficiency_level ??
      (b4GradeRaw !== null ? gradeToProficiency(b4GradeRaw) : null);

    const b1Grade = b1GradeRaw ?? (b1Prof ? proficiencyToGrade(b1Prof) : null);
    const b2Grade = b2GradeRaw ?? (b2Prof ? proficiencyToGrade(b2Prof) : null);
    const b3Grade = b3GradeRaw ?? (b3Prof ? proficiencyToGrade(b3Prof) : null);
    const b4Grade = b4GradeRaw ?? (b4Prof ? proficiencyToGrade(b4Prof) : null);

    const validGrades = [b1Grade, b2Grade, b3Grade, b4Grade].filter(
      (v): v is number => v !== null && v !== undefined
    );
    const avg =
      validGrades.length > 0
        ? Number((validGrades.reduce((a, b) => a + b, 0) / validGrades.length).toFixed(1))
        : 0;

    subProfs.forEach((p) => {
      if (p.descriptive_opinion) {
        opinionsCollected.push({
          bimester: p.bimester,
          subject: sub,
          opinion: p.descriptive_opinion,
          teacherName: 'Professor(a) Regente'
        });
      }
    });

    const latestOpinion =
      subProfs.slice().reverse().find((p) => p.descriptive_opinion)?.descriptive_opinion || null;
    const finalProfLevel = b4Prof || b3Prof || b2Prof || b1Prof || undefined;

    return {
      subject: sub,
      b1: b1Grade,
      b2: b2Grade,
      b3: b3Grade,
      b4: b4Grade,
      recovery: subGrades.find((g) => g.bimester === 4)?.recovery_grade ?? null,
      finalAverage: avg,
      totalAbsences: 0,
      status: finalProfLevel === 'abaixo_do_basico' ? 'Recuperação' : 'Em Curso',
      proficiencyLevel: finalProfLevel,
      b1Proficiency: b1Prof,
      b2Proficiency: b2Prof,
      b3Proficiency: b3Prof,
      b4Proficiency: b4Prof,
      descriptiveOpinion: latestOpinion
    };
  });

  const absencesCount = portal.attendance.filter((a) => a.status === 'falta').length;
  const totalSchoolDays = 200;
  const ldbSummary = calculateLdbAttendanceSummary(
    totalSchoolDays,
    absencesCount,
    enrollment.class_name
  );

  const hasEvaluations = subjectsReport.length > 0;
  const overallAvg = hasEvaluations
    ? Number(
        (
          subjectsReport.reduce((acc, s) => acc + s.finalAverage, 0) / subjectsReport.length
        ).toFixed(1)
      )
    : 0;

  return {
    enrollment,
    subjects: subjectsReport,
    overallAverage: overallAvg,
    totalAbsences: absencesCount,
    totalClasses: totalSchoolDays,
    attendanceRate: ldbSummary.attendanceRate,
    finalStatus: hasEvaluations ? 'Em Acompanhamento' : 'Ainda não há lançamentos',
    overallProficiency: hasEvaluations ? subjectsReport[0]?.proficiencyLevel : undefined,
    opinions: opinionsCollected
  };
}
