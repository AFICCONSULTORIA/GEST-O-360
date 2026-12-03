import React, { useEffect, useState } from 'react';
import { Clock, Eye, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  SupportSession,
  authorizeAssistedSession,
  endAssistedSession,
  fetchMyPendingOrActiveSessions,
  getSessionRemainingSeconds,
  isSupportSessionCurrentlyActive,
  rejectAssistedSession,
  subscribeToSupportSessions
} from '../../lib/api/supportSessions';
import { getSupportModuleLabel } from '../../lib/api/supportModuleMap';
import { showToast } from '../ui/Toast';

const formatCountdown = (seconds: number): string => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const AssistedSessionBanner: React.FC = () => {
  const [sessions, setSessions] = useState<SupportSession[]>([]);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void supabase.auth.getUser().then(({ data }) => {
      if (!active || !data?.user) return;
      const uid = data.user.id;

      void fetchMyPendingOrActiveSessions().then((res) => {
        if (active && res.data) setSessions(res.data);
      });

      unsubscribe = subscribeToSupportSessions('requested_for_user_id', uid, (updated) => {
        setSessions((prev) => {
          const filtered = prev.filter((s) => s.id !== updated.id);
          if (updated.status === 'pending' || updated.status === 'active') {
            return [updated, ...filtered];
          }
          return filtered;
        });
      });
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const activeSession = sessions.find((s) => isSupportSessionCurrentlyActive(s, nowTick)) || null;
  const pendingSession = sessions.find((s) => s.status === 'pending') || null;

  useEffect(() => {
    if (!activeSession) return;
    const timer = window.setInterval(() => setNowTick(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [activeSession?.id]);

  const handleAuthorize = async (session: SupportSession) => {
    setBusyId(session.id);
    const res = await authorizeAssistedSession(session.id);
    setBusyId(null);
    if (res.error || !res.data) {
      showToast(res.error || 'Erro ao autorizar sessão assistida.', 'error');
      return;
    }
    setSessions((prev) => [res.data!, ...prev.filter((s) => s.id !== res.data!.id)]);
    showToast('Acesso assistido autorizado. Você pode encerrar a qualquer momento.', 'success');
  };

  const handleReject = async (session: SupportSession) => {
    setBusyId(session.id);
    const res = await rejectAssistedSession(session.id);
    setBusyId(null);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== session.id));
    showToast('Solicitação de acesso recusada.', 'info');
  };

  const handleEndNow = async (session: SupportSession) => {
    setBusyId(session.id);
    const res = await endAssistedSession(session.id, 'Encerrado pelo usuário');
    setBusyId(null);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== session.id));
    showToast('Sessão assistida encerrada imediatamente.', 'success');
  };

  if (!activeSession && !pendingSession) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[170] w-[94vw] max-w-2xl space-y-2 print:hidden">
      {activeSession && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-700 text-white shadow-xl border border-emerald-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <Eye size={18} className="shrink-0 mt-0.5 sm:mt-0 text-emerald-200" />
            <div className="min-w-0 text-xs">
              <p className="font-black truncate">
                Atendimento assistido: {activeSession.agent_name} · Nível {activeSession.level} (
                {activeSession.level === 4
                  ? 'Ação especial auditada'
                  : activeSession.level === 3
                  ? 'Registro de correção auditada'
                  : activeSession.level === 2
                  ? 'Acompanhamento guiado'
                  : 'Orientação'}
                )
              </p>
              <p className="text-[11px] text-emerald-100 truncate">
                Escopo: {activeSession.allowed_modules.map(getSupportModuleLabel).join(', ') || 'Orientação + Ações Especiais Auditadas'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-900/60 font-mono text-xs font-black inline-flex items-center gap-1">
              <Clock size={12} />
              {formatCountdown(getSessionRemainingSeconds(activeSession, nowTick))}
            </span>
            <button
              type="button"
              disabled={busyId === activeSession.id}
              onClick={() => void handleEndNow(activeSession)}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <XCircle size={13} /> Encerrar na hora
            </button>
          </div>
        </div>
      )}

      {pendingSession && (
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-2xl border-2 border-amber-400 dark:border-amber-500 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <ShieldAlert size={18} />
            </div>
            <div className="min-w-0 space-y-1 text-xs">
              <p className="font-black text-sm">
                {pendingSession.agent_name} solicita acesso assistido ({pendingSession.duration_minutes} min)
              </p>
              <p className="text-neutral-600 dark:text-neutral-300">
                <strong>Motivo:</strong> {pendingSession.reason}
              </p>
              <p className="text-neutral-600 dark:text-neutral-300">
                <strong>Nível {pendingSession.level}:</strong>{' '}
                {pendingSession.level === 4
                  ? 'Ação especial auditada (desbloqueio/senha)'
                  : pendingSession.level === 3
                  ? 'Registro de correção auditada'
                  : pendingSession.level === 2
                  ? 'Acompanhamento guiado (sem leitura direta de tabelas)'
                  : 'Orientação'}{' '}
                · <strong>Escopo:</strong>{' '}
                {pendingSession.allowed_modules.map(getSupportModuleLabel).join(', ') ||
                  'Orientação + Ações Especiais Auditadas'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busyId === pendingSession.id}
              onClick={() => void handleReject(pendingSession)}
              className="px-4 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Recusar
            </button>
            <button
              type="button"
              disabled={busyId === pendingSession.id}
              onClick={() => void handleAuthorize(pendingSession)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck size={14} /> Autorizar por {pendingSession.duration_minutes} min
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
