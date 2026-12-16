import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  Globe,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { AdminUser, Institution, ModuleMaintenanceConfig, ModuleMaintenanceId } from '../../types';
import {
  DEFAULT_GLOBAL_MAINTENANCE_MESSAGE,
  DEFAULT_GLOBAL_MAINTENANCE_TITLE,
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_MAINTENANCE_TITLE,
  disableAllModuleMaintenance,
  fetchAllModuleMaintenance,
  GLOBAL_MAINTENANCE_MODULE_ID,
  GLOBAL_MAINTENANCE_TAB,
  saveModuleMaintenance,
  SYSTEM_MANAGED_TABS,
  type ManagedSystemTab,
} from '../../services/moduleMaintenanceService';
import { showToast } from '../../components/ui/Toast';
import {
  SaaSControlCenterMaintenanceModal,
  type MaintenanceFormState,
} from './SaaSControlCenterMaintenanceModal';
import { SaaSControlCenterSystemScreensPreview } from './SaaSControlCenterSystemScreensPreview';

interface SaaSControlCenterMaintenanceProps {
  institutions: Institution[];
  currentUser: AdminUser | null;
  onActiveCountChange?: (count: number) => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const SaaSControlCenterMaintenance: React.FC<SaaSControlCenterMaintenanceProps> = ({
  institutions,
  currentUser,
  onActiveCountChange,
}) => {
  const [configsByModule, setConfigsByModule] = useState<Record<string, ModuleMaintenanceConfig>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingModuleId, setSavingModuleId] = useState<string | null>(null);
  const [isReleasingAll, setIsReleasingAll] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'maintenance' | 'operational'>('all');
  const [viewMode, setViewMode] = useState<'manage' | 'preview'>('manage');

  const [editingTab, setEditingTab] = useState<ManagedSystemTab | null>(null);
  const [formState, setFormState] = useState<MaintenanceFormState>({
    is_under_maintenance: true,
    title: DEFAULT_MAINTENANCE_TITLE,
    message: DEFAULT_MAINTENANCE_MESSAGE,
    estimated_return: '',
    target_institutions: [],
    allow_super_admin_bypass: true,
  });

  const loadConfigs = async () => {
    setIsLoading(true);
    setLoadError(null);
    const { data, error } = await fetchAllModuleMaintenance();
    if (error) {
      setLoadError(error);
    } else {
      const map: Record<string, ModuleMaintenanceConfig> = {};
      for (const item of data) {
        map[item.module_id] = item;
      }
      setConfigsByModule(map);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadConfigs();
  }, []);

  const globalConfig = configsByModule[GLOBAL_MAINTENANCE_MODULE_ID];
  const isGlobalMaintenanceActive = Boolean(globalConfig?.is_under_maintenance);

  const activeMaintenanceIds = useMemo(() => {
    return SYSTEM_MANAGED_TABS.filter((tab) => configsByModule[tab.id]?.is_under_maintenance).map(
      (tab) => tab.id
    );
  }, [configsByModule]);

