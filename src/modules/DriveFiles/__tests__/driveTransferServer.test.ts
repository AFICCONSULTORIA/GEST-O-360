import { describe, expect, it } from 'vitest';
import {
  isDriveUploadSessionUrl,
  isValidUploadChunk,
  MAX_DOWNLOAD_CHUNK_BYTES,
  parseRequestedRange,
  readBodyLimited,
  totalFromContentRange,
  UPLOAD_CHUNK_BYTES
} from '../../../../api/_utils/driveTransfer';

describe('Servidor: faixas de download (limite de resposta da Vercel)', () => {
  it('limita cada parte a 4 MB', () => {
    expect(parseRequestedRange('bytes=0-99999999')).toEqual({ start: 0, end: MAX_DOWNLOAD_CHUNK_BYTES - 1 });
    expect(parseRequestedRange('bytes=100-')).toEqual({ start: 100, end: 100 + MAX_DOWNLOAD_CHUNK_BYTES - 1 });
    expect(parseRequestedRange('bytes=10-19')).toEqual({ start: 10, end: 19 });
    expect(parseRequestedRange('')).toEqual({ start: 0, end: MAX_DOWNLOAD_CHUNK_BYTES - 1 });
  });

  it('recusa faixas inválidas, de sufixo ou múltiplas', () => {
    expect(parseRequestedRange('bytes=-500')).toBeNull();
    expect(parseRequestedRange('bytes=10-5')).toBeNull();
    expect(parseRequestedRange('bytes=0-1,5-9')).toBeNull();
    expect(parseRequestedRange('items=0-1')).toBeNull();
  });

  it('lê no máximo o limite do corpo', async () => {
    const resp = new Response(new Uint8Array(10).fill(1));
    const body = await readBodyLimited(resp, 4);
    expect(body.length).toBe(4);
  });

  it('extrai o total do Content-Range', () => {
    expect(totalFromContentRange('bytes 0-3/10')).toBe(10);
    expect(totalFromContentRange(null)).toBeNull();
  });
});

describe('Servidor: upload resumable em partes', () => {
  it('aceita somente URLs de sessão do Google Drive (anti-SSRF)', () => {
    expect(
      isDriveUploadSessionUrl('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc')
    ).toBe(true);
    expect(isDriveUploadSessionUrl('https://evil.test/upload/drive/v3/files?uploadType=resumable&upload_id=abc')).toBe(false);
    expect(isDriveUploadSessionUrl('http://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=abc')).toBe(false);
    expect(isDriveUploadSessionUrl('https://www.googleapis.com/drive/v3/files?uploadType=resumable&upload_id=abc')).toBe(false);
    expect(isDriveUploadSessionUrl('not a url')).toBe(false);
  });

  it('valida alinhamento de 256 KiB e limite de 50 MB', () => {
    const total = 6 * 1024 * 1024;
    expect(isValidUploadChunk(0, UPLOAD_CHUNK_BYTES, total)).toBe(true);
    expect(isValidUploadChunk(0, 1000, total)).toBe(false); // parte intermediária desalinhada
    expect(isValidUploadChunk(total - 1000, 1000, total)).toBe(true); // última parte pode ser menor
    expect(isValidUploadChunk(0, UPLOAD_CHUNK_BYTES, 51 * 1024 * 1024)).toBe(false);
    expect(isValidUploadChunk(total - 10, 20, total)).toBe(false);
  });
});
