import { supabase } from '../supabase';
import { reportError } from '../logger';
import {
  SupportTechnicalContext,
  sanitizeTechnicalText
} from '../../components/support/supportContextTracker';

export type SupportCaseCategory = 'duvida' | 'bug' | 'solicitacao' | 'acesso' | 'outro';
export type SupportCasePriority = 'baixa' | 'media' | 'alta' | 'critica';
export type SupportCaseStatus =
  | 'aberto'
  | 'em_atendimento'
  | 'aguardando_usuario'
  | 'resolvido'
  | 'fechado';

export interface SupportCase {
  id: string;
  protocol: string;
  institution_id: string;
  institution_name: string | null;
  requester_user_id: string;
  requester_admin_id: string | null;
  requester_name: string;
  requester_email: string | null;
  subject: string;
  description: string;
  category: SupportCaseCategory;
  priority: SupportCasePriority;
  status: SupportCaseStatus;
  module: string | null;
  route_url: string | null;
  app_version: string | null;
  browser_info: string | null;
  last_error: string | null;
  attachment_path: string | null;
  sla_first_response_due_at: string | null;
  sla_resolution_due_at: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  resolution_summary?: string | null;
  rating: number | null;
  rating_comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupportCaseMessage {
  id: string;
  case_id: string;
  institution_id: string;
  sender_user_id: string | null;
  sender_type: 'user' | 'agent' | 'system';
  sender_name: string;
  content: string;
  attachment_path: string | null;
  created_at: string;
}

export interface SupportApiResult<T> {
  data: T | null;
  error: string | null;
}

const SLA_MINUTES_BY_PRIORITY: Record<
  SupportCasePriority,
  { firstResponse: number; resolution: number }
> = {
  critica: { firstResponse: 15, resolution: 4 * 60 },
  alta: { firstResponse: 60, resolution: 8 * 60 },
  media: { firstResponse: 4 * 60, resolution: 48 * 60 },
  baixa: { firstResponse: 8 * 60, resolution: 120 * 60 }
};

export function computeSupportSlaTargets(
  priority: SupportCasePriority,
  fromDate: Date = new Date()
): { firstResponseDueAt: string; resolutionDueAt: string } {
  const cfg = SLA_MINUTES_BY_PRIORITY[priority] || SLA_MINUTES_BY_PRIORITY.media;
  const firstResponseDueAt = new Date(fromDate.getTime() + cfg.firstResponse * 60_000).toISOString();
  const resolutionDueAt = new Date(fromDate.getTime() + cfg.resolution * 60_000).toISOString();
  return { firstResponseDueAt, resolutionDueAt };
}

export function generateSupportProtocol(date: Date = new Date()): string {
  const year = date.getFullYear();
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase().padEnd(6, 'X');
  return `SUP-${year}-${randomPart}`;
}

export async function uploadSupportAttachment(
  institutionId: string,
  file: File
): Promise<SupportApiResult<string>> {
  const safeExt = (file.name.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8);
  const path = `${institutionId}/${crypto.randomUUID()}.${safeExt}`;

  const { error } = await supabase.storage.from('support_attachments').upload(path, file, {
    cacheControl: '3600',
    upsert: false
  });

  if (error) {
    reportError('supportCases:uploadAttachment', error);
    return { data: null, error: 'Não foi possível enviar o anexo. Tente novamente em instantes.' };
  }
  return { data: path, error: null };
}

export async function getSignedSupportAttachmentUrl(
  attachmentPath: string
): Promise<SupportApiResult<string>> {
  if (/^https?:\/\//i.test(attachmentPath)) {
    return { data: attachmentPath, error: null };
  }
  const { data, error } = await supabase.storage
    .from('support_attachments')
    .createSignedUrl(attachmentPath, 60 * 60);

  if (error || !data?.signedUrl) {
    if (error) reportError('supportCases:signedUrl', error);
    return { data: null, error: 'Não foi possível gerar o link seguro do anexo.' };
  }
  return { data: data.signedUrl, error: null };
}

export async function createSupportCase(params: {
  institutionId: string;
  institutionName?: string;
  requesterAdminId?: string;
  requesterName: string;
  requesterEmail?: string;
  subject: string;
  description: string;
  category: SupportCaseCategory;
  priority: SupportCasePriority;
  technicalContext: SupportTechnicalContext;
  attachment?: File | null;
}): Promise<SupportApiResult<SupportCase>> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const authUser = authData?.user;
  if (authError || !authUser) {
    return {
      data: null,
      error: 'Sessão expirada ou usuário não autenticado. Faça login novamente para abrir o chamado.'
    };
  }

