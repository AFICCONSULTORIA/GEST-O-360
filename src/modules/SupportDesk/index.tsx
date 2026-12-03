import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BarChart3, Headset, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { AdminUser } from '../../types';
import {
  SupportCaseMessage,
  SupportCasePriority,
  SupportCaseStatus,
  fetchCaseMessages,
  sendCaseMessage,
  subscribeToCaseMessages
} from '../../lib/api/supportCases';
import {
  SupportAgent,
  SupportCaseWithAssignment,
  SupportInternalNote,
  SupportQueueFilter,
  addInternalNote,
  assignSupportCase,
  fetchCurrentSupportAgent,
  fetchInternalNotes,
  fetchSupportAgents,
  fetchSupportDeskQueue,
  filterSupportQueue,
  subscribeToSupportDeskQueue,
  updateSupportCaseMeta
} from '../../lib/api/supportDesk';
import { supabase } from '../../lib/supabase';
import { SupportDeskQueueColumn } from './components/SupportDeskQueueColumn';
import { SupportDeskConversationColumn } from './components/SupportDeskConversationColumn';
import { SupportDeskContextColumn } from './components/SupportDeskContextColumn';
import { SupportAgentsManagerModal } from './components/SupportAgentsManagerModal';
import { RequestAssistedSessionModal } from './components/RequestAssistedSessionModal';
import { SupportAuditedActionsModal } from './components/SupportAuditedActionsModal';
import { SupportManagementModal } from './components/SupportManagementModal';
import { SupportMfaGate } from './components/SupportMfaGate';
import {
  SupportArticle,
  SupportMacro,
  fetchSupportArticles,
  fetchSupportMacros
} from '../../lib/api/supportKnowledge';
import {
  SupportSession,
  SupportSessionLevel,
  endAssistedSession,
  fetchCaseSessions,
  requestAssistedSession,
  subscribeToSupportSessions
} from '../../lib/api/supportSessions';
import { showToast } from '../../components/ui/Toast';

interface SupportDeskModuleProps {
  currentUser: AdminUser | null;
}

