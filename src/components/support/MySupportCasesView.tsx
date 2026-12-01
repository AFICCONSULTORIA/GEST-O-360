import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  LifeBuoy,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  Star
} from 'lucide-react';
import { AdminUser, Institution } from '../../types';
import {
  SupportCase,
  SupportCaseMessage,
  SupportCaseStatus,
  fetchCaseMessages,
  fetchMySupportCases,
  getSignedSupportAttachmentUrl,
  rateSupportCase,
  sendCaseMessage,
  subscribeToCaseMessages
} from '../../lib/api/supportCases';
import { HelpRequestModal } from './HelpRequestModal';
import { TenantSupportAuditModal } from './TenantSupportAuditModal';
import { showToast } from '../ui/Toast';

interface MySupportCasesViewProps {
  currentUser: AdminUser | null;
  currentInstitution: Institution | null;
}

const STATUS_META: Record<SupportCaseStatus, { label: string; className: string }> = {
  aberto: {
    label: 'Aberto',
    className: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:border-sky-500/30'
  },
  em_atendimento: {
    label: 'Em atendimento',
    className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/30'
  },
  aguardando_usuario: {
    label: 'Aguardando você',
    className: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:border-violet-500/30'
  },
  resolvido: {
    label: 'Resolvido',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/30'
  },
  fechado: {
    label: 'Encerrado',
    className: 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700'
  }
};

