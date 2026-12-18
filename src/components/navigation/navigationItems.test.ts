import { describe, expect, it } from 'vitest';
import type { AdminUser, Institution } from '../../types';
import { canAccessView, getAllowedItems, parseViewHash, searchItems } from './navigationItems';

const user = (overrides: Partial<AdminUser>): AdminUser => ({
  id: 'u1', name: 'Servidor', email: 's@exemplo.gov.br', role: 'Operador', status: 'Ativo',
  lastLogin: '', permissions: ['orders'], ...overrides,
} as AdminUser);
const institution: Institution = { id: 'i1', name: 'Município', active_modules: ['orders', 'contracts'] };
const superAdmin = user({ role: 'Super Admin' });

describe('acesso às telas pela URL', () => {
  it('exige permissão do usuário e módulo contratado', () => {
    expect(canAccessView(user({}), institution, 'orders')).toBe(true);
    expect(canAccessView(user({}), institution, 'contracts')).toBe(false);
    expect(canAccessView(user({}), institution, 'recreacao')).toBe(true);
    expect(canAccessView(superAdmin, institution, 'saude')).toBe(false);
    expect(canAccessView(null, institution, 'orders')).toBe(false);
  });

  it('não lista telas sem acesso', () => {
    const ids = getAllowedItems(user({}), institution).map((item) => item.id);
    expect(ids).toContain('orders');
    expect(ids).not.toContain('contracts');
  });

  it('ignora hashes que não são de telas', () => {
    expect(parseViewHash('#/contracts')).toBe('contracts');
    expect(parseViewHash('#access_token=abc')).toBeNull();
    expect(parseViewHash('')).toBeNull();
  });
});

describe('busca de telas', () => {
  const items = getAllowedItems(superAdmin, null);

  it('encontra por sinônimo e ignora acentos', () => {
    expect(searchItems(items, 'combustível')[0].id).toBe('fleet_fuel');
    expect(searchItems(items, 'licitacoes')[0].id).toBe('contracts');
  });

  it('devolve vazio quando nada corresponde', () => {
    expect(searchItems(items, 'zzzz')).toEqual([]);
  });
});
