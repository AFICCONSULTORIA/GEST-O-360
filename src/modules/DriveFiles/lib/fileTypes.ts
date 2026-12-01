/** Classificação de tipos de arquivo e formatação usadas pelo Banco de Arquivos. */

export type FileTypeFilter = 'all' | 'pdf' | 'image' | 'sheet' | 'doc';
export type FileTypeCategory = Exclude<FileTypeFilter, 'all'> | 'other';

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i >= 3 ? 2 : i === 0 ? 0 : 1)} ${units[i]}`;
}

export function getFileTypeCategory(mime?: string | null, name?: string): FileTypeCategory {
  const m = (mime || '').toLowerCase();
  const n = (name || '').toLowerCase();
  if (m.includes('pdf') || n.endsWith('.pdf')) return 'pdf';
  if (m.includes('image') || /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(n)) return 'image';
  if (m.includes('sheet') || m.includes('excel') || m.includes('csv') || /\.(xlsx?|csv|ods)$/.test(n)) {
    return 'sheet';
  }
  if (m.includes('word') || m.includes('document') || m.includes('text') || /\.(docx?|odt|txt|rtf)$/.test(n)) {
    return 'doc';
  }
  return 'other';
}
