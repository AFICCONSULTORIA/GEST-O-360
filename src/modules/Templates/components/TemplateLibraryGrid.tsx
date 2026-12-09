import React from 'react';
import {
  CopyPlus,
  Edit2,
  FileText,
  FileUp,
  Loader2,
  Shield,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { ExtendedTemplate } from '../lib/templateUtils';
import { TimbreData } from '../types';

interface TemplateLibraryGridProps {
  templates: ExtendedTemplate[];
  viewMode: 'grid' | 'list';
  timbresById: Map<string, TimbreData>;
  activeTimbre: TimbreData;
  creatingGoogleDocId: string | null;
  onUseInGoogleDocs: (template: ExtendedTemplate) => void;
  onEditTemplate: (template: ExtendedTemplate) => void;
  onDuplicateTemplate: (template: ExtendedTemplate) => void;
  onToggleFavorite: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onOpenAttachModal: () => void;
}

export const TemplateLibraryGrid: React.FC<TemplateLibraryGridProps> = ({
  templates,
  viewMode,
  timbresById,
  activeTimbre,
  creatingGoogleDocId,
  onUseInGoogleDocs,
  onEditTemplate,
  onDuplicateTemplate,
  onToggleFavorite,
  onDeleteTemplate,
  onOpenAttachModal,
}) => {
  if (templates.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-3xl p-14 text-center flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
          <FileText size={26} />
        </div>
        <h3 className="text-lg font-black text-neutral-900 dark:text-white m-0">
          Nenhum modelo encontrado neste filtro
        </h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm m-0">
          Anexe um arquivo Word (.docx) ou crie uma nova minuta — ela já sai com o papel timbrado da prefeitura no Google Docs.
        </p>
        <button
          type="button"
          onClick={onOpenAttachModal}
          className="mt-2 h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm"
        >
          <FileUp size={14} />
          <span>Anexar Modelo (.docx)</span>
        </button>
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs overflow-x-auto">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-[minmax(0,3fr)_120px_165px_210px] gap-3 items-center px-4 py-3 text-[11px] font-black text-neutral-400 uppercase tracking-wider border-b border-neutral-100 dark:border-neutral-800">
            <span>Modelo</span>
            <span>Categoria</span>
            <span>Papel Timbrado</span>
            <span className="text-right">Ações</span>
          </div>
          {templates.map((template) => {
            const isCreating = creatingGoogleDocId === template.id;
            const usesTimbre = template.applyTimbre !== false;
            const resolvedTimbre =
              (template.defaultTimbreId ? timbresById.get(template.defaultTimbreId) : null) || activeTimbre;

            return (
              <div
                key={template.id}
                className="group grid grid-cols-[minmax(0,3fr)_120px_165px_210px] gap-3 items-center px-4 py-3 border-b border-neutral-100 dark:border-neutral-800/80 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(template.id)}
                    className={`p-1 rounded-lg cursor-pointer shrink-0 ${
                      template.favorite ? 'text-amber-500' : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-500'
                    }`}
                    title={template.favorite ? 'Remover dos fixados' : 'Fixar no topo'}
                  >
                    <Star size={14} className={template.favorite ? 'fill-amber-400' : ''} />
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-neutral-900 dark:text-white truncate m-0">
                      {template.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate m-0">
                      {template.description}
                    </p>
                  </div>
                </div>

                <span className="justify-self-start px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 rounded-full text-[10px] font-black uppercase tracking-wider">
                  {template.category}
                </span>

                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 truncate inline-flex items-center gap-1">
                  {usesTimbre ? (
                    <>
                      <Shield size={11} className="shrink-0" />
                      <span className="truncate">{resolvedTimbre.name}</span>
                    </>
                  ) : (
                    <span className="text-neutral-400">Sem timbre</span>
                  )}
                </span>

                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    disabled={Boolean(creatingGoogleDocId)}
                    onClick={() => onUseInGoogleDocs(template)}
                    className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isCreating ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    <span>{isCreating ? 'Abrindo...' : 'Google Docs'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditTemplate(template)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    title="Editar modelo"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(template.id)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    title="Excluir modelo"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {templates.map((template) => {
        const isCreating = creatingGoogleDocId === template.id;
        const usesTimbre = template.applyTimbre !== false;
        const resolvedTimbre =
          (template.defaultTimbreId ? timbresById.get(template.defaultTimbreId) : null) || activeTimbre;

        return (
          <div
            key={template.id}
            className="bg-white dark:bg-neutral-900 p-5 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs hover:shadow-lg hover:border-blue-300 dark:hover:border-blue-800 transition-all flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 rounded-full text-[10px] font-black uppercase tracking-wider border border-blue-100 dark:border-blue-900/50">
                    {template.category}
                  </span>
                  {usesTimbre && (
                    <span
                      className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-full text-[10px] font-bold inline-flex items-center gap-1 border border-emerald-200/70 dark:border-emerald-900/50 max-w-[170px] truncate"
                      title={`Papel timbrado aplicado: ${resolvedTimbre.name}`}
                    >
                      <Shield size={10} className="shrink-0" />
                      <span className="truncate">{resolvedTimbre.name}</span>
                    </span>
                  )}
                  {template.sourceFileName && (
                    <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 rounded-full text-[10px] font-bold">
                      Anexado
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(template.id)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      template.favorite
                        ? 'text-amber-500'
                        : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-500'
                    }`}
                    title={template.favorite ? 'Remover dos fixados' : 'Fixar no topo'}
                  >
                    <Star size={14} className={template.favorite ? 'fill-amber-400' : ''} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditTemplate(template)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                    title="Editar modelo"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateTemplate(template)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                    title="Duplicar modelo"
                  >
                    <CopyPlus size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(template.id)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
                    title="Excluir modelo"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <h3 className="text-base font-black text-neutral-900 dark:text-white mb-1.5 line-clamp-2 leading-snug">
                {template.title}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-5 line-clamp-3 leading-relaxed">
                {template.description}
              </p>
            </div>

            <div className="pt-3.5 border-t border-neutral-100 dark:border-neutral-800">
              <button
                type="button"
                disabled={Boolean(creatingGoogleDocId)}
                onClick={() => onUseInGoogleDocs(template)}
                className="w-full h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-60 transition-all"
                title="Gerar documento timbrado e editar no Google Docs"
              >
                {isCreating ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} />
                )}
                <span>{isCreating ? 'Abrindo no Google Docs...' : 'Usar no Google Docs'}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
