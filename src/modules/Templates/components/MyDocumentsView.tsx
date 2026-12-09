import React from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { WebDocument } from '../types';

interface MyDocumentsViewProps {
  docs: WebDocument[];
  viewMode: 'grid' | 'list';
  loadingCloud: boolean;
  busyDocId: string | null;
  onOpenDoc: (doc: WebDocument) => void;
  onDownloadPdf: (doc: WebDocument) => void;
  onToggleStatus: (doc: WebDocument) => void;
  onDeleteDoc: (doc: WebDocument) => void;
  onCreateBlank: () => void;
  onGoToLibrary: () => void;
}

function formatDateBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export const MyDocumentsView: React.FC<MyDocumentsViewProps> = ({
  docs,
  viewMode,
  loadingCloud,
  busyDocId,
  onOpenDoc,
  onDownloadPdf,
  onToggleStatus,
  onDeleteDoc,
  onCreateBlank,
  onGoToLibrary,
}) => {
  if (loadingCloud && docs.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl p-14 text-center flex flex-col items-center gap-3">
        <Loader2 size={24} className="animate-spin text-blue-600" />
        <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400 m-0">
          Carregando seus documentos do Google Docs...
        </p>
      </div>
    );
  }

  if (docs.length === 0) {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-3xl p-14 text-center flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
          <FileText size={26} />
        </div>
        <h3 className="text-base font-black text-neutral-900 dark:text-white m-0">
          Nenhum documento gerado ainda
        </h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md m-0">
          Escolha um modelo pronto na Biblioteca ou crie um novo documento em branco — ele já sai com o papel timbrado oficial no Google Docs e fica salvo aqui automaticamente.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-2">
          <button
            type="button"
            onClick={onGoToLibrary}
            className="h-10 px-4 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            Ver Biblioteca de Modelos
          </button>
          <button
            type="button"
            onClick={onCreateBlank}
            className="h-10 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Sparkles size={14} />
            <span>Novo no Google Docs</span>
          </button>
        </div>
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs overflow-x-auto">
        <div className="min-w-[720px]">
          <div className="grid grid-cols-[minmax(0,3fr)_150px_130px_100px_110px_150px] gap-3 items-center px-4 py-3 text-[11px] font-black text-neutral-400 uppercase tracking-wider border-b border-neutral-100 dark:border-neutral-800">
            <span>Documento</span>
            <span>Timbre</span>
            <span>Responsável</span>
            <span>Data</span>
            <span>Status</span>
            <span className="text-right">Ações</span>
          </div>

          {docs.map((doc) => {
            const isBusy = busyDocId === doc.id;
            const timbreLabel = doc.timbreName || doc.timbreConfig?.name || 'Timbre Oficial';
            return (
              <div
                key={doc.id}
                onClick={() => onOpenDoc(doc)}
                className="group grid grid-cols-[minmax(0,3fr)_150px_130px_100px_110px_150px] gap-3 items-center px-4 py-3 border-b border-neutral-100 dark:border-neutral-800/80 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    DOCS
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-neutral-900 dark:text-white truncate m-0">
                      {doc.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate m-0">
                      {doc.driveFileId ? 'Salvo no Google Drive' : 'Documento local'}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300 truncate">
                  {timbreLabel}
                </span>

                <span className="text-xs text-neutral-600 dark:text-neutral-300 truncate">
                  {doc.authorName || 'Servidor'}
                </span>

                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  {formatDateBr(doc.updatedAt)}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleStatus(doc);
                  }}
                  title="Alternar entre Rascunho e Finalizado"
                  className={`justify-self-start px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                    doc.status === 'Finalizado'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {doc.status}
                </button>

                <div
                  className="flex items-center justify-end gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onOpenDoc(doc)}
                    className="h-8 px-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Editar no Google Docs"
                  >
                    {isBusy ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
                    <span>Editar</span>
                  </button>
                  {doc.driveFileId && (
                    <button
                      type="button"
                      onClick={() => onDownloadPdf(doc)}
                      className="p-1.5 rounded-lg hover:bg-neutral-200/70 dark:hover:bg-neutral-700 text-neutral-500 hover:text-blue-600 cursor-pointer"
                      title="Baixar PDF timbrado"
                    >
                      <Download size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteDoc(doc)}
                    className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-neutral-400 hover:text-rose-600 cursor-pointer"
                    title="Remover da lista"
                  >
                    <Trash2 size={14} />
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
      {docs.map((doc) => {
        const isBusy = busyDocId === doc.id;
        const timbreLabel = doc.timbreName || doc.timbreConfig?.name || 'Timbre Oficial';

        return (
          <div
            key={doc.id}
            onClick={() => onOpenDoc(doc)}
            className="bg-white dark:bg-neutral-900 p-5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-800 transition-all flex flex-col justify-between group cursor-pointer"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-lg bg-blue-600 text-white text-[10px] font-black tracking-wide">
                    DOCS
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleStatus(doc);
                    }}
                    title="Clique para alternar Rascunho / Finalizado"
                    className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full cursor-pointer ${
                      doc.status === 'Finalizado'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    {doc.status}
                  </button>
                </div>

                <div
                  className="flex items-center gap-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {doc.driveFileId && (
                    <button
                      type="button"
                      onClick={() => onDownloadPdf(doc)}
                      title="Baixar PDF timbrado"
                      className="p-1.5 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg cursor-pointer"
                    >
                      <Download size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteDoc(doc)}
                    title="Remover da lista"
                    className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <h3 className="text-sm font-black text-neutral-900 dark:text-white mb-1.5 line-clamp-2 leading-snug">
                {doc.title}
              </h3>

              <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400 mb-4 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 size={11} className="text-emerald-500" />
                  <span className="truncate max-w-[160px]">{timbreLabel}</span>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} />
                  <span>{formatDateBr(doc.updatedAt)}</span>
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
                {doc.authorName || 'Servidor Público'}
              </span>
              <span className="text-xs font-black text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 shrink-0">
                {isBusy ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
                <span>{isBusy ? 'Abrindo...' : 'Abrir no Google Docs'}</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
