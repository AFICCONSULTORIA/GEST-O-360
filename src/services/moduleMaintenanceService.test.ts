import { describe, expect, it } from 'vitest';
import {
  getManagedTabLabel,
  getMaintenanceForView,
  GLOBAL_MAINTENANCE_MODULE_ID,
  isMaintenanceActiveForInstitution,
  SYSTEM_MANAGED_TABS,
} from './moduleMaintenanceService';
import type { ModuleMaintenanceConfig } from '../types';

const makeConfig = (overrides: Partial<ModuleMaintenanceConfig>): ModuleMaintenanceConfig => ({
  module_id: 'saude',
  is_under_maintenance: true,
  title: 'Módulo em Manutenção',
  message: 'Estamos atualizando esta aba.',
  target_institutions: [],
  allow_super_admin_bypass: true,
  ...overrides,
});

describe('moduleMaintenanceService', () => {
  it('inclui as principais abas do sistema sem duplicatas', () => {
    const ids = SYSTEM_MANAGED_TABS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('saude');
    expect(ids).toContain('education');
    expect(ids).toContain('financas');
    expect(ids).toContain('drive_files');
    expect(getManagedTabLabel('education')).toBe('Educação');
  });

  it('aplica manutenção global quando target_institutions está vazio', () => {
    const cfg = makeConfig({ module_id: 'education', target_institutions: [] });
    expect(isMaintenanceActiveForInstitution(cfg, 'inst_1')).toBe(true);
    expect(isMaintenanceActiveForInstitution(cfg, 'inst_2')).toBe(true);
    expect(isMaintenanceActiveForInstitution(cfg, null)).toBe(true);
  });

  it('restringe manutenção às prefeituras selecionadas quando target_institutions está preenchido', () => {
    const cfg = makeConfig({ module_id: 'education', target_institutions: ['inst_4'] });
    expect(isMaintenanceActiveForInstitution(cfg, 'inst_4')).toBe(true);
    expect(isMaintenanceActiveForInstitution(cfg, 'inst_9')).toBe(false);
  });

  it('retorna null quando a manutenção está desativada', () => {
    const cfg = makeConfig({ module_id: 'patrimonio', is_under_maintenance: false });
    expect(getMaintenanceForView({ patrimonio: cfg }, 'patrimonio', 'inst_1')).toBeNull();
  });

  it('herda manutenção da aba pai para sub-views equivalentes (consultorio_medico -> saude)', () => {
    const saudeCfg = makeConfig({ module_id: 'saude', title: 'Saúde em atualização' });
    const resolved = getMaintenanceForView({ saude: saudeCfg }, 'consultorio_medico', 'inst_1');
    expect(resolved?.title).toBe('Saúde em atualização');
  });

  it('bloqueia qualquer aba quando a manutenção geral (__all__) está ativa', () => {
    const globalCfg = makeConfig({
      module_id: GLOBAL_MAINTENANCE_MODULE_ID,
      title: 'Sistema em Manutenção Geral',
    });
    expect(getMaintenanceForView({ [GLOBAL_MAINTENANCE_MODULE_ID]: globalCfg }, 'home', 'inst_1')?.title).toBe(
      'Sistema em Manutenção Geral'
    );
    expect(getMaintenanceForView({ [GLOBAL_MAINTENANCE_MODULE_ID]: globalCfg }, 'financas', 'inst_2')?.title).toBe(
      'Sistema em Manutenção Geral'
    );
  });
});
