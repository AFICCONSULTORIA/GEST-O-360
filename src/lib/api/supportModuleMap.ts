/**
 * Regras fixas de escopo de módulos para Sessões Assistidas (Fase 3).
 * Módulos sensíveis (LGPD / sigilo médico / votação / e-mail / Diário Oficial)
 * são SEMPRE bloqueados, tanto na interface quanto no banco (support_can).
 */

export const ALWAYS_BLOCKED_SUPPORT_MODULES = [
  'saude',
  'consultorio_medico',
  'assistencia_social',
  'voting',
  'institutional_email',
  'diario_oficial',
  'settings_roles'
] as const;

export type BlockedSupportModule = (typeof ALWAYS_BLOCKED_SUPPORT_MODULES)[number];

export interface AuthorizableSupportModule {
  key: string;
  label: string;
}

export const AUTHORIZABLE_SUPPORT_MODULES: AuthorizableSupportModule[] = [
  { key: 'education', label: 'Educação (exceto Votação)' },
  { key: 'fleet_fuel', label: 'Frotas & Abastecimento' },
  { key: 'contracts', label: 'Contratos' },
  { key: 'orders', label: 'Compras e Pedidos' },
  { key: 'protocol', label: 'Protocolo Geral' },
  { key: 'patrimonio', label: 'Patrimônio' },
  { key: 'doc_numbers', label: 'Numeração de Documentos' },
  { key: 'drive_files', label: 'Banco de Arquivos' },
  { key: 'controls', label: 'Controle Interno' },
  { key: 'financas', label: 'Finanças & Contabilidade' },
  { key: 'pntp', label: 'Transparência (PNTP)' },
  { key: 'laws', label: 'Legislação Municipal' },
  { key: 'reports', label: 'Relatórios' }
];

export function isModuleBlockedForSupport(moduleKey: string): boolean {
  const clean = (moduleKey || '').trim().toLowerCase();
  return (ALWAYS_BLOCKED_SUPPORT_MODULES as readonly string[]).includes(clean);
}

export function sanitizeRequestedSupportModules(modules: string[]): string[] {
  const unique = new Set<string>();
  for (const mod of modules) {
    const clean = (mod || '').trim().toLowerCase();
    if (clean && !isModuleBlockedForSupport(clean)) {
      unique.add(clean);
    }
  }
  return [...unique];
}

export function getSupportModuleLabel(moduleKey: string): string {
  const found = AUTHORIZABLE_SUPPORT_MODULES.find((m) => m.key === moduleKey);
  return found ? found.label : moduleKey;
}
