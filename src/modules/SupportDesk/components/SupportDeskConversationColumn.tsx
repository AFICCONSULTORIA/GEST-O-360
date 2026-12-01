import React, { useState } from 'react';
import { AlertCircle, ExternalLink, Lock, MessageSquare, Paperclip, Send } from 'lucide-react';
import {
  SupportCaseMessage,
  getSignedSupportAttachmentUrl
} from '../../../lib/api/supportCases';
import {
  SupportCaseWithAssignment,
  SupportInternalNote
} from '../../../lib/api/supportDesk';
import { SupportMacro } from '../../../lib/api/supportKnowledge';
import { showToast } from '../../../components/ui/Toast';

interface SupportDeskConversationColumnProps {
  selectedCase: SupportCaseWithAssignment | null;
  messages: SupportCaseMessage[];
  internalNotes: SupportInternalNote[];
  macros?: SupportMacro[];
  isLoadingMessages: boolean;
  onSendPublicMessage: (content: string, attachment: File | null) => Promise<string | null>;
  onAddInternalNote: (content: string) => Promise<string | null>;
}

export const SupportDeskConversationColumn: React.FC<SupportDeskConversationColumnProps> = ({
  selectedCase,
  messages,
  internalNotes,
  macros = [],
  isLoadingMessages,
  onSendPublicMessage,
  onAddInternalNote
}) => {
  const [composerMode, setComposerMode] = useState<'public' | 'internal'>('public');
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenAttachment = async (path: string) => {
    const res = await getSignedSupportAttachmentUrl(path);
    if (res.error || !res.data) {
      showToast(res.error || 'Não foi possível abrir o anexo.', 'error');
      return;
    }
    window.open(res.data, '_blank', 'noopener,noreferrer');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    if (composerMode === 'public' && !text.trim() && !attachment) return;
    if (composerMode === 'internal' && !text.trim()) return;

    setErrorMsg(null);
    setIsSending(true);
    const err =
      composerMode === 'public'
        ? await onSendPublicMessage(text, attachment)
        : await onAddInternalNote(text);
    setIsSending(false);

    if (err) {
      setErrorMsg(err);
      return;
    }
    setText('');
    setAttachment(null);
  };

  if (!selectedCase) {
    return (
      <div className="lg:col-span-6 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm flex items-center justify-center p-12 text-xs text-neutral-400">
        Selecione um chamado na fila para iniciar o atendimento.
      </div>
    );
  }

  return (
    <div className="lg:col-span-6 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm flex flex-col max-h-[740px] overflow-hidden">
      {/* Cabeçalho da conversa */}
      <div className="p-4 border-b border-neutral-100 dark:border-neutral-800 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400">
            {selectedCase.protocol}
          </span>
          <span className="text-[11px] font-semibold text-neutral-500">
            {selectedCase.institution_name || selectedCase.institution_id}
          </span>
        </div>
        <h3 className="text-sm font-black text-neutral-900 dark:text-white">
          {selectedCase.subject}
        </h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-300 whitespace-pre-wrap leading-relaxed">
          {selectedCase.description}
        </p>
      </div>

      {/* Alternador Conversa x Notas Internas */}
      <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-100 dark:border-neutral-800 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setComposerMode('public')}
          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            composerMode === 'public'
              ? 'bg-emerald-600 text-white'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
          }`}
        >
          <MessageSquare size={13} />
          Conversa com usuário ({messages.length})
        </button>
        <button
          type="button"
          onClick={() => setComposerMode('internal')}
          className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            composerMode === 'internal'
              ? 'bg-amber-500 text-neutral-950'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
          }`}
        >
          <Lock size={13} />
          Notas internas ({internalNotes.length})
        </button>
      </div>

      {/* Timeline */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50/50 dark:bg-neutral-950/30">
        {isLoadingMessages ? (
          <p className="text-center text-xs text-neutral-400 py-8">Carregando histórico...</p>
        ) : composerMode === 'public' ? (
          messages.length === 0 ? (
            <p className="text-center text-xs text-neutral-400 py-8">
              Nenhuma mensagem enviada ainda. Responda ao usuário abaixo.
            </p>
          ) : (
            messages.map((msg) => {
              const isAgent = msg.sender_type === 'agent';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isAgent ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs space-y-1 ${
                      isAgent
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 font-bold">
                      <span>{msg.sender_name}</span>
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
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
          )
        ) : internalNotes.length === 0 ? (
          <p className="text-center text-xs text-amber-700 dark:text-amber-300 py-8">
            Nenhuma nota interna ainda. Anotações aqui são visíveis apenas para a equipe de suporte.
          </p>
        ) : (
          internalNotes.map((note) => (
            <div
              key={note.id}
              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-1 text-xs"
            >
              <div className="flex items-center justify-between text-[10px] font-black text-amber-800 dark:text-amber-300">
                <span className="inline-flex items-center gap-1">
                  <Lock size={11} /> {note.author_name}
                </span>
                <span>{new Date(note.created_at).toLocaleString('pt-BR')}</span>
              </div>
              <p className="text-amber-950 dark:text-amber-100 whitespace-pre-wrap leading-relaxed">
                {note.content}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className={`p-3.5 border-t space-y-2 ${
          composerMode === 'internal'
            ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
            : 'border-neutral-100 dark:border-neutral-800'
        }`}
      >
        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {composerMode === 'public' && macros.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {macros.slice(0, 5).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setText((prev) => (prev ? `${prev}\n${m.content}` : m.content))}
                title={m.title}
                className="px-2 py-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-[10px] font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
              >
                {m.shortcut}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          {composerMode === 'public' && (
            <label
              className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0"
              title={attachment ? attachment.name : 'Anexar arquivo'}
            >
              <Paperclip size={15} />
              <input
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => setAttachment(e.target.files?.[0] || null)}
              />
            </label>
          )}
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              composerMode === 'internal'
                ? 'Escrever nota interna (o usuário nunca vê)...'
                : attachment
                ? `Anexo: ${attachment.name} — responda ao usuário...`
                : 'Responder ao usuário...'
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
          <button
            type="submit"
            disabled={isSending || (!text.trim() && !(composerMode === 'public' && attachment))}
            className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 ${
              composerMode === 'internal'
                ? 'bg-amber-500 hover:bg-amber-600 text-neutral-950'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <Send size={13} />
            {isSending ? '...' : composerMode === 'internal' ? 'Salvar nota' : 'Enviar'}
          </button>
        </div>
      </form>
    </div>
  );
};
