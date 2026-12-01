import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardCheck, KeyRound, ShieldCheck, Unlock, X } from 'lucide-react';
import {
  SpecialSupportAction,
  SupportAuditEntry,
  executeSpecialSupportAction,
  fetchSupportAuditHistory,
  logAuditedCorrection,
  saveCaseResolutionSummary
} from '../../../lib/api/supportAudit';
import { SupportCaseWithAssignment } from '../../../lib/api/supportDesk';
import { SupportSession, isSupportSessionCurrentlyActive } from '../../../lib/api/supportSessions';
import { showToast } from '../../../components/ui/Toast';

interface SupportAuditedActionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCase: SupportCaseWithAssignment | null;
  activeSession: SupportSession | null;
  onCaseResolved: (updated: SupportCaseWithAssignment) => void;
}

export const SupportAuditedActionsModal: React.FC<SupportAuditedActionsModalProps> = ({
  isOpen,
  onClose,
  selectedCase,
  activeSession,
  onCaseResolved
}) => {
  const [tab, setTab] = useState<'summary' | 'special' | 'audit'>('summary');
  const [summaryText, setSummaryText] = useState('');
  const [specialAction, setSpecialAction] = useState<SpecialSupportAction>('unlock_user');
  const [targetEmail, setTargetEmail] = useState('');
  const [specialReason, setSpecialReason] = useState('');
  const [tempPasswordResult, setTempPasswordResult] = useState<string | null>(null);
  const [auditEntries, setAuditEntries] = useState<SupportAuditEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasActiveLevel4 =
    Boolean(activeSession) &&
    isSupportSessionCurrentlyActive(activeSession) &&
    (activeSession?.level || 0) >= 4;

  useEffect(() => {
    if (!isOpen || !selectedCase) return;
    setSummaryText(selectedCase.resolution_summary || '');
    setTargetEmail(selectedCase.requester_email || '');
    setErrorMsg(null);
    setTempPasswordResult(null);
    void fetchSupportAuditHistory({ caseId: selectedCase.id }).then((res) => {
      if (res.data) setAuditEntries(res.data);
    });
  }, [isOpen, selectedCase?.id]);

  if (!isOpen || !selectedCase) return null;

  const handleSaveResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summaryText.trim()) {
      setErrorMsg('Descreva o que foi alterado ou orientado para o usuário.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);

    await logAuditedCorrection({
      sessionId: activeSession?.id || null,
      caseId: selectedCase.id,
      institutionId: selectedCase.institution_id,
      moduleKey: selectedCase.module || 'geral',
      summary: summaryText
    });

    const res = await saveCaseResolutionSummary({
      caseId: selectedCase.id,
      summary: summaryText
    });
    setBusy(false);

    if (res.error || !res.data) {
      setErrorMsg(res.error || 'Falha ao salvar resumo.');
      return;
    }

    showToast('Resumo auditado salvo e chamado marcado como resolvido.', 'success');
    onCaseResolved({ ...selectedCase, ...res.data });
    onClose();
  };

  const handleRunSpecialAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !hasActiveLevel4) {
      setErrorMsg('Exige uma sessão assistida Nível 4 ativa e autorizada pelo Administrador.');
      return;
    }
    if (!targetEmail.trim() || !specialReason.trim()) {
      setErrorMsg('Informe o e-mail do usuário alvo e o motivo da ação.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setTempPasswordResult(null);

    const res = await executeSpecialSupportAction({
      sessionId: activeSession.id,
      caseId: selectedCase.id,
      institutionId: selectedCase.institution_id,
      action: specialAction,
      targetEmail,
      reason: specialReason
    });
    setBusy(false);

    if (res.error) {
      setErrorMsg(res.error);
      return;
    }

    if (res.data?.temporaryPassword) {
      setTempPasswordResult(res.data.temporaryPassword);
    }
    showToast('Ação especial executada e registrada na auditoria imutável.', 'success');
    void fetchSupportAuditHistory({ caseId: selectedCase.id }).then((h) => {
      if (h.data) setAuditEntries(h.data);
    });
  };

  return (
    <div className="fixed inset-0 z-[195] bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 w-full max-w-xl rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck size={18} className="text-emerald-400" />
            <div>
              <h3 className="text-sm font-black">Ações Auditadas & Resolução</h3>
              <p className="text-[11px] text-neutral-400">{selectedCase.protocol}</p>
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

        <div className="px-6 pt-4 flex gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3">
          {[
            { id: 'summary', label: 'Resumo & Resolver' },
            { id: 'special', label: 'Ação Especial (Nível 4)' },
            { id: 'audit', label: `Auditoria (${auditEntries.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as 'summary' | 'special' | 'audit');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                tab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0" /> {errorMsg}
            </div>
          )}

          {tab === 'summary' && (
            <form onSubmit={handleSaveResolution} className="space-y-3">
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                Resumo do que foi alterado / orientado (visível ao usuário e gravado na auditoria)
              </label>
              <textarea
                required
                rows={4}
                value={summaryText}
                onChange={(e) => setSummaryText(e.target.value)}
                placeholder="Ex.: Ajustado o filtro de competência e reprocessado o relatório de abastecimento."
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs resize-none outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={14} /> {busy ? 'Salvando...' : 'Salvar resumo e marcar como resolvido'}
              </button>
            </form>
          )}

          {tab === 'special' && (
            <form onSubmit={handleRunSpecialAction} className="space-y-3">
              {!hasActiveLevel4 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                  Solicite primeiro uma <strong>Sessão Assistida Nível 4</strong> autorizada por um
                  Administrador da Prefeitura para habilitar ações especiais.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSpecialAction('unlock_user')}
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    specialAction === 'unlock_user'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  <Unlock size={15} className="text-emerald-600" /> Desbloquear usuário
                </button>
                <button
                  type="button"
                  onClick={() => setSpecialAction('reset_user_password')}
                  className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer ${
                    specialAction === 'reset_user_password'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/10'
                      : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  <KeyRound size={15} className="text-amber-600" /> Reset de senha seguro
                </button>
              </div>

              <input
                type="email"
                required
                value={targetEmail}
                onChange={(e) => setTargetEmail(e.target.value)}
                placeholder="E-mail do servidor nesta prefeitura"
                className="w-full px-3.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
              />

              <textarea
                required
                rows={2}
                value={specialReason}
                onChange={(e) => setSpecialReason(e.target.value)}
                placeholder="Motivo auditado da ação especial..."
                className="w-full px-3.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs resize-none"
              />

              {tempPasswordResult && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs space-y-1">
                  <p className="font-black text-emerald-800 dark:text-emerald-300">
                    Senha temporária gerada (exibida uma única vez, nunca gravada no log):
                  </p>
                  <p className="font-mono text-sm font-black select-all text-neutral-900 dark:text-white">
                    {tempPasswordResult}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !hasActiveLevel4}
                className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-black uppercase flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ShieldCheck size={14} /> {busy ? 'Executando...' : 'Executar ação especial'}
              </button>
            </form>
          )}

          {tab === 'audit' && (
            <div className="space-y-2">
              {auditEntries.length === 0 ? (
                <p className="text-center text-xs text-neutral-400 py-6">
                  Nenhum evento de auditoria registrado neste chamado.
                </p>
              ) : (
                auditEntries.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-black">
                      <span className="text-emerald-700 dark:text-emerald-400">{ev.action}</span>
                      <span className="text-[10px] text-neutral-400">
                        {new Date(ev.created_at).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                      Autor: <strong>{ev.actor_email || ev.actor_user_id || 'Sistema'}</strong>
                      {ev.module_key ? ` · Módulo: ${ev.module_key}` : ''}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
