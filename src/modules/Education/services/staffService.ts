/**
 * Serviço de Gestão e Autenticação de Professores e Coordenadores Pedagógicos
 * Etapa 2: Autenticação exclusivamente via Supabase Auth (sem senha em tabela nem cache em localStorage).
 */

import { supabase } from '../../../lib/supabase';
import { reportError } from '../../../lib/logger';

export type StaffRole = 'teacher' | 'coordinator';
export type StaffStatus = 'active' | 'leave' | 'inactive';

export interface StaffMember {
  id: string;
  userId?: string | null;
  name: string;
  role: StaffRole;
  email: string;
  /** Usada apenas transitoriamente para provisionamento inicial no Supabase Auth; nunca gravada em tabela. */
  password?: string;
  registration: string;
  cpf?: string;
  phone?: string;
  subject: string;
  school: string;
  schoolId?: string | null;
  classes?: string[];
  workloadHours?: number;
  status: StaffStatus;
  avatar?: string;
  createdAt: string;
}

interface EduStaffRow {
  id: string;
  user_id?: string | null;
  name: string;
  role?: string | null;
  email: string;
  registration?: string | null;
  cpf?: string | null;
  phone?: string | null;
  subject?: string | null;
  school?: string | null;
  school_id?: string | null;
  classes?: string[] | null;
  workload_hours?: number | null;
  status?: string | null;
  avatar?: string | null;
  created_at?: string | null;
}

export const DEFAULT_STAFF: StaffMember[] = [];

function mapFromDb(row: EduStaffRow): StaffMember {
  return {
    id: String(row.id),
    userId: row.user_id || null,
    name: row.name,
    role: (row.role === 'coordinator' ? 'coordinator' : 'teacher') as StaffRole,
    email: row.email,
    registration: row.registration || 'PROF000',
    cpf: row.cpf || '',
    phone: row.phone || '',
    subject: row.subject || 'Geral',
    school: row.school || 'Rede Municipal',
    schoolId: row.school_id || null,
    classes: Array.isArray(row.classes) ? row.classes : [],
    workloadHours: row.workload_hours || 40,
    status: (row.status === 'leave' || row.status === 'inactive' ? row.status : 'active') as StaffStatus,
    avatar: row.avatar || '',
    createdAt: row.created_at || new Date().toISOString()
  };
}

export function generateStaffRegistration(
  role: StaffRole,
  _name: string,
  sequenceNumber = 1
): string {
  const prefix = role === 'coordinator' ? 'COORD' : 'PROF';
  return `${prefix}${String(Math.max(1, sequenceNumber)).padStart(3, '0')}`;
}

async function provisionSupabaseAuthAccount(params: {
  staffId: string;
  email: string;
  name: string;
  role: StaffRole;
  password?: string;
}): Promise<{ userId?: string; temporaryPassword?: string }> {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) return {};

    const res = await fetch('/api/education/provision-staff-account', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(params)
    });
    if (!res.ok) return {};
    const payload = (await res.json()) as { userId?: string; temporaryPassword?: string };
    return payload;
  } catch (err) {
    reportError('staffService:provisionSupabaseAuthAccount', err);
    return {};
  }
}

