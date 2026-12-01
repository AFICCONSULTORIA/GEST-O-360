import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  LifeBuoy,
  Paperclip,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { AdminUser, Institution } from '../../types';
import {
  SupportCase,
  SupportCaseCategory,
  SupportCasePriority,
  createSupportCase
} from '../../lib/api/supportCases';
import {
  SupportArticle,
  fetchSupportArticles,
  suggestSupportArticles
} from '../../lib/api/supportKnowledge';
import { collectSupportTechnicalContext } from './supportContextTracker';
import { showToast } from '../ui/Toast';

interface HelpRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeModule: string;
  currentUser: AdminUser | null;
  currentInstitution: Institution | null;
  onCreated?: (created: SupportCase) => void;
  onOpenMyCases?: () => void;
}

const PRIORITY_OPTIONS: Array<{
  value: SupportCasePriority;
  label: string;
  slaHint: string;
}> = [
  { value: 'baixa', label: 'Baixa', slaHint: '1ª resposta em até 8h' },
  { value: 'media', label: 'Média', slaHint: '1ª resposta em até 4h' },
  { value: 'alta', label: 'Alta', slaHint: '1ª resposta em até 1h' },
  { value: 'critica', label: 'Crítica', slaHint: '1ª resposta em até 15 min' }
];

const CATEGORY_OPTIONS: Array<{ value: SupportCaseCategory; label: string }> = [
  { value: 'duvida', label: 'Dúvida de uso' },
  { value: 'bug', label: 'Erro / Comportamento inesperado' },
  { value: 'solicitacao', label: 'Solicitação / Ajuste' },
  { value: 'acesso', label: 'Acesso / Permissão' },
  { value: 'outro', label: 'Outro assunto' }
];

export const HelpRequestModal: React.FC<HelpRequestModalProps> = ({
  isOpen,
  onClose,
  activeModule,
  currentUser,
  currentInstitution,
  onCreated,
  onOpenMyCases
}) => {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<SupportCaseCategory>('duvida');
  const [priority, setPriority] = useState<SupportCasePriority>('media');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdCase, setCreatedCase] = useState<SupportCase | null>(null);
  const [articles, setArticles] = useState<SupportArticle[]>([]);
  const [expandedArticleId, setExpandedArticleId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    void fetchSupportArticles().then((res) => {
      if (res.data) setArticles(res.data);
    });
  }, [isOpen]);

  const suggestedArticles = useMemo(
    () => suggestSupportArticles(articles, `${subject} ${description}`, activeModule),
    [articles, subject, description, activeModule]
  );

  const techContext = useMemo(
    () => collectSupportTechnicalContext(activeModule),
    [activeModule, isOpen]
  );

  if (!isOpen) return null;

  const resetAndClose = () => {
    setSubject('');
    setDescription('');
    setCategory('duvida');
    setPriority('media');
    setAttachment(null);
    setSubmitError(null);
    setCreatedCase(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!subject.trim() || !description.trim()) {
      setSubmitError('Preencha o assunto e a descrição do problema antes de enviar.');
      return;
    }

    const institutionId = currentInstitution?.id || currentUser?.institution_id;
    if (!institutionId) {
      setSubmitError('Não foi possível identificar sua prefeitura. Recarregue a página e tente novamente.');
      return;
    }

    setIsSubmitting(true);
    const result = await createSupportCase({
      institutionId,
      institutionName: currentInstitution?.name,
      requesterAdminId: currentUser?.id,
      requesterName: currentUser?.name || 'Servidor',
      requesterEmail: currentUser?.email,
      subject,
      description,
      category,
      priority,
      technicalContext: techContext,
      attachment
    });
    setIsSubmitting(false);

    if (result.error || !result.data) {
      const msg = result.error || 'Erro ao enviar chamado.';
      setSubmitError(msg);
      showToast(msg, 'error');
      return;
    }

    setCreatedCase(result.data);
    showToast(`Chamado ${result.data.protocol} aberto com sucesso!`, 'success');
    onCreated?.(result.data);
  };

  return (
    <div className="fixed inset-0 z-[180] bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto print:hidden">
      <div className="bg-white dark:bg-neutral-900 w-full max-w-xl rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <LifeBuoy size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black truncate">Preciso de ajuda</h3>
              <p className="text-xs text-emerald-100 truncate">
                Abertura direta de chamado com contexto técnico automático
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {createdCase ? (
          <div className="p-6 space-y-5 text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Protocolo {createdCase.protocol}
              </p>
              <h4 className="text-lg font-black text-neutral-900 dark:text-white">
                Chamado registrado com sucesso
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
                Nossa equipe de suporte recebeu os detalhes e o contexto técnico da tela. Você pode
                acompanhar e conversar em tempo real em <strong>Meus chamados</strong>.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              {onOpenMyCases && (
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    onOpenMyCases();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Ir para Meus chamados
                </button>
              )}
              <button
                type="button"
                onClick={resetAndClose}
                className="px-5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {submitError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-start gap-2.5">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Contexto técnico capturado automaticamente (LGPD) */}
            <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/80 dark:border-neutral-700 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                  <ShieldCheck size={13} className="text-emerald-600" />
                  Contexto técnico anexado automaticamente (sem dados pessoais)
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
                <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700">
                  Módulo: <strong>{techContext.module}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700">
                  Versão: <strong>{techContext.appVersion}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700">
                  {techContext.browserInfo}
                </span>
              </div>
              {techContext.lastError && (
                <p className="text-[11px] font-mono text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg truncate">
                  Último erro: {techContext.lastError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Tipo de atendimento
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportCaseCategory)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Prioridade
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as SupportCasePriority)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label} — {opt.slaHint}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Assunto *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Ex.: Não consigo salvar o relatório de abastecimento"
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm font-semibold text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            {suggestedArticles.length > 0 && (
              <div className="p-3 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                  <BookOpen size={12} /> Possíveis soluções rápidas antes de abrir o chamado
                </p>
                {suggestedArticles.map((art) => (
                  <div key={art.id} className="text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedArticleId((prev) => (prev === art.id ? null : art.id))
                      }
                      className="font-bold text-sky-900 dark:text-sky-200 hover:underline text-left cursor-pointer"
                    >
                      • {art.title}
                    </button>
                    {expandedArticleId === art.id && (
                      <p className="text-[11px] text-sky-800 dark:text-sky-200/90 mt-1 pl-3 leading-relaxed">
                        {art.content}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Descreva o que aconteceu *
              </label>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Conte o passo a passo que estava fazendo e o que esperava acontecer..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500/30 resize-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer transition-colors">
                <Paperclip size={14} />
                <span className="truncate max-w-[200px]">
                  {attachment ? attachment.name : 'Anexar print (opcional)'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="hidden"
                  onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                />
              </label>

              {attachment && (
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Remover anexo
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-md shadow-emerald-600/20"
              >
                <Send size={14} />
                {isSubmitting ? 'Enviando...' : 'Abrir chamado'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
