import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';

interface ProvisionStaffBody {
  staffId?: string;
  email?: string;
  name?: string;
  role?: 'teacher' | 'coordinator';
  password?: string;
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

function generateStrongInitialPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<ProvisionStaffBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body as ProvisionStaffBody;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as ProvisionStaffBody) : {};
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
    sendJson(res, 500, { error: 'Serviço de provisionamento temporariamente indisponível.' });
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
    const cleanEmail = (body.email || '').trim().toLowerCase();
    const cleanName = (body.name || '').trim();
    const staffRole = body.role === 'coordinator' ? 'coordinator' : 'teacher';

    if (!cleanEmail || !cleanEmail.includes('@') || !cleanName) {
      sendJson(res, 400, { error: 'Informe nome e e-mail válido do educador.' });
      return;
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: actorData, error: actorErr } = await adminClient.auth.getUser(token);
    const actor = actorData?.user;
    if (actorErr || !actor) {
      sendJson(res, 401, { error: 'Sessão inválida ou expirada.' });
      return;
    }

    const actorEmail = (actor.email || '').trim().toLowerCase();
    const { data: adminProfile } = await adminClient
      .from('admin_users')
      .select('institution_id, role, status')
      .ilike('email', actorEmail)
      .eq('status', 'Ativo')
      .maybeSingle();

    if (!adminProfile) {
      sendJson(res, 403, { error: 'Apenas gestores autorizados podem provisionar contas de educadores.' });
      return;
    }

    const institutionId = String(adminProfile.institution_id || 'inst_1');
    const chosenPassword =
      body.password && body.password.trim().length >= 8
        ? body.password.trim()
        : generateStrongInitialPassword();
    let authUserId: string | null = null;
    let temporaryPassword: string | undefined;

    // Procura se já existe conta no Supabase Auth para este e-mail (paginado)
    for (let page = 1; page <= 10; page += 1) {
      const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
        page,
        perPage: 200
      });
      if (listErr || !listData) break;
      const batch = listData.users as Array<{ id: string; email?: string }>;
      const existing = batch.find((u) => (u.email || '').trim().toLowerCase() === cleanEmail);
      if (existing) {
        authUserId = existing.id;
        break;
      }
      if (batch.length < 200) break;
    }

    if (!authUserId) {
      const { data: createdUser, error: createErr } = await adminClient.auth.admin.createUser({
        email: cleanEmail,
        password: chosenPassword,
        email_confirm: true,
        user_metadata: {
          name: cleanName,
          role: staffRole,
          institution_id: institutionId
        }
      });

      if (createErr || !createdUser?.user) {
        sendJson(res, 500, { error: 'Não foi possível criar a conta de acesso do educador.' });
        return;
      }
      authUserId = createdUser.user.id;
      temporaryPassword = chosenPassword;
    } else if (body.password && body.password.trim().length >= 8) {
      const { error: updPassErr } = await adminClient.auth.admin.updateUserById(authUserId, {
        password: chosenPassword
      });
      if (updPassErr) {
        sendJson(res, 500, { error: 'Não foi possível atualizar a senha de acesso do educador.' });
        return;
      }
      temporaryPassword = chosenPassword;
    }

    // Vincula user_id em edu_staff sem gravar senha em tabela
    if (body.staffId) {
      await adminClient
        .from('edu_staff')
        .update({ user_id: authUserId })
        .eq('id', body.staffId)
        .eq('institution_id', institutionId);
    } else {
      await adminClient
        .from('edu_staff')
        .update({ user_id: authUserId })
        .ilike('email', cleanEmail)
        .eq('institution_id', institutionId);
    }

    sendJson(res, 200, {
      ok: true,
      userId: authUserId,
      temporaryPassword
    });
  } catch (err) {
    console.error('[education/provision-staff-account] Erro interno:', err instanceof Error ? err.name : 'unknown');
    sendJson(res, 500, { error: 'Erro interno ao provisionar acesso do educador.' });
  }
}
