/**
 * Transferência em partes do Banco de Arquivos, respeitando o limite de 4,5 MB
 * por resposta/requisição das funções da Vercel.
 * - Download: o cliente pede `range=bytes=a-b`; o servidor repassa o Range ao
 *   Drive (alt=media) e devolve 206 com no máximo MAX_DOWNLOAD_CHUNK_BYTES.
 * - Upload: sessão resumable do Drive; partes múltiplas de 256 KiB.
 */

export const MAX_DOWNLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
export const UPLOAD_CHUNK_BYTES = 10 * 256 * 1024; // 2,5 MiB (múltiplo de 256 KiB exigido pelo Drive)
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export interface ByteRange {
  start: number;
  end: number;
}

/**
 * Interpreta `bytes=a-b` ou `bytes=a-` e limita a faixa a `maxBytes`.
 * Faixas de sufixo (`bytes=-n`) e múltiplas faixas não são aceitas.
 */
export function parseRequestedRange(raw: string | undefined, maxBytes = MAX_DOWNLOAD_CHUNK_BYTES): ByteRange | null {
  const value = String(raw || '').trim();
  if (!value) return { start: 0, end: maxBytes - 1 };
  const match = /^bytes=(\d{1,15})-(\d{0,15})$/.exec(value);
  if (!match) return null;
  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : start + maxBytes - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(requestedEnd) || requestedEnd < start) return null;
  return { start, end: Math.min(requestedEnd, start + maxBytes - 1) };
}

/** Lê no máximo `maxBytes` do corpo de uma resposta (sem carregar o restante). */
export async function readBodyLimited(resp: Response, maxBytes: number): Promise<Buffer> {
  if (!resp.body) return Buffer.alloc(0);
  const reader = resp.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const remaining = maxBytes - total;
    const piece = value.byteLength > remaining ? value.subarray(0, remaining) : value;
    chunks.push(Buffer.from(piece));
    total += piece.byteLength;
  }
  await reader.cancel().catch((cancelErr: unknown) => {
    console.warn('[drive] falha ao encerrar leitura parcial:', cancelErr instanceof Error ? cancelErr.name : 'UnknownError');
  });
  return Buffer.concat(chunks, total);
}

/** Extrai o tamanho total de um `Content-Range: bytes a-b/total`. */
export function totalFromContentRange(header: string | null): number | null {
  const match = /\/(\d+)\s*$/.exec(String(header || ''));
  return match ? Number(match[1]) : null;
}

/** Garante que a URL de sessão é uma sessão de upload do Google Drive (anti-SSRF). */
export function isDriveUploadSessionUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length > 4096) return false;
  try {
    const url = new URL(raw);
    return (
      url.protocol === 'https:' &&
      url.hostname === 'www.googleapis.com' &&
      url.pathname === '/upload/drive/v3/files' &&
      url.searchParams.get('uploadType') === 'resumable' &&
      Boolean(url.searchParams.get('upload_id'))
    );
  } catch (urlErr: unknown) {
    console.warn('[drive] URL de sessão inválida:', urlErr instanceof Error ? urlErr.name : 'UnknownError');
    return false;
  }
}

/** Valida a parte enviada: início alinhado, tamanho máximo e múltiplo de 256 KiB (exceto a última). */
export function isValidUploadChunk(offset: number, length: number, total: number): boolean {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(total) || offset < 0 || length <= 0) return false;
  if (total > MAX_UPLOAD_BYTES || offset + length > total || length > UPLOAD_CHUNK_BYTES) return false;
  const isLast = offset + length === total;
  return isLast || length % (256 * 1024) === 0;
}
