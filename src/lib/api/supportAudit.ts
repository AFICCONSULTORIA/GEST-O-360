import { supabase } from '../supabase';
import { reportError } from '../logger';
import { SupportApiResult, SupportCase } from './supportCases';

export interface SupportAuditEntry {
  id: string;
  session_id: string | null;
  case_id: string | null;
  institution_id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  module_key: string | null;
  target_table: string | null;
  target_record_id: string | null;
  changed_fields: Record<string, unknown>;
  created_at: string;
}

export type SpecialSupportAction = 'unlock_user' | 'reset_user_password';

export async function fetchSupportAuditHistory(params: {
  caseId?: string;
  institutionId?: string;
  limit?: number;
}): Promise<SupportApiResult<SupportAuditEntry[]>> {
  let query = supabase
    .from('support_audit')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(params.limit ?? 50);

  if (params.caseId) query = query.eq('case_id', params.caseId);
  if (params.institutionId) query = query.eq('institution_id', params.institutionId);

  const { data, error } = await query;
  if (error) {
    reportError('supportAudit:fetchSupportAuditHistory', error);
    return { data: null, error: 'Não foi possível carregar o histórico de auditoria.' };
  }
  return { data: (data || []) as SupportAuditEntry[], error: null };
}

export async function logAuditedCorrection(params: {
  sessionId: string | null;
  caseId: string;
  institutionId: string;
  moduleKey: string;
  targetTable?: string;
  targetRecordId?: string;
  summary: string;
}): Promise<SupportApiResult<string>> {
  const { data, error } = await supabase.rpc('log_support_audited_action', {
    p_session_id: params.sessionId,
    p_case_id: params.caseId,
    p_institution_id: params.institutionId,
    p_action: 'AUDITED_CORRECTION',
    p_module_key: params.moduleKey,
    p_target_table: params.targetTable || null,
    p_target_record_id: params.targetRecordId || null,
    p_changed_fields: { summary: params.summary.trim() }
  });

  if (error) {
    reportError('supportAudit:logAuditedCorrection', error);
    return { data: null, error: 'Não foi possível registrar a correção auditada. Tente novamente.' };
  }
  return { data: String(data || ''), error: null };
}

export async function saveCaseResolutionSummary(params: {
  caseId: string;
  summary: string;
}): Promise<SupportApiResult<SupportCase>> {
  const { data, error } = await supabase
    .from('support_cases')
    .update({
      status: 'resolvido',
      resolution_summary: params.summary.trim(),
      resolved_at: new Date().toISOString()
    })
    .eq('id', params.caseId)
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportAudit:saveCaseResolutionSummary', error);
    return {
      data: null,
      error: 'Não foi possível salvar o resumo da resolução. Tente novamente.'
    };
  }
  return { data: data as SupportCase, error: null };
}

export async function executeSpecialSupportAction(params: {
  sessionId: string;
  caseId: string;
  institutionId: string;
  action: SpecialSupportAction;
  targetEmail: string;
  reason: string;
}): Promise<SupportApiResult<{ temporaryPassword?: string }>> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    return { data: null, error: 'Sessão expirada. Faça login novamente.' };
  }

  const response = await fetch('/api/support/special-action', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(params)
  });

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    temporaryPassword?: string;
  };

  if (!response.ok) {
    return { data: null, error: payload.error || 'Não foi possível executar a ação especial.' };
  }
  return { data: { temporaryPassword: payload.temporaryPassword }, error: null };
}