  let attachmentPath: string | null = null;
  if (params.attachment) {
    const upload = await uploadSupportAttachment(params.institutionId, params.attachment);
    if (upload.error) {
      return { data: null, error: upload.error };
    }
    attachmentPath = upload.data;
  }

  const sla = computeSupportSlaTargets(params.priority);
  const protocol = generateSupportProtocol();

  const { data, error } = await supabase
    .from('support_cases')
    .insert({
      protocol,
      institution_id: params.institutionId,
      institution_name: params.institutionName || null,
      requester_user_id: authUser.id,
      requester_admin_id: params.requesterAdminId || null,
      requester_name: params.requesterName || 'Servidor',
      requester_email: params.requesterEmail || authUser.email || null,
      subject: params.subject.trim(),
      description: params.description.trim(),
      category: params.category,
      priority: params.priority,
      status: 'aberto',
      module: params.technicalContext.module,
      route_url: params.technicalContext.routeUrl,
      app_version: params.technicalContext.appVersion,
      browser_info: params.technicalContext.browserInfo,
      last_error: sanitizeTechnicalText(params.technicalContext.lastError) || null,
      attachment_path: attachmentPath,
      sla_first_response_due_at: sla.firstResponseDueAt,
      sla_resolution_due_at: sla.resolutionDueAt
    })
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportCases:createSupportCase', error);
    return {
      data: null,
      error: 'Não foi possível registrar o chamado no momento. Verifique sua conexão e tente novamente.'
    };
  }

  return { data: data as SupportCase, error: null };
}

export async function fetchMySupportCases(
  institutionId?: string
): Promise<SupportApiResult<SupportCase[]>> {
  let query = supabase
    .from('support_cases')
    .select('*')
    .order('updated_at', { ascending: false });

  if (institutionId) {
    query = query.eq('institution_id', institutionId);
  }

  const { data, error } = await query;
  if (error) {
    reportError('supportCases:fetchMySupportCases', error);
    return {
      data: null,
      error: 'Não foi possível carregar seus chamados. Tente atualizar a página.'
    };
  }
  return { data: (data || []) as SupportCase[], error: null };
}

export async function fetchCaseMessages(
  caseId: string
): Promise<SupportApiResult<SupportCaseMessage[]>> {
  const { data, error } = await supabase
    .from('support_messages')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: true });

  if (error) {
    reportError('supportCases:fetchCaseMessages', error);
    return {
      data: null,
      error: 'Não foi possível carregar as mensagens deste chamado.'
    };
  }
  return { data: (data || []) as SupportCaseMessage[], error: null };
}

export async function sendCaseMessage(params: {
  caseId: string;
  institutionId: string;
  senderName: string;
  senderType?: 'user' | 'agent' | 'system';
  content: string;
  attachment?: File | null;
}): Promise<SupportApiResult<SupportCaseMessage>> {
  let attachmentPath: string | null = null;
  if (params.attachment) {
    const upload = await uploadSupportAttachment(params.institutionId, params.attachment);
    if (upload.error) {
      return { data: null, error: upload.error };
    }
    attachmentPath = upload.data;
  }

  const trimmed = params.content.trim();
  const { data, error } = await supabase
    .from('support_messages')
    .insert({
      case_id: params.caseId,
      institution_id: params.institutionId,
      sender_type: params.senderType || 'user',
      sender_name: params.senderName || 'Servidor',
      content: trimmed || 'Anexo enviado',
      attachment_path: attachmentPath
    })
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportCases:sendCaseMessage', error);
    return {
      data: null,
      error: 'Não foi possível enviar sua mensagem. Tente novamente.'
    };
  }

  return { data: data as SupportCaseMessage, error: null };
}

export async function rateSupportCase(params: {
  caseId: string;
  rating: number;
  ratingComment?: string;
}): Promise<SupportApiResult<SupportCase>> {
  const { data, error } = await supabase
    .from('support_cases')
    .update({
      status: 'fechado',
      rating: params.rating,
      rating_comment: params.ratingComment?.trim() || null
    })
    .eq('id', params.caseId)
    .select('*')
    .single();

  if (error || !data) {
    if (error) reportError('supportCases:rateSupportCase', error);
    return {
      data: null,
      error: 'Não foi possível registrar sua avaliação agora. Tente novamente.'
    };
  }
  return { data: data as SupportCase, error: null };
}

export function subscribeToCaseMessages(
  caseId: string,
  onInsert: (msg: SupportCaseMessage) => void
): () => void {
  const channel = supabase
    .channel(`support-messages-${caseId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'support_messages',
        filter: `case_id=eq.${caseId}`
      },
      (payload) => {
        if (payload.new) {
          onInsert(payload.new as SupportCaseMessage);
        }
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
