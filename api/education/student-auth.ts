import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import {
  checkRateLimitAsync,
  isPayloadTooLarge,
  resolveAllowedOrigin,
} from '../_utils/security.js';

const MAX_BODY_BYTES = 8_192;

interface StudentAuthBody {
  action?: 'login';
  cpf?: string;
  birthDate?: string;
  institutionId?: string;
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

function normalizeBirthDateIso(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

function buildSyntheticStudentEmail(studentId: string, institutionId: string): string {
  const safeId = studentId.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
  const safeInst = institutionId.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${safeId}.${safeInst || 'inst1'}@alunos.gestao360.app`;
}

function deriveInternalAuthPassword(studentId: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`gestao360-student-cpf-v2:${studentId}`)
    .digest('hex')
    .slice(0, 48);
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<StudentAuthBody> {
  if (req.body && typeof req.body === 'object') {
    if (isPayloadTooLarge(req.body, MAX_BODY_BYTES)) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return req.body as StudentAuthBody;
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
  return raw ? (JSON.parse(raw) as StudentAuthBody) : {};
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
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    sendJson(res, 500, { error: 'Serviço de acesso do aluno temporariamente indisponível.', stage: 'env' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const cleanCpf = (body.cpf || '').replace(/\D/g, '');
    const birthDateIso = normalizeBirthDateIso(body.birthDate);

    if (cleanCpf.length !== 11 || !birthDateIso) {
      sendJson(res, 400, { error: 'Informe o CPF completo (11 dígitos) e a data de nascimento do aluno.' });
      return;
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const ip = getClientIp(req);
    const allowedRate = await checkRateLimitAsync(`student-portal-login:${ip}`, 15, 300_000);
    if (!allowedRate) {
      sendJson(res, 429, {
        error: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
      });
      return;
    }

    // Busca no servidor (service_role) por data de nascimento e valida CPF normalizado (com ou sem máscara)
    let studentQuery = adminClient
      .from('education_students')
      .select('*')
      .eq('birth_date', birthDateIso);

    if (body.institutionId) {
      studentQuery = studentQuery.eq('institution_id', body.institutionId);
    }

    const { data: candidates, error: queryErr } = await studentQuery;
    if (queryErr) {
      console.error('[education/student-auth] query education_students:', queryErr.code || 'error');
      sendJson(res, 500, { error: 'Erro ao consultar dados do aluno [query].', stage: 'query' });
      return;
    }

    const matched = (candidates || []).find(
      (row) => String(row.cpf || '').replace(/\D/g, '') === cleanCpf
    );

    if (!matched) {
      sendJson(res, 401, {
        error: 'Aluno não encontrado. Confira o CPF e a data de nascimento informados.'
      });
      return;
    }

    const student = {
      id: String(matched.id),
      user_id: matched.user_id ? String(matched.user_id) : null,
      institution_id: String(matched.institution_id || 'inst_1'),
      name: String(matched.name || 'Aluno'),
      enrollment_code: String(matched.enrollment_code || ''),
      class_name: String(matched.class_name || ''),
      level: Number(matched.level || 1),
      title: String(matched.title || 'Explorador Aprendiz'),
      xp: Number(matched.xp || 0),
      coins: Number(matched.coins || 0),
      streak: Number(matched.streak_count || matched.streak || 0)
    };

    const syntheticEmail = buildSyntheticStudentEmail(student.id, student.institution_id);
    const derivedPassword = deriveInternalAuthPassword(student.id, serviceRoleKey);
    let authUserId = student.user_id || null;

    if (!authUserId) {
      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: syntheticEmail,
        password: derivedPassword,
        email_confirm: true,
        user_metadata: {
          role: 'student',
          student_id: student.id,
          institution_id: student.institution_id,
          name: student.name
        }
      });

      if (!createErr && created?.user) {
        authUserId = created.user.id;
      } else {
        for (let page = 1; page <= 10; page += 1) {
          const { data: listData } = await adminClient.auth.admin.listUsers({
            page,
            perPage: 200
          });
          const batch = (listData?.users || []) as Array<{ id: string; email?: string }>;
          const found = batch.find((u) => (u.email || '').toLowerCase() === syntheticEmail);
          if (found) {
            authUserId = found.id;
            break;
          }
          if (batch.length < 200) break;
        }
      }

      if (authUserId) {
        await adminClient
          .from('education_students')
          .update({ user_id: authUserId })
          .eq('id', student.id);
      }
    }

    if (!authUserId) {
      sendJson(res, 500, { error: 'Não foi possível preparar a sessão do aluno [create_user].', stage: 'create_user' });
      return;
    }

    await adminClient.auth.admin.updateUserById(authUserId, {
      email: syntheticEmail,
      password: derivedPassword,
      email_confirm: true
    });

    const sessionClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: signInData, error: signInErr } = await sessionClient.auth.signInWithPassword({
      email: syntheticEmail,
      password: derivedPassword
    });

    if (signInErr || !signInData?.session) {
      console.error('[education/student-auth] signInWithPassword falhou:', signInErr?.status || signInErr?.code || 'error');
      sendJson(res, 500, { error: 'Não foi possível iniciar a sessão do aluno [sign_in].', stage: 'sign_in' });
      return;
    }

    sendJson(res, 200, {
      access_token: signInData.session.access_token,
      refresh_token: signInData.session.refresh_token,
      student
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'Payload excede o limite permitido.' });
      return;
    }
    console.error('[education/student-auth] Erro interno:', err instanceof Error ? err.name : 'unknown');
    sendJson(res, 500, { error: 'Erro interno na autenticação do aluno.', stage: 'unexpected' });
  }
}