export const SupportDeskModule: React.FC<SupportDeskModuleProps> = ({ currentUser }) => {
  const [cases, setCases] = useState<SupportCaseWithAssignment[]>([]);
  const [agents, setAgents] = useState<SupportAgent[]>([]);
  const [currentAgent, setCurrentAgent] = useState<SupportAgent | null>(null);
  const [selectedCase, setSelectedCase] = useState<SupportCaseWithAssignment | null>(null);
  const [messages, setMessages] = useState<SupportCaseMessage[]>([]);
  const [internalNotes, setInternalNotes] = useState<SupportInternalNote[]>([]);
  const [filter, setFilter] = useState<SupportQueueFilter>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingQueue, setIsLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isAgentsModalOpen, setIsAgentsModalOpen] = useState(false);
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [isAuditedActionsOpen, setIsAuditedActionsOpen] = useState(false);
  const [isManagementOpen, setIsManagementOpen] = useState(false);
  const [articles, setArticles] = useState<SupportArticle[]>([]);
  const [macros, setMacros] = useState<SupportMacro[]>([]);
  const [caseSessions, setCaseSessions] = useState<SupportSession[]>([]);
  const [mfaLevel, setMfaLevel] = useState<'aal1' | 'aal2' | null>(null);

  const isSupervisorOrSuperAdmin =
    currentUser?.role === 'Super Admin' || currentAgent?.role === 'supervisor';

  const loadDeskData = useCallback(async () => {
    setIsLoadingQueue(true);
    setQueueError(null);

    const [aalRes, queueRes, agentsRes, meRes, artRes, macRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      fetchSupportDeskQueue(),
      fetchSupportAgents(),
      fetchCurrentSupportAgent(),
      fetchSupportArticles(),
      fetchSupportMacros()
    ]);

    setMfaLevel((aalRes.data?.currentLevel as 'aal1' | 'aal2' | null) || null);

    if (queueRes.error) {
      setQueueError(queueRes.error);
      setCases([]);
    } else {
      const list = queueRes.data || [];
      setCases(list);
      setSelectedCase((prev) =>
        prev ? list.find((c) => c.id === prev.id) || list[0] || null : list[0] || null
      );
    }

    if (!agentsRes.error && agentsRes.data) setAgents(agentsRes.data);
    if (!meRes.error) setCurrentAgent(meRes.data);
    if (!artRes.error && artRes.data) setArticles(artRes.data);
    if (!macRes.error && macRes.data) setMacros(macRes.data);
    setIsLoadingQueue(false);
  }, []);

  useEffect(() => {
    void loadDeskData();
  }, [loadDeskData]);

  useEffect(() => {
    const unsubscribeQueue = subscribeToSupportDeskQueue((eventType, incoming) => {
      setCases((prev) => {
        const exists = prev.some((c) => c.id === incoming.id);
        if (eventType === 'INSERT' && !exists) {
          showToast(`Novo chamado na fila: ${incoming.protocol} — ${incoming.subject}`, 'info');
          return [incoming, ...prev];
        }
        if (exists) {
          return prev.map((c) => (c.id === incoming.id ? { ...c, ...incoming } : c));
        }
        return [incoming, ...prev];
      });
      setSelectedCase((prev) => (prev && prev.id === incoming.id ? { ...prev, ...incoming } : prev));
    });
    return () => {
      unsubscribeQueue();
    };
  }, []);

  useEffect(() => {
    if (!selectedCase) {
      setMessages([]);
      setInternalNotes([]);
      setCaseSessions([]);
      return;
    }

    let active = true;
    setIsLoadingMessages(true);
    void Promise.all([
      fetchCaseMessages(selectedCase.id),
      fetchInternalNotes(selectedCase.id),
      fetchCaseSessions(selectedCase.id)
    ]).then(([msgRes, notesRes, sessRes]) => {
      if (!active) return;
      setMessages(msgRes.data || []);
      setInternalNotes(notesRes.data || []);
      setCaseSessions(sessRes.data || []);
      setIsLoadingMessages(false);
    });

    const unsubscribe = subscribeToCaseMessages(selectedCase.id, (incoming) => {
      setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
    });
    const unsubSessions = subscribeToSupportSessions('case_id', selectedCase.id, (updated) => {
      setCaseSessions((prev) => [updated, ...prev.filter((s) => s.id !== updated.id)]);
    });

    return () => {
      active = false;
      unsubscribe();
      unsubSessions();
    };
  }, [selectedCase?.id]);

  const filteredQueue = useMemo(
    () => filterSupportQueue(cases, filter, currentAgent?.id || null, searchQuery),
    [cases, filter, currentAgent?.id, searchQuery]
  );

  const patchLocalCase = (updated: SupportCaseWithAssignment) => {
    setSelectedCase(updated);
    setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleClaimCase = async () => {
    if (!selectedCase) return;
    setIsUpdating(true);
    const res = await assignSupportCase({
      caseId: selectedCase.id,
      agentId: currentAgent?.id || null,
      agentName: currentAgent?.name || currentUser?.name || 'Atendente',
      status: selectedCase.status === 'aberto' ? 'em_atendimento' : selectedCase.status
    });
    setIsUpdating(false);
    if (res.error || !res.data) {
      showToast(res.error || 'Falha ao assumir chamado.', 'error');
      return;
    }
    patchLocalCase(res.data);
    showToast(`Chamado ${res.data.protocol} assumido.`, 'success');
  };

  const handleStatusChange = async (status: SupportCaseStatus) => {
    if (!selectedCase) return;
    setIsUpdating(true);
    const res = await updateSupportCaseMeta({ caseId: selectedCase.id, status });
    setIsUpdating(false);
    if (res.error || !res.data) {
      showToast(res.error || 'Falha ao atualizar status.', 'error');
      return;
    }
    patchLocalCase(res.data);
  };

  const handlePriorityChange = async (priority: SupportCasePriority) => {
    if (!selectedCase) return;
    setIsUpdating(true);
    const res = await updateSupportCaseMeta({ caseId: selectedCase.id, priority });
    setIsUpdating(false);
    if (res.error || !res.data) {
      showToast(res.error || 'Falha ao atualizar prioridade.', 'error');
      return;
    }
    patchLocalCase(res.data);
  };

  const handleSendPublicMessage = async (
    content: string,
    attachment: File | null
  ): Promise<string | null> => {
    if (!selectedCase) return 'Nenhum chamado selecionado.';
    const res = await sendCaseMessage({
      caseId: selectedCase.id,
      institutionId: selectedCase.institution_id,
      senderName: currentAgent?.name || currentUser?.name || 'Suporte Gestão 360',
      senderType: 'agent',
      content,
      attachment
    });
    if (res.error || !res.data) return res.error || 'Falha ao enviar resposta.';
    setMessages((prev) => (prev.some((m) => m.id === res.data!.id) ? prev : [...prev, res.data!]));
    return null;
  };

  const handleAddInternalNote = async (content: string): Promise<string | null> => {
    if (!selectedCase) return 'Nenhum chamado selecionado.';
    const res = await addInternalNote({
      caseId: selectedCase.id,
      institutionId: selectedCase.institution_id,
      authorName: currentAgent?.name || currentUser?.name || 'Atendente',
      content
    });
    if (res.error || !res.data) return res.error || 'Falha ao gravar nota interna.';
    setInternalNotes((prev) => [...prev, res.data!]);
    return null;
  };

  const activeOrPendingSession =
    caseSessions.find((s) => s.status === 'active' || s.status === 'pending') || null;

  const handleRequestSession = async (params: {
    level: SupportSessionLevel;
    modules: string[];
    reason: string;
    durationMinutes: number;
  }): Promise<string | null> => {
    if (!selectedCase) return 'Nenhum chamado selecionado.';
    const res = await requestAssistedSession({
      caseId: selectedCase.id,
      institutionId: selectedCase.institution_id,
      agentId: currentAgent?.id || null,
      agentName: currentAgent?.name || currentUser?.name || 'Atendente',
      requestedForUserId: selectedCase.requester_user_id,
      ...params
    });
    if (res.error || !res.data) return res.error || 'Falha ao solicitar sessão.';
    setCaseSessions((prev) => [res.data!, ...prev.filter((s) => s.id !== res.data!.id)]);
    showToast('Pedido de acesso assistido enviado ao usuário.', 'success');
    return null;
  };

  const handleEndSession = async (sessionId: string) => {
    const res = await endAssistedSession(sessionId, 'Encerrado pelo atendente');
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    setCaseSessions((prev) => prev.map((s) => (s.id === sessionId ? res.data! : s)));
    showToast('Sessão assistida encerrada.', 'info');
  };

  const requiresMfaGate = Boolean(currentAgent?.require_mfa && mfaLevel !== 'aal2');

  if (requiresMfaGate) {
    return (
      <SupportMfaGate
        onVerified={() => {
          setMfaLevel('aal2');
          void loadDeskData();
        }}
      />
    );
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Cabeçalho da Central */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-100 dark:border-neutral-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-md shrink-0">
            <Headset size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-neutral-900 dark:text-white">
                Central de Atendimento — Suporte Gestão 360
              </h2>
              {currentAgent && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[10px] font-black uppercase inline-flex items-center gap-1">
                  <ShieldCheck size={11} /> Perfil {currentAgent.role}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Fila unificada de chamados, conversa em tempo real e notas internas isoladas da equipe.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDeskData()}
            className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 cursor-pointer"
            title="Atualizar fila"
          >
            <RefreshCw size={15} className={isLoadingQueue ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setIsManagementOpen(true)}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
          >
            <BarChart3 size={14} /> Gestão & Base
          </button>
          {isSupervisorOrSuperAdmin && (
            <button
              type="button"
              onClick={() => setIsAgentsModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <Users size={14} /> Equipe ({agents.length})
            </button>
          )}
        </div>
      </div>

      {queueError && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{queueError}</span>
        </div>
      )}

      {/* Grade 3 colunas: Fila | Conversa + Notas Internas | Contexto */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SupportDeskQueueColumn
          cases={filteredQueue}
          selectedCaseId={selectedCase?.id || null}
          onSelectCase={setSelectedCase}
          filter={filter}
          onFilterChange={setFilter}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          isLoading={isLoadingQueue}
        />

        <SupportDeskConversationColumn
          selectedCase={selectedCase}
          messages={messages}
          internalNotes={internalNotes}
          macros={macros}
          isLoadingMessages={isLoadingMessages}
          onSendPublicMessage={handleSendPublicMessage}
          onAddInternalNote={handleAddInternalNote}
        />

        <SupportDeskContextColumn
          selectedCase={selectedCase}
          activeOrPendingSession={activeOrPendingSession}
          isUpdating={isUpdating}
          onClaimCase={() => void handleClaimCase()}
          onRequestSession={() => setIsSessionModalOpen(true)}
          onEndSession={(id) => void handleEndSession(id)}
          onOpenAuditedActions={() => setIsAuditedActionsOpen(true)}
          onStatusChange={(st) => void handleStatusChange(st)}
          onPriorityChange={(pr) => void handlePriorityChange(pr)}
        />
      </div>

      <SupportAgentsManagerModal
        isOpen={isAgentsModalOpen}
        onClose={() => setIsAgentsModalOpen(false)}
        agents={agents}
        onAgentsUpdated={() => void loadDeskData()}
      />

      <RequestAssistedSessionModal
        isOpen={isSessionModalOpen}
        onClose={() => setIsSessionModalOpen(false)}
        defaultModule={selectedCase?.module}
        onSubmit={handleRequestSession}
      />

      <SupportAuditedActionsModal
        isOpen={isAuditedActionsOpen}
        onClose={() => setIsAuditedActionsOpen(false)}
        selectedCase={selectedCase}
        activeSession={activeOrPendingSession}
        onCaseResolved={patchLocalCase}
      />

      <SupportManagementModal
        isOpen={isManagementOpen}
        onClose={() => setIsManagementOpen(false)}
        cases={cases}
        articles={articles}
        macros={macros}
        canManage={isSupervisorOrSuperAdmin}
        onRefreshKnowledge={() => void loadDeskData()}
      />
    </div>
  );
};
