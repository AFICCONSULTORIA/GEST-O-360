import React, { useRef, useState } from 'react';
import { CheckCircle2, FileText, FileUp, Shield, Sparkles, UploadCloud, X } from 'lucide-react';
import { ExtendedTemplate, extractHtmlFromUploadedTemplate } from '../lib/templateUtils';
import { TimbreData } from '../types';

interface AttachTemplateModalProps {
  open: boolean;
  editingTemplate?: ExtendedTemplate | null;
  timbres: TimbreData[];
  activeTimbreName: string;
  onClose: () => void;
  onSave: (
    template: ExtendedTemplate,
    openInGoogleDocsAfter?: boolean
  ) => void;
}

const CATEGORIES = ['Ofícios', 'RH', 'Licitações', 'Contratos', 'Portarias & Decretos', 'Geral'];

export const AttachTemplateModal: React.FC<AttachTemplateModalProps> = ({
  open,
  editingTemplate,
  timbres,
  activeTimbreName,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(editingTemplate?.title || '');
  const [description, setDescription] = useState(editingTemplate?.description || '');
  const [category, setCategory] = useState(editingTemplate?.category || 'Ofícios');
  const [content, setContent] = useState(editingTemplate?.content || '');
  const [sourceFileName, setSourceFileName] = useState(editingTemplate?.sourceFileName || '');
  const [sourceDocxBase64, setSourceDocxBase64] = useState(editingTemplate?.sourceDocxBase64 || '');
  const [applyTimbre, setApplyTimbre] = useState(editingTemplate?.applyTimbre !== false);
  const [defaultTimbreId, setDefaultTimbreId] = useState(editingTemplate?.defaultTimbreId || '');
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) return;
    setTitle(editingTemplate?.title || '');
    setDescription(editingTemplate?.description || '');
    setCategory(editingTemplate?.category || 'Ofícios');
    setContent(editingTemplate?.content || '');
    setSourceFileName(editingTemplate?.sourceFileName || '');
    setSourceDocxBase64(editingTemplate?.sourceDocxBase64 || '');
    setApplyTimbre(editingTemplate?.applyTimbre !== false);
    setDefaultTimbreId(editingTemplate?.defaultTimbreId || '');
    setError(null);
  }, [open, editingTemplate]);

  if (!open) return null;

  const processFile = async (file: File) => {
    setImporting(true);
    setError(null);
    try {
      const { html, suggestedTitle, sourceDocxBase64: rawDocx } = await extractHtmlFromUploadedTemplate(file);
      setContent(html);
      setSourceFileName(file.name);
      setSourceDocxBase64(rawDocx || '');
      if (!title.trim()) setTitle(suggestedTitle);
      if (!description.trim()) {
        setDescription(`Modelo importado de "${file.name}" pronto para uso com papel timbrado.`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo selecionado.');
    } finally {
      setImporting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const buildTemplatePayload = (): ExtendedTemplate | null => {
    if (!title.trim()) {
      setError('Informe um título para o modelo.');
      return null;
    }
    const nowIso = new Date().toISOString();
    return {
      id: editingTemplate?.id || `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      description:
        description.trim() || 'Modelo oficial pronto para edição rápida com papel timbrado.',
      category,
      format: sourceFileName.toLowerCase().endsWith('.docx') ? 'Word' : 'Editor Web',
      fileUrl: '#',
      updatedAt: nowIso,
      content:
        content.trim() ||
        `<p style="text-align: right; margin-bottom: 20px;">{{NOME_MUNICIPIO}}, {{DATA_EXTENSO}}.</p><p><b>${title.trim().toUpperCase()}</b></p><p><br></p>`,
      applyTimbre,
      defaultTimbreId: applyTimbre && defaultTimbreId ? defaultTimbreId : undefined,
      sourceFileName: sourceFileName || undefined,
      sourceDocxBase64: sourceDocxBase64 || undefined,
      favorite: editingTemplate?.favorite,
    };
  };

  const handleSubmit = (openInGoogleDocsAfter: boolean) => {
    const payload = buildTemplatePayload();
    if (!payload) return;
    onSave(payload, openInGoogleDocsAfter);
  };

  const plainPreview = content
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-neutral-950/65 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingTemplate ? 'Editar Modelo' : 'Anexar ou Criar Modelo'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden my-auto"
      >
        <div className="px-6 py-5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-neutral-900 dark:text-white">
              {editingTemplate ? 'Editar Modelo Oficial' : 'Anexar ou Criar Modelo Rápido'}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Anexe um arquivo Word (.docx), HTML ou texto — ao usar, ele já sai montado no papel timbrado.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Dropzone de anexo rápido */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-5 text-center transition-all cursor-pointer ${
              dragActive
                ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                : sourceFileName
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-800/40 hover:border-blue-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".docx,.html,.htm,.txt"
              className="hidden"
              onChange={handleFileChange}
            />
            {importing ? (
              <p className="text-xs font-bold text-blue-600 dark:text-blue-400 m-0">
                Extraindo formatação e texto do arquivo...
              </p>
            ) : sourceFileName ? (
              <div className="flex items-center justify-center gap-3 text-left">
                <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-black text-emerald-800 dark:text-emerald-300 truncate m-0">
                    Arquivo anexado: {sourceFileName}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 m-0">
                    {sourceDocxBase64
                      ? 'Formatação original do Word (.docx) preservada (cores, fontes e tabelas). Clique para substituir.'
                      : 'Conteúdo convertido com sucesso. Clique aqui se quiser substituir por outro arquivo.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-2xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <UploadCloud size={22} />
                </div>
                <p className="text-xs font-black text-neutral-800 dark:text-white m-0">
                  Arraste seu modelo Word (.docx), HTML ou TXT aqui
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 m-0">
                  Ou clique para selecionar do computador (opcional — você também pode criar direto do zero)
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-black uppercase tracking-wider text-neutral-500 block mb-1.5">
                Título do modelo
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Ofício de Solicitação de Diárias"
                className="w-full h-10 px-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-black uppercase tracking-wider text-neutral-500 block mb-1.5">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none focus:border-blue-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-black uppercase tracking-wider text-neutral-500 block mb-1.5">
              Descrição rápida (para a equipe encontrar fácil)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Modelo padrão da Secretaria de Administração para solicitações externas"
              className="w-full h-10 px-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-900 dark:text-white outline-none focus:border-blue-500"
            />
          </div>

          {/* Papel Timbrado Automático + Seleção por Secretaria */}
          <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/50 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={applyTimbre}
                onChange={(e) => setApplyTimbre(e.target.checked)}
                className="mt-0.5 rounded accent-blue-600"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-black text-blue-900 dark:text-blue-200">
                  <Shield size={14} className="text-blue-600 dark:text-blue-400" />
                  <span>Sair automaticamente com o Papel Timbrado oficial no Google Docs</span>
                </div>
                <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 m-0 mt-0.5">
                  O cabeçalho, brasão e rodapé da prefeitura/secretaria serão aplicados automaticamente ao abrir.
                </p>
              </div>
            </label>

            {applyTimbre && timbres.length > 0 && (
              <div className="pl-7">
                <label className="text-[10px] font-black uppercase tracking-wider text-blue-800/80 dark:text-blue-300/80 block mb-1">
                  Papel Timbrado vinculado a este modelo
                </label>
                <select
                  value={defaultTimbreId}
                  onChange={(e) => setDefaultTimbreId(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-white dark:bg-neutral-900 border border-blue-200 dark:border-blue-800/70 text-xs font-bold text-neutral-900 dark:text-white outline-none"
                >
                  <option value="">Usar o timbre ativo no momento ({activeTimbreName})</option>
                  {timbres.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.isDefault ? '(Padrão)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {plainPreview && (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 p-3.5">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-neutral-400 mb-1.5">
                <FileText size={12} />
                <span>Prévia do conteúdo importado</span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-4 m-0 font-serif leading-relaxed">
                {plainPreview}
              </p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/70 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => handleSubmit(false)}
            className="h-10 px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-800 dark:text-neutral-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <FileUp size={14} />
            <span>Salvar na Biblioteca</span>
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => handleSubmit(true)}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60"
          >
            <Sparkles size={14} />
            <span>Salvar e Abrir no Google Docs</span>
          </button>
        </div>
      </div>
    </div>
  );
};
