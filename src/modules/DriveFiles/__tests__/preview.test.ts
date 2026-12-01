import { describe, expect, it } from 'vitest';
import { parseCsv, detectDelimiter } from '../lib/csv';
import { getNoPreviewReason, getPreviewKind } from '../lib/previewKinds';

describe('Escolha do visualizador por formato', () => {
  it('mapeia extensões e MIME', () => {
    expect(getPreviewKind('application/pdf', 'a.pdf')).toBe('pdf');
    expect(getPreviewKind('', 'foto.JPG')).toBe('image');
    expect(getPreviewKind('', 'planilha.xlsx')).toBe('spreadsheet');
    expect(getPreviewKind('text/csv', 'dados.csv')).toBe('csv');
    expect(getPreviewKind('', 'notas.md')).toBe('text');
    expect(getPreviewKind('application/json', 'x.json')).toBe('text');
    expect(getPreviewKind('', 'oficio.docx')).toBe('docx');
    expect(getPreviewKind('', 'video.mp4')).toBe('video');
    expect(getPreviewKind('', 'audio.mp3')).toBe('audio');
    expect(getPreviewKind('application/zip', 'pacote.zip')).toBe('none');
  });

  it('formatos legados .xls/.doc caem no card genérico com explicação', () => {
    expect(getPreviewKind('application/vnd.ms-excel', 'antiga.xls')).toBe('none');
    expect(getPreviewKind('application/msword', 'antigo.doc')).toBe('none');
    expect(getNoPreviewReason('antiga.xls', 10)).toMatch(/\.xls/);
    expect(getNoPreviewReason('grande.pdf', 60 * 1024 * 1024)).toMatch(/50 MB/);
  });
});

describe('Parser CSV', () => {
  it('trata aspas, separador ; e quebras de linha', () => {
    const csv = '﻿Nome;Valor;Obs\r\n"Silva; João";10;"linha1\nlinha2"\r\nMaria;"20";"diz ""oi"""\n';
    expect(detectDelimiter(csv)).toBe(';');
    const table = parseCsv(csv, 500);
    expect(table.rows).toEqual([
      ['Nome', 'Valor', 'Obs'],
      ['Silva; João', '10', 'linha1\nlinha2'],
      ['Maria', '20', 'diz "oi"']
    ]);
    expect(table.truncated).toBe(false);
  });

  it('limita as linhas exibidas e informa o total', () => {
    const csv = Array.from({ length: 1200 }, (_, i) => `${i},x`).join('\n');
    const table = parseCsv(csv, 500);
    expect(table.rows).toHaveLength(500);
    expect(table.totalRows).toBe(1200);
    expect(table.truncated).toBe(true);
  });
});
