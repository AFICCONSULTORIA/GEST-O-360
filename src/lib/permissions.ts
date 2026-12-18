import { AdminUser, View } from '../types';

export type PermissionLevel = 'none' | 'view' | 'edit' | 'admin';

/**
 * Retorna o nível de permissão exato de um usuário para um determinado módulo.
 * Suporta o formato granular moderno "modulo:nivel" (ex: "protocol:edit")
 * e mantém total compatibilidade com o formato clássico "modulo", associando
 * o nível ao papel (role) global do usuário.
 */
export function getModulePermissionLevel(user: AdminUser | null | undefined, moduleId: View): PermissionLevel {
  if (!user) return 'none';
  
  // Super Admin tem acesso total a tudo por definição
  if (user.role === 'Super Admin') return 'admin';

  // Se o usuário estiver inativo ou bloqueado, ele não tem acesso a nada
  if (user.status === 'Inativo' || user.status === 'Bloqueado') return 'none';

  // Os módulos de suporte e recreação são sempre acessíveis a todos os usuários ativos
  if (moduleId === 'support' || moduleId === 'recreacao') return 'admin';

  const permissions = user.permissions || [];

  // Auto-grant 'noticias' for users who already have 'communication' (backward compatibility)
  const effectivePermissions: string[] = [...permissions];
  if (
    effectivePermissions.some(
      p =>
        p === 'laws' ||
        p.startsWith('laws:') ||
        p === 'institutional_site' ||
        p.startsWith('institutional_site:') ||
        p === 'noticias' ||
        p.startsWith('noticias:')
    ) &&
    !effectivePermissions.some(p => p === 'diario_oficial' || p.startsWith('diario_oficial:'))
  ) {
    effectivePermissions.push('diario_oficial:admin');
  }
  if (
    effectivePermissions.some(p => p === 'noticias' || p.startsWith('noticias:') || p === 'settings' || p.startsWith('settings:')) &&
    !effectivePermissions.some(p => p === 'institutional_site' || p.startsWith('institutional_site:'))
  ) {
    effectivePermissions.push('institutional_site:admin');
  }
  if (
    effectivePermissions.some(p => p === 'institutional_site' || p.startsWith('institutional_site:') || p === 'settings' || p.startsWith('settings:')) &&
    !effectivePermissions.some(p => p === 'institutional_email' || p.startsWith('institutional_email:'))
  ) {
    effectivePermissions.push('institutional_email:admin');
  }
  if (effectivePermissions.includes('communication') && !effectivePermissions.includes('noticias')) {
    effectivePermissions.push('noticias');
  }

  // Auto-grant 'accounting_changes' for users who already have 'controls' (backward compatibility)
  if (
    effectivePermissions.some(p => p === 'controls' || p.startsWith('controls:') || p === 'financas' || p.startsWith('financas:') || p === 'admin_financas' || p.startsWith('admin_financas:') || p === 'fleet_fuel' || p.startsWith('fleet_fuel:')) &&
    !effectivePermissions.some(p => p === 'accounting_changes' || p.startsWith('accounting_changes:'))
  ) {
    const controlsLevelGrant = effectivePermissions.find(p => p.startsWith('controls:') || p.startsWith('financas:') || p.startsWith('admin_financas:') || p.startsWith('fleet_fuel:'));
    if (controlsLevelGrant) {
      effectivePermissions.push(`accounting_changes:${controlsLevelGrant.split(':')[1] || 'edit'}`);
    } else if (effectivePermissions.some(p => p === 'controls' || p === 'financas' || p === 'admin_financas' || p === 'fleet_fuel')) {
      effectivePermissions.push('accounting_changes');
    }
  }

  // Auto-grant 'fleet_fuel' for users who already have 'controls' or 'patrimonio'
  if (
    effectivePermissions.some(p => p === 'controls' || p.startsWith('controls:') || p === 'patrimonio') &&
    !effectivePermissions.some(p => p === 'fleet_fuel' || p.startsWith('fleet_fuel:'))
  ) {
    const controlsLevelGrant = effectivePermissions.find(p => p.startsWith('controls:') || p.startsWith('financas:') || p.startsWith('admin_financas:') || p.startsWith('fleet_fuel:'));
    if (controlsLevelGrant) {
      effectivePermissions.push(controlsLevelGrant.replace('controls:', 'fleet_fuel:'));
    } else if (effectivePermissions.includes('controls') || effectivePermissions.includes('patrimonio')) {
      effectivePermissions.push('fleet_fuel');
    }
  }

  // Auto-grant 'consultorio_medico' for users who have 'saude:admin'
  if (
    effectivePermissions.some(p => p === 'saude:admin') &&
    !effectivePermissions.some(p => p === 'consultorio_medico' || p.startsWith('consultorio_medico:'))
  ) {
    effectivePermissions.push('consultorio_medico:admin');
  }

  // Auto-grant 'course_certificates' para quem tem acesso a certidões ou educação
  if (
    effectivePermissions.some(p => p.startsWith('certificates') || p.startsWith('education')) &&
    !effectivePermissions.some(p => p === 'course_certificates' || p.startsWith('course_certificates:'))
  ) {
    effectivePermissions.push('course_certificates:admin');
  }

  // 1. Procurar por permissão granular específica no formato "modulo:nivel"
  const adminPattern = `${moduleId}:admin`;
  const editPattern = `${moduleId}:edit`;
  const viewPattern = `${moduleId}:view`;

  if (effectivePermissions.includes(adminPattern as any)) return 'admin';
  if (effectivePermissions.includes(editPattern as any)) return 'edit';
  if (effectivePermissions.includes(viewPattern as any)) return 'view';

  // 2. Procurar por permissão no formato clássico "modulo" (compatibilidade retroativa)
  if (effectivePermissions.includes(moduleId as any)) {
    // Associa o nível ao papel global do usuário
    if (user.role === 'Admin') return 'admin';
    if (user.role === 'Editor') return 'edit';
    if (user.role === 'Visualizador') return 'view';
    return 'view'; // Fallback seguro
  }

  // 3. Caso especial para Saúde: se o usuário possui acesso específico ao consultório médico,
  // ele deve receber acesso correspondente ao módulo 'saude' para que o menu de Secretarias funcione
  if (moduleId === 'saude') {
    if (
      effectivePermissions.includes('consultorio_medico:admin' as any) ||
      effectivePermissions.includes('saude:consultorio:admin' as any)
    ) {
      return 'admin';
    }
    if (
      effectivePermissions.includes('consultorio_medico:edit' as any) ||
      effectivePermissions.includes('saude:consultorio:edit' as any)
    ) {
      return 'edit';
    }
    if (
      effectivePermissions.includes('consultorio_medico:view' as any) ||
      effectivePermissions.includes('saude:consultorio:view' as any) ||
      effectivePermissions.includes('consultorio_medico' as any)
    ) {
      return 'view';
    }
  }

  // 4. Sem permissão declarada para este módulo
  return 'none';
}

