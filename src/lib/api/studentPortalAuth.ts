import { supabase } from '../supabase';
import { reportError } from '../logger';
import { StudentData } from './education';

export interface ServerStudentLoginResult {
  success: boolean;
  student?: StudentData & { class_name?: string };
  error?: string;
}

export async function loginStudentViaServer(
  cpf: string,
  birthDate: string,
  institutionId?: string
): Promise<ServerStudentLoginResult> {
  try {
    const res = await fetch('/api/education/student-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'login',
        cpf: cpf.replace(/\D/g, ''),
        birthDate: birthDate.trim(),
        institutionId
      })
    });

    const payload = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      student?: StudentData & { class_name?: string };
      error?: string;
    };

    if (!res.ok || !payload.access_token || !payload.refresh_token || !payload.student) {
      return {
        success: false,
        error: payload.error || 'CPF ou data de nascimento não encontrado.'
      };
    }

    const { error: sessErr } = await supabase.auth.setSession({
      access_token: payload.access_token,
      refresh_token: payload.refresh_token
    });

    if (sessErr) {
      reportError('studentPortalAuth:setSession', sessErr);
      return { success: false, error: 'Não foi possível ativar a sessão do aluno.' };
    }

    return {
      success: true,
      student: payload.student
    };
  } catch (err) {
    reportError('studentPortalAuth:loginStudentViaServer', err);
    return { success: false, error: 'Erro de conexão com o servidor. Tente novamente.' };
  }
}

export async function spendStudentCoinsRpc(
  cost: number,
  itemCode?: string
): Promise<{ success: boolean; remainingCoins?: number; error?: string }> {
  const { data, error } = await supabase.rpc('spend_student_coins', {
    p_cost: cost,
    p_item_code: itemCode || null
  });

  if (error || !data) {
    if (error) reportError('studentPortalAuth:spendStudentCoinsRpc', error);
    return { success: false, error: 'Não foi possível processar a troca de moedas no servidor.' };
  }

  const parsed = data as { success?: boolean; remaining_coins?: number; error?: string };
  return {
    success: Boolean(parsed.success),
    remainingCoins: parsed.remaining_coins,
    error: parsed.error
  };
}

export async function fetchStudentCoursesForClassRpc(): Promise<Record<string, unknown>[]> {
  const { data, error } = await supabase.rpc('get_student_courses_for_class');
  if (error || !Array.isArray(data)) {
    if (error) reportError('studentPortalAuth:fetchStudentCoursesForClassRpc', error);
    return [];
  }
  return data as Record<string, unknown>[];
}
