import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../supabase', () => ({
  getApiAuthHeaders: async () => ({ Authorization: 'Bearer test', 'Content-Type': 'application/json' })
}));

import {
  assembleChunks,
  DOWNLOAD_CHUNK_BYTES,
  fetchDriveFileBlob,
  parseContentRange,
  planChunks
} from '../driveTransfer';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;

describe('Montagem de partes do download', () => {
  it('parseContentRange interpreta e valida o cabeçalho', () => {
    expect(parseContentRange('bytes 0-99/1000')).toEqual({ start: 0, end: 99, total: 1000 });
    expect(parseContentRange('bytes 900-999/1000')).toEqual({ start: 900, end: 999, total: 1000 });
    expect(parseContentRange('bytes 10-5/1000')).toBeNull();
    expect(parseContentRange('bytes 0-1000/1000')).toBeNull();
    expect(parseContentRange('bytes */1000')).toBeNull();
    expect(parseContentRange(null)).toBeNull();
  });

  it('planChunks cobre o arquivo inteiro sem ultrapassar o tamanho da parte', () => {
    expect(planChunks(10, 4)).toEqual([
      { start: 0, end: 3 },
      { start: 4, end: 7 },
      { start: 8, end: 9 }
    ]);
    expect(planChunks(8, 4)).toHaveLength(2);
    expect(planChunks(0, 4)).toEqual([]);
    const big = planChunks(50 * 1024 * 1024, DOWNLOAD_CHUNK_BYTES);
    expect(big.every((c) => c.end - c.start + 1 <= DOWNLOAD_CHUNK_BYTES)).toBe(true);
    expect(big[big.length - 1].end).toBe(50 * 1024 * 1024 - 1);
  });

  it('assembleChunks ordena as partes e monta o Blob completo', async () => {
    const blob = assembleChunks(
      [
        { start: 4, data: bytes(5, 6) },
        { start: 0, data: bytes(1, 2, 3, 4) }
      ],
      6,
      'application/pdf'
    );
    expect(blob.type).toBe('application/pdf');
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('assembleChunks rejeita lacunas, sobreposição e tamanho incompleto', () => {
    expect(() => assembleChunks([{ start: 0, data: bytes(1, 2) }, { start: 3, data: bytes(4) }], 4)).toThrow(/fora de ordem/);
    expect(() => assembleChunks([{ start: 0, data: bytes(1, 2) }, { start: 1, data: bytes(2, 3) }], 3)).toThrow();
    expect(() => assembleChunks([{ start: 0, data: bytes(1, 2) }], 5)).toThrow(/incompleto/);
  });
});

describe('fetchDriveFileBlob (cliente em partes)', () => {
  const content = new Uint8Array(10).map((_, i) => i + 1);
  const CHUNK = DOWNLOAD_CHUNK_BYTES;

  beforeEach(() => {
    vi.stubGlobal('window', { location: { origin: 'https://app.test' } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('pede partes sequenciais com range e reporta progresso', async () => {
    // Simula um servidor com partes de 4 bytes (respeitando a faixa pedida, limitada a 4)
    const requested: string[] = [];
    const fetchMock = vi.fn(async (input: string) => {
      const url = new URL(input);
      const range = url.searchParams.get('range') || '';
      requested.push(range);
      const [, a] = /bytes=(\d+)-/.exec(range) || [];
      const start = Number(a);
      const end = Math.min(start + 3, content.length - 1);
      return new Response(content.slice(start, end + 1), {
        status: 206,
        headers: { 'Content-Range': `bytes ${start}-${end}/${content.length}`, 'Content-Type': 'text/plain' }
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const progress: number[] = [];
    const blob = await fetchDriveFileBlob('abcdefghij12', { onProgress: (loaded) => progress.push(loaded) });

    expect(requested).toEqual([`bytes=0-${CHUNK - 1}`, `bytes=4-${4 + CHUNK - 1}`, `bytes=8-${8 + CHUNK - 1}`]);
    expect(progress).toEqual([4, 8, 10]);
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual(Array.from(content));
  });

  it('aceita resposta 200 (arquivo vazio/pequeno) em uma única parte', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([7, 8]), { status: 200 })));
    const blob = await fetchDriveFileBlob('abcdefghij12');
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual([7, 8]);
  });

  it('falha com mensagem do servidor quando a permissão é negada', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'Sem permissão.' }), { status: 403 }))
    );
    await expect(fetchDriveFileBlob('abcdefghij12')).rejects.toThrow('Sem permissão.');
  });

  it('rejeita resposta parcial fora de sequência', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array([1]), { status: 206, headers: { 'Content-Range': 'bytes 5-5/10' } }))
    );
    await expect(fetchDriveFileBlob('abcdefghij12')).rejects.toThrow(/parcial inválida/);
  });
});