  useEffect(() => {
    onActiveCountChange?.(isGlobalMaintenanceActive ? SYSTEM_MANAGED_TABS.length : activeMaintenanceIds.length);
  }, [activeMaintenanceIds.length, isGlobalMaintenanceActive, onActiveCountChange]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const tab of SYSTEM_MANAGED_TABS) {
      if (!map.has(tab.categoryId)) {
        map.set(tab.categoryId, tab.categoryLabel);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, []);

  const filteredTabs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return SYSTEM_MANAGED_TABS.filter((tab) => {
      const isMaintenance = Boolean(configsByModule[tab.id]?.is_under_maintenance);
      if (categoryFilter !== 'all' && tab.categoryId !== categoryFilter) return false;
      if (statusFilter === 'maintenance' && !isMaintenance) return false;
      if (statusFilter === 'operational' && isMaintenance) return false;
      if (!q) return true;
      return (
        tab.label.toLowerCase().includes(q) ||
        tab.id.toLowerCase().includes(q) ||
        tab.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [searchTerm, categoryFilter, statusFilter, configsByModule]);

  const openConfigModal = (tab: ManagedSystemTab) => {
    const existing = configsByModule[tab.id];
    const isGlobal = tab.id === GLOBAL_MAINTENANCE_MODULE_ID;
    setEditingTab(tab);
    setFormState({
      is_under_maintenance: existing ? existing.is_under_maintenance : true,
      title: existing?.title || (isGlobal ? DEFAULT_GLOBAL_MAINTENANCE_TITLE : DEFAULT_MAINTENANCE_TITLE),
      message: existing?.message || (isGlobal ? DEFAULT_GLOBAL_MAINTENANCE_MESSAGE : DEFAULT_MAINTENANCE_MESSAGE),
      estimated_return: toDatetimeLocalValue(existing?.estimated_return),
      target_institutions: existing?.target_institutions || [],
      allow_super_admin_bypass: existing?.allow_super_admin_bypass ?? true,
    });
  };

  const handleToggleGlobalMaintenance = async () => {
    const nextState = !isGlobalMaintenanceActive;
    setSavingModuleId(GLOBAL_MAINTENANCE_MODULE_ID);

    const res = await saveModuleMaintenance(
      {
        module_id: GLOBAL_MAINTENANCE_MODULE_ID,
        is_under_maintenance: nextState,
        title: globalConfig?.title || DEFAULT_GLOBAL_MAINTENANCE_TITLE,
        message: globalConfig?.message || DEFAULT_GLOBAL_MAINTENANCE_MESSAGE,
        estimated_return: globalConfig?.estimated_return || null,
        target_institutions: globalConfig?.target_institutions || [],
        allow_super_admin_bypass: globalConfig?.allow_super_admin_bypass ?? true,
      },
      currentUser
    );

    setSavingModuleId(null);

    if (res.success && res.data) {
      setConfigsByModule((prev) => ({ ...prev, [GLOBAL_MAINTENANCE_MODULE_ID]: res.data! }));
      showToast(
        nextState
          ? 'Manutenção Geral ATIVADA! Quem tentar acessar o sistema já verá o aviso de manutenção.'
          : 'Manutenção Geral desativada. O acesso ao sistema foi liberado.',
        nextState ? 'warning' : 'success'
      );
    } else {
      showToast('Erro ao atualizar manutenção geral: ' + (res.error || 'Erro desconhecido'), 'error');
    }
  };

  const handleQuickToggle = async (tab: ManagedSystemTab) => {
    const existing = configsByModule[tab.id];
    const nextState = !existing?.is_under_maintenance;
    setSavingModuleId(tab.id);

    const res = await saveModuleMaintenance(
      {
        module_id: tab.id,
        is_under_maintenance: nextState,
        title: existing?.title || DEFAULT_MAINTENANCE_TITLE,
        message: existing?.message || DEFAULT_MAINTENANCE_MESSAGE,
        estimated_return: existing?.estimated_return || null,
        target_institutions: existing?.target_institutions || [],
        allow_super_admin_bypass: existing?.allow_super_admin_bypass ?? true,
      },
      currentUser
    );

    setSavingModuleId(null);

    if (res.success && res.data) {
      setConfigsByModule((prev) => ({ ...prev, [tab.id]: res.data! }));
      showToast(
        nextState
          ? `"${tab.label}" colocada em manutenção.`
          : `"${tab.label}" liberada para os usuários.`,
        nextState ? 'warning' : 'success'
      );
    } else {
      showToast('Erro ao atualizar status da aba: ' + (res.error || 'Erro desconhecido'), 'error');
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTab) return;

    setSavingModuleId(editingTab.id);
    const estimatedIso = formState.estimated_return
      ? new Date(formState.estimated_return).toISOString()
      : null;

    const res = await saveModuleMaintenance(
      {
        module_id: editingTab.id,
        is_under_maintenance: formState.is_under_maintenance,
        title: formState.title,
        message: formState.message,
        estimated_return: estimatedIso,
        target_institutions: formState.target_institutions,
        allow_super_admin_bypass: formState.allow_super_admin_bypass,
      },
      currentUser
    );

    setSavingModuleId(null);

    if (res.success && res.data) {
      setConfigsByModule((prev) => ({ ...prev, [editingTab.id]: res.data! }));
      showToast(
        formState.is_under_maintenance
          ? `Manutenção salva e ativa para "${editingTab.label}".`
          : `Configuração salva. "${editingTab.label}" está operacional.`,
        'success'
      );
      setEditingTab(null);
    } else {
      showToast('Erro ao salvar manutenção: ' + (res.error || 'Erro desconhecido'), 'error');
    }
  };

  const handleReleaseAll = async () => {
    const idsToRelease: ModuleMaintenanceId[] = [
      ...activeMaintenanceIds,
      ...(isGlobalMaintenanceActive ? [GLOBAL_MAINTENANCE_MODULE_ID] : []),
    ];
    if (idsToRelease.length === 0) return;
    setIsReleasingAll(true);
    const res = await disableAllModuleMaintenance(idsToRelease, currentUser);
    setIsReleasingAll(false);

    if (res.success) {
      setConfigsByModule((prev) => {
        const next = { ...prev };
        for (const id of idsToRelease) {
          if (next[id]) {
            next[id] = { ...next[id], is_under_maintenance: false };
          }
        }
        return next;
      });
      showToast('Sistema geral e todas as abas foram liberados para acesso normal.', 'success');
    } else {
      showToast('Erro ao liberar abas: ' + (res.error || 'Erro desconhecido'), 'error');
    }
  };

  const totalTabs = SYSTEM_MANAGED_TABS.length;
  const maintenanceCount = isGlobalMaintenanceActive ? totalTabs : activeMaintenanceIds.length;
  const operationalCount = totalTabs - maintenanceCount;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <Wrench className="w-5 h-5 text-amber-500" />
            Gestão de Abas & Modo Manutenção
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Ative avisos de manutenção por aba enquanto trabalha em atualizações. Os servidores verão a mensagem personalizada ao tentar acessar.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 bg-neutral-100 dark:bg-neutral-900 p-1 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => setViewMode('manage')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'manage'
                  ? 'bg-amber-500 text-neutral-950 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Gerenciar Abas
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'preview'
                  ? 'bg-amber-500 text-neutral-950 shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Pré-visualizar Telas
            </button>
          </div>

          {viewMode === 'manage' && !isGlobalMaintenanceActive && (
            <button
              type="button"
              onClick={handleToggleGlobalMaintenance}
              disabled={savingModuleId === GLOBAL_MAINTENANCE_MODULE_ID}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 transition disabled:opacity-50 cursor-pointer shadow-sm"
            >
              <ShieldAlert className="w-4 h-4" />
              {savingModuleId === GLOBAL_MAINTENANCE_MODULE_ID ? 'Ativando...' : 'Deixar Tudo em Manutenção'}
            </button>
          )}
          {viewMode === 'manage' && (maintenanceCount > 0 || isGlobalMaintenanceActive) && (
            <button
              type="button"
              onClick={handleReleaseAll}
              disabled={isReleasingAll}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 transition disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isReleasingAll
                ? 'Liberando...'
                : isGlobalMaintenanceActive
                ? 'Liberar Sistema Completo'
                : `Liberar Todas (${maintenanceCount})`}
            </button>
          )}
          {viewMode === 'manage' && (
            <button
              type="button"
              onClick={loadConfigs}
              disabled={isLoading}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-2 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          )}
        </div>
      </div>

      {viewMode === 'preview' ? (
        <SaaSControlCenterSystemScreensPreview />
      ) : (
      <>

      {/* Banner de Manutenção Geral do Sistema */}
      <div
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition ${
          isGlobalMaintenanceActive
            ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-500/40 ring-1 ring-rose-500/20'
            : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              isGlobalMaintenanceActive
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            <ShieldAlert className={`w-5 h-5 ${isGlobalMaintenanceActive ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-black text-neutral-900 dark:text-white">
                Manutenção Geral do Sistema (Acesso Total)
              </h4>
              {isGlobalMaintenanceActive ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-600 text-white">
                  Tudo em Manutenção
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  Acesso Normal
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
              {isGlobalMaintenanceActive
                ? 'O sistema inteiro está bloqueado. Qualquer pessoa que tentar acessar já vê a tela de manutenção com o técnico animado e o mini-game (Super Admins continuam com acesso liberado).'
                : 'Com um clique, bloqueie o acesso ao sistema inteiro: quem abrir o endereço já verá automaticamente o aviso de manutenção antes mesmo do login.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => openConfigModal(GLOBAL_MAINTENANCE_TAB)}
            className="px-3.5 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 text-neutral-700 dark:text-neutral-200 text-xs font-bold transition cursor-pointer"
          >
            Configurar Aviso Geral
          </button>
          <button
            type="button"
            onClick={handleToggleGlobalMaintenance}
            disabled={savingModuleId === GLOBAL_MAINTENANCE_MODULE_ID}
            className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer ${
              isGlobalMaintenanceActive
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
          >
            {isGlobalMaintenanceActive ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                {savingModuleId === GLOBAL_MAINTENANCE_MODULE_ID ? 'Liberando...' : 'Desativar Manutenção Geral'}
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4" />
                {savingModuleId === GLOBAL_MAINTENANCE_MODULE_ID ? 'Ativando...' : 'Deixar Tudo em Manutenção'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Abas Monitoradas</p>
            <p className="text-2xl font-black text-neutral-900 dark:text-white mt-1">{totalTabs}</p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center">
            <Settings2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-emerald-200/70 dark:border-emerald-500/20 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Operacionais</p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{operationalCount}</p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-amber-200/80 dark:border-amber-500/25 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Em Manutenção</p>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{maintenanceCount}</p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Wrench className={`w-5 h-5 ${maintenanceCount > 0 ? 'animate-pulse' : ''}`} />
          </div>
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Não foi possível carregar a tabela de manutenção no Supabase.</p>
            <p className="mt-0.5 opacity-80">
              Verifique se a migration <code className="font-mono">platform_module_maintenance</code> foi aplicada. Detalhe: {loadError}
            </p>
          </div>
        </div>
      )}

      {/* Barra de Filtros */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar aba por nome, categoria ou código (ex: saude, education, financas)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500 transition"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-neutral-950 p-1 rounded-xl border border-neutral-200 dark:border-neutral-800">
            {([
              { id: 'all', label: 'Todas' },
              { id: 'maintenance', label: 'Em Manutenção' },
              { id: 'operational', label: 'Operacionais' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === opt.id
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-amber-500 text-neutral-950'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
            }`}
          >
            Todas as Categorias
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-amber-500 text-neutral-950'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Abas */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredTabs.map((tab) => {
          const Icon = tab.icon;
          const config = configsByModule[tab.id];
          const isMaintenance = Boolean(config?.is_under_maintenance);
          const isSaving = savingModuleId === tab.id;
          const targetCount = config?.target_institutions?.length || 0;

          return (
            <div
              key={tab.id}
              className={`bg-white dark:bg-neutral-900 rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                isMaintenance
                  ? 'border-amber-400/70 dark:border-amber-500/40 ring-1 ring-amber-500/15'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isMaintenance
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {tab.label}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="text-[10px] font-semibold text-neutral-500 dark:text-neutral-400">
                          {tab.categoryLabel}
                        </span>
                        <span className="text-neutral-300 dark:text-neutral-700">•</span>
                        <code className="text-[10px] font-mono text-neutral-400">{tab.id}</code>
                      </div>
                    </div>
                  </div>

                  {/* Toggle rápido */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isMaintenance}
                    disabled={isSaving}
                    onClick={() => handleQuickToggle(tab)}
                    title={isMaintenance ? 'Desativar manutenção' : 'Ativar manutenção'}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                      isMaintenance ? 'bg-amber-500' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        isMaintenance ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Badge de Status e Resumo da Mensagem */}
                <div className="flex items-center gap-2 flex-wrap">
                  {isMaintenance ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      <Wrench className="w-3 h-3" />
                      Em Manutenção
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                      <CheckCircle2 className="w-3 h-3" />
                      Operacional
                    </span>
                  )}

                  {isMaintenance && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                      {targetCount === 0 ? (
                        <>
                          <Globe className="w-3 h-3" /> Global
                        </>
                      ) : (
                        <>
                          <Building2 className="w-3 h-3" /> {targetCount} prefeitura(s)
                        </>
                      )}
                    </span>
                  )}

                  {tab.isCore && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/10 text-sky-600 dark:text-sky-400">
                      Estrutural
                    </span>
                  )}
                </div>

                {isMaintenance && config && (
                  <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-500/5 border border-amber-200/70 dark:border-amber-500/20 space-y-1.5">
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200 line-clamp-1">
                      {config.title}
                    </p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 line-clamp-2 leading-relaxed">
                      {config.message}
                    </p>
                    {config.estimated_return && (
                      <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1 pt-0.5">
                        <Clock className="w-3 h-3" />
                        Retorno previsto:{' '}
                        {new Date(config.estimated_return).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                <span className="text-[10px] text-neutral-400 truncate">
                  {config?.updated_by ? `Atualizado por ${config.updated_by}` : 'Sem registros anteriores'}
                </span>
                <button
                  type="button"
                  onClick={() => openConfigModal(tab)}
                  className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-amber-500 hover:text-neutral-950 text-neutral-700 dark:text-neutral-200 text-xs font-bold transition shrink-0 cursor-pointer"
                >
                  Configurar Aviso
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredTabs.length === 0 && (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-10 text-center">
          <Wrench className="w-8 h-8 text-neutral-300 dark:text-neutral-700 mx-auto mb-2" />
          <p className="text-sm font-bold text-neutral-700 dark:text-neutral-300">Nenhuma aba encontrada</p>
          <p className="text-xs text-neutral-500 mt-1">Tente limpar a busca ou alterar os filtros.</p>
        </div>
      )}

      {editingTab && (
        <SaaSControlCenterMaintenanceModal
          tab={editingTab}
          institutions={institutions}
          formState={formState}
          isSaving={savingModuleId === editingTab.id}
          onChange={setFormState}
          onClose={() => setEditingTab(null)}
          onSubmit={handleSaveModal}
        />
      )}
      </>
      )}
    </div>
  );
};

export default SaaSControlCenterMaintenance;
