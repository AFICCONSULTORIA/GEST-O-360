import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Clock,
  Download,
  Edit2,
  FileBadge,
  FileText,
  FileUp,
  Loader2,
  Search,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AdminUser, Institution } from '../../types';
import { createGoogleDriveFile, downloadDriveFile } from '../../lib/api/driveFiles';
import { showToast } from '../../components/ui/Toast';
import { isDemoEnvironment } from '../../lib/demoManager';
import { bestEffort } from '../../lib/logger';
import { TimbreModal } from './TimbreModal';
import { AttachTemplateModal } from './components/AttachTemplateModal';
import { TemplateGoogleDocsModal } from './components/TemplateGoogleDocsModal';
import { TemplateLibraryGrid } from './components/TemplateLibraryGrid';
import { TimbresManagerView } from './components/TimbresManagerView';
import { OFFICIAL_DEFAULT_TEMPLATES } from './defaultTemplates';
import { createDefaultTimbreData } from './timbrePresets';
import {
  buildLetterheadDocumentHtml,
  buildTemplateVariablesMap,
  ExtendedTemplate,
  fillTemplateVariables,
  normalizeTimbresList,
} from './lib/templateUtils';
import {
  buildLetterheadDocxBase64,
  injectLetterheadIntoDocxBase64,
} from './lib/docxBuilder';
import { TimbreData, WebDocument } from './types';

interface ConfirmState {
  title: string;
  message: string;
  confirmText?: string;
  isDestructive?: boolean;
  onConfirm: () => void;
}

interface CertLinksShape {
  __timbre_config?: TimbreData;
  __timbres_list?: TimbreData[];
  __official_templates?: ExtendedTemplate[];
  __web_documents?: WebDocument[];
  [key: string]: unknown;
}

