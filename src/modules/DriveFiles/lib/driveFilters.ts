/** Filtros e ordenação aplicados à lista de arquivos exibida. */
import type { DriveFileRecord } from '../../../lib/api/driveFiles';
import { FileTypeFilter, getFileTypeCategory } from './fileTypes';

export type SortOption = 'newest' | 'oldest' | 'largest' | 'name';
export type DateRangeFilter = 'all' | 'today' | '7d' | '30d' | 'year';

export interface FileFilters {
  typeFilter: FileTypeFilter;
  dateFilter: DateRangeFilter;
  uploaderFilter: string;
  tagFilter: string;
  searchTerm: string;
  sortBy: SortOption;
}

export const DEFAULT_FILTERS: FileFilters = {
  typeFilter: 'all',
  dateFilter: 'all',
  uploaderFilter: 'all',
  tagFilter: '',
  searchTerm: '',
  sortBy: 'newest'
};

const DAY_MS = 24 * 60 * 60 * 1000;
export const RECENT_WINDOW_MS = 7 * DAY_MS;

export function countActiveFilters(filters: FileFilters): number {
  let n = 0;
  if (filters.typeFilter !== 'all') n += 1;
  if (filters.dateFilter !== 'all') n += 1;
  if (filters.uploaderFilter !== 'all') n += 1;
  if (filters.tagFilter) n += 1;
  if (filters.searchTerm.trim()) n += 1;
  return n;
}

export function matchesSearch(file: DriveFileRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tagsText = Array.isArray(file.tags) ? file.tags.join(' ').toLowerCase() : '';
  return (
    file.file_name.toLowerCase().includes(q) ||
    (file.description || '').toLowerCase().includes(q) ||
    (file.uploaded_by_name || '').toLowerCase().includes(q) ||
    tagsText.includes(q)
  );
}

export function applyFileFilters(files: DriveFileRecord[], filters: FileFilters, now = Date.now()): DriveFileRecord[] {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYear = new Date(new Date(now).getFullYear(), 0, 1).getTime();

  const list = files.filter((f) => {
    if (filters.typeFilter !== 'all' && getFileTypeCategory(f.mime_type, f.file_name) !== filters.typeFilter) {
      return false;
    }
    if (filters.dateFilter !== 'all') {
      const ts = new Date(f.created_at).getTime();
      if (filters.dateFilter === 'today' && ts < startOfToday.getTime()) return false;
      if (filters.dateFilter === '7d' && ts < now - 7 * DAY_MS) return false;
      if (filters.dateFilter === '30d' && ts < now - 30 * DAY_MS) return false;
      if (filters.dateFilter === 'year' && ts < startOfYear) return false;
    }
    if (filters.uploaderFilter !== 'all' && f.uploaded_by_name !== filters.uploaderFilter) return false;
    if (filters.tagFilter) {
      const tags = Array.isArray(f.tags) ? f.tags : [];
      if (!tags.some((t) => t.toLowerCase() === filters.tagFilter.toLowerCase())) return false;
    }
    return matchesSearch(f, filters.searchTerm);
  });

  return [...list].sort((a, b) => {
    if (filters.sortBy === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (filters.sortBy === 'largest') return (Number(b.size_bytes) || 0) - (Number(a.size_bytes) || 0);
    if (filters.sortBy === 'name') return a.file_name.localeCompare(b.file_name, 'pt-BR');
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}
