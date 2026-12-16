import type { LucideIcon } from 'lucide-react';
import { FileCheck, Globe, HeartPulse, Home, LifeBuoy, Settings } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { NAVBAR_CATEGORIES } from '../lib/mockData';
import type { AdminUser, ModuleMaintenanceConfig, ModuleMaintenanceId, View } from '../types';
import { logPlatformAction } from './platformAdminService';

export const GLOBAL_MAINTENANCE_MODULE_ID = '__all__' as const;
export const DEFAULT_MAINTENANCE_TITLE = 'Módulo em Manutenção';
export const DEFAULT_MAINTENANCE_MESSAGE =
  'Estamos realizando melhorias e ajustes técnicos nesta funcionalidade. Em breve ela estará disponível novamente.';
export const DEFAULT_GLOBAL_MAINTENANCE_TITLE = 'Sistema em Manutenção Geral';
export const DEFAULT_GLOBAL_MAINTENANCE_MESSAGE =
  'Estamos realizando uma atualização geral no Gestão 360 para melhorar o desempenho e a segurança. Em breve o acesso estará normalizado.';

export interface ManagedSystemTab<T extends ModuleMaintenanceId = ModuleMaintenanceId> {
  id: T;
  label: string;
  categoryId: string;
  categoryLabel: string;
  icon: LucideIcon;
  isCore?: boolean;
}

export const GLOBAL_MAINTENANCE_TAB: ManagedSystemTab<typeof GLOBAL_MAINTENANCE_MODULE_ID> = {
  id: GLOBAL_MAINTENANCE_MODULE_ID,
  label: 'Sistema Completo (Todas as Abas e Acesso)',
  categoryId: 'sistema',
  categoryLabel: 'Manutenção Geral',
  icon: Globe,
  isCore: true,
};

const EXTRA_SYSTEM_TABS: ManagedSystemTab<View>[] = [
  {
    id: 'consultorio_medico',
    label: 'Saúde: Consultório Médico (PEP)',
    categoryId: 'secretarias',
    categoryLabel: 'Secretarias',
    icon: HeartPulse,
  },
  {
    id: 'notafiscal',
    label: 'Auditor Fiscal / NFS-e 2026',
    categoryId: 'controle',
    categoryLabel: 'Controles',
    icon: FileCheck,
  },
  {
    id: 'home',
    label: 'Início (Painel Geral)',
    categoryId: 'sistema',
    categoryLabel: 'Sistema',
    icon: Home,
    isCore: true,
  },
  {
    id: 'settings',
    label: 'Configurações e Usuários',
    categoryId: 'sistema',
    categoryLabel: 'Sistema',
    icon: Settings,
    isCore: true,
  },
  {
    id: 'support',
    label: 'Suporte & Ajuda',
    categoryId: 'sistema',
    categoryLabel: 'Sistema',
    icon: LifeBuoy,
    isCore: true,
  },
];

export const SYSTEM_MANAGED_TABS: ManagedSystemTab<View>[] = (() => {
  const seen = new Set<string>();
  const list: ManagedSystemTab<View>[] = [];

  for (const category of NAVBAR_CATEGORIES) {
    for (const item of category.items) {
      const id = item.id as View;
      if (seen.has(id)) continue;
      seen.add(id);
      list.push({
        id,
        label: item.label,
        categoryId: category.id,
        categoryLabel: category.label,
        icon: item.icon,
      });
    }
  }

  for (const extra of EXTRA_SYSTEM_TABS) {
    if (seen.has(extra.id)) continue;
    seen.add(extra.id);
    list.push(extra);
  }

  return list;
})();

export function getManagedTabLabel(moduleId: ModuleMaintenanceId): string {
  if (moduleId === GLOBAL_MAINTENANCE_MODULE_ID) {
    return GLOBAL_MAINTENANCE_TAB.label;
  }
  return SYSTEM_MANAGED_TABS.find((t) => t.id === moduleId)?.label || moduleId;
}

const VIEW_FALLBACK_PARENT: Partial<Record<View, View>> = {
  consultorio_medico: 'saude',
  admin_financas: 'financas',
};

export function isMaintenanceActiveForInstitution(
  config: ModuleMaintenanceConfig | undefined,
  institutionId?: string | null
): boolean {
  if (!config || !config.is_under_maintenance) return false;
  if (!config.target_institutions || config.target_institutions.length === 0) {
    return true;
  }
  if (!institutionId) return true;
  return config.target_institutions.includes(institutionId);
}

export function getGlobalMaintenance(
  configsByModule: Record<string, ModuleMaintenanceConfig>,
  institutionId?: string | null
): ModuleMaintenanceConfig | null {
  const globalCfg = configsByModule[GLOBAL_MAINTENANCE_MODULE_ID];
  if (isMaintenanceActiveForInstitution(globalCfg, institutionId)) {
    return globalCfg;
  }
  return null;
}

