import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DriveFileRecord, DriveFolderRecord } from '../../../lib/api/driveFiles';
import {
  buildFolderIndex,
  canMoveFolder,
  DEFAULT_ROOT_FOLDERS,
  formatShortPath,
  getFolderPath,
  getFolderView,
  getRootCategoryName,
  getRootView,
  isFolderEmpty,
  isSelfOrDescendant
} from '../lib/driveTree';
import { getLocationView } from '../lib/driveView';
import { DEFAULT_FILTERS } from '../lib/driveFilters';
import { canDropItems } from '../lib/dragData';
import { DEFAULT_ROOT_FOLDERS as API_DEFAULT_ROOT_FOLDERS } from '../../../../api/_utils/driveFolders';

const folder = (id: string, name: string, parent_id: string | null = null): DriveFolderRecord => ({
  id,
  institution_id: 'inst_1',
  name,
  parent_id,
  color: 'blue',
  created_by_name: 'Teste',
  created_at: '2026-01-01T00:00:00Z'
});

const file = (id: string, folder_id: string | null, extra: Partial<DriveFileRecord> = {}): DriveFileRecord => ({
  id,
  institution_id: 'inst_1',
  drive_file_id: `drive_${id}_xxxxxxxx`,
  folder_id,
  file_name: `${id}.pdf`,
  size_bytes: 100,
  folder_category: 'Geral',
  uploaded_by_name: 'Servidor',
  created_at: '2026-11-30T12:00:00Z',
  ...extra
});

// Saúde > Exames > 2026 ;  Educação ;  Custom (raiz criada pelo usuário) > Sub
const folders = [
  folder('saude', 'Saúde'),
  folder('exames', 'Exames', 'saude'),
  folder('2026', '2026', 'exames'),
  folder('educ', 'Educação'),
  folder('custom', 'Projetos'),
  folder('sub', 'Sub', 'custom')
];
const files = [
  file('solto', null),
  file('f-saude', 'saude', { is_starred: true }),
  file('f-exames', 'exames'),
  file('f-2026', '2026', { file_name: 'laudo-final.pdf' }),
  file('f-educ', 'educ', { created_at: '2020-01-01T00:00:00Z' })
];
const index = buildFolderIndex(folders);
const NOW = new Date('2026-12-01T12:00:00Z').getTime();

describe('Regras de navegação da raiz e das pastas', () => {
  it('raiz mostra só pastas raiz + arquivos SEM folder_id', () => {
    const view = getRootView(folders, files);
    expect(view.folders.map((f) => f.id)).toEqual(['educ', 'custom', 'saude']); // ordenado por nome pt-BR
    expect(view.files.map((f) => f.id)).toEqual(['solto']);
  });

  it('dentro de uma pasta: subpastas e somente arquivos daquela pasta', () => {
    const view = getFolderView('saude', folders, files);
    expect(view.folders.map((f) => f.id)).toEqual(['exames']);
    expect(view.files.map((f) => f.id)).toEqual(['f-saude']);
  });

  it('getLocationView na raiz não lista todos os arquivos', () => {
    const view = getLocationView({ kind: 'root' }, folders, files, DEFAULT_FILTERS, NOW);
    expect(view.files.map((f) => f.id)).toEqual(['solto']);
    expect(view.showPaths).toBe(false);
  });

  it('favoritos e recentes listam arquivos de todas as pastas, com caminho', () => {
    const starred = getLocationView({ kind: 'starred' }, folders, files, DEFAULT_FILTERS, NOW);
    expect(starred.files.map((f) => f.id)).toEqual(['f-saude']);
    expect(starred.showPaths).toBe(true);

    const recent = getLocationView({ kind: 'recent' }, folders, files, DEFAULT_FILTERS, NOW);
    expect(recent.files.map((f) => f.id).sort()).toEqual(['f-2026', 'f-exames', 'f-saude', 'solto']);
    expect(recent.folders).toEqual([]);
  });

  it('busca ignora a pasta atual e procura em toda a árvore', () => {
    const view = getLocationView(
      { kind: 'folder', folderId: 'educ' },
      folders,
      files,
      { ...DEFAULT_FILTERS, searchTerm: 'laudo' },
      NOW
    );
    expect(view.isSearch).toBe(true);
    expect(view.files.map((f) => f.id)).toEqual(['f-2026']);
    expect(formatShortPath(view.files[0].folder_id, index)).toBe('Saúde › Exames › 2026');
  });

  it('caminho curto abrevia trilhas longas e trata a raiz', () => {
    expect(formatShortPath(null, index)).toBe('Meu Drive');
    expect(formatShortPath('2026', index, 2)).toBe('Saúde › … › 2026');
    expect(getFolderPath('2026', index).map((f) => f.id)).toEqual(['saude', 'exames', '2026']);
  });

  it('folder_category deriva do nome da pasta raiz', () => {
    expect(getRootCategoryName('2026', index)).toBe('Saúde');
    expect(getRootCategoryName(null, index)).toBe('Geral');
  });
});

