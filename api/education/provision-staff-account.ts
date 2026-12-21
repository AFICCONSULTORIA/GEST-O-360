import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import {
  checkRateLimitAsync,
  isPayloadTooLarge,
  resolveAllowedOrigin,
} from '../_utils/security.js';

const MAX_BODY_BYTES = 16_384;
const ALLOWED_PROVISIONER_ROLES = new Set([
  'super admin',
  'super_admin',
  'superadmin',
  'admin',
  'administrador',
  'prefeito',
  'secretario',
  'secretário',
  'secretario de educacao',
  'secretário de educação',
  'diretor',
  'diretor escolar',
  'coordenador',
  'coordenador pedagogico',
  'coordenador pedagógico',
  'gestor',
  'gestor escolar',
]);

function normalizeRole(role?: string | null): string {
  return String(role || '').trim().toLowerCase();
}

function isSuperAdminRole(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'super admin' || r === 'super_admin' || r === 'superadmin';
}

function canProvisionStaff(role?: string | null): boolean {
  const r = normalizeRole(role);
  if (!r) return false;
  if (ALLOWED_PROVISIONER_ROLES.has(r)) return true;
  return (
    r.includes('admin') ||
    r.includes('diretor') ||
    r.includes('coordenador') ||
    r.includes('secretar') ||
    r.includes('gestor')
  );
}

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
    if (isPayloadTooLarge(req.body, MAX_BODY_BYTES)) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return req.body as ProvisionStaffBody;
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
  return raw ? (JSON.parse(raw) as ProvisionStaffBody) : {};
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

    if (!adminProfile || !canProvisionStaff(adminProfile.role)) {
      sendJson(res, 403, { error: 'Apenas gestores autorizados podem provisionar contas de educadores.' });
      return;
    }

    if (!(await checkRateLimitAsync(`provision-staff:${actor.id}`, 15, 60_000))) {
      sendJson(res, 429, { error: 'Muitas solicitações de provisionamento. Aguarde um minuto.' });
      return;
    }

    const institutionId = String(adminProfile.institution_id || 'inst_1');
    const actorIsSuper = isSuperAdminRole(adminProfile.role);

    // Proteção contra Account Takeover cross-tenant / escalação para Super Admin:
    // Verifica se o e-mail alvo pertence a um usuário administrativo de outra instituição ou Super Admin.
    const { data: existingAdminTarget } = await adminClient
      .from('admin_users')
      .select('id, institution_id, role')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (existingAdminTarget) {
      if (isSuperAdminRole(existingAdminTarget.role) && !actorIsSuper) {
        sendJson(res, 403, { error: 'Operação não permitida para este e-mail.' });
        return;
      }
      const targetInst = String(existingAdminTarget.institution_id || '').trim();
      if (!actorIsSuper && targetInst && targetInst !== institutionId) {
        sendJson(res, 403, { error: 'Acesso negado: e-mail pertence a outra instituição.' });
        return;
      }
    }

    // Confirma que o educador alvo pertence à mesma instituição (evita alteração arbitrária de contas)
    let staffQuery = adminClient
      .from('edu_staff')
      .select('id, institution_id, email')
      .eq('institution_id', institutionId);
    if (body.staffId) {
      staffQuery = staffQuery.eq('id', body.staffId);
    } else {
      staffQuery = staffQuery.ilike('email', cleanEmail);
    }
    const { data: staffRecord } = await staffQuery.maybeSingle();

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
      const batch = listData.users as Array<{ id: string; email?: string; user_metadata?: Record<string, unknown> }>;
      const existing = batch.find((u) => (u.email || '').trim().toLowerCase() === cleanEmail);
      if (existing) {
        // Garante isolamento multi-tenant também pelos metadados da conta Auth
        const existingInst = String(existing.user_metadata?.institution_id || '').trim();
        if (!actorIsSuper && existingInst && existingInst !== institutionId) {
          sendJson(res, 403, { error: 'Acesso negado: conta pertence a outra instituição.' });
          return;
        }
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
        app_metadata: {
          role: staffRole,
          edu_institution_id: institutionId
        },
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
      if (!staffRecord && !actorIsSuper) {
        sendJson(res, 403, {
          error: 'Não é permitido redefinir senha de uma conta que não está vinculada ao quadro de educadores desta instituição.'
        });
        return;
      }
      const { error: updPassErr } = await adminClient.auth.admin.updateUserById(authUserId, {
        password: chosenPassword,
        app_metadata: {
          role: staffRole,
          edu_institution_id: institutionId
        }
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
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' });
      return;
    }
    console.error('[education/provision-staff-account] Erro interno:', err instanceof Error ? err.name : 'unknown');
    sendJson(res, 500, { error: 'Erro interno ao provisionar acesso do educador.' });
  }
}
