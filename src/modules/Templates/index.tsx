import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  FileBadge,
  FileText,
  FileUp,
  LayoutGrid,
  LayoutList,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AdminUser, Institution } from '../../types';
import {
  createGoogleDriveFile,
  downloadDriveFile,
  DriveFileRecord,
  listDriveFiles,
} from '../../lib/api/driveFiles';
import { showToast } from '../../components/ui/Toast';
import { isDemoEnvironment } from '../../lib/demoManager';
import { bestEffort } from '../../lib/logger';
import { TimbreModal } from './TimbreModal';
import { AttachTemplateModal } from './components/AttachTemplateModal';
import { MyDocumentsView } from './components/MyDocumentsView';
import { TemplateGoogleDocsModal } from './components/TemplateGoogleDocsModal';
import { TemplateLibraryGrid } from './components/TemplateLibraryGrid';
import { TimbresManagerView } from './components/TimbresManagerView';
import { OFFICIAL_DEFAULT_TEMPLATES } from './defaultTemplates';
import { createDefaultTimbreData } from './timbrePresets';
import { loadInstitutionTemplates, persistTemplateChanges, TemplateSortMap } from './lib/templateStore';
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
  __web_documents?: WebDocument[];
  [key: string]: unknown;
}

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

const safeSetLocalStorage = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[Templates] Limite do localStorage ao salvar ${key}:`, err);
  }
};

/** Remove campos pesados (ex.: timbreConfig com base64) antes de persistir a lista de documentos. */
function sanitizeDocsForStorage(list: WebDocument[]): WebDocument[] {
  return list.slice(0, 150).map((doc) => ({
    id: doc.id,
    title: doc.title,
    content: (doc.content || '').slice(0, 600),
    timbreName: doc.timbreName || doc.timbreConfig?.name,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    status: doc.status,
    templateId: doc.templateId,
    authorName: doc.authorName,
    editorMode: doc.editorMode || 'google_docs',
    driveFileId: doc.driveFileId,
    driveRecordId: doc.driveRecordId,
    webViewLink: doc.webViewLink,
  }));
}

function mapDriveFileToDoc(file: DriveFileRecord): WebDocument {
  const tags = Array.isArray(file.tags) ? file.tags : [];
  const timbreTag = tags.find(
    (t) => t && !['modelo', 'timbrado'].includes(t.toLowerCase()) && !t.includes(':')
  );
  return {
    id: `drive-${file.id}`,
    title: file.file_name,
    content: file.description || '',
    timbreName: timbreTag || 'Timbre Oficial',
    createdAt: file.created_at,
    updatedAt: file.updated_at || file.created_at,
    status: 'Rascunho',
    authorName: file.uploaded_by_name || 'Servidor Público',
    editorMode: 'google_docs',
    driveFileId: file.drive_file_id,
    driveRecordId: file.id,
    webViewLink: file.web_view_link || undefined,
  };
}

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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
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

  const [activeTimbreId, setActiveTimbreId] = useState<string>(
    () => localStorage.getItem(`@gestao360:active_timbre:${instKey}`) || ''
  );

  const activeTimbre = useMemo(
    () =>
      timbres.find((t) => t.id === activeTimbreId) ||
      timbres.find((t) => t.isDefault) ||
      timbres[0] ||
      createDefaultTimbreData(currentInstitution),
    [timbres, activeTimbreId, currentInstitution]
  );

  const timbresById = useMemo(() => new Map(timbres.map((t) => [t.id, t])), [timbres]);

  // Modelos vivem em public.institution_templates (fora de cert_links, que era carregado em toda tela)
  const [templates, setTemplates] = useState<ExtendedTemplate[]>(
    () => OFFICIAL_DEFAULT_TEMPLATES as ExtendedTemplate[]
  );
  const templatesRef = useRef(templates);
  templatesRef.current = templates;
  const templateSortMapRef = useRef<TemplateSortMap>(new Map());
  const templatesLoadedRef = useRef(false);

  const refreshTemplatesFromCloud = useCallback(async (): Promise<boolean> => {
    if (!currentInstitution?.id || isDemo) return false;
    const result = await loadInstitutionTemplates(currentInstitution.id);
    if (!result) return false;
    templateSortMapRef.current = result.sortMap;
    templatesLoadedRef.current = true;
    setTemplates(result.templates.length > 0 ? result.templates : (OFFICIAL_DEFAULT_TEMPLATES as ExtendedTemplate[]));
    return true;
  }, [currentInstitution?.id, isDemo]);

  useEffect(() => {
    templatesLoadedRef.current = false;
    templateSortMapRef.current = new Map();
    void refreshTemplatesFromCloud();
  }, [refreshTemplatesFromCloud]);

  const commitTemplates = useCallback(
    async (next: ExtendedTemplate[]) => {
      const prev = templatesRef.current;
      setTemplates(next);
      if (!currentInstitution?.id || isDemo) return;
      try {
        // Sem leitura bem-sucedida não gravamos: evita sobrescrever a biblioteca com os modelos padrão
        if (!templatesLoadedRef.current && !(await refreshTemplatesFromCloud())) {
          throw new Error('biblioteca de modelos não carregada');
        }
        await persistTemplateChanges(currentInstitution.id, prev, next, templateSortMapRef.current);
      } catch (err) {
        console.warn('[Templates] Erro ao salvar modelos na nuvem:', err);
        showToast('Não foi possível salvar o modelo na nuvem. Tente novamente.', 'error');
      }
    },
    [currentInstitution?.id, isDemo, refreshTemplatesFromCloud]
  );

  const [webDocs, setWebDocs] = useState<WebDocument[]>(() => {
    const cl = currentInstitution?.cert_links as CertLinksShape | undefined;
    if (Array.isArray(cl?.__web_documents)) return sanitizeDocsForStorage(cl.__web_documents);
    const saved = localStorage.getItem(`@gestao360:web_documents:${instKey}`);
    if (saved) {
      try {
        return sanitizeDocsForStorage(JSON.parse(saved) as WebDocument[]);
      } catch (err) {
        bestEffort('documentos locais inválidos', err);
      }
    }
    return [];
  });

  const [cloudDriveDocs, setCloudDriveDocs] = useState<WebDocument[]>([]);
  const [loadingCloudDocs, setLoadingCloudDocs] = useState(false);
  const [hiddenDriveIds, setHiddenDriveIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`@gestao360:hidden_gdocs:${instKey}`);
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });

  const [editingTimbre, setEditingTimbre] = useState<TimbreData | null>(null);
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [editingTemplateModal, setEditingTemplateModal] = useState<ExtendedTemplate | null>(null);
  const [activeGoogleDoc, setActiveGoogleDoc] = useState<WebDocument | null>(null);
  const [creatingGoogleDocId, setCreatingGoogleDocId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  // Carrega Google Docs reais criados na nuvem (Drive) para Meus Documentos
  const loadCloudGoogleDocs = useCallback(async () => {
    if (isDemo) return;
    setLoadingCloudDocs(true);
    try {
      const res = await listDriveFiles({ institutionId, limit: 200, offset: 0 });
      const driveGdocs = (res.files || [])
        .filter((f) => !f.deleted_at && f.mime_type === GOOGLE_DOC_MIME)
        .map(mapDriveFileToDoc);
      setCloudDriveDocs(driveGdocs);
    } catch (err) {
      console.warn('[Templates] Falha ao carregar documentos do Google Drive:', err);
    } finally {
      setLoadingCloudDocs(false);
    }
  }, [institutionId, isDemo]);

  useEffect(() => {
    void loadCloudGoogleDocs();
  }, [loadCloudGoogleDocs]);

  // Sincronização de timbres, modelos e status de documentos com Supabase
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

          if (Array.isArray(cl.__web_documents)) {
            const cleanDocs = sanitizeDocsForStorage(cl.__web_documents);
            setWebDocs(cleanDocs);
            safeSetLocalStorage(`@gestao360:web_documents:${instKey}`, cleanDocs);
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
        const safePatch = {
          ...patch,
          ...(patch.__web_documents
            ? { __web_documents: sanitizeDocsForStorage(patch.__web_documents) }
            : {}),
        };
        await supabase
          .from('institutions')
          .update({ cert_links: { ...baseLinks, ...safePatch } })
          .eq('id', currentInstitution.id);
      } catch (err) {
        console.warn('[Templates] Erro ao salvar na nuvem:', err);
      }
    },
    [currentInstitution, isDemo]
  );

  useEffect(() => {
    safeSetLocalStorage(`@gestao360:web_documents:${instKey}`, sanitizeDocsForStorage(webDocs));
  }, [webDocs, instKey]);

  useEffect(() => {
    safeSetLocalStorage(`@gestao360:timbres_list:${instKey}`, timbres);
  }, [timbres, instKey]);

  // Mescla documentos locais/salvos com os Google Docs reais do Drive (sem duplicar por driveFileId)
  const mergedMyDocs = useMemo(() => {
    const byDriveId = new Map<string, WebDocument>();
    const withoutDrive: WebDocument[] = [];

    for (const d of webDocs) {
      if (d.driveFileId) {
        if (!hiddenDriveIds.has(d.driveFileId)) byDriveId.set(d.driveFileId, d);
      } else {
        withoutDrive.push(d);
      }
    }

    for (const cloudDoc of cloudDriveDocs) {
      if (!cloudDoc.driveFileId || hiddenDriveIds.has(cloudDoc.driveFileId)) continue;
      const existing = byDriveId.get(cloudDoc.driveFileId);
      if (!existing) {
        byDriveId.set(cloudDoc.driveFileId, cloudDoc);
      } else {
        byDriveId.set(cloudDoc.driveFileId, {
          ...cloudDoc,
          ...existing,
          webViewLink: existing.webViewLink || cloudDoc.webViewLink,
        });
      }
    }

    return [...Array.from(byDriveId.values()), ...withoutDrive].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }, [webDocs, cloudDriveDocs, hiddenDriveIds]);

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
    // Só a lista é gravada: __timbre_config (legado) duplicava as imagens do timbre padrão
    void syncToCloud({ __timbres_list: next });
  };

  const handleSaveTimbre = (saved: TimbreData) => {
    const exists = timbres.some((t) => t.id === saved.id);
    let next = exists
      ? timbres.map((t) => (t.id === saved.id ? saved : t))
      : [...timbres, saved];
    if (saved.isDefault) {
      next = next.map((t) => ({ ...t, isDefault: t.id === saved.id }));
    } else if (!next.some((t) => t.isDefault) && next.length > 0) {
      next[0] = { ...next[0], isDefault: true };
    }
    persistTimbres(next);
    handleSelectActiveTimbre(saved.id);
    showToast(`Papel timbrado "${saved.name}" salvo!`, 'success');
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
    showToast(`Cópia "${copy.name}" criada.`, 'success');
  };

  const handleSetDefaultTimbre = (id: string) => {
    persistTimbres(timbres.map((t) => ({ ...t, isDefault: t.id === id })));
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
        if (activeTimbreId === id && next[0]) handleSelectActiveTimbre(next[0].id);
        showToast('Papel timbrado excluído.', 'info');
        setConfirmState(null);
      },
    });
  };

  /** Cria documento no Google Docs já com Cabeçalho e Rodapé do Papel Timbrado. */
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
        content: filledBody.slice(0, 600),
        timbreName: chosenTimbre.name,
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
        const next = sanitizeDocsForStorage(
          exists ? prev.map((d) => (d.id === newDoc.id ? newDoc : d)) : [newDoc, ...prev]
        );
        void syncToCloud({ __web_documents: next });
        return next;
      });
      setActiveGoogleDoc(newDoc);
      showToast(`Documento aberto no Google Docs com o timbre "${chosenTimbre.name}"!`, 'success');
    } catch (err: unknown) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar o documento no Google Docs.',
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
    void commitTemplates(next);
    setAttachModalOpen(false);
    setEditingTemplateModal(null);
    showToast(
      exists ? 'Modelo atualizado na biblioteca!' : 'Modelo salvo e pronto para usar no Google Docs!',
      'success'
    );
    if (openInGoogleDocsAfter) void handleOpenTemplateInGoogleDocs(template);
  };

  const handleDuplicateTemplate = (template: ExtendedTemplate) => {
    const copy: ExtendedTemplate = {
      ...template,
      id: `tpl-${Date.now()}`,
      title: `${template.title} (Cópia)`,
      updatedAt: new Date().toISOString(),
    };
    const next = [copy, ...templates];
    void commitTemplates(next);
    showToast('Cópia do modelo criada!', 'success');
  };

  const handleToggleFavoriteTemplate = (templateId: string) => {
    const next = templates.map((t) =>
      t.id === templateId ? { ...t, favorite: !t.favorite } : t
    );
    void commitTemplates(next);
  };

  const handleDeleteTemplate = (id: string) => {
    setConfirmState({
      title: 'Excluir modelo da biblioteca?',
      message: 'O modelo será removido da lista de minutas disponíveis para a equipe.',
      confirmText: 'Excluir',
      isDestructive: true,
      onConfirm: () => {
        const next = templates.filter((t) => t.id !== id);
        void commitTemplates(next);
        showToast('Modelo excluído.', 'info');
        setConfirmState(null);
      },
    });
  };

  const handleToggleDocStatus = (doc: WebDocument) => {
    const nextStatus: 'Rascunho' | 'Finalizado' =
      doc.status === 'Finalizado' ? 'Rascunho' : 'Finalizado';
    setWebDocs((prev) => {
      const exists = prev.some((d) =>
        doc.driveFileId ? d.driveFileId === doc.driveFileId : d.id === doc.id
      );
      const updatedDoc: WebDocument = {
        ...doc,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      const next = sanitizeDocsForStorage(
        exists
          ? prev.map((d) =>
              (doc.driveFileId ? d.driveFileId === doc.driveFileId : d.id === doc.id)
                ? updatedDoc
                : d
            )
          : [updatedDoc, ...prev]
      );
      void syncToCloud({ __web_documents: next });
      return next;
    });
    showToast(`Status alterado para ${nextStatus}.`, 'success');
  };

  const handleDeleteDoc = (doc: WebDocument) => {
    setConfirmState({
      title: 'Remover de Meus Documentos?',
      message:
        'O documento será ocultado desta lista (se foi salvo no Google Drive, continua seguro no Arquivo Municipal).',
      confirmText: 'Remover',
      isDestructive: true,
      onConfirm: () => {
        const next = webDocs.filter((d) =>
          doc.driveFileId ? d.driveFileId !== doc.driveFileId : d.id !== doc.id
        );
        setWebDocs(next);
        void syncToCloud({ __web_documents: next });
        if (doc.driveFileId) {
          setHiddenDriveIds((prev) => {
            const updated = new Set(prev);
            updated.add(doc.driveFileId!);
            safeSetLocalStorage(`@gestao360:hidden_gdocs:${instKey}`, Array.from(updated));
            return updated;
          });
        }
        showToast('Documento removido da lista.', 'info');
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

  const filteredMyDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedMyDocs.filter((d) => {
      const matchSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        (d.timbreName || '').toLowerCase().includes(q) ||
        (d.authorName || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'Todos' || d.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [mergedMyDocs, search, statusFilter]);

  if (activeGoogleDoc) {
    return (
      <TemplateGoogleDocsModal
        doc={activeGoogleDoc}
        onClose={(markAsFinalized) => {
          if (markAsFinalized) {
            setWebDocs((prev) => {
              const exists = prev.some((d) =>
                activeGoogleDoc.driveFileId
                  ? d.driveFileId === activeGoogleDoc.driveFileId
                  : d.id === activeGoogleDoc.id
              );
              const finalizedDoc: WebDocument = {
                ...activeGoogleDoc,
                status: 'Finalizado',
                updatedAt: new Date().toISOString(),
              };
              const next = sanitizeDocsForStorage(
                exists
                  ? prev.map((d) =>
                      (
                        activeGoogleDoc.driveFileId
                          ? d.driveFileId === activeGoogleDoc.driveFileId
                          : d.id === activeGoogleDoc.id
                      )
                        ? finalizedDoc
                        : d
                    )
                  : [finalizedDoc, ...prev]
              );
              void syncToCloud({ __web_documents: next });
              return next;
            });
            showToast('Documento salvo em Meus Documentos!', 'success');
          }
          setActiveGoogleDoc(null);
          void loadCloudGoogleDocs();
        }}
      />
    );
  }

  return (
    <div className="space-y-5 pb-20">
      {/* Cabeçalho compacto e organizado */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl flex items-center justify-center shrink-0 shadow-sm">
              <FileBadge size={24} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white tracking-tight m-0 truncate">
                Modelos Oficiais & Documentos
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 m-0 mt-0.5 truncate">
                Modelos timbrados no Google Docs · {institutionName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Seletor rápido de Papel Timbrado integrado */}
            <div className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700">
              <Building2 size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
              <select
                aria-label="Papel Timbrado Ativo"
                value={activeTimbre.id}
                onChange={(e) => handleSelectActiveTimbre(e.target.value)}
                className="bg-transparent text-xs font-bold text-neutral-800 dark:text-neutral-100 outline-none cursor-pointer max-w-[180px]"
              >
                {timbres.map((t) => (
                  <option key={t.id} value={t.id} className="bg-white dark:bg-neutral-900">
                    {t.name} {t.isDefault ? '★' : ''}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingTemplateModal(null);
                setAttachModalOpen(true);
              }}
              className="h-10 px-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 border border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileUp size={14} />
              <span>Anexar (.docx)</span>
            </button>

            <button
              type="button"
              disabled={Boolean(creatingGoogleDocId)}
              onClick={() => {
                void handleOpenTemplateInGoogleDocs(undefined);
              }}
              className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
            >
              {creatingGoogleDocId === '__blank__' ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}
              <span>Novo no Google Docs</span>
            </button>
          </div>
        </div>

        {/* Barra única de Navegação + Busca + Modo Grade/Lista */}
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Abas em pílulas (Segmented Control) */}
          <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 self-start overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveTab('Oficiais')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                activeTab === 'Oficiais'
                  ? 'bg-white dark:bg-neutral-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Sparkles size={13} />
              <span>Modelos ({templates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('Meus')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                activeTab === 'Meus'
                  ? 'bg-white dark:bg-neutral-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <FileText size={13} />
              <span>Meus Documentos ({mergedMyDocs.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('Timbres')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
                activeTab === 'Timbres'
                  ? 'bg-white dark:bg-neutral-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Shield size={13} />
              <span>Papéis Timbrados ({timbres.length})</span>
            </button>
          </div>

          {/* Busca + Alternador de Visualização */}
          {activeTab !== 'Timbres' && (
            <div className="flex items-center gap-2 flex-1 lg:max-w-md justify-end">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" size={15} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    activeTab === 'Oficiais'
                      ? 'Buscar modelo...'
                      : 'Buscar em Meus Documentos...'
                  }
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              {activeTab === 'Meus' && (
                <button
                  type="button"
                  onClick={() => {
                    void loadCloudGoogleDocs();
                  }}
                  title="Atualizar documentos do Google Drive"
                  className="h-9 w-9 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-neutral-500 hover:text-blue-600 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <RefreshCw size={14} className={loadingCloudDocs ? 'animate-spin' : ''} />
                </button>
              )}

              <div className="inline-flex p-0.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/70 dark:border-neutral-700 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Visualização em grade"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-neutral-900 text-blue-600 shadow-2xs'
                      : 'text-neutral-500'
                  }`}
                >
                  <LayoutGrid size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="Visualização em lista"
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white dark:bg-neutral-900 text-blue-600 shadow-2xs'
                      : 'text-neutral-500'
                  }`}
                >
                  <LayoutList size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Filtros contextuais discretos */}
        {activeTab === 'Oficiais' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === cat
                    ? 'bg-blue-600 text-white'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {activeTab === 'Meus' && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {(['Todos', 'Rascunho', 'Finalizado'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-medium text-neutral-400">
              Sincronizado automaticamente com o Google Drive da prefeitura
            </span>
          </div>
        )}
      </div>

      {/* TAB 1: BIBLIOTECA DE MODELOS */}
      {activeTab === 'Oficiais' && (
        <TemplateLibraryGrid
          templates={filteredTemplates}
          viewMode={viewMode}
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

      {/* TAB 2: MEUS DOCUMENTOS */}
      {activeTab === 'Meus' && (
        <MyDocumentsView
          docs={filteredMyDocs}
          viewMode={viewMode}
          loadingCloud={loadingCloudDocs}
          busyDocId={creatingGoogleDocId}
          onOpenDoc={(doc) => {
            if (doc.driveFileId) {
              setActiveGoogleDoc(doc);
            } else {
              void handleOpenTemplateInGoogleDocs(undefined, doc);
            }
          }}
          onDownloadPdf={(doc) => {
            if (!doc.driveFileId) return;
            void downloadDriveFile({
              drive_file_id: doc.driveFileId,
              mime_type: GOOGLE_DOC_MIME,
              file_name: doc.title,
            }).catch((err: unknown) =>
              showToast(err instanceof Error ? err.message : 'Erro ao baixar PDF.', 'error')
            );
          }}
          onToggleStatus={handleToggleDocStatus}
          onDeleteDoc={handleDeleteDoc}
          onCreateBlank={() => {
            void handleOpenTemplateInGoogleDocs(undefined);
          }}
          onGoToLibrary={() => setActiveTab('Oficiais')}
        />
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
            showToast(`Timbre "${selected?.name || ''}" selecionado!`, 'success');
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
