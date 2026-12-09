import React from 'react';
import {
  Building2,
  Check,
  CopyPlus,
  Edit2,
  Plus,
  Shield,
  Star,
  Trash2,
} from 'lucide-react';
import { sanitizeRichHtml } from '../../../utils/sanitizeHtml';
import { generateFooterHtml, generateHeaderHtml } from '../timbrePresets';
import { TimbreData } from '../types';

interface TimbresManagerViewProps {
  institutionName: string;
  timbres: TimbreData[];
  activeTimbreId: string;
  onSelectActive: (timbreId: string) => void;
  onCreateNew: (scope: 'prefeitura' | 'secretaria') => void;
  onEdit: (timbre: TimbreData) => void;
  onDuplicate: (timbre: TimbreData) => void;
  onSetDefault: (timbreId: string) => void;
  onDelete: (timbreId: string) => void;
}

export const TimbresManagerView: React.FC<TimbresManagerViewProps> = ({
  institutionName,
  timbres,
  activeTimbreId,
  onSelectActive,
  onCreateNew,
  onEdit,
  onDuplicate,
  onSetDefault,
  onDelete,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-neutral-900 p-6 sm:p-7 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-900/60 rounded-full text-[10px] font-black uppercase tracking-wider">
              Multi-Secretaria · {timbres.length} {timbres.length === 1 ? 'timbre' : 'timbres'}
            </span>
          </div>
          <h3 className="text-xl font-black text-neutral-900 dark:text-white m-0">
            Papéis Timbrados — {institutionName}
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-2xl leading-relaxed m-0">
            Cadastre o timbre geral da prefeitura e timbres específicos por secretaria (Saúde, Educação, Assistência Social, Finanças, etc.). Você pode enviar a arte pronta do cabeçalho/rodapé ou montar com o brasão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onCreateNew('secretaria')}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <Plus size={15} />
            <span>Novo Timbre de Secretaria</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {timbres.map((timbre) => {
          const isActive = timbre.id === activeTimbreId;
          const isDefault = Boolean(timbre.isDefault);
          const isPrefeitura = timbre.scope === 'prefeitura';

          return (
            <div
              key={timbre.id}
              className={`bg-white dark:bg-neutral-900 rounded-3xl border p-5 flex flex-col gap-4 transition-all ${
                isActive
                  ? 'border-blue-500 ring-2 ring-blue-500/15 shadow-md'
                  : 'border-neutral-200/80 dark:border-neutral-800 shadow-xs hover:border-blue-300 dark:hover:border-blue-800'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 ${
                        isPrefeitura
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                          : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'
                      }`}
                    >
                      <Building2 size={10} />
                      <span>{isPrefeitura ? 'Prefeitura' : 'Secretaria'}</span>
                    </span>
                    {isDefault && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 inline-flex items-center gap-1">
                        <Star size={10} className="fill-emerald-500 text-emerald-500" />
                        <span>Padrão</span>
                      </span>
                    )}
                    {isActive && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white inline-flex items-center gap-1">
                        <Check size={10} />
                        <span>Em uso agora</span>
                      </span>
                    )}
                  </div>
                  <h4 className="text-base font-black text-neutral-900 dark:text-white truncate m-0">
                    {timbre.name || 'Timbre Oficial'}
                  </h4>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate m-0">
                    {timbre.secretaria || timbre.prefeitura || institutionName}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEdit(timbre)}
                    className="p-2 rounded-xl text-neutral-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    title="Editar timbre"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(timbre)}
                    className="p-2 rounded-xl text-neutral-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    title="Duplicar timbre (útil para criar outra secretaria)"
                  >
                    <CopyPlus size={14} />
                  </button>
                  {timbres.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDelete(timbre.id)}
                      className="p-2 rounded-xl text-neutral-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Excluir timbre"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              {/* Mini Preview A4 */}
              <div className="w-full min-h-[210px] bg-white border border-neutral-200 rounded-2xl p-4 flex flex-col justify-between relative overflow-hidden select-none shadow-2xs">
                {timbre.backgroundImageUrl && (
                  <div
                    className="absolute inset-0 bg-contain bg-center bg-no-repeat pointer-events-none"
                    style={{
                      backgroundImage: `url(${timbre.backgroundImageUrl})`,
                      opacity: timbre.backgroundOpacity ?? 0.2,
                    }}
                  />
                )}
                <div
                  className="w-full relative z-10 origin-top scale-[0.72] -mb-6"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(generateHeaderHtml(timbre)) }}
                />
                <div className="my-3 text-center text-[10px] text-neutral-300 italic font-serif relative z-10">
                  [Corpo do Documento no Google Docs]
                </div>
                <div
                  className="w-full relative z-10 origin-bottom scale-[0.78] -mt-4"
                  dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(generateFooterHtml(timbre)) }}
                />
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => onSelectActive(timbre.id)}
                      className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Shield size={13} />
                      <span>Selecionar para uso</span>
                    </button>
                  )}
                  {!isDefault && (
                    <button
                      type="button"
                      onClick={() => onSetDefault(timbre.id)}
                      className="h-9 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold cursor-pointer"
                    >
                      Definir como padrão
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onEdit(timbre)}
                  className="h-9 px-3 rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                >
                  Personalizar arte / dados
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
