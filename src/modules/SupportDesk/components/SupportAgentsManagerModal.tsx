import React, { useState } from 'react';
import { AlertCircle, Plus, ShieldCheck, Users, X } from 'lucide-react';
import {
  SupportAgent,
  SupportAgentRole,
  SupportAgentStatus,
  upsertSupportAgent
} from '../../../lib/api/supportDesk';
import { showToast } from '../../../components/ui/Toast';

interface SupportAgentsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  agents: SupportAgent[];
  onAgentsUpdated: () => void;
}

const ROLE_LABEL: Record<SupportAgentRole, string> = {
  n1: 'Atendente N1 (Fila + Níveis 1 e 2)',
  n2: 'Técnico N2 (N1 + Correções Nível 3)',
  supervisor: 'Supervisor (N2 + Ações Especiais e Gestão)'
};

export const SupportAgentsManagerModal: React.FC<SupportAgentsManagerModalProps> = ({
  isOpen,
  onClose,
  agents,
  onAgentsUpdated
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<SupportAgentRole>('n1');
  const [status, setStatus] = useState<SupportAgentStatus>('ativo');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !email.trim()) {
      setFormError('Nome e e-mail do atendente são obrigatórios.');
      return;
    }
    setIsSaving(true);
    const res = await upsertSupportAgent({ name, email, role, status, requireMfa: true });
    setIsSaving(false);

    if (res.error) {
      setFormError(res.error);
      return;
    }

    showToast(`Atendente ${name} salvo na equipe de suporte.`, 'success');
    setName('');
    setEmail('');
    setRole('n1');
    setStatus('ativo');
    onAgentsUpdated();
  };

  const handleToggleStatus = async (agent: SupportAgent) => {
    const nextStatus: SupportAgentStatus = agent.status === 'ativo' ? 'bloqueado' : 'ativo';
    const res = await upsertSupportAgent({
      id: agent.id,
      name: agent.name,
      email: agent.email,
      role: agent.role,
      status: nextStatus,
      allowedInstitutionIds: agent.allowed_institution_ids,
      requireMfa: agent.require_mfa
    });
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    showToast(`Status de ${agent.name} alterado para ${nextStatus}.`, 'success');
    onAgentsUpdated();
  };

  return (
    <div className="fixed inset-0 z-[190] bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users size={18} className="text-emerald-400" />
            <div>
              <h3 className="text-sm font-black">Equipe da Central de Atendimento</h3>
              <p className="text-[11px] text-neutral-400">
                Tabela isolada (support_agents) — atendentes trabalham sem acesso de Super Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-3"
          >
            <h4 className="text-xs font-black uppercase tracking-wider text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5">
              <Plus size={14} className="text-emerald-600" /> Cadastrar atendente
            </h4>
            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={14} /> {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome completo"
                className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail de login (Auth)"
                className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as SupportAgentRole)}
                className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              >
                {(['n1', 'n2', 'supervisor'] as SupportAgentRole[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer disabled:opacity-50"
              >
                {isSaving ? 'Salvando...' : 'Adicionar'}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {agents.length === 0 ? (
              <p className="text-center text-xs text-neutral-400 py-6">
                Nenhum atendente cadastrado em support_agents ainda.
              </p>
            ) : (
              agents.map((ag) => (
                <div
                  key={ag.id}
                  className="p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {ag.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[10px] font-black uppercase">
                        {ag.role}
                      </span>
                      {ag.require_mfa && (
                        <span
                          title="Verificação em 2 etapas obrigatória"
                          className="text-sky-600 dark:text-sky-400"
                        >
                          <ShieldCheck size={13} />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 truncate">{ag.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(ag)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer ${
                      ag.status === 'ativo'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {ag.status === 'ativo' ? 'Ativo' : 'Bloqueado'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
