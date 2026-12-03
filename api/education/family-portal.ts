import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';

type FamilyAction = 'activate' | 'login' | 'logout' | 'portal' | 'acknowledge';

interface FamilyPortalBody {
  action?: FamilyAction;
  activationCode?: string;
  childCpf?: string;
  guardianName?: string;
  guardianCpf?: string;
  pin?: string;
  phone?: string;
  institutionId?: string;
  deviceLabel?: string;
  sessionToken?: string;
  studentId?: string;
  announcementId?: string;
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

function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd || req.socket?.remoteAddress || 'unknown';
  return String(raw).split(',')[0].trim().slice(0, 64) || 'unknown';
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<FamilyPortalBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body as FamilyPortalBody;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as FamilyPortalBody) : {};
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
    sendJson(res, 500, { error: 'Portal da Família temporariamente indisponível.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const action = body.action;
    if (!action || !['activate', 'login', 'logout', 'portal', 'acknowledge'].includes(action)) {
      sendJson(res, 400, { error: 'Ação inválida.' });
      return;
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const ip = getClientIp(req);

    if (action === 'activate' || action === 'login') {
      const { data: allowedRate } = await adminClient.rpc('check_public_rpc_rate_limit', {
        p_action: `family_portal_${action}`,
        p_identifier: ip,
        p_max_attempts: 10,
        p_window_seconds: 300
      });
      if (allowedRate === false) {
        sendJson(res, 429, {
          error: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
        });
        return;
      }
    }

    if (action === 'activate') {
      const { data, error } = await adminClient.rpc('activate_guardian_access', {
        p_activation_code: body.activationCode || '',
        p_child_cpf: body.childCpf || '',
        p_guardian_name: body.guardianName || '',
        p_guardian_cpf: body.guardianCpf || '',
        p_pin: body.pin || '',
        p_phone: body.phone || null,
        p_device_label: body.deviceLabel || null
      });

      if (error || !data) {
        sendJson(res, 403, {
          error: 'Não foi possível ativar o acesso. Confira o código entregue pela escola e o CPF da criança.'
        });
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    if (action === 'login') {
      const { data, error } = await adminClient.rpc('login_guardian_session', {
        p_guardian_cpf: body.guardianCpf || '',
        p_pin: body.pin || '',
        p_institution_id: body.institutionId || null,
        p_device_label: body.deviceLabel || null
      });

      if (error || !data) {
        sendJson(res, 401, {
          error: 'CPF ou PIN incorreto. Caso seja seu primeiro acesso, use o código de ativação da escola.'
        });
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    if (action === 'logout') {
      if (body.sessionToken) {
        await adminClient.rpc('revoke_guardian_session', {
          p_session_token: body.sessionToken
        });
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    if (action === 'portal') {
      if (!body.sessionToken || !body.studentId) {
        sendJson(res, 401, { error: 'Sessão expirada ou aluno não informado.' });
        return;
      }
      const { data, error } = await adminClient.rpc('get_guardian_student_portal', {
        p_session_token: body.sessionToken,
        p_student_id: body.studentId
      });

      if (error || !data) {
        sendJson(res, 403, {
          error: 'Sessão expirada ou acesso não autorizado para este aluno.'
        });
        return;
      }
      sendJson(res, 200, data);
      return;
    }

    if (action === 'acknowledge') {
      if (!body.sessionToken || !body.studentId || !body.announcementId) {
        sendJson(res, 400, { error: 'Parâmetros obrigatórios ausentes para confirmar leitura.' });
        return;
      }
      const { data, error } = await adminClient.rpc('acknowledge_guardian_announcement', {
        p_session_token: body.sessionToken,
        p_student_id: body.studentId,
        p_announcement_id: body.announcementId
      });

      if (error || !data) {
        sendJson(res, 403, {
          error: 'Não foi possível registrar o ciente. Verifique se sua sessão ainda está ativa.'
        });
        return;
      }
      sendJson(res, 200, data);
      return;
    }
  } catch (err) {
    console.error('[education/family-portal] Erro interno:', err instanceof Error ? err.name : 'unknown');
    sendJson(res, 500, { error: 'Erro interno no Portal da Família. Tente novamente.' });
  }
}