const safeSetLocalStorage = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[Templates] Limite do localStorage ao salvar ${key}:`, err);
    try {
      localStorage.removeItem(key);
    } catch (cleanupErr) {
      console.warn('[Templates] Falha ao limpar cache local:', cleanupErr);
    }
  }
};

const ConfirmDialog: React.FC<{ state: ConfirmState | null; onCancel: () => void }> = ({
  state,
  onCancel,
}) => {
  if (!state) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={onCancel} />
      <div className="relative bg-white dark:bg-neutral-900 w-full max-w-sm rounded-3xl p-7 shadow-2xl border border-neutral-200 dark:border-neutral-800">
        <h3 className="text-lg font-black text-neutral-900 dark:text-white mb-2">{state.title}</h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400 mb-6 leading-relaxed">
          {state.message}
        </p>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 h-10 rounded-xl font-bold text-xs bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={state.onConfirm}
            className={`flex-1 h-10 rounded-xl font-black text-xs text-white cursor-pointer ${
              state.isDestructive
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {state.confirmText || 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const TemplatesModule: React.FC<{
  currentUser?: AdminUser | null;
  currentInstitution?: Institution | null;
}> = ({ currentUser, currentInstitution }) => {
  const [activeTab, setActiveTab] = useState<'Oficiais' | 'Meus' | 'Timbres'>('Oficiais');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todos');
  const [statusFilter, setStatusFilter] = useState<'Todos' | 'Rascunho' | 'Finalizado'>('Todos');

  const instKey = currentInstitution?.id || currentInstitution?.subdomain || 'default';
  const institutionId = currentInstitution?.id || currentUser?.institution_id || 'inst_1';
  const institutionName = currentInstitution?.name || 'Prefeitura Municipal';
  const isDemo = isDemoEnvironment(currentInstitution);

  // Múltiplos timbres por prefeitura / secretaria
  const [timbres, setTimbres] = useState<TimbreData[]>(() => {
    const cl = currentInstitution?.cert_links as CertLinksShape | undefined;
    const fallback = createDefaultTimbreData(currentInstitution);
    if (Array.isArray(cl?.__timbres_list) && cl.__timbres_list.length > 0) {
      return normalizeTimbresList(cl.__timbres_list, cl.__timbre_config, fallback);
    }
    const savedList = localStorage.getItem(`@gestao360:timbres_list:${instKey}`);
    if (savedList) {
      try {
        const parsed = JSON.parse(savedList) as TimbreData[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeTimbresList(parsed, cl?.__timbre_config, fallback);
        }
      } catch (err) {
        bestEffort('lista local de timbres inválida; usando padrão', err);
      }
    }
    const savedSingle = localStorage.getItem(`@gestao360:timbre_config:${instKey}`);
    let legacySingle: TimbreData | undefined = cl?.__timbre_config;
    if (!legacySingle && savedSingle) {
      try {
        legacySingle = JSON.parse(savedSingle) as TimbreData;
      } catch (err) {
        bestEffort('timbre local legado inválido', err);
      }
    }
    return normalizeTimbresList(undefined, legacySingle, fallback);
  });

  const [activeTimbreId, setActiveTimbreId] = useState<string>(() => {
    const savedActive = localStorage.getItem(`@gestao360:active_timbre:${instKey}`);
    return savedActive || '';
  });

  const activeTimbre = useMemo(() => {
    return (
      timbres.find((t) => t.id === activeTimbreId) ||
      timbres.find((t) => t.isDefault) ||
      timbres[0] ||
      createDefaultTimbreData(currentInstitution)
    );
  }, [timbres, activeTimbreId, currentInstitution]);

  const timbresById = useMemo(() => new Map(timbres.map((t) => [t.id, t])), [timbres]);

  const [templates, setTemplates] = useState<ExtendedTemplate[]>(() => {
    const cl = currentInstitution?.cert_links as CertLinksShape | undefined;
    if (Array.isArray(cl?.__official_templates) && cl.__official_templates.length > 0) {
      return cl.__official_templates;
    }
    const saved = localStorage.getItem(`@gestao360:official_templates:${instKey}`);
    if (saved) {
      try {
        return JSON.parse(saved) as ExtendedTemplate[];
      } catch (err) {
        bestEffort('modelos locais inválidos; usando padrão', err);
      }
    }
    return OFFICIAL_DEFAULT_TEMPLATES as ExtendedTemplate[];
  });

  const [webDocs, setWebDocs] = useState<WebDocument[]>(() => {
    const cl = currentInstitution?.cert_links as CertLinksShape | undefined;
    if (Array.isArray(cl?.__web_documents)) return cl.__web_documents;
    const saved = localStorage.getItem(`@gestao360:web_documents:${instKey}`);
    if (saved) {
      try {
        return JSON.parse(saved) as WebDocument[];
      } catch (err) {
        bestEffort('documentos locais inválidos', err);
      }
    }
    return [];
  });

  const [editingTimbre, setEditingTimbre] = useState<TimbreData | null>(null);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [editingTemplateModal, setEditingTemplateModal] = useState<ExtendedTemplate | null>(null);
  const [activeGoogleDoc, setActiveGoogleDoc] = useState<WebDocument | null>(null);
  const [creatingGoogleDocId, setCreatingGoogleDocId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  // Sincronização com Supabase (cert_links da prefeitura)
  useEffect(() => {
    let isMounted = true;
    const loadFromSupabase = async () => {
      if (!currentInstitution?.id || isDemo) return;
      try {
        const { data, error } = await supabase
          .from('institutions')
          .select('cert_links')
          .eq('id', currentInstitution.id)
          .single();
        if (!error && data?.cert_links && isMounted) {
          const cl = data.cert_links as CertLinksShape;
          const fallback = createDefaultTimbreData(currentInstitution);
          const normalizedTimbres = normalizeTimbresList(
            cl.__timbres_list,
            cl.__timbre_config,
            fallback
          );
          setTimbres(normalizedTimbres);
          safeSetLocalStorage(`@gestao360:timbres_list:${instKey}`, normalizedTimbres);

          if (Array.isArray(cl.__official_templates) && cl.__official_templates.length > 0) {
            setTemplates(cl.__official_templates);
            safeSetLocalStorage(`@gestao360:official_templates:${instKey}`, cl.__official_templates);
          }
          if (Array.isArray(cl.__web_documents)) {
            setWebDocs(cl.__web_documents);
            safeSetLocalStorage(`@gestao360:web_documents:${instKey}`, cl.__web_documents);
          }
        }
      } catch (err) {
        console.warn('[Templates] Falha ao sincronizar modelos/timbres da prefeitura:', err);
      }
    };
    void loadFromSupabase();
    return () => {
      isMounted = false;
    };
  }, [currentInstitution, instKey, isDemo]);

  const syncToCloud = useCallback(
    async (patch: {
      __timbre_config?: TimbreData;
      __timbres_list?: TimbreData[];
      __official_templates?: ExtendedTemplate[];
      __web_documents?: WebDocument[];
    }) => {
      if (!currentInstitution?.id || isDemo) return;
      try {
        const { data: current } = await supabase
          .from('institutions')
          .select('cert_links')
          .eq('id', currentInstitution.id)
          .single();
        const baseLinks =
          current?.cert_links && typeof current.cert_links === 'object'
            ? (current.cert_links as Record<string, unknown>)
            : ((currentInstitution.cert_links as Record<string, unknown>) || {});
        await supabase
          .from('institutions')
          .update({ cert_links: { ...baseLinks, ...patch } })
          .eq('id', currentInstitution.id);
      } catch (err) {
        console.warn('[Templates] Erro ao salvar na nuvem:', err);
      }
    },
    [currentInstitution, isDemo]
  );

  useEffect(() => {
    safeSetLocalStorage(`@gestao360:web_documents:${instKey}`, webDocs);
  }, [webDocs, instKey]);

  useEffect(() => {
    safeSetLocalStorage(`@gestao360:official_templates:${instKey}`, templates);
  }, [templates, instKey]);

  useEffect(() => {
    safeSetLocalStorage(`@gestao360:timbres_list:${instKey}`, timbres);
  }, [timbres, instKey]);

  const handleSelectActiveTimbre = (id: string) => {
    setActiveTimbreId(id);
    try {
      localStorage.setItem(`@gestao360:active_timbre:${instKey}`, id);
    } catch {
      // ignora erro de storage
    }
  };

  const persistTimbres = (next: TimbreData[]) => {
    const defaultOne = next.find((t) => t.isDefault) || next[0];
    setTimbres(next);
    void syncToCloud({
      __timbres_list: next,
      ...(defaultOne ? { __timbre_config: defaultOne } : {}),
    });
  };

  const handleSaveTimbre = (saved: TimbreData) => {
    const exists = timbres.some((t) => t.id === saved.id);
    let next: TimbreData[];
    if (exists) {
      next = timbres.map((t) => (t.id === saved.id ? saved : t));
    } else {
      next = [...timbres, saved];
    }
    if (saved.isDefault) {
      next = next.map((t) => ({ ...t, isDefault: t.id === saved.id }));
    } else if (!next.some((t) => t.isDefault) && next.length > 0) {
      next[0] = { ...next[0], isDefault: true };
    }
    persistTimbres(next);
    handleSelectActiveTimbre(saved.id);
    showToast(`Papel timbrado "${saved.name}" salvo para ${institutionName}!`, 'success');
  };

  const handleCreateNewTimbre = (scope: 'prefeitura' | 'secretaria') => {
    const base = createDefaultTimbreData(currentInstitution);
    setEditingTimbre({
      ...base,
      id: `timbre-${Date.now()}`,
      name: scope === 'prefeitura' ? 'Timbre Geral da Prefeitura' : 'Nova Secretaria',
      scope,
      style: scope === 'secretaria' ? 'secretaria' : 'classico',
      secretaria: scope === 'secretaria' ? 'SECRETARIA MUNICIPAL DE ...' : 'GABINETE DO PREFEITO',
      isDefault: false,
    });
  };

  const handleDuplicateTimbre = (source: TimbreData) => {
    const copy: TimbreData = {
      ...source,
      id: `timbre-${Date.now()}`,
      name: `${source.name} (Cópia)`,
      scope: 'secretaria',
      isDefault: false,
    };
    persistTimbres([...timbres, copy]);
    handleSelectActiveTimbre(copy.id);
    showToast(`Cópia "${copy.name}" criada. Edite a secretaria ou arte quando quiser.`, 'success');
  };

  const handleSetDefaultTimbre = (id: string) => {
    const next = timbres.map((t) => ({ ...t, isDefault: t.id === id }));
    persistTimbres(next);
    showToast('Timbre padrão da prefeitura atualizado!', 'success');
  };

  const handleDeleteTimbre = (id: string) => {
    if (timbres.length <= 1) return;
    const target = timbres.find((t) => t.id === id);
    setConfirmState({
      title: 'Excluir papel timbrado?',
      message: `O timbre "${target?.name || ''}" será removido desta prefeitura.`,
      confirmText: 'Excluir',
      isDestructive: true,
      onConfirm: () => {
        let next = timbres.filter((t) => t.id !== id);
        if (!next.some((t) => t.isDefault) && next.length > 0) {
          next = next.map((t, i) => ({ ...t, isDefault: i === 0 }));
        }
        persistTimbres(next);
        if (activeTimbreId === id && next[0]) {
          handleSelectActiveTimbre(next[0].id);
        }
        showToast('Papel timbrado excluído.', 'info');
        setConfirmState(null);
      },
    });
  };

  /** Cria documento no Google Docs já com o Papel Timbrado da Prefeitura/Secretaria selecionada. */
  const handleOpenTemplateInGoogleDocs = async (
    template?: ExtendedTemplate,
    legacyDocToConvert?: WebDocument
  ) => {
    const busyKey = legacyDocToConvert?.id || template?.id || '__blank__';
    setCreatingGoogleDocId(busyKey);
    try {
      const chosenTimbre =
        (template?.defaultTimbreId ? timbresById.get(template.defaultTimbreId) : null) ||
        legacyDocToConvert?.timbreConfig ||
        activeTimbre;

      const todayLabel = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
      const docTitle = legacyDocToConvert
        ? legacyDocToConvert.title
        : template
        ? `${template.title} — ${todayLabel}`
        : `Documento Timbrado (${chosenTimbre.name}) — ${todayLabel}`;

      const rawBody =
        legacyDocToConvert?.content ||
        template?.content ||
        `<p style="text-align: right; margin-bottom: 20px;">{{NOME_MUNICIPIO}}, {{DATA_EXTENSO}}.</p><p><b>OFÍCIO Nº {{NUMERO_DOCUMENTO}}/{{ANO}}/{{NOME_SECRETARIA_SIGLA}}</b></p><p><br></p><p>Digite o conteúdo do documento oficial aqui...</p>`;

      const filledBody = fillTemplateVariables(rawBody, {
        institution: currentInstitution,
        currentUser,
        timbre: chosenTimbre,
      });

      const includeTimbre = template ? template.applyTimbre !== false : true;
      const variables = buildTemplateVariablesMap({
        institution: currentInstitution,
        currentUser,
        timbre: chosenTimbre,
      });

      const docxBase64 = template?.sourceDocxBase64
        ? await injectLetterheadIntoDocxBase64({
            sourceDocxBase64: template.sourceDocxBase64,
            timbre: chosenTimbre,
            includeTimbre,
            variables,
          })
        : await buildLetterheadDocxBase64({
            timbre: chosenTimbre,
            bodyHtml: filledBody,
            includeTimbre,
          });

      const htmlContent = buildLetterheadDocumentHtml({
        title: docTitle,
        timbre: chosenTimbre,
        bodyHtml: filledBody,
        headerHtml: legacyDocToConvert?.header || template?.header,
        footerHtml: legacyDocToConvert?.footer || template?.footer,
        includeTimbre,
      });

      const created = await createGoogleDriveFile({
        docKind: 'document',
        name: docTitle,
        institutionId,
        institutionName,
        description: template
          ? `Gerado do modelo "${template.title}" com timbre "${chosenTimbre.name}"`
          : `Documento oficial com timbre "${chosenTimbre.name}"`,
        tags: ['modelo', 'timbrado', chosenTimbre.name.slice(0, 28)],
        uploadedByName: currentUser?.name || 'Servidor Público',
        docxBase64,
        htmlContent,
      });

      const newDoc: WebDocument = {
        id: legacyDocToConvert?.id || `gdoc-${Date.now()}`,
        title: created.file_name || docTitle,
        content: filledBody,
        timbreConfig: chosenTimbre,
        createdAt: legacyDocToConvert?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'Rascunho',
        templateId: template?.id || legacyDocToConvert?.templateId,
        authorName: currentUser?.name || 'Servidor Público',
        editorMode: 'google_docs',
        driveFileId: created.drive_file_id,
        driveRecordId: created.id,
        webViewLink: created.web_view_link || undefined,
      };

      setWebDocs((prev) => {
        const exists = prev.some((d) => d.id === newDoc.id);
        const next = exists ? prev.map((d) => (d.id === newDoc.id ? newDoc : d)) : [newDoc, ...prev];
        void syncToCloud({ __web_documents: next });
        return next;
      });
      setActiveGoogleDoc(newDoc);
      showToast(`Documento aberto no Google Docs com o timbre "${chosenTimbre.name}"!`, 'success');
    } catch (err: unknown) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar o documento no Google Docs. Verifique a conexão com o Drive.',
        'error'
      );
    } finally {
      setCreatingGoogleDocId(null);
    }
  };

  const handleSaveAttachedTemplate = (
    template: ExtendedTemplate,
    openInGoogleDocsAfter?: boolean
  ) => {
    const exists = templates.some((t) => t.id === template.id);
    const next = exists
      ? templates.map((t) => (t.id === template.id ? template : t))
      : [template, ...templates];
    setTemplates(next);
    void syncToCloud({ __official_templates: next });
    setAttachModalOpen(false);
    setEditingTemplateModal(null);
    showToast(
      exists ? 'Modelo atualizado na biblioteca!' : 'Modelo salvo e pronto para usar no Google Docs!',
      'success'
    );
    if (openInGoogleDocsAfter) {
      void handleOpenTemplateInGoogleDocs(template);
    }
  };

  const handleDuplicateTemplate = (template: ExtendedTemplate) => {
    const copy: ExtendedTemplate = {
      ...template,
      id: `tpl-${Date.now()}`,
      title: `${template.title} (Cópia)`,
      updatedAt: new Date().toISOString(),
    };
    const next = [copy, ...templates];
    setTemplates(next);
    void syncToCloud({ __official_templates: next });
    showToast('Cópia do modelo criada!', 'success');
  };

  const handleToggleFavoriteTemplate = (templateId: string) => {
    const next = templates.map((t) =>
      t.id === templateId ? { ...t, favorite: !t.favorite } : t
    );
    setTemplates(next);
    void syncToCloud({ __official_templates: next });
  };

  const handleDeleteTemplate = (id: string) => {
    setConfirmState({
      title: 'Excluir modelo da biblioteca?',
      message: 'O modelo será removido da lista de minutas disponíveis para a equipe.',
      confirmText: 'Excluir',
      isDestructive: true,
      onConfirm: () => {
        const next = templates.filter((t) => t.id !== id);
        setTemplates(next);
        void syncToCloud({ __official_templates: next });
        showToast('Modelo excluído.', 'info');
        setConfirmState(null);
      },
    });
  };

  const handleDeleteWebDoc = (id: string) => {
    setConfirmState({
      title: 'Excluir documento?',
      message: 'O documento será removido da sua lista de Meus Documentos.',
      confirmText: 'Excluir',
      isDestructive: true,
      onConfirm: () => {
        const next = webDocs.filter((d) => d.id !== id);
        setWebDocs(next);
        void syncToCloud({ __web_documents: next });
        showToast('Documento excluído.', 'info');
        setConfirmState(null);
      },
    });
  };

  const categories = useMemo(() => {
    const base = ['Todos', 'Ofícios', 'RH', 'Licitações', 'Contratos', 'Portarias & Decretos', 'Geral'];
    for (const t of templates) {
      if (t.category && !base.includes(t.category)) base.push(t.category);
    }
    return base;
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates
      .filter((t) => {
        const matchSearch =
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q);
        const matchCat = categoryFilter === 'Todos' || t.category === categoryFilter;
        return matchSearch && matchCat;
      })
      .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
  }, [templates, search, categoryFilter]);

  const filteredWebDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return webDocs.filter((d) => {
      const matchSearch =
        !q || d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'Todos' || d.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [webDocs, search, statusFilter]);

  if (activeGoogleDoc) {
    return (
      <TemplateGoogleDocsModal
        doc={activeGoogleDoc}
        onClose={(markAsFinalized) => {
          if (markAsFinalized) {
            setWebDocs((prev) => {
              const next = prev.map((d) =>
                d.id === activeGoogleDoc.id
                  ? { ...d, status: 'Finalizado' as const, updatedAt: new Date().toISOString() }
                  : d
              );
              void syncToCloud({ __web_documents: next });
              return next;
            });
            showToast('Documento Google Docs salvo e concluído!', 'success');
          }
          setActiveGoogleDoc(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-6 pb-20">
      {/* Header + Seletor de Timbre da Secretaria + Ações Rápidas */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs overflow-hidden">
        <div className="p-6 sm:p-7 flex flex-col xl:flex-row gap-5 items-start xl:items-center justify-between border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl flex items-center justify-center shrink-0 shadow-sm">
              <FileBadge size={28} />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-white tracking-tight m-0">
                Modelos Oficiais & Papel Timbrado
              </h2>
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1 m-0">
                Escolha o timbre da prefeitura ou secretaria, anexe modelos (.docx) e edite diretamente no <strong>Google Docs</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
            <button
              type="button"
              disabled={Boolean(creatingGoogleDocId)}
              onClick={() => {
                void handleOpenTemplateInGoogleDocs(undefined);
              }}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
            >
              {creatingGoogleDocId === '__blank__' ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Sparkles size={15} />
              )}
              <span>Novo no Google Docs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTemplateModal(null);
                setAttachModalOpen(true);
              }}
              className="h-10 px-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 border border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300 text-xs font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <FileUp size={15} />
              <span>Anexar Modelo (.docx)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('Timbres')}
              className="h-10 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Shield size={15} />
              <span>Gerenciar Timbres ({timbres.length})</span>
            </button>
          </div>
        </div>

        {/* Barra de Seleção Rápida de Timbre (Prefeitura / Secretaria) */}
        <div className="px-6 py-3 bg-blue-50/50 dark:bg-blue-950/20 border-b border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-blue-800 dark:text-blue-300">
              <Building2 size={14} />
              <span>Papel Timbrado Ativo:</span>
            </span>
            <select
              aria-label="Selecionar papel timbrado ativo"
              value={activeTimbre.id}
              onChange={(e) => handleSelectActiveTimbre(e.target.value)}
              className="h-9 px-3 rounded-xl bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-800/70 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-blue-500 cursor-pointer"
            >
              {timbres.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.isDefault ? '· Padrão' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => handleCreateNewTimbre('secretaria')}
            className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            + Cadastrar timbre de outra secretaria
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex px-6 bg-neutral-50/70 dark:bg-neutral-900/60 border-b border-neutral-100 dark:border-neutral-800 overflow-x-auto gap-5">
          <button
            type="button"
            onClick={() => setActiveTab('Oficiais')}
            className={`py-3.5 font-black text-xs uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'Oficiais'
                ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Sparkles size={15} />
            <span>Biblioteca de Modelos ({templates.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('Meus')}
            className={`py-3.5 font-black text-xs uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'Meus'
                ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <FileText size={15} />
            <span>Meus Documentos ({webDocs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('Timbres')}
            className={`py-3.5 font-black text-xs uppercase tracking-wider border-b-2 transition-colors flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'Timbres'
                ? 'border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Shield size={15} />
            <span>Papéis Timbrados por Secretaria ({timbres.length})</span>
          </button>
        </div>

        {/* Search & Filters */}
        {activeTab !== 'Timbres' && (
          <div className="p-5 flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" size={16} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeTab === 'Oficiais'
                    ? 'Buscar modelo por título, assunto ou categoria...'
                    : 'Buscar nos meus documentos...'
                }
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
              />
            </div>

            {activeTab === 'Oficiais' ? (
              <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-0.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      categoryFilter === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto">
                {(['Todos', 'Rascunho', 'Finalizado'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                      statusFilter === st
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: BIBLIOTECA DE MODELOS */}
      {activeTab === 'Oficiais' && (
        <TemplateLibraryGrid
          templates={filteredTemplates}
          timbresById={timbresById}
          activeTimbre={activeTimbre}
          creatingGoogleDocId={creatingGoogleDocId}
          onUseInGoogleDocs={(tpl) => {
            void handleOpenTemplateInGoogleDocs(tpl);
          }}
          onEditTemplate={(tpl) => {
            setEditingTemplateModal(tpl);
            setAttachModalOpen(true);
          }}
          onDuplicateTemplate={handleDuplicateTemplate}
          onToggleFavorite={handleToggleFavoriteTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onOpenAttachModal={() => {
            setEditingTemplateModal(null);
            setAttachModalOpen(true);
          }}
        />
      )}

      {/* TAB 2: MEUS DOCUMENTOS (100% GOOGLE DOCS) */}
      {activeTab === 'Meus' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredWebDocs.length === 0 ? (
            <div className="col-span-full bg-white dark:bg-neutral-900 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-3xl p-14 text-center flex flex-col items-center gap-3">
              <FileText size={28} className="text-neutral-300 dark:text-neutral-600" />
              <h3 className="text-base font-black text-neutral-900 dark:text-white m-0">
                Nenhum documento gerado ainda
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm m-0">
                Escolha um modelo pronto na Biblioteca ou clique em &ldquo;Novo no Google Docs&rdquo; para criar já com o papel timbrado.
              </p>
            </div>
          ) : (
            filteredWebDocs.map((doc) => {
              const hasDriveFile = Boolean(doc.driveFileId);
              const isConverting = creatingGoogleDocId === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => {
                    if (hasDriveFile) {
                      setActiveGoogleDoc(doc);
                    } else {
                      void handleOpenTemplateInGoogleDocs(undefined, doc);
                    }
                  }}
                  className="bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-800 transition-all flex flex-col group cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                          doc.status === 'Rascunho'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        }`}
                      >
                        {doc.status}
                      </span>
                      {doc.timbreConfig?.name && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 max-w-[160px] truncate">
                          {doc.timbreConfig.name}
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {hasDriveFile && doc.driveFileId && (
                        <button
                          type="button"
                          onClick={() => {
                            void downloadDriveFile({
                              drive_file_id: doc.driveFileId!,
                              mime_type: 'application/vnd.google-apps.document',
                              file_name: doc.title,
                            }).catch((err: unknown) =>
                              showToast(err instanceof Error ? err.message : 'Erro ao baixar PDF.', 'error')
                            );
                          }}
                          title="Baixar PDF timbrado"
                          className="p-1.5 text-neutral-400 hover:text-blue-600 rounded-lg cursor-pointer"
                        >
                          <Download size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteWebDoc(doc.id)}
                        title="Excluir documento"
                        className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-base font-black text-neutral-900 dark:text-white mb-2 line-clamp-2">
                    {doc.title}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-5 line-clamp-3 flex-1 leading-relaxed bg-neutral-50 dark:bg-neutral-800/40 p-3 rounded-2xl border border-neutral-100 dark:border-neutral-800/60 font-serif">
                    {doc.content.replace(/<[^>]*>?/gm, ' ').trim() || 'Documento Google Docs timbrado.'}
                  </p>

                  <div className="flex items-center justify-between pt-3.5 border-t border-neutral-100 dark:border-neutral-800 text-[11px] font-bold text-neutral-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {new Date(doc.updatedAt).toLocaleDateString('pt-BR')}
                    </span>
                    <span className="text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 font-black">
                      {isConverting ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Edit2 size={12} />
                      )}
                      <span>{isConverting ? 'Convertendo...' : 'Abrir no Google Docs'}</span>
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: PAPÉIS TIMBRADOS POR SECRETARIA */}
      {activeTab === 'Timbres' && (
        <TimbresManagerView
          institutionName={institutionName}
          timbres={timbres}
          activeTimbreId={activeTimbre.id}
          onSelectActive={(id) => {
            handleSelectActiveTimbre(id);
            const selected = timbresById.get(id);
            showToast(`Timbre "${selected?.name || ''}" selecionado para os próximos documentos!`, 'success');
          }}
          onCreateNew={handleCreateNewTimbre}
          onEdit={(t) => setEditingTimbre(t)}
          onDuplicate={handleDuplicateTimbre}
          onSetDefault={handleSetDefaultTimbre}
          onDelete={handleDeleteTimbre}
        />
      )}

      {/* Modals */}
      {editingTimbre && (
        <TimbreModal
          isOpen={Boolean(editingTimbre)}
          onClose={() => setEditingTimbre(null)}
          currentTimbre={editingTimbre}
          onApplyTimbre={(saved) => {
            handleSaveTimbre(saved);
            setEditingTimbre(null);
          }}
        />
      )}

      <AttachTemplateModal
        open={attachModalOpen}
        editingTemplate={editingTemplateModal}
        timbres={timbres}
        activeTimbreName={activeTimbre.name}
        onClose={() => {
          setAttachModalOpen(false);
          setEditingTemplateModal(null);
        }}
        onSave={handleSaveAttachedTemplate}
      />

      <ConfirmDialog state={confirmState} onCancel={() => setConfirmState(null)} />
    </div>
  );
};
