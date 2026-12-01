import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../api/_utils/security', () => ({
  resolveAllowedOrigin: () => 'https://app.test',
  verifySupabaseAuthHeader: async () => ({ ok: true, userId: 'user-1' }),
  checkRateLimitAsync: async () => true,
  isPayloadTooLarge: () => false
}));

import handler from '../../../../api/drive/files';
import { resetDriveTokenCacheForTests } from '../../../../api/_utils/googleDrive';
import type { NodeResponse } from '../../../../api/_utils/driveHandlerContext';

type CapturedResponse = NodeResponse & { statusCode: number; headers: Record<string, string>; body: unknown };

function makeRes(): CapturedResponse {
  const res: CapturedResponse = {
    statusCode: 0,
    headers: {},
    body: undefined,
    setHeader(n: string, v: string) {
      res.headers[n.toLowerCase()] = v;
      return res;
    },
    status(c: number) {
      res.statusCode = c;
      return res;
    },
    json(p: unknown) {
      res.body = p;
      return res;
    },
    send(p: Buffer | string) {
      res.body = p;
      return res;
    },
    end() {
      return res;
    }
  };
  return res;
}

const DRIVE_ID = 'driveFile_abc123';
const content = Buffer.from('0123456789');

describe('GET /api/drive/files?downloadId&range (download por partes)', () => {
  let calls: Array<{ url: string; headers: Record<string, string> }>;
  let rlsRows: unknown[];

  beforeEach(() => {
    resetDriveTokenCacheForTests();
    process.env.GOOGLE_CLIENT_ID = 'id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    process.env.GOOGLE_DRIVE_REFRESH_TOKEN = 'refresh';
    process.env.SUPABASE_URL = 'https://db.test';
    process.env.SUPABASE_ANON_KEY = 'anon';
    calls = [];
    rlsRows = [{ id: 'row-1', file_name: 'nota.txt', mime_type: 'text/plain', size_bytes: content.length }];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string, init?: RequestInit) => {
        const headers = (init?.headers || {}) as Record<string, string>;
        calls.push({ url: String(input), headers });
        if (String(input).startsWith('https://oauth2.googleapis.com')) {
          return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
        }
        if (String(input).startsWith('https://db.test/rest/v1/institutional_drive_files')) {
          return new Response(JSON.stringify(rlsRows), { status: 200 });
        }
        if (String(input).includes(`/drive/v3/files/${DRIVE_ID}?alt=media`)) {
          const [, a, b] = /bytes=(\d+)-(\d+)/.exec(headers.Range) || [];
          const start = Number(a);
          const end = Math.min(Number(b), content.length - 1);
          return new Response(content.subarray(start, end + 1), {
            status: 206,
            headers: { 'Content-Range': `bytes ${start}-${end}/${content.length}` }
          });
        }
        return new Response('{}', { status: 404 });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('checa RLS e repassa o Range ao Drive, respondendo 206', async () => {
    const res = makeRes();
    await handler(
      { method: 'GET', headers: { authorization: 'Bearer jwt' }, query: { downloadId: DRIVE_ID, range: 'bytes=2-5' } },
      res
    );
    expect(res.statusCode).toBe(206);
    expect(res.headers['content-range']).toBe('bytes 2-5/10');
    expect(String(res.body)).toBe('2345');

    const rlsIdx = calls.findIndex((c) => c.url.startsWith('https://db.test/rest/v1/institutional_drive_files'));
    const driveIdx = calls.findIndex((c) => c.url.includes('alt=media'));
    expect(rlsIdx).toBeGreaterThanOrEqual(0);
    expect(rlsIdx).toBeLessThan(driveIdx);
    expect(calls[rlsIdx].headers.Authorization).toBe('Bearer jwt');
    expect(calls[driveIdx].headers.Range).toBe('bytes=2-5');
  });

  it('nunca pede mais de 4 MB ao Drive por requisição', async () => {
    const res = makeRes();
    await handler(
      { method: 'GET', headers: { authorization: 'Bearer jwt' }, query: { downloadId: DRIVE_ID, range: 'bytes=0-999999999' } },
      res
    );
    const driveCall = calls.find((c) => c.url.includes('alt=media'));
    expect(driveCall?.headers.Range).toBe(`bytes=0-${4 * 1024 * 1024 - 1}`);
  });

  it('nega a parte quando a RLS não retorna o arquivo (outro tenant)', async () => {
    rlsRows = [];
    const res = makeRes();
    await handler({ method: 'GET', headers: { authorization: 'Bearer jwt' }, query: { downloadId: DRIVE_ID, range: 'bytes=0-3' } }, res);
    expect(res.statusCode).toBe(403);
    expect(calls.some((c) => c.url.includes('alt=media'))).toBe(false);
  });

  it('reaproveita o token OAuth entre partes (cache em memória)', async () => {
    for (const range of ['bytes=0-3', 'bytes=4-7']) {
      await handler({ method: 'GET', headers: { authorization: 'Bearer jwt' }, query: { downloadId: DRIVE_ID, range } }, makeRes());
    }
    expect(calls.filter((c) => c.url.startsWith('https://oauth2.googleapis.com')).length).toBe(1);
  });
});
