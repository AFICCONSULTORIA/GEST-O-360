import { supabase } from '../supabase';
import { reportError } from '../logger';
import { StudentData } from './education';

export interface ServerStudentLoginResult {
  success: boolean;
  student?: StudentData & { class_name?: string };
  mustChangePin?: boolean;
  error?: string;
}

export async function loginStudentViaServer(
  enrollmentCode: string,
  pin: string,
  institutionId?: string
): Promise<ServerStudentLoginResult> {
  try {
    const res = await fetch('/api/education/student-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'login',
        enrollmentCode: enrollmentCode.trim().toUpperCase(),
        pin: pin.trim(),
        institutionId
      })
    });

    const payload = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      mustChangePin?: boolean;
      student?: StudentData & { class_name?: string };
      error?: string;
    };

    if (!res.ok || !payload.access_token || !payload.refresh_token || !payload.student) {
      return {
        success: false,
        error: payload.error || 'Matrícula ou PIN incorreto.'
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
      student: payload.student,
      mustChangePin: Boolean(payload.mustChangePin)
    };
  } catch (err) {
    reportError('studentPortalAuth:loginStudentViaServer', err);
    return { success: false, error: 'Erro de conexão com o servidor. Tente novamente.' };
  }
}

export async function changeStudentPinViaServer(
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    return { ok: false, error: 'Sessão expirada. Entre novamente.' };
  }

  try {
    const res = await fetch('/api/education/student-auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ action: 'change_pin', newPin: newPin.trim() })
    });
    const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error || 'Não foi possível salvar o novo PIN.' };
    }
    return { ok: true };
  } catch (err) {
    reportError('studentPortalAuth:changeStudentPinViaServer', err);
    return { ok: false, error: 'Erro de conexão ao atualizar o PIN.' };
  }
}

export async function provisionStudentPinViaServer(
  studentId: string,
  initialPin?: string
): Promise<{ ok: boolean; initialPin?: string; enrollmentCode?: string; error?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) return { ok: false, error: 'Sessão expirada.' };

  try {
    const res = await fetch('/api/education/student-auth', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ action: 'provision', studentId, pin: initialPin })
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      initialPin?: string;
      enrollmentCode?: string;
      error?: string;
    };
    if (!res.ok || !payload.ok) {
      return { ok: false, error: payload.error || 'Não foi possível gerar o PIN inicial.' };
    }
    return {
      ok: true,
      initialPin: payload.initialPin,
      enrollmentCode: payload.enrollmentCode
    };
  } catch (err) {
    reportError('studentPortalAuth:provisionStudentPinViaServer', err);
    return { ok: false, error: 'Erro de conexão ao gerar PIN.' };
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
