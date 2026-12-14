import type { IncomingMessage, ServerResponse } from 'node:http';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimitAsync, resolveAllowedOrigin } from './_utils/security.js';

function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers?.['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd || req.socket?.remoteAddress || 'unknown';
  return String(raw).split(',')[0].trim().slice(0, 64) || 'unknown';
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

function extractCodeFromUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    return (
      parsed.searchParams.get('codigo') ||
      parsed.searchParams.get('hash') ||
      parsed.searchParams.get('code') ||
      ''
    )
      .trim()
      .toUpperCase();
  } catch {
    return '';
  }
}

export default async function handler(
  req: IncomingMessage,
  res: VercelLikeResponse
): Promise<void> {
  const allowedOrigin = resolveAllowedOrigin(
    typeof req.headers?.origin === 'string' ? req.headers.origin : null
  );
  if (typeof res.setHeader === 'function') {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }

  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Método não permitido.' });
    return;
  }

  const ip = getClientIp(req);
  if (!(await checkRateLimitAsync(`verify-certificate:${ip}`, 20, 60_000))) {
    sendJson(res, 429, { error: 'Muitas consultas em sequência. Aguarde um minuto e tente novamente.' });
    return;
  }

  const code = extractCodeFromUrl(req.url);
  if (code.length < 4 || code.length > 80) {
    sendJson(res, 400, { error: 'Informe um código de autenticidade válido.' });
    return;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceRoleKey) {
    sendJson(res, 500, { error: 'Serviço de validação temporariamente indisponível.' });
    return;
  }

  try {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const currentYear = new Date().getFullYear();
    const candidates = [code];
    if (!code.startsWith('CERT-') && !code.startsWith('DECL-')) {
      candidates.push(`CERT-${code}`, `CERT-${currentYear}-${code}`, `DECL-${currentYear}-${code}`);
    }

    for (const candidate of candidates) {
      const { data, error } = await adminClient.rpc('verify_issued_certificate', {
        p_validation_hash: candidate
      });

      if (error) {
        if (error.code === 'P0001') {
          sendJson(res, 429, { error: 'Muitas consultas em sequência. Aguarde um minuto e tente novamente.' });
          return;
        }
        sendJson(res, 500, { error: 'Não foi possível consultar o certificado no momento.' });
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (row) {
        sendJson(res, 200, { certificate: row });
        return;
      }
    }

    sendJson(res, 404, { error: 'Documento não localizado com este código de autenticidade.' });
  } catch (err) {
    console.error('[api/verify-certificate] Erro interno:', err instanceof Error ? err.name : 'Error');
    sendJson(res, 500, { error: 'Erro interno ao validar certificado.' });
  }
}
