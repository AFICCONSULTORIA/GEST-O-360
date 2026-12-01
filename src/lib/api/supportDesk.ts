import { supabase } from '../supabase';
import {
  SupportApiResult,
  SupportCase,
  SupportCasePriority,
  SupportCaseStatus
} from './supportCases';

export type SupportAgentRole = 'n1' | 'n2' | 'supervisor';
export type SupportAgentStatus = 'ativo' | 'inativo' | 'bloqueado';

export interface SupportAgent {
  id: string;
  user_id: string | null;
  email: string;
  name: string;
  role: SupportAgentRole;
  status: SupportAgentStatus;
  allowed_institution_ids: string[];
  require_mfa: boolean;
  created_at: string;
  updated_at: string;
}

export interface SupportCaseWithAssignment extends SupportCase {
  assigned_agent_id?: string | null;
  assigned_agent_name?: string | null;
}

export interface SupportInternalNote {
  id: string;
  case_id: string;
  institution_id: string;
  author_agent_id: string | null;
  author_user_id: string | null;
  author_name: string;
  content: string;
  created_at: string;
}

export type SupportQueueFilter =
  | 'todos'
  | 'meus'
  | 'sem_dono'
  | 'vencendo'
  | 'aguardando_usuario';

export function isCaseSlaAtRisk(item: SupportCaseWithAssignment, now: Date = new Date()): boolean {
  if (item.status === 'resolvido' || item.status === 'fechado') return false;
  const targetIso = item.first_response_at
    ? item.sla_resolution_due_at
    : item.sla_first_response_due_at;
  if (!targetIso) return false;
  const remainingMs = new Date(targetIso).getTime() - now.getTime();
  return remainingMs <= 60 * 60_000;
}

export function filterSupportQueue(
  cases: SupportCaseWithAssignment[],
  filter: SupportQueueFilter,
  currentAgentId: string | null,
  searchQuery: string
): SupportCaseWithAssignment[] {
  const q = searchQuery.trim().toLowerCase();
  return cases.filter((c) => {
    if (filter === 'meus' && (!currentAgentId || c.assigned_agent_id !== currentAgentId)) {
      return false;
    }
    if (filter === 'sem_dono' && (c.assigned_agent_id || c.status === 'fechado' || c.status === 'resolvido')) {
      return false;
    }
    if (filter === 'vencendo' && !isCaseSlaAtRisk(c)) {
      return false;
    }
    if (filter === 'aguardando_usuario' && c.status !== 'aguardando_usuario') {
      return false;
    }
    if (!q) return true;
    return (
      c.protocol.toLowerCase().includes(q) ||
      c.subject.toLowerCase().includes(q) ||
      c.requester_name.toLowerCase().includes(q) ||
      (c.institution_name || '').toLowerCase().includes(q) ||
      (c.module || '').toLowerCase().includes(q)
    );
  });
}

export async function fetchSupportAgents(): Promise<SupportApiResult<SupportAgent[]>> {
  const { data, error } = await supabase
    .from('support_agents')
    .select('*')
    .order('name', { ascending: true });
  if (error) return { data: null, error: `Falha ao carregar equipe de suporte: ${error.message}` };
  return { data: (data || []) as SupportAgent[], error: null };
}

export async function fetchCurrentSupportAgent(): Promise<SupportApiResult<SupportAgent | null>> {
  const { data: authData } = await supabase.auth.getUser();
  const user = authData?.user;
  if (!user) return { data: null, error: null };

  const email = (user.email || '').trim().toLowerCase();
  const { data, error } = await supabase
    .from('support_agents')
    .select('*')
    .eq('status', 'ativo')
    .or(email ? `user_id.eq.${user.id},email.ilike.${email}` : `user_id.eq.${user.id}`)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  return { data: (data as SupportAgent | null) || null, error: null };
}

export async function upsertSupportAgent(params: {
  id?: string;
  name: string;
  email: string;
  role: SupportAgentRole;
  status: SupportAgentStatus;
  allowedInstitutionIds?: string[];
  requireMfa?: boolean;
}): Promise<SupportApiResult<SupportAgent>> {
  const payload = {
    name: params.name.trim(),
    email: params.email.trim().toLowerCase(),
    role: params.role,
    status: params.status,
    allowed_institution_ids: params.allowedInstitutionIds || [],
    require_mfa: params.requireMfa ?? true,
    updated_at: new Date().toISOString()
  };

  const query = params.id
    ? supabase.from('support_agents').update(payload).eq('id', params.id).select('*').single()
    : supabase.from('support_agents').insert(payload).select('*').single();

  const { data, error } = await query;
  if (error || !data) {
    return { data: null, error: `Não foi possível salvar o atendente: ${error?.message || 'erro desconhecido'}` };
  }
  return { data: data as SupportAgent, error: null };
}

export async function fetchSupportDeskQueue(): Promise<
  SupportApiResult<SupportCaseWithAssignment[]>
> {
  const { data, error } = await supabase
    .from('support_cases')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error) {
    return { data: null, error: `Falha ao carregar fila de atendimento: ${error.message}` };
  }
  return { data: (data || []) as SupportCaseWithAssignment[], error: null };
}

export async function assignSupportCase(params: {
  caseId: string;
  agentId: string | null;
  agentName: string | null;
  status?: SupportCaseStatus;
}): Promise<SupportApiResult<SupportCaseWithAssignment>> {
  const updatePayload: Record<string, unknown> = {
    assigned_agent_id: params.agentId,
    assigned_agent_name: params.agentName
  };
  if (params.status) updatePayload.status = params.status;

  const { data, error } = await supabase
    .from('support_cases')
    .update(updatePayload)
    .eq('id', params.caseId)
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: `Não foi possível atribuir o chamado: ${error?.message || 'erro desconhecido'}` };
  }
  return { data: data as SupportCaseWithAssignment, error: null };
}

export async function updateSupportCaseMeta(params: {
  caseId: string;
  status?: SupportCaseStatus;
  priority?: SupportCasePriority;
}): Promise<SupportApiResult<SupportCaseWithAssignment>> {
  const payload: Record<string, unknown> = {};
  if (params.status) {
    payload.status = params.status;
    if (params.status === 'resolvido') {
      payload.resolved_at = new Date().toISOString();
    }
  }
  if (params.priority) payload.priority = params.priority;

  const { data, error } = await supabase
    .from('support_cases')
    .update(payload)
    .eq('id', params.caseId)
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: `Não foi possível atualizar o chamado: ${error?.message || 'erro desconhecido'}` };
  }
  return { data: data as SupportCaseWithAssignment, error: null };
}

export async function fetchInternalNotes(
  caseId: string
): Promise<SupportApiResult<SupportInternalNote[]>> {
  const { data, error } = await supabase
    .from('support_internal_notes')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: true });

  if (error) {
    return { data: null, error: `Falha ao carregar notas internas: ${error.message}` };
  }
  return { data: (data || []) as SupportInternalNote[], error: null };
}

export async function addInternalNote(params: {
  caseId: string;
  institutionId: string;
  authorName: string;
  content: string;
}): Promise<SupportApiResult<SupportInternalNote>> {
  const { data, error } = await supabase
    .from('support_internal_notes')
    .insert({
      case_id: params.caseId,
      institution_id: params.institutionId,
      author_name: params.authorName || 'Atendente',
      content: params.content.trim()
    })
    .select('*')
    .single();

  if (error || !data) {
    return { data: null, error: `Falha ao salvar nota interna: ${error?.message || 'erro desconhecido'}` };
  }
  return { data: data as SupportInternalNote, error: null };
}