export const staffService = {
  /**
   * Obtém a lista real de educadores diretamente do Supabase (sem fallback em localStorage).
   */
  async getStaff(institutionId?: string): Promise<StaffMember[]> {
    let query = supabase
      .from('edu_staff')
      .select(
        'id, user_id, name, role, email, registration, cpf, phone, subject, school, school_id, classes, workload_hours, status, avatar, created_at'
      )
      .order('created_at', { ascending: false });

    if (institutionId) {
      query = query.eq('institution_id', institutionId);
    }

    const { data, error } = await query;

    if (error || !Array.isArray(data)) {
      if (error) reportError('staffService:getStaff', error);
      return [];
    }

    return (data as EduStaffRow[]).map(mapFromDb);
  },

  /**
   * Cadastra um novo educador em `edu_staff` (sem senha em tabela) e provisiona sua conta real no Supabase Auth.
   */
  async createStaff(data: Omit<StaffMember, 'id' | 'createdAt'>): Promise<StaffMember> {
    const currentList = await this.getStaff();
    const newSeq = currentList.filter((s) => s.role === data.role).length + 1;
    const finalReg = data.registration || generateStaffRegistration(data.role, data.name, newSeq);
    const cleanEmail = data.email.trim().toLowerCase();

    const { data: dbData, error } = await supabase
      .from('edu_staff')
      .insert([
        {
          name: data.name.trim(),
          role: data.role,
          email: cleanEmail,
          registration: finalReg,
          cpf: data.cpf || '',
          phone: data.phone || '',
          subject: data.subject,
          school: data.school,
          school_id: data.schoolId || null,
          classes: data.classes || [],
          workload_hours: data.workloadHours || 40,
          status: data.status,
          avatar: data.avatar || ''
        }
      ])
      .select(
        'id, user_id, name, role, email, registration, cpf, phone, subject, school, classes, workload_hours, status, avatar, created_at'
      )
      .single();

    if (error || !dbData) {
      if (error) reportError('staffService:createStaff', error);
      throw new Error('Não foi possível cadastrar o educador no banco de dados.');
    }

    const created = mapFromDb(dbData as EduStaffRow);
    const provisioned = await provisionSupabaseAuthAccount({
      staffId: created.id,
      email: cleanEmail,
      name: created.name,
      role: created.role,
      password: data.password?.trim() || undefined
    });

    if (provisioned.userId) created.userId = provisioned.userId;
    if (provisioned.temporaryPassword) created.password = provisioned.temporaryPassword;

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('staff-updated', { detail: created }));
    }
    return created;
  },

  /**
   * Atualiza dados de um educador em `edu_staff` (sem armazenar senha na tabela).
   */
  async updateStaff(id: string, updates: Partial<StaffMember>): Promise<StaffMember | null> {
    const payload: Record<string, unknown> = {};
    if (updates.name !== undefined) payload.name = updates.name.trim();
    if (updates.role !== undefined) payload.role = updates.role;
    if (updates.email !== undefined) payload.email = updates.email.trim().toLowerCase();
    if (updates.registration !== undefined) payload.registration = updates.registration;
    if (updates.cpf !== undefined) payload.cpf = updates.cpf;
    if (updates.phone !== undefined) payload.phone = updates.phone;
    if (updates.subject !== undefined) payload.subject = updates.subject;
    if (updates.school !== undefined) payload.school = updates.school;
    if (updates.schoolId !== undefined) payload.school_id = updates.schoolId || null;
    if (updates.classes !== undefined) payload.classes = updates.classes;
    if (updates.workloadHours !== undefined) payload.workload_hours = updates.workloadHours;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.avatar !== undefined) payload.avatar = updates.avatar;

    const { data, error } = await supabase
      .from('edu_staff')
      .update(payload)
      .eq('id', id)
      .select(
        'id, user_id, name, role, email, registration, cpf, phone, subject, school, classes, workload_hours, status, avatar, created_at'
      )
      .single();

    if (error || !data) {
      if (error) reportError('staffService:updateStaff', error);
      return null;
    }

    const updated = mapFromDb(data as EduStaffRow);

    if (updates.password && updates.password.trim().length >= 8) {
      await provisionSupabaseAuthAccount({
        staffId: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        password: updates.password.trim()
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('staff-updated', { detail: updated }));
    }
    return updated;
  },

  /**
   * Exclui um educador de forma permanente no Supabase.
   */
  async deleteStaff(id: string): Promise<boolean> {
    const { error } = await supabase.from('edu_staff').delete().eq('id', id);
    if (error) {
      reportError('staffService:deleteStaff', error);
      return false;
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('staff-updated', { detail: { id, deleted: true } }));
    }
    return true;
  },

  /**
   * Autentica um professor ou coordenador exclusivamente via Supabase Auth
   * e valida seu vínculo ativo em `edu_staff`.
   */
  async authenticateStaff(
    email: string,
    password?: string
  ): Promise<{ success: boolean; staff?: StaffMember; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = (password || '').trim();

    if (!cleanEmail) return { success: false, error: 'EMAIL_REQUIRED' };
    if (!cleanPass) return { success: false, error: 'INVALID_PASSWORD' };

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: cleanPass
    });

    if (authError || !authData?.user) {
      return { success: false, error: 'INVALID_PASSWORD' };
    }

    const authUser = authData.user;
    const { data: staffRow, error: staffErr } = await supabase
      .from('edu_staff')
      .select(
        'id, user_id, name, role, email, registration, cpf, phone, subject, school, classes, workload_hours, status, avatar, created_at'
      )
      .or(`user_id.eq.${authUser.id},email.ilike.${cleanEmail}`)
      .maybeSingle();

    if (staffErr || !staffRow) {
      if (staffErr) reportError('staffService:authenticateStaff', staffErr);
      await supabase.auth.signOut();
      return { success: false, error: 'NOT_FOUND' };
    }

    const staff = mapFromDb(staffRow as EduStaffRow);
    if (staff.status === 'inactive') {
      await supabase.auth.signOut();
      return { success: false, error: 'INACTIVE' };
    }

    return { success: true, staff };
  }
};
