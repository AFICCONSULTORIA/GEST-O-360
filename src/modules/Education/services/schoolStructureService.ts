import { supabase } from '../../../lib/supabase';
import { reportError } from '../../../lib/logger';

export interface EduSchoolRecord {
  id: string;
  institution_id: string;
  name: string;
  address?: string | null;
  principal_name?: string | null;
  inep_code?: string | null;
  phone?: string | null;
  status: 'ativa' | 'inativa';
  created_at?: string;
}

export interface EduClassRecord {
  id: string;
  institution_id: string;
  school_id: string;
  school_name?: string;
  name: string;
  stage: string;
  shift: 'Matutino' | 'Vespertino' | 'Noturno' | 'Integral';
  academic_year: number;
  inep_code?: string | null;
  capacity?: number | null;
  status: 'ativa' | 'inativa';
  created_at?: string;
}

export const EDUCATION_STAGES = [
  'Educação Infantil (Creche)',
  'Educação Infantil (Pré-Escola)',
  'Ensino Fundamental I (1º ao 5º Ano)',
  'Ensino Fundamental II (6º ao 9º Ano)',
  'EJA (Educação de Jovens e Adultos)'
] as const;

export const EDUCATION_SHIFTS: Array<EduClassRecord['shift']> = [
  'Matutino',
  'Vespertino',
  'Noturno',
  'Integral'
];

