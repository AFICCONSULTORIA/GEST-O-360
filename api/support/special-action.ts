import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';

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
    return req.body as SpecialActionBody;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as SpecialActionBody) : {};
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: VercelLikeResponse
): Promise<void> {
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

    // 2. Valida sessão assistida Nível 4 ativa e não expirada para o autor nesta prefeitura
    const { data: sessionRow, error: sessErr } = await adminClient
      .from('support_sessions')
      .select('id, institution_id, agent_user_id, level, status, expires_at, authorized_by_user_id')
      .eq('id', sessionId)
      .eq('institution_id', institutionId)
      .eq('agent_user_id', actor.id)
      .eq('status', 'active')
      .maybeSingle();

    if (
      sessErr ||
      !sessionRow ||
      sessionRow.level < 4 ||
      !sessionRow.expires_at ||
      new Date(sessionRow.expires_at).getTime() <= Date.now()
    ) {
      sendJson(res, 403, {
        error: 'Ação bloqueada: exige sessão assistida Nível 4 ativa e autorizada pelo administrador.'
      });
      return;
    }

    // 3. Confirma que o alvo pertence à mesma prefeitura e NÃO é Super Admin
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
      const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers();
      if (listErr || !listData) {
        sendJson(res, 500, { error: 'Não foi possível localizar a conta de autenticação.' });
        return;
      }
      const authUsers = listData.users as Array<{ id: string; email?: string }>;
      const authTarget = authUsers.find(
        (u) => (u.email || '').trim().toLowerCase() === cleanTargetEmail
      );
      if (!authTarget) {
        sendJson(res, 404, { error: 'Conta de autenticação não encontrada para o e-mail informado.' });
        return;
      }
      temporaryPassword = generateStrongTemporaryPassword();
      const { error: resetErr } = await adminClient.auth.admin.updateUserById(authTarget.id, {
        password: temporaryPassword
      });
      if (resetErr) {
        sendJson(res, 500, { error: 'Não foi possível redefinir a senha do usuário.' });
        return;
      }
    }

    // 4. Registra auditoria imutável em support_audit (NUNCA grava senha)
    await adminClient.from('support_audit').insert({
      session_id: sessionId,
      case_id: caseId || null,
      institution_id: institutionId,
      actor_user_id: actor.id,
      actor_email: (actor.email || '').toLowerCase(),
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

    sendJson(res, 200, {
      success: true,
      action,
      ...(temporaryPassword ? { temporaryPassword } : {})
    });
  } catch (err) {
    console.error('[api/support/special-action] Erro interno:', err instanceof Error ? err.name : 'Error');
    sendJson(res, 500, { error: 'Erro interno ao executar ação especial de suporte.' });
  }
}
