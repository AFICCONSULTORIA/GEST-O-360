import React from 'react';
import { ShieldCheck, Sparkles, Wrench, X } from 'lucide-react';
import type { Institution } from '../../types';
import type { ManagedSystemTab } from '../../services/moduleMaintenanceService';
import { ModuleMaintenanceScreen } from '../../components/ModuleMaintenanceScreen';

export interface MaintenanceFormState {
  is_under_maintenance: boolean;
  title: string;
  message: string;
  estimated_return: string;
  target_institutions: string[];
  allow_super_admin_bypass: boolean;
}

const MESSAGE_PRESETS = [
  {
    label: 'Melhorias e Atualizações',
    title: 'Módulo em Manutenção',
    message:
      'Estamos aplicando melhorias e novas funcionalidades nesta aba. O acesso será restabelecido automaticamente assim que concluirmos os ajustes.',
  },
  {
    label: 'Ajuste Técnico / Banco de Dados',
    title: 'Manutenção Técnica em Andamento',
    message:
      'Nossa equipe técnica está realizando ajustes de estabilidade e sincronização de dados neste módulo. Agradecemos a compreensão.',
  },
  {
    label: 'Adequação Normativa / Legal',
    title: 'Atualização de Regras e Normativas',
    message:
      'Este módulo passa temporariamente por atualização para adequação às normas vigentes. Em breve estará liberado para uso.',
  },
];

interface SaaSControlCenterMaintenanceModalProps {
  tab: ManagedSystemTab;
  institutions: Institution[];
  formState: MaintenanceFormState;
  isSaving: boolean;
  onChange: React.Dispatch<React.SetStateAction<MaintenanceFormState>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const SaaSControlCenterMaintenanceModal: React.FC<SaaSControlCenterMaintenanceModalProps> = ({
  tab,
  institutions,
  formState,
  isSaving,
  onChange,
  onClose,
  onSubmit,
}) => {
  const toggleInstitutionTarget = (instId: string) => {
    onChange((prev) => {
      const exists = prev.target_institutions.includes(instId);
      return {
        ...prev,
        target_institutions: exists
          ? prev.target_institutions.filter((id) => id !== instId)
          : [...prev.target_institutions, instId],
      };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between sticky top-0 bg-white dark:bg-neutral-900 z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-black text-neutral-900 dark:text-white">{tab.label}</h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {tab.categoryLabel} • <code className="font-mono">{tab.id}</code>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-6 space-y-5 text-xs">
          {/* Switch principal */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <div>
              <p className="font-bold text-sm text-neutral-900 dark:text-white">
                Ativar Modo Manutenção nesta aba
              </p>
              <p className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                Quando ativo, usuários que clicarem nesta aba verão o aviso abaixo em vez da tela do módulo.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={formState.is_under_maintenance}
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  is_under_maintenance: !prev.is_under_maintenance,
                }))
              }
              className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                formState.is_under_maintenance ? 'bg-amber-500' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  formState.is_under_maintenance ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Modelos rápidos */}
          <div className="space-y-2">
            <label className="font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Modelos rápidos de mensagem
            </label>
            <div className="flex flex-wrap gap-2">
              {MESSAGE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      title: preset.title,
                      message: preset.message,
                    }))
                  }
                  className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-amber-500/15 hover:text-amber-700 dark:hover:text-amber-300 border border-neutral-200 dark:border-neutral-700 font-semibold transition cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-neutral-700 dark:text-neutral-300">
                Título do Aviso
              </label>
              <input
                type="text"
                required
                value={formState.title}
                onChange={(e) => onChange((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ex: Módulo em Manutenção"
                className="w-full mt-1.5 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-3 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500 transition"
              />
            </div>

            <div>
              <label className="font-bold text-neutral-700 dark:text-neutral-300">
                Previsão de Retorno (Opcional)
              </label>
              <input
                type="datetime-local"
                value={formState.estimated_return}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, estimated_return: e.target.value }))
                }
                className="w-full mt-1.5 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-3 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500 transition"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-neutral-700 dark:text-neutral-300">
              Mensagem exibida ao usuário
            </label>
            <textarea
              rows={3}
              required
              value={formState.message}
              onChange={(e) => onChange((prev) => ({ ...prev, message: e.target.value }))}
              placeholder="Explique de forma clara o motivo da manutenção..."
              className="w-full mt-1.5 bg-neutral-100 dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 rounded-xl p-3 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500 transition resize-y"
            />
          </div>

          {/* Escopo de Prefeituras */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-neutral-700 dark:text-neutral-300">
                Abrangência (Prefeituras afetadas)
              </label>
              {formState.target_institutions.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange((prev) => ({ ...prev, target_institutions: [] }))}
                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Aplicar para todas (Global)
                </button>
              )}
            </div>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Deixe nenhuma selecionada para aplicar em <strong>todas as prefeituras</strong>, ou selecione municípios específicos.
            </p>
            {institutions.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
                {institutions.map((inst) => {
                  const checked = formState.target_institutions.includes(inst.id);
                  return (
                    <label
                      key={inst.id}
                      className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition ${
                        checked
                          ? 'bg-amber-500/15 text-amber-900 dark:text-amber-200 font-bold'
                          : 'hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleInstitutionTarget(inst.id)}
                        className="accent-amber-500 rounded"
                      />
                      <span className="truncate">{inst.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bypass de Super Admin */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 cursor-pointer">
            <input
              type="checkbox"
              checked={formState.allow_super_admin_bypass}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  allow_super_admin_bypass: e.target.checked,
                }))
              }
              className="mt-0.5 accent-amber-500"
            />
            <div>
              <span className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Permitir acesso do Super Admin durante a manutenção
              </span>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Enquanto os servidores comuns veem o aviso de manutenção, o Super Admin continua podendo entrar na aba para testar e validar alterações.
              </p>
            </div>
          </label>

          {/* Pré-visualização */}
          <div className="space-y-2">
            <p className="font-bold text-neutral-700 dark:text-neutral-300">
              Pré-visualização do aviso para o servidor
            </p>
            <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <ModuleMaintenanceScreen
                moduleLabel={tab.label}
                config={{
                  title: formState.title,
                  message: formState.message,
                  estimated_return: formState.estimated_return
                    ? new Date(formState.estimated_return).toISOString()
                    : null,
                }}
                compact
              />
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 font-bold transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black shadow-lg shadow-amber-500/20 transition disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? 'Salvando...' : 'Salvar Configuração'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SaaSControlCenterMaintenanceModal;