export function getMaintenanceForView(
  configsByModule: Record<string, ModuleMaintenanceConfig>,
  view: View,
  institutionId?: string | null
): ModuleMaintenanceConfig | null {
  const globalCfg = getGlobalMaintenance(configsByModule, institutionId);
  if (globalCfg) {
    return globalCfg;
  }

  const direct = configsByModule[view];
  if (isMaintenanceActiveForInstitution(direct, institutionId)) {
    return direct;
  }

  const parentView = VIEW_FALLBACK_PARENT[view];
  if (parentView) {
    const parentConfig = configsByModule[parentView];
    if (isMaintenanceActiveForInstitution(parentConfig, institutionId)) {
      return parentConfig;
    }
  }

  return null;
}

/**
 * Consulta pública (funciona para anon e authenticated) do status de Manutenção Geral (__all__).
 * Utilizada antes mesmo da tela de login para exibir o aviso imediatamente ao tentar acessar o sistema.
 */
export async function fetchGlobalMaintenanceStatus(): Promise<ModuleMaintenanceConfig | null> {
  try {
    const { data, error } = await supabase.rpc('get_global_maintenance_status');
    if (error || !data) {
      return null;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.is_under_maintenance) {
      return null;
    }
    return {
      module_id: GLOBAL_MAINTENANCE_MODULE_ID,
      is_under_maintenance: true,
      title: String(row.title || DEFAULT_GLOBAL_MAINTENANCE_TITLE),
      message: String(row.message || DEFAULT_GLOBAL_MAINTENANCE_MESSAGE),
      estimated_return: row.estimated_return ? String(row.estimated_return) : null,
      target_institutions: Array.isArray(row.target_institutions) ? row.target_institutions : [],
      allow_super_admin_bypass: true,
    };
  } catch {
    return null;
  }
}

export async function fetchAllModuleMaintenance(): Promise<{
  data: ModuleMaintenanceConfig[];
  error?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('platform_module_maintenance')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      return { data: [], error: error.message };
    }
    return { data: (data || []) as ModuleMaintenanceConfig[] };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar manutenção de módulos.';
    return { data: [], error: message };
  }
}

export async function fetchActiveModuleMaintenance(): Promise<ModuleMaintenanceConfig[]> {
  try {
    const { data, error } = await supabase
      .from('platform_module_maintenance')
      .select('*')
      .eq('is_under_maintenance', true);

    if (error || !data) {
      return [];
    }
    return data as ModuleMaintenanceConfig[];
  } catch {
    return [];
  }
}

export async function saveModuleMaintenance(
  input: {
    module_id: ModuleMaintenanceId;
    is_under_maintenance: boolean;
    title: string;
    message: string;
    estimated_return?: string | null;
    target_institutions?: string[];
    allow_super_admin_bypass?: boolean;
  },
  actor?: AdminUser | null
): Promise<{ success: boolean; data?: ModuleMaintenanceConfig; error?: string }> {
  try {
    const isGlobal = input.module_id === GLOBAL_MAINTENANCE_MODULE_ID;
    const payload = {
      module_id: input.module_id,
      is_under_maintenance: input.is_under_maintenance,
      title: input.title.trim() || (isGlobal ? DEFAULT_GLOBAL_MAINTENANCE_TITLE : DEFAULT_MAINTENANCE_TITLE),
      message: input.message.trim() || (isGlobal ? DEFAULT_GLOBAL_MAINTENANCE_MESSAGE : DEFAULT_MAINTENANCE_MESSAGE),
      estimated_return: input.estimated_return || null,
      target_institutions: input.target_institutions || [],
      allow_super_admin_bypass: input.allow_super_admin_bypass ?? true,
      updated_by: actor?.name || actor?.email || 'Superadmin Gestão 360',
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('platform_module_maintenance')
      .upsert(payload, { onConflict: 'module_id' })
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    await logPlatformAction({
      action: input.is_under_maintenance ? 'ENABLE_MODULE_MAINTENANCE' : 'DISABLE_MODULE_MAINTENANCE',
      target_type: 'module',
      target_id: input.module_id,
      target_name: getManagedTabLabel(input.module_id),
      details: {
        is_under_maintenance: payload.is_under_maintenance,
        title: payload.title,
        estimated_return: payload.estimated_return,
        target_institutions_count: payload.target_institutions.length,
        allow_super_admin_bypass: payload.allow_super_admin_bypass,
      },
      actor,
    });

    return { success: true, data: data as ModuleMaintenanceConfig };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro inesperado ao salvar manutenção.';
    return { success: false, error: message };
  }
}

export async function disableAllModuleMaintenance(
  moduleIds: ModuleMaintenanceId[],
  actor?: AdminUser | null
): Promise<{ success: boolean; error?: string }> {
  if (moduleIds.length === 0) return { success: true };

  try {
    const { error } = await supabase
      .from('platform_module_maintenance')
      .update({
        is_under_maintenance: false,
        updated_by: actor?.name || actor?.email || 'Superadmin Gestão 360',
        updated_at: new Date().toISOString(),
      })
      .in('module_id', moduleIds);

    if (error) {
      return { success: false, error: error.message };
    }

    await logPlatformAction({
      action: 'DISABLE_ALL_MODULE_MAINTENANCE',
      target_type: 'system',
      target_name: `${moduleIds.length} aba(s) liberada(s)`,
      details: { module_ids: moduleIds },
      actor,
    });

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao liberar abas.';
    return { success: false, error: message };
  }
}