describe('Bloqueio de mover pasta para si mesma ou descendente', () => {
  it('detecta a própria pasta e descendentes', () => {
    expect(isSelfOrDescendant('custom', 'custom', index)).toBe(true);
    expect(isSelfOrDescendant('sub', 'custom', index)).toBe(true);
    expect(isSelfOrDescendant('saude', 'custom', index)).toBe(false);
  });

  it('canMoveFolder recusa ciclo e aceita destino válido', () => {
    expect(canMoveFolder('custom', 'sub', index).ok).toBe(false);
    expect(canMoveFolder('custom', 'custom', index).ok).toBe(false);
    expect(canMoveFolder('sub', 'saude', index).ok).toBe(true);
    expect(canMoveFolder('sub', null, index).ok).toBe(true);
  });

  it('descendente profundo também é bloqueado', () => {
    const deep = buildFolderIndex([
      folder('a', 'A'),
      folder('b', 'B', 'a'),
      folder('c', 'C', 'b'),
      folder('d', 'D', 'c'),
      folder('e', 'E', 'd')
    ]);
    expect(canMoveFolder('b', 'e', deep).ok).toBe(false);
    expect(canMoveFolder('e', 'a', deep).ok).toBe(true);
  });

  it('não entra em laço infinito com dados cíclicos corrompidos', () => {
    const cyclic = buildFolderIndex([folder('x', 'X', 'y'), folder('y', 'Y', 'x')]);
    expect(getFolderPath('x', cyclic).length).toBe(2);
    expect(isSelfOrDescendant('x', 'y', cyclic)).toBe(true);
  });

  it('pastas de secretaria não saem da raiz', () => {
    const check = canMoveFolder('saude', 'custom', index);
    expect(check.ok).toBe(false);
    expect(check.reason).toMatch(/secretarias/);
  });

  it('canDropItems: pasta sobre descendente é destino inválido; arquivo é válido', () => {
    const filesById = new Map(files.map((f) => [f.id, f]));
    expect(canDropItems(['folder:custom'], 'sub', index, filesById)).toBe(false);
    expect(canDropItems(['folder:sub'], 'educ', index, filesById)).toBe(true);
    expect(canDropItems(['file:f-saude'], 'educ', index, filesById)).toBe(true);
    expect(canDropItems(['file:f-saude'], 'saude', index, filesById)).toBe(false); // já está lá
    expect(canDropItems(['file:f-saude', 'folder:custom'], 'sub', index, filesById)).toBe(false);
  });
});

describe('Exclusão de pastas', () => {
  it('somente pastas sem subpastas e sem arquivos são vazias', () => {
    expect(isFolderEmpty('sub', folders, files)).toBe(true);
    expect(isFolderEmpty('custom', folders, files)).toBe(false);
    expect(isFolderEmpty('educ', folders, files)).toBe(false);
  });
});

describe('Pastas raiz padrão sincronizadas (frontend, API e migration)', () => {
  it('as três listas têm os mesmos nomes', () => {
    const sql = fs.readFileSync(
      path.resolve(__dirname, '../../../../supabase/migrations/20261201010000_drive_single_folder_tree.sql'),
      'utf8'
    );
    const sqlNames = [...sql.matchAll(/\('([^']+)',\s*'[a-z]+'\)/g)].map((m) => m[1]);
    expect(API_DEFAULT_ROOT_FOLDERS.map((d) => d.name)).toEqual([...DEFAULT_ROOT_FOLDERS]);
    expect(sqlNames).toEqual([...DEFAULT_ROOT_FOLDERS]);
  });
});
