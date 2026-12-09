/**
 * Transferência em partes com o proxy /api/drive/files (limite de 4,5 MB por
 * resposta/requisição na Vercel). Funções puras exportadas para testes.
 */
import { getApiAuthHeaders } from '../supabase';

export const DOWNLOAD_CHUNK_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOAD_MB = 50;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export interface ContentRange {
  start: number;
  end: number;
  total: number;
}

export interface ByteChunk {
  start: number;
  end: number;
}

export interface ReceivedPart {
  start: number;
  data: ArrayBuffer;
}

export type ProgressCallback = (loaded: number, total: number) => void;

/** `bytes 0-99/1000` -> { start: 0, end: 99, total: 1000 }. */
export function parseContentRange(header: string | null | undefined): ContentRange | null {
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+)$/i.exec(String(header || '').trim());
  if (!match) return null;
  const [start, end, total] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (end < start || end >= total) return null;
  return { start, end, total };
}

/** Divide `total` bytes em faixas contíguas de no máximo `chunkSize`. */
export function planChunks(total: number, chunkSize: number, startAt = 0): ByteChunk[] {
  if (chunkSize <= 0) throw new Error('chunkSize inválido');
  const chunks: ByteChunk[] = [];
  for (let start = startAt; start < total; start += chunkSize) {
    chunks.push({ start, end: Math.min(start + chunkSize, total) - 1 });
  }
  return chunks;
}

/**
 * Monta o Blob final a partir das partes recebidas (em qualquer ordem),
 * validando que cobrem exatamente [0, total) sem lacunas nem sobreposição.
 */
export function assembleChunks(parts: ReceivedPart[], total: number, mimeType = 'application/octet-stream'): Blob {
  const ordered = [...parts].sort((a, b) => a.start - b.start);
  let expected = 0;
  for (const part of ordered) {
    if (part.start !== expected) {
      throw new Error(`Partes do arquivo fora de ordem ou incompletas (esperado byte ${expected}, recebido ${part.start}).`);
    }
    expected += part.data.byteLength;
  }
  if (expected !== total) {
    throw new Error(`Download incompleto: ${expected} de ${total} bytes.`);
  }
  return new Blob(ordered.map((p) => p.data), { type: mimeType });
}

async function readError(resp: Response, fallback: string): Promise<Error> {
  const json = (await resp.json().catch(() => ({}))) as { error?: string };
  return new Error(json?.error || fallback);
}

/** Baixa um arquivo do Drive em partes de até 4 MB e devolve o Blob completo. */
export async function fetchDriveFileBlob(
  driveFileId: string,
  options: { mimeType?: string; onProgress?: ProgressCallback; signal?: AbortSignal } = {}
): Promise<Blob> {
  const parts: ReceivedPart[] = [];
  let total: number | null = null;
  let next = 0;
  let contentType = options.mimeType || 'application/octet-stream';

  const headers = await getApiAuthHeaders();
  do {
    const url = new URL('/api/drive/files', window.location.origin);
    url.searchParams.set('downloadId', driveFileId);
    url.searchParams.set('inline', '1');
    url.searchParams.set('range', `bytes=${next}-${next + DOWNLOAD_CHUNK_BYTES - 1}`);
    const resp = await fetch(url.toString(), { method: 'GET', headers, signal: options.signal });
    if (!resp.ok) throw await readError(resp, 'Não foi possível baixar o arquivo do Google Drive.');

    const data = await resp.arrayBuffer();
    const serverType = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    contentType =
      (serverType && serverType !== 'application/octet-stream' ? serverType : '') ||
      options.mimeType ||
      contentType;
    if (resp.status === 200) {
      // Arquivo vazio ou servidor devolveu o conteúdo inteiro
      parts.splice(0, parts.length, { start: 0, data });
      total = data.byteLength;
      next = total;
    } else {
      const range = parseContentRange(resp.headers.get('content-range'));
      if (!range || range.start !== next || range.end - range.start + 1 !== data.byteLength) {
        throw new Error('Resposta parcial inválida do servidor de arquivos.');
      }
      parts.push({ start: range.start, data });
      total = range.total;
      next = range.end + 1;
    }
    options.onProgress?.(next, total);
  } while (total !== null && next < total);

  return assembleChunks(parts, total || 0, contentType);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/** Envia um arquivo grande (até 50 MB) em partes por sessão resumable do Drive. */
export async function uploadDriveFileInChunks<T>(params: {
  file: File;
  metadata: Record<string, unknown>;
  onProgress?: ProgressCallback;
}): Promise<T> {
  const { file, metadata, onProgress } = params;
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`O arquivo "${file.name}" excede o limite de ${MAX_UPLOAD_MB} MB por envio.`);
  }

  const authHeaders = await getApiAuthHeaders();
  const initResp = await fetch('/api/drive/files', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      action: 'upload_init',
      ...metadata,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size
    })
  });
  const initJson = (await initResp.json().catch(() => ({}))) as { uploadUrl?: string; chunkSize?: number; error?: string };
  if (!initResp.ok || !initJson.uploadUrl || !initJson.chunkSize) {
    throw new Error(initJson.error || 'Falha ao iniciar o envio ao Google Drive.');
  }

  let offset = 0;
  onProgress?.(0, file.size);
  while (offset < file.size) {
    const end = Math.min(offset + initJson.chunkSize, file.size);
    const base64Data = arrayBufferToBase64(await file.slice(offset, end).arrayBuffer());
    const resp = await fetch('/api/drive/files', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        action: 'upload_chunk',
        ...metadata,
        uploadUrl: initJson.uploadUrl,
        offset,
        total: file.size,
        base64Data
      })
    });
    const json = (await resp.json().catch(() => ({}))) as { done?: boolean; received?: number; file?: T; error?: string };
    if (!resp.ok) throw new Error(json.error || 'Falha ao enviar parte do arquivo.');
    if (json.done && json.file) {
      onProgress?.(file.size, file.size);
      return json.file;
    }
    const received = Number(json.received);
    offset = Number.isFinite(received) && received > offset ? received : end;
    onProgress?.(offset, file.size);
  }
  throw new Error('O Google Drive não confirmou o recebimento do arquivo.');
}
