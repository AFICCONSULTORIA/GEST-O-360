import React, { useState } from 'react';
import { AlertCircle, Eye, Lock, ShieldCheck, X } from 'lucide-react';
import {
  AUTHORIZABLE_SUPPORT_MODULES,
  isModuleBlockedForSupport
} from '../../../lib/api/supportModuleMap';
import { SupportSessionLevel } from '../../../lib/api/supportSessions';

interface RequestAssistedSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultModule?: string | null;
  onSubmit: (params: {
    level: SupportSessionLevel;
    modules: string[];
    reason: string;
    durationMinutes: number;
  }) => Promise<string | null>;
}

export const RequestAssistedSessionModal: React.FC<RequestAssistedSessionModalProps> = ({
  isOpen,
  onClose,
  defaultModule,
  onSubmit
}) => {
  const initialModules =
    defaultModule && !isModuleBlockedForSupport(defaultModule) ? [defaultModule] : [];
  const [level, setLevel] = useState<SupportSessionLevel>(1);
  const [selectedModules, setSelectedModules] = useState<string[]>(initialModules);
  const [reason, setReason] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleModule = (key: string) => {
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!reason.trim()) {
      setErrorMsg('Informe o motivo da solicitação para o usuário.');
      return;
    }
    if (level >= 2 && selectedModules.length === 0) {
      setErrorMsg('Selecione ao menos um módulo autorizável.');
      return;
    }

    setIsSending(true);
    const err = await onSubmit({
      level,
      modules: selectedModules,
      reason,
      durationMinutes
    });
    setIsSending(false);

    if (err) {
      setErrorMsg(err);
      return;
    }
    setReason('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[195] bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 w-full max-w-lg rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Eye size={18} />
            <div>
              <h3 className="text-sm font-black">Solicitar sessão assistida</h3>
              <p className="text-[11px] text-emerald-100">
                O usuário precisará autorizar explicitamente antes de qualquer acesso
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0" /> {errorMsg}
            </div>
          )}

          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>Escopo atual (Orientação + Ações Especiais Auditadas):</strong> a sessão assistida
            registra o consentimento do usuário para orientação e ações especiais de conta (desbloqueio e
            redefinição de senha via supervisor). Não há acesso direto às tabelas internas da prefeitura nesta fase.
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 1 as SupportSessionLevel, title: 'Nível 1 · Orientar', desc: 'Orientação sem acesso a dados' },
              { id: 2 as SupportSessionLevel, title: 'Nível 2 · Guiado', desc: 'Acompanhamento com consentimento' },
              { id: 3 as SupportSessionLevel, title: 'Nível 3 · Registro auditado', desc: 'Registro formal de correção (N2+)' },
              { id: 4 as SupportSessionLevel, title: 'Nível 4 · Ação especial', desc: 'Desbloqueio/senha (Supervisor)' }
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLevel(opt.id)}
                className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  level === opt.id
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10'
                    : 'border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <p className="text-xs font-black text-neutral-900 dark:text-white">{opt.title}</p>
                <p className="text-[10px] text-neutral-500 mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>

          {level >= 2 && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Módulos solicitados
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
                {AUTHORIZABLE_SUPPORT_MODULES.map((m) => {
                  const active = selectedModules.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleModule(m.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-neutral-500 flex items-center gap-1">
                <Lock size={11} className="text-amber-600 shrink-0" />
                Saúde, Assistência Social, Votação, E-mails e Diário Oficial são sempre bloqueados no banco.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              Motivo visível ao usuário *
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex.: Verificar o erro ao gerar o relatório de abastecimento na tela de Frotas."
              className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
              Duração máxima
            </label>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold"
            >
              <option value={15}>15 minutos</option>
              <option value={30}>30 minutos (padrão)</option>
              <option value={45}>45 minutos</option>
              <option value={60}>60 minutos</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSending}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck size={14} />
              {isSending ? 'Enviando...' : 'Enviar pedido ao usuário'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