export const schoolStructureService = {
  async listSchools(institutionId?: string): Promise<EduSchoolRecord[]> {
    let query = supabase
      .from('edu_schools')
      .select('id, institution_id, name, address, principal_name, inep_code, phone, status, created_at')
      .order('name', { ascending: true });

    if (institutionId) {
      query = query.eq('institution_id', institutionId);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      if (error) reportError('schoolStructureService:listSchools', error);
      return [];
    }

    return data.map((row) => ({
      id: String(row.id),
      institution_id: String(row.institution_id || institutionId || 'inst_1'),
      name: String(row.name || ''),
      address: row.address || null,
      principal_name: row.principal_name || null,
      inep_code: row.inep_code || null,
      phone: row.phone || null,
      status: row.status === 'inativa' ? 'inativa' : 'ativa',
      created_at: row.created_at || undefined
    }));
  },

  async upsertSchool(
    institutionId: string,
    payload: {
      id?: string;
      name: string;
      address?: string;
      principal_name?: string;
      inep_code?: string;
      phone?: string;
      status?: 'ativa' | 'inativa';
    }
  ): Promise<{ data: EduSchoolRecord | null; error: string | null }> {
    const cleanName = payload.name.trim();
    if (!cleanName) {
      return { data: null, error: 'Informe o nome da escola.' };
    }

    const row = {
      ...(payload.id ? { id: payload.id } : {}),
      institution_id: institutionId,
      name: cleanName,
      address: payload.address?.trim() || null,
      principal_name: payload.principal_name?.trim() || null,
      inep_code: payload.inep_code?.trim() || null,
      phone: payload.phone?.trim() || null,
      status: payload.status || 'ativa',
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('edu_schools')
      .upsert(row, { onConflict: 'id' })
      .select('id, institution_id, name, address, principal_name, inep_code, phone, status, created_at')
      .single();

    if (error || !data) {
      if (error) reportError('schoolStructureService:upsertSchool', error);
      return { data: null, error: error?.message || 'Não foi possível salvar a escola.' };
    }

    return {
      data: {
        id: String(data.id),
        institution_id: String(data.institution_id || institutionId),
        name: String(data.name),
        address: data.address || null,
        principal_name: data.principal_name || null,
        inep_code: data.inep_code || null,
        phone: data.phone || null,
        status: data.status === 'inativa' ? 'inativa' : 'ativa',
        created_at: data.created_at || undefined
      },
      error: null
    };
  },

  async deleteSchool(institutionId: string, id: string): Promise<{ ok: boolean; error: string | null }> {
    const { error } = await supabase
      .from('edu_schools')
      .delete()
      .eq('id', id)
      .eq('institution_id', institutionId);

    if (error) {
      reportError('schoolStructureService:deleteSchool', error);
      return { ok: false, error: error.message };
    }
    return { ok: true, error: null };
  },

  async listClasses(
    institutionId?: string,
    filters?: { schoolId?: string; academicYear?: number }
  ): Promise<EduClassRecord[]> {
    let query = supabase
      .from('edu_classes')
      .select(
        'id, institution_id, school_id, name, stage, shift, academic_year, inep_code, capacity, status, created_at, edu_schools(name)'
      )
      .order('academic_year', { ascending: false })
      .order('name', { ascending: true });

    if (institutionId) {
      query = query.eq('institution_id', institutionId);
    }
    if (filters?.schoolId) {
      query = query.eq('school_id', filters.schoolId);
    }
    if (filters?.academicYear) {
      query = query.eq('academic_year', filters.academicYear);
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      if (error) reportError('schoolStructureService:listClasses', error);
      return [];
    }

    return data.map((row: Record<string, unknown>) => {
      const joinedSchool = row.edu_schools as { name?: string } | Array<{ name?: string }> | null | undefined;
      const schoolName = Array.isArray(joinedSchool)
        ? joinedSchool[0]?.name
        : joinedSchool?.name;
      const shiftVal = String(row.shift || 'Matutino');
      const normalizedShift: EduClassRecord['shift'] =
        shiftVal === 'Vespertino' || shiftVal === 'Noturno' || shiftVal === 'Integral'
          ? shiftVal
          : 'Matutino';

      return {
        id: String(row.id),
        institution_id: String(row.institution_id || institutionId || 'inst_1'),
        school_id: String(row.school_id),
        school_name: schoolName || undefined,
        name: String(row.name || ''),
        stage: String(row.stage || 'Ensino Fundamental'),
        shift: normalizedShift,
        academic_year: Number(row.academic_year || new Date().getFullYear()),
        inep_code: row.inep_code ? String(row.inep_code) : null,
        capacity: typeof row.capacity === 'number' ? row.capacity : null,
        status: row.status === 'inativa' ? 'inativa' : 'ativa',
        created_at: row.created_at ? String(row.created_at) : undefined
      };
    });
  },

  async upsertClass(
    institutionId: string,
    payload: {
      id?: string;
      school_id: string;
      name: string;
      stage?: string;
      shift?: EduClassRecord['shift'];
      academic_year?: number;
      inep_code?: string;
      capacity?: number | null;
      status?: 'ativa' | 'inativa';
    }
  ): Promise<{ data: EduClassRecord | null; error: string | null }> {
    const cleanName = payload.name.trim();
    if (!cleanName || !payload.school_id) {
      return { data: null, error: 'Selecione a escola e informe o nome da turma.' };
    }

    const row = {
      ...(payload.id ? { id: payload.id } : {}),
      institution_id: institutionId,
      school_id: payload.school_id,
      name: cleanName,
      stage: payload.stage?.trim() || 'Ensino Fundamental',
      shift: payload.shift || 'Matutino',
      academic_year: payload.academic_year || new Date().getFullYear(),
      inep_code: payload.inep_code?.trim() || null,
      capacity: payload.capacity ?? null,
      status: payload.status || 'ativa',
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('edu_classes')
      .upsert(row, { onConflict: 'id' })
      .select('id, institution_id, school_id, name, stage, shift, academic_year, inep_code, capacity, status, created_at')
      .single();

    if (error || !data) {
      if (error) reportError('schoolStructureService:upsertClass', error);
      return {
        data: null,
        error:
          error?.code === '23505'
            ? 'Já existe uma turma com esse nome nesta escola para este ano letivo.'
            : error?.message || 'Não foi possível salvar a turma.'
      };
    }

    return {
      data: {
        id: String(data.id),
        institution_id: String(data.institution_id || institutionId),
        school_id: String(data.school_id),
        name: String(data.name),
        stage: String(data.stage || 'Ensino Fundamental'),
        shift: (data.shift as EduClassRecord['shift']) || 'Matutino',
        academic_year: Number(data.academic_year || new Date().getFullYear()),
        inep_code: data.inep_code || null,
        capacity: typeof data.capacity === 'number' ? data.capacity : null,
        status: data.status === 'inativa' ? 'inativa' : 'ativa',
        created_at: data.created_at || undefined
      },
      error: null
    };
  },

  async deleteClass(institutionId: string, id: string): Promise<{ ok: boolean; error: string | null }> {
    const { error } = await supabase
      .from('edu_classes')
      .delete()
      .eq('id', id)
      .eq('institution_id', institutionId);

    if (error) {
      reportError('schoolStructureService:deleteClass', error);
      return { ok: false, error: error.message };
    }
    return { ok: true, error: null };
  }
};
