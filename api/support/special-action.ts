import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import {
  checkRateLimitAsync,
  isPayloadTooLarge,
  resolveAllowedOrigin,
} from '../_utils/security.js';

const MAX_BODY_BYTES = 16_384;

type SpecialActionType = 'unlock_user' | 'reset_user_password';

interface SpecialActionBody {
  sessionId?: string;
  caseId?: string;
  institutionId?: string;
  action?: SpecialActionType;
  targetEmail?: string;
  reason?: string;
}

interface VercelLikeResponse extends ServerResponse {
  status?: (code: number) => VercelLikeResponse;
  json?: (payload: unknown) => void;
}

function sendJson(res: VercelLikeResponse, statusCode: number, payload: unknown): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(statusCode).json(payload);
    return;
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function generateStrongTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const bytes = crypto.randomBytes(14);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<SpecialActionBody> {
  if (req.body && typeof req.body === 'object') {
    if (isPayloadTooLarge(req.body, MAX_BODY_BYTES)) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return req.body as SpecialActionBody;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as SpecialActionBody) : {};
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: VercelLikeResponse
): Promise<void> {
  const allowedOrigin = resolveAllowedOrigin(
    typeof req.headers?.origin === 'string' ? req.headers.origin : null
  );
  if (typeof res.setHeader === 'function') {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceRoleKey) {
    sendJson(res, 500, { error: 'Serviço de suporte temporariamente indisponível.' });
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    sendJson(res, 401, { error: 'Autenticação obrigatória.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const { sessionId, caseId, institutionId, action, targetEmail, reason } = body;

    if (
      !sessionId ||
      !caseId ||
      !institutionId ||
      !targetEmail ||
      !reason?.trim() ||
      (action !== 'unlock_user' && action !== 'reset_user_password')
    ) {
      sendJson(res, 400, { error: 'Parâmetros obrigatórios ausentes ou ação inválida.' });
      return;
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // 1. Identifica o autor exclusivamente pelo token JWT
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    const actor = userData?.user;
    if (userErr || !actor) {
      sendJson(res, 401, { error: 'Token de sessão inválido ou expirado.' });
      return;
    }

    // 2. Rate limit distribuído por autor (máx. 10 ações especiais a cada 5 min)
    const allowedRate = await checkRateLimitAsync(`support-special-action:${actor.id}`, 10, 300_000);
    if (!allowedRate) {
      sendJson(res, 429, {
        error: 'Muitas ações especiais em sequência. Aguarde alguns minutos e tente novamente.'
      });
      return;
    }

    // 3. Revalida papel do autor: exige Supervisor ativo em support_agents com acesso à prefeitura
    const actorEmail = (actor.email || '').trim().toLowerCase();
    const { data: agentRow } = await adminClient
      .from('support_agents')
      .select('id, role, status, allowed_institution_ids')
      .eq('status', 'ativo')
      .eq('role', 'supervisor')
      .or(actorEmail ? `user_id.eq.${actor.id},email.ilike.${actorEmail}` : `user_id.eq.${actor.id}`)
      .maybeSingle();

    const allowedInsts = Array.isArray(agentRow?.allowed_institution_ids)
      ? (agentRow.allowed_institution_ids as string[])
      : [];
    const agentAllowedForInst =
      Boolean(agentRow) && (allowedInsts.length === 0 || allowedInsts.includes(institutionId));

    if (!agentAllowedForInst) {
      sendJson(res, 403, {
        error: 'Ação bloqueada: exige agente supervisor ativo com acesso autorizado a esta prefeitura.'
      });
      return;
    }

    // 4. Valida sessão assistida Nível 4 ativa, ligada ao chamado, não expirada e autorizada por terceiros
    const { data: sessionRow, error: sessErr } = await adminClient
      .from('support_sessions')
      .select('id, case_id, institution_id, agent_user_id, level, status, expires_at, authorized_by_user_id')
      .eq('id', sessionId)
      .eq('case_id', caseId)
      .eq('institution_id', institutionId)
      .eq('agent_user_id', actor.id)
      .eq('status', 'active')
      .maybeSingle();

    if (
      sessErr ||
      !sessionRow ||
      sessionRow.level < 4 ||
      !sessionRow.authorized_by_user_id ||
      sessionRow.authorized_by_user_id === actor.id ||
      !sessionRow.expires_at ||
      new Date(sessionRow.expires_at).getTime() <= Date.now()
    ) {
      sendJson(res, 403, {
        error: 'Ação bloqueada: exige sessão assistida Nível 4 ativa, vinculada ao chamado e autorizada pelo administrador.'
      });
      return;
    }

    // 5. Confirma que o alvo pertence à mesma prefeitura e NÃO é Super Admin
    const cleanTargetEmail = targetEmail.trim().toLowerCase();
    const { data: targetAdmin } = await adminClient
      .from('admin_users')
      .select('id, email, role, status, institution_id')
      .ilike('email', cleanTargetEmail)
      .eq('institution_id', institutionId)
      .maybeSingle();

    if (!targetAdmin) {
      sendJson(res, 404, { error: 'Usuário alvo não encontrado nesta prefeitura.' });
      return;
    }

    const normalizedRole = String(targetAdmin.role || '').trim().toLowerCase();
    if (['super_admin', 'super admin', 'superadmin'].includes(normalizedRole)) {
      sendJson(res, 403, { error: 'Operação proibida sobre contas de Super Admin.' });
      return;
    }

    let temporaryPassword: string | undefined;
    const previousStatus = String(targetAdmin.status || 'Bloqueado');

    if (action === 'unlock_user') {
      const { error: updErr } = await adminClient
        .from('admin_users')
        .update({ status: 'Ativo' })
        .eq('id', targetAdmin.id)
        .eq('institution_id', institutionId);

      if (updErr) {
        sendJson(res, 500, { error: 'Não foi possível desbloquear o usuário.' });
        return;
      }
    } else if (action === 'reset_user_password') {
      // S8: Pagina listUsers para localizar contas além da 1ª página (50 usuários)
      let authTarget: { id: string; email?: string } | undefined;
      for (let page = 1; page <= 10; page += 1) {
        const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
          page,
          perPage: 200
        });
        if (listErr || !listData) {
          sendJson(res, 500, { error: 'Não foi possível localizar a conta de autenticação.' });
          return;
        }
        const batch = listData.users as Array<{ id: string; email?: string }>;
        authTarget = batch.find((u) => (u.email || '').trim().toLowerCase() === cleanTargetEmail);
        if (authTarget || batch.length < 200) break;
      }

      if (!authTarget) {
        sendJson(res, 404, { error: 'Conta de autenticação não encontrada para o e-mail informado.' });
        return;
      }

      temporaryPassword = generateStrongTemporaryPassword();
      const { error: resetErr } = await adminClient.auth.admin.updateUserById(authTarget.id, {
        password: temporaryPassword,
        user_metadata: {
          must_change_password: true,
          password_reset_at: new Date().toISOString()
        }
      });
      if (resetErr) {
        sendJson(res, 500, { error: 'Não foi possível redefinir a senha do usuário.' });
        return;
      }

      // Força troca de senha no próximo login e revoga sessões anteriores (best-effort)
      await adminClient
        .from('admin_users')
        .update({ last_login: 'Nunca' })
        .eq('id', targetAdmin.id)
        .eq('institution_id', institutionId);

      await fetch(
        `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/admin/users/${encodeURIComponent(authTarget.id)}/logout`,
        {
          method: 'POST',
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ scope: 'global' })
        }
      ).catch(() => {});
    }

    // 6. S8: Verifica explicitamente o resultado da auditoria imutável (aborta/reverte se falhar)
    const { error: auditErr } = await adminClient.from('support_audit').insert({
      session_id: sessionId,
      case_id: caseId,
      institution_id: institutionId,
      actor_user_id: actor.id,
      actor_email: actorEmail,
      actor_role: 'supervisor',
      action: action === 'unlock_user' ? 'SPECIAL_UNLOCK_USER' : 'SPECIAL_RESET_PASSWORD',
      module_key: 'special_action',
      target_table: 'admin_users',
      target_record_id: String(targetAdmin.id),
      changed_fields: {
        reason: reason.trim(),
        target_email: cleanTargetEmail,
        ...(action === 'unlock_user' ? { status: 'Ativo' } : { password_reset: true })
      }
    });

    if (auditErr) {
      if (action === 'unlock_user') {
        await adminClient
          .from('admin_users')
          .update({ status: previousStatus })
          .eq('id', targetAdmin.id)
          .eq('institution_id', institutionId);
      }
      sendJson(res, 500, { error: 'Não foi possível registrar a auditoria obrigatória da ação.' });
      return;
    }

    sendJson(res, 200, {
      success: true,
      action,
      ...(temporaryPassword ? { temporaryPassword } : {})
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' });
      return;
    }
    console.error('[api/support/special-action] Erro interno:', err instanceof Error ? err.name : 'Error');
    sendJson(res, 500, { error: 'Erro interno ao executar ação especial de suporte.' });
  }
}