/**
 * Verifica se o usuário tem o nível de permissão necessário (ou superior) para um módulo.
 * A hierarquia é: admin > edit > view > none.
 */
export function hasPermission(
  user: AdminUser | null | undefined,
  moduleId: View,
  requiredLevel: PermissionLevel
): boolean {
  if (!user) return false;
  if (user.role === 'Super Admin') return true;
  if (user.status === 'Inativo' || user.status === 'Bloqueado') return false;

  // O módulo de suporte é sempre acessível a todos os usuários ativos
  if (moduleId === 'support') return true;

  const currentLevel = getModulePermissionLevel(user, moduleId);

  const levels: Record<PermissionLevel, number> = {
    'none': 0,
    'view': 1,
    'edit': 2,
    'admin': 3
  };

  return levels[currentLevel] >= levels[requiredLevel];
}

/**
 * Traduz o nível de permissão para uma string amigável em português.
 */
export function getPermissionLevelLabel(level: PermissionLevel): string {
  switch (level) {
    case 'none': return 'Sem Acesso';
    case 'view': return 'Visualizar';
    case 'edit': return 'Editar';
    case 'admin': return 'Administrar';
  }
}

/**
 * Verifica se o usuário tem permissão para acessar o Consultório Médico & Triagem (PEP).
 */
export function hasHealthConsultorioAccess(user: AdminUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'Super Admin') return true;
  if (user.status === 'Inativo' || user.status === 'Bloqueado') return false;

  const perms: string[] = (user.permissions as unknown as string[]) || [];

  // Super Admin ou Administrador com permissão de saúde total
  if (perms.includes('saude:admin')) return true;

  // Checa permissões diretas de consultório
  const hasConsultorio = perms.some(p => 
    p === 'consultorio_medico' || 
    p.startsWith('consultorio_medico:') || 
    p === 'saude:consultorio' || 
    p.startsWith('saude:consultorio:')
  );
  if (hasConsultorio) return true;

  // Administrador com acesso geral a 'saude' tem acesso ao consultório
  if (user.role === 'Admin' && perms.includes('saude')) return true;

  return false;
}

/**
 * Verifica se o usuário tem permissão para acessar a Regulação & Farmácia.
 */
export function hasHealthRegulacaoAccess(user: AdminUser | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'Super Admin') return true;
  if (user.status === 'Inativo' || user.status === 'Bloqueado') return false;

  const perms: string[] = (user.permissions as unknown as string[]) || [];

  // Super Admin ou permissão saude:admin
  if (perms.includes('saude:admin')) return true;

  // Se tiver permissões explícitas de regulação ou saude geral (edit, view, admin)
  const hasSaudeRegulacao = perms.some(p => 
    p === 'saude' || 
    p === 'saude:edit' || 
    p === 'saude:view' || 
    p === 'saude:admin' || 
    p === 'saude:regulacao' || 
    p.startsWith('saude:regulacao:')
  );
  if (hasSaudeRegulacao) return true;

  return false;
}
