import { supabase } from '../supabase';
import { reportError } from '../logger';
import { SupportApiResult } from './supportCases';
import { sanitizeRequestedSupportModules } from './supportModuleMap';

export type SupportSessionLevel = 1 | 2 | 3 | 4;
export type SupportSessionStatus = 'pending' | 'active' | 'rejected' | 'expired' | 'ended';

export interface SupportSession {
  id: string;
  case_id: string;
  institution_id: string;
  agent_id: string | null;
  agent_user_id: string;
  agent_name: string;
  requested_for_user_id: string;
  level: SupportSessionLevel;
  allowed_modules: string[];
  reason: string;
  duration_minutes: number;
  status: SupportSessionStatus;
  authorized_by_user_id: string | null;
  authorized_at: string | null;
  expires_at: string | null;
  ended_at: string | null;
  ended_by_user_id: string | null;
  end_reason: string | null;
  created_at: string;
  updated_at: string;
}

export function isSupportSessionCurrentlyActive(
  session: SupportSession | null | undefined,
  now: Date = new Date()
): boolean {
  if (!session || session.status !== 'active' || !session.expires_at) return false;
  return new Date(session.expires_at).getTime() > now.getTime();
}

export function getSessionRemainingSeconds(
  session: SupportSession | null | undefined,
  now: Date = new Date()
): number {
  if (!session || session.status !== 'active' || !session.expires_at) return 0;
  return Math.max(0, Math.floor((new Date(session.expires_at).getTime() - now.getTime()) / 1000));
}

export async function requestAssistedSession(params: {
  caseId: string;
  institutionId: string;
  agentId: string | null;
  agentName: string;
  requestedForUserId: string;
  level: SupportSessionLevel;
  modules: string[];
  reason: string;
  durationMinutes?: number;
}): Promise<SupportApiResult<SupportSession>> {
  const allowedModules = sanitizeRequestedSupportModules(params.modules);
  if (params.level >= 2 && allowedModules.length === 0) {
    return {
      data: null,
      error:
        'Selecione ao menos um módulo autorizável (Saúde, Assistência Social, Votação e E-mails são sempre bloqueados).'
    };
  }

  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) {
    return { data: null, error: 'Sessão de autenticação inválida.' };
  }

  const { data, error } = await supabase
    .from('support_sessions')
    .insert({
      case_id: params.caseId,
      institution_id: params.institutionId,
      agent_id: params.agentId,
      agent_user_id: authData.user.id,
      agent_name: params.agentName || 'Atendente',
      requested_for_user_id: params.requestedForUserId,
      level: params.level,
      allowed_modules: allowedModules,
      reason: params.reason.trim(),
      duration_minutes: params.durationMinutes ?? 30,
      status: 'pending'
    })
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportSessions:requestAssistedSession', error);
    return {
      data: null,
      error: 'Não foi possível enviar o pedido de sessão assistida. Verifique suas permissões.'
    };
  }
  return { data: data as SupportSession, error: null };
}

export async function fetchCaseSessions(caseId: string): Promise<SupportApiResult<SupportSession[]>> {
  const { data, error } = await supabase
    .from('support_sessions')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: false });

  if (error) {
    reportError('supportSessions:fetchCaseSessions', error);
    return { data: null, error: 'Não foi possível carregar as sessões assistidas.' };
  }
  return { data: (data || []) as SupportSession[], error: null };
}

export async function fetchMyPendingOrActiveSessions(): Promise<
  SupportApiResult<SupportSession[]>
> {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData?.user) return { data: [], error: null };

  const { data, error } = await supabase
    .from('support_sessions')
    .select('*')
    .eq('requested_for_user_id', authData.user.id)
    .in('status', ['pending', 'active'])
    .order('created_at', { ascending: false });

  if (error) {
    reportError('supportSessions:fetchMyPendingOrActiveSessions', error);
    return { data: null, error: 'Não foi possível verificar sessões assistidas ativas.' };
  }
  return { data: (data || []) as SupportSession[], error: null };
}

export async function authorizeAssistedSession(
  sessionId: string
): Promise<SupportApiResult<SupportSession>> {
  const { data, error } = await supabase
    .from('support_sessions')
    .update({ status: 'active' })
    .eq('id', sessionId)
    .eq('status', 'pending')
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportSessions:authorizeAssistedSession', error);
    return {
      data: null,
      error: 'Não foi possível autorizar a sessão assistida. Verifique se o pedido ainda está pendente.'
    };
  }
  return { data: data as SupportSession, error: null };
}

export async function rejectAssistedSession(
  sessionId: string,
  reason = 'Recusado pelo usuário'
): Promise<SupportApiResult<SupportSession>> {
  const { data, error } = await supabase
    .from('support_sessions')
    .update({ status: 'rejected', end_reason: reason })
    .eq('id', sessionId)
    .eq('status', 'pending')
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportSessions:rejectAssistedSession', error);
    return { data: null, error: 'Não foi possível recusar a solicitação no momento.' };
  }
  return { data: data as SupportSession, error: null };
}

export async function endAssistedSession(
  sessionId: string,
  reason = 'Encerrado manualmente'
): Promise<SupportApiResult<SupportSession>> {
  const { data, error } = await supabase
    .from('support_sessions')
    .update({ status: 'ended', end_reason: reason })
    .eq('id', sessionId)
    .in('status', ['pending', 'active'])
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportSessions:endAssistedSession', error);
    return { data: null, error: 'Não foi possível encerrar a sessão no momento.' };
  }
  return { data: data as SupportSession, error: null };
}

export function subscribeToSupportSessions(
  filterColumn: 'case_id' | 'requested_for_user_id',
  filterValue: string,
  onChange: (session: SupportSession) => void
): () => void {
  const channel = supabase
    .channel(`support-sessions-${filterColumn}-${filterValue}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'support_sessions',
        filter: `${filterColumn}=eq.${filterValue}`
      },
      (payload) => {
        if (payload.new && 'id' in payload.new) {
          onChange(payload.new as SupportSession);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