export const MySupportCasesView: React.FC<MySupportCasesViewProps> = ({
  currentUser,
  currentInstitution
}) => {
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [selectedCase, setSelectedCase] = useState<SupportCase | null>(null);
  const [messages, setMessages] = useState<SupportCaseMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingCases, setIsLoadingCases] = useState(true);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [isRating, setIsRating] = useState(false);

  const loadCases = useCallback(async () => {
    setIsLoadingCases(true);
    setCasesError(null);
    const res = await fetchMySupportCases(currentInstitution?.id);
    if (res.error) {
      setCasesError(res.error);
      setCases([]);
    } else {
      const list = res.data || [];
      setCases(list);
      setSelectedCase((prev) =>
        prev ? list.find((c) => c.id === prev.id) || list[0] || null : list[0] || null
      );
    }
    setIsLoadingCases(false);
  }, [currentInstitution?.id]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  useEffect(() => {
    if (!selectedCase) {
      setMessages([]);
      return;
    }

    let active = true;
    setIsLoadingMessages(true);
    setMessagesError(null);

    void fetchCaseMessages(selectedCase.id).then((res) => {
      if (!active) return;
      if (res.error) {
        setMessagesError(res.error);
        setMessages([]);
      } else {
        setMessages(res.data || []);
      }
      setIsLoadingMessages(false);
    });

    const unsubscribe = subscribeToCaseMessages(selectedCase.id, (incoming) => {
      setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [selectedCase?.id]);

  const handleOpenAttachment = async (path: string) => {
    const res = await getSignedSupportAttachmentUrl(path);
    if (res.error || !res.data) {
      showToast(res.error || 'Não foi possível abrir o anexo.', 'error');
      return;
    }
    window.open(res.data, '_blank', 'noopener,noreferrer');
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || (!newMessage.trim() && !attachment)) return;
    setSendError(null);
    setIsSending(true);

    const res = await sendCaseMessage({
      caseId: selectedCase.id,
      institutionId: selectedCase.institution_id,
      senderName: currentUser?.name || 'Servidor',
      senderType: 'user',
      content: newMessage,
      attachment
    });

    setIsSending(false);
    if (res.error || !res.data) {
      const msg = res.error || 'Falha ao enviar mensagem.';
      setSendError(msg);
      showToast(msg, 'error');
      return;
    }

    setMessages((prev) => (prev.some((m) => m.id === res.data!.id) ? prev : [...prev, res.data!]));
    setNewMessage('');
    setAttachment(null);
  };

  const handleRateCase = async () => {
    if (!selectedCase) return;
    setIsRating(true);
    const res = await rateSupportCase({ caseId: selectedCase.id, rating: ratingValue });
    setIsRating(false);
    if (res.error || !res.data) {
      showToast(res.error || 'Falha ao enviar avaliação.', 'error');
      return;
    }
    showToast('Obrigado! Chamado encerrado e avaliado.', 'success');
    setSelectedCase(res.data);
    setCases((prev) => prev.map((c) => (c.id === res.data!.id ? res.data! : c)));
  };

  const filteredCases = cases.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.subject.toLowerCase().includes(q) ||
      c.protocol.toLowerCase().includes(q) ||
      (c.module || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-16">
      {/* Cabeçalho */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl p-6 border border-neutral-100 dark:border-neutral-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <LifeBuoy size={24} />
          </div>
          <div>
            <h2 className="text-xl font-black text-neutral-900 dark:text-white">Meus chamados</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Acompanhe seus atendimentos, envie mensagens em tempo real e abra novos pedidos de ajuda.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {currentInstitution?.id &&
            (currentUser?.role === 'Super Admin' || currentUser?.role === 'Administrador') && (
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(true)}
                className="px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold cursor-pointer"
              >
                Histórico de acessos
              </button>
            )}
          <button
            type="button"
            onClick={() => void loadCases()}
            className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer"
            title="Atualizar chamados"
          >
            <RefreshCw size={16} className={isLoadingCases ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => setIsHelpModalOpen(true)}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md shadow-emerald-600/20"
          >
            <Plus size={15} />
            Preciso de ajuda
          </button>
        </div>
      </div>

      {casesError && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0 text-rose-600" />
            <span>{casesError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCases()}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Layout 2 colunas: Lista + Conversa */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Coluna da lista */}
        <div className="lg:col-span-5 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm overflow-hidden flex flex-col max-h-[680px]">
          <div className="p-4 border-b border-neutral-100 dark:border-neutral-800">
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por protocolo, assunto ou módulo..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 flex-1">
            {isLoadingCases ? (
              <div className="p-8 text-center text-xs text-neutral-400">Carregando chamados...</div>
            ) : filteredCases.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <MessageSquare size={28} className="mx-auto text-neutral-300 dark:text-neutral-700" />
                <p className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                  Nenhum chamado encontrado
                </p>
                <p className="text-[11px] text-neutral-400">
                  Clique em <strong>Preciso de ajuda</strong> para iniciar um atendimento.
                </p>
              </div>
            ) : (
              filteredCases.map((item) => {
                const statusInfo = STATUS_META[item.status] || STATUS_META.aberto;
                const isSelected = selectedCase?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedCase(item)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-500/10'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-black text-emerald-700 dark:text-emerald-400">
                        {item.protocol}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-neutral-900 dark:text-white line-clamp-1">
                      {item.subject}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span>Módulo: {item.module || 'geral'}</span>
                      <span className="flex items-center gap-1">
                        <Clock size={11} />
                        {new Date(item.updated_at).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Coluna da conversa */}
        <div className="lg:col-span-7 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm overflow-hidden flex flex-col max-h-[680px]">
          {!selectedCase ? (
            <div className="p-12 text-center text-xs text-neutral-400 my-auto">
              Selecione um chamado ao lado para ver a conversa e responder.
            </div>
          ) : (
            <>
              <div className="p-5 border-b border-neutral-100 dark:border-neutral-800 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">
                    {selectedCase.protocol}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                      (STATUS_META[selectedCase.status] || STATUS_META.aberto).className
                    }`}
                  >
                    {(STATUS_META[selectedCase.status] || STATUS_META.aberto).label}
                  </span>
                </div>
                <h3 className="text-base font-black text-neutral-900 dark:text-white">
                  {selectedCase.subject}
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed whitespace-pre-wrap">
                  {selectedCase.description}
                </p>
                {selectedCase.resolution_summary && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
                    <span className="font-black block text-[10px] uppercase tracking-wider mb-0.5">
                      Resumo do que foi alterado / resolvido
                    </span>
                    <p className="whitespace-pre-wrap">{selectedCase.resolution_summary}</p>
                  </div>
                )}
                {selectedCase.attachment_path && (
                  <button
                    type="button"
                    onClick={() => void handleOpenAttachment(selectedCase.attachment_path!)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <ExternalLink size={13} /> Abrir print anexado na abertura
                  </button>
                )}
              </div>

              {/* Mensagens */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-neutral-50/60 dark:bg-neutral-950/30">
                {messagesError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold">
                    {messagesError}
                  </div>
                )}

                {isLoadingMessages ? (
                  <p className="text-center text-xs text-neutral-400 py-6">Carregando mensagens...</p>
                ) : messages.length === 0 ? (
                  <p className="text-center text-xs text-neutral-400 py-6">
                    Nenhuma resposta ainda. Envie uma mensagem complementar abaixo se desejar.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isAgent = msg.sender_type === 'agent';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isAgent ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs space-y-1 ${
                            isAgent
                              ? 'bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 font-bold">
                            <span>{msg.sender_name}</span>
                            <span>{new Date(msg.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                          {msg.attachment_path && (
                            <button
                              type="button"
                              onClick={() => void handleOpenAttachment(msg.attachment_path!)}
                              className="inline-flex items-center gap-1 underline text-[11px] font-bold pt-1 cursor-pointer"
                            >
                              <ExternalLink size={12} /> Ver anexo
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Avaliação quando resolvido */}
              {selectedCase.status === 'resolvido' && !selectedCase.rating && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border-t border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 size={16} className="text-emerald-600" />
                    <span>Atendimento resolvido! Avalie para encerrar:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingValue(star)}
                          className="cursor-pointer"
                        >
                          <Star
                            size={18}
                            className={
                              star <= ratingValue
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-neutral-300'
                            }
                          />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={isRating}
                      onClick={() => void handleRateCase()}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      {isRating ? 'Salvando...' : 'Confirmar'}
                    </button>
                  </div>
                </div>
              )}

              {/* Envio de mensagem */}
              {selectedCase.status !== 'fechado' && (
                <form
                  onSubmit={handleSendMessage}
                  className="p-4 border-t border-neutral-100 dark:border-neutral-800 space-y-2"
                >
                  {sendError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{sendError}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <label
                      className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0"
                      title={attachment ? attachment.name : 'Anexar arquivo'}
                    >
                      <Paperclip size={16} />
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        className="hidden"
                        onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                      />
                    </label>
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={
                        attachment ? `Anexo: ${attachment.name} — adicione uma mensagem...` : 'Digite sua mensagem...'
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                    <button
                      type="submit"
                      disabled={isSending || (!newMessage.trim() && !attachment)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Send size={14} />
                      {isSending ? '...' : 'Enviar'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>

      <HelpRequestModal
        isOpen={isHelpModalOpen}
        onClose={() => setIsHelpModalOpen(false)}
        activeModule="support"
        currentUser={currentUser}
        currentInstitution={currentInstitution}
        onCreated={(created) => {
          setCases((prev) => [created, ...prev]);
          setSelectedCase(created);
        }}
      />

      {currentInstitution?.id && (
        <TenantSupportAuditModal
          isOpen={isAuditModalOpen}
          onClose={() => setIsAuditModalOpen(false)}
          institutionId={currentInstitution.id}
        />
      )}
    </div>
  );
};
