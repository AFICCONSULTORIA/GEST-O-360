import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGoogleDriveAccessToken, resetDriveTokenCacheForTests } from '../../../../api/_utils/googleDrive';

describe('getGoogleDriveAccessToken: log e mensagens sem vazar detalhes', () => {
  beforeEach(() => {
    resetDriveTokenCacheForTests();
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_DRIVE_REFRESH_TOKEN = 'refresh-token-super-secreto';
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('registra apenas o código de erro do Google e devolve mensagem genérica', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }), {
            status: 400
          })
      )
    );
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await getGoogleDriveAccessToken();

    expect(result.token).toBeUndefined();
    expect(result.error).not.toMatch(/expired|revoked|invalid_grant/i);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = errorSpy.mock.calls[0].map(String).join(' ');
    expect(logged).toContain('invalid_grant');
    expect(logged).not.toMatch(/refresh-token-super-secreto|client-secret|expired|revoked/);
  });

  it('nunca registra o access token em caso de sucesso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ access_token: 'ya29.SEGREDO', expires_in: 3600 }))));
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));

    const result = await getGoogleDriveAccessToken();

    expect(result.token).toBe('ya29.SEGREDO');
    for (const spy of spies) {
      expect(spy.mock.calls.flat().map(String).join(' ')).not.toContain('ya29.SEGREDO');
    }
  });
});
