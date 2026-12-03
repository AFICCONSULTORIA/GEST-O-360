import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';

type StudentAuthAction = 'login' | 'change_pin' | 'provision';

interface StudentAuthBody {
  action?: StudentAuthAction;
  enrollmentCode?: string;
  pin?: string;
  newPin?: string;
  studentId?: string;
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

function buildSyntheticStudentEmail(enrollmentCode: string, institutionId: string): string {
  const safeCode = enrollmentCode.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  // Domínios de e-mail não aceitam underscore (_); remove qualquer caractere fora de [a-z0-9]
  const safeInst = institutionId.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${safeCode}@alunos.${safeInst || 'inst1'}.local`;
}

function deriveInternalAuthPassword(studentId: string, pin: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`gestao360-student-v1:${studentId}:${pin.trim()}`)
    .digest('hex')
    .slice(0, 48);
}

function generateNumericPin(digits = 6): string {
  let out = '';
  const bytes = crypto.randomBytes(digits);
  for (let i = 0; i < digits; i += 1) {
    out += String(bytes[i] % 10);
  }
  return out;
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<StudentAuthBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body as StudentAuthBody;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as StudentAuthBody) : {};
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
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    sendJson(res, 500, { error: 'Serviço de acesso do aluno temporariamente indisponível.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const action = body.action;
    if (!action || !['login', 'change_pin', 'provision'].includes(action)) {
      sendJson(res, 400, { error: 'Ação inválida.' });
      return;
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    if (action === 'login') {
      const ip = getClientIp(req);
      const { data: allowedRate } = await adminClient.rpc('check_public_rpc_rate_limit', {
        p_action: 'student_portal_login',
        p_identifier: ip,
        p_max_attempts: 12,
        p_window_seconds: 300
      });
      if (allowedRate === false) {
        sendJson(res, 429, {
          error: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
        });
        return;
      }

      const code = (body.enrollmentCode || '').trim().toUpperCase();
      const pin = (body.pin || '').trim();
      if (!code || pin.length < 4) {
        sendJson(res, 400, { error: 'Informe a matrícula e o PIN/senha do aluno.' });
        return;
      }

      const { data: studentData, error: verifyErr } = await adminClient.rpc(
        'verify_student_pin_login',
        {
          p_enrollment_code: code,
          p_pin: pin,
          p_institution_id: body.institutionId || null
        }
      );

      if (verifyErr || !studentData) {
        sendJson(res, 401, {
          error: 'Matrícula ou PIN incorreto. Procure a secretaria da escola se precisar de um novo PIN.'
        });
        return;
      }

      const student = studentData as {
        id: string;
        user_id?: string | null;
        institution_id: string;
        name: string;
        enrollment_code: string;
        class_name: string;
        level: number;
        title: string;
        xp: number;
        coins: number;
        streak: number;
        must_change_pin: boolean;
      };

      const syntheticEmail = buildSyntheticStudentEmail(
        student.enrollment_code,
        student.institution_id
      );
      const derivedPassword = deriveInternalAuthPassword(student.id, pin, serviceRoleKey);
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
          if (createErr) {
            console.error('[education/student-auth] createUser fallback:', createErr.status || createErr.code || 'error');
          }
          // Caso o e-mail sintético já exista no Auth, localiza e sincroniza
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
        sendJson(res, 500, { error: 'Não foi possível preparar a sessão do aluno.' });
        return;
      }

      const { error: updAuthErr } = await adminClient.auth.admin.updateUserById(authUserId, {
        email: syntheticEmail,
        password: derivedPassword,
        email_confirm: true
      });
      if (updAuthErr) {
        console.error('[education/student-auth] updateUserById falhou:', updAuthErr.status || updAuthErr.code || 'error');
      }

      const sessionClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false }
      });
      const { data: signInData, error: signInErr } = await sessionClient.auth.signInWithPassword({
        email: syntheticEmail,
        password: derivedPassword
      });

      if (signInErr || !signInData?.session) {
        console.error('[education/student-auth] signInWithPassword falhou:', signInErr?.status || signInErr?.code || 'error');
        sendJson(res, 500, { error: 'Não foi possível iniciar a sessão do aluno.' });
        return;
      }

      sendJson(res, 200, {
        access_token: signInData.session.access_token,
        refresh_token: signInData.session.refresh_token,
        mustChangePin: Boolean(student.must_change_pin),
        student
      });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      sendJson(res, 401, { error: 'Autenticação obrigatória.' });
      return;
    }

    const { data: actorData, error: actorErr } = await adminClient.auth.getUser(token);
    const actor = actorData?.user;
    if (actorErr || !actor) {
      sendJson(res, 401, { error: 'Sessão inválida ou expirada.' });
      return;
    }

    if (action === 'change_pin') {
      const newPin = (body.newPin || '').trim();
      if (newPin.length < 4 || newPin.length > 32) {
        sendJson(res, 400, { error: 'O novo PIN deve ter entre 4 e 32 caracteres.' });
        return;
      }

      const { data: studentRow } = await adminClient
        .from('education_students')
        .select('id, user_id')
        .eq('user_id', actor.id)
        .maybeSingle();

      if (!studentRow) {
        sendJson(res, 403, { error: 'Perfil de aluno não vinculado à sessão atual.' });
        return;
      }

      const { error: hashErr } = await adminClient.rpc('set_student_pin_hash', {
        p_student_id: studentRow.id,
        p_pin: newPin,
        p_must_change: false
      });

      if (hashErr) {
        sendJson(res, 500, { error: 'Não foi possível atualizar o PIN do aluno.' });
        return;
      }

      const derivedPassword = deriveInternalAuthPassword(studentRow.id, newPin, serviceRoleKey);
      await adminClient.auth.admin.updateUserById(actor.id, { password: derivedPassword });

      sendJson(res, 200, { ok: true });
      return;
    }

    if (action === 'provision') {
      const actorEmail = (actor.email || '').trim().toLowerCase();
      const { data: adminProfile } = await adminClient
        .from('admin_users')
        .select('institution_id, status')
        .ilike('email', actorEmail)
        .eq('status', 'Ativo')
        .maybeSingle();

      const { data: staffProfile } = !adminProfile
        ? await adminClient
            .from('edu_staff')
            .select('institution_id, status')
            .or(`user_id.eq.${actor.id},email.ilike.${actorEmail}`)
            .eq('status', 'active')
            .maybeSingle()
        : { data: null };

      const allowedInst = adminProfile?.institution_id || staffProfile?.institution_id;
      if (!allowedInst || !body.studentId) {
        sendJson(res, 403, { error: 'Apenas gestores ou educadores podem gerar o PIN inicial do aluno.' });
        return;
      }

      const { data: student } = await adminClient
        .from('education_students')
        .select('id, institution_id, enrollment_code, name')
        .eq('id', body.studentId)
        .eq('institution_id', allowedInst)
        .maybeSingle();

      if (!student) {
        sendJson(res, 404, { error: 'Aluno não encontrado nesta instituição.' });
        return;
      }

      const initialPin =
        body.pin && body.pin.trim().length >= 4 ? body.pin.trim() : generateNumericPin(6);
      const { error: pinErr } = await adminClient.rpc('set_student_pin_hash', {
        p_student_id: student.id,
        p_pin: initialPin,
        p_must_change: true
      });

      if (pinErr) {
        sendJson(res, 500, { error: 'Não foi possível gerar o PIN inicial do aluno.' });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        studentId: student.id,
        enrollmentCode: student.enrollment_code,
        initialPin
      });
    }
  } catch (err) {
    console.error('[education/student-auth] Erro interno:', err instanceof Error ? err.name : 'unknown');
    sendJson(res, 500, { error: 'Erro interno na autenticação do aluno.' });
  }
}
