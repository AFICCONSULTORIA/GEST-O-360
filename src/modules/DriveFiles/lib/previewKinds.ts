/** Qual visualizador usar para cada formato de arquivo. */

export type PreviewKind = 'image' | 'pdf' | 'spreadsheet' | 'csv' | 'text' | 'docx' | 'video' | 'audio' | 'none';

/** Acima deste tamanho a pré-visualização não baixa o arquivo (mostra o card genérico). */
export const PREVIEW_MAX_BYTES = 50 * 1024 * 1024;
export const SPREADSHEET_MAX_ROWS = 500;
export const TEXT_MAX_BYTES = 1024 * 1024;

const EXT_KIND: Record<string, PreviewKind> = {
  pdf: 'pdf',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  bmp: 'image',
  svg: 'image',
  xlsx: 'spreadsheet',
  xlsm: 'spreadsheet',
  csv: 'csv',
  txt: 'text',
  json: 'text',
  md: 'text',
  log: 'text',
  docx: 'docx',
  mp4: 'video',
  webm: 'video',
  mov: 'video',
  m4v: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  m4a: 'audio'
};

export function getExtension(name?: string | null): string {
  const match = /\.([a-z0-9]+)$/i.exec(String(name || ''));
  return match ? match[1].toLowerCase() : '';
}

export function getPreviewKind(mime?: string | null, name?: string | null): PreviewKind {
  const ext = getExtension(name);
  if (EXT_KIND[ext]) return EXT_KIND[ext];
  if (ext === 'xls' || ext === 'doc') return 'none'; // formatos binários legados
  const m = String(mime || '').toLowerCase();
  if (m === 'application/pdf' || m === 'application/vnd.google-apps.document' || m === 'application/vnd.google-apps.spreadsheet') return 'pdf';
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'text/csv') return 'csv';
  if (m.includes('spreadsheetml')) return 'spreadsheet';
  if (m.includes('wordprocessingml')) return 'docx';
  if (m.startsWith('text/') || m === 'application/json') return 'text';
  return 'none';
}

/** Motivo exibido no card genérico quando não há visualização. */
export function getNoPreviewReason(name: string | null | undefined, sizeBytes: number): string {
  const ext = getExtension(name);
  if (sizeBytes > PREVIEW_MAX_BYTES) return 'Arquivo grande demais para pré-visualizar no navegador (acima de 50 MB).';
  if (ext === 'xls') return 'Planilhas no formato antigo .xls não podem ser exibidas aqui. Abra no Google Drive ou baixe o arquivo.';
  if (ext === 'doc') return 'Documentos no formato antigo .doc não podem ser exibidos aqui. Abra no Google Drive ou baixe o arquivo.';
  return 'Pré-visualização não disponível para este formato.';
}
