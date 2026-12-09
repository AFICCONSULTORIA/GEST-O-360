import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, PanelRightClose, PanelRightOpen, RefreshCw, X, AlertTriangle } from 'lucide-react';
import type { DriveFileRecord } from '../../../../lib/api/driveFiles';
import { formatBytes } from '../../lib/fileTypes';
import { getNoPreviewReason, getPreviewKind, PREVIEW_MAX_BYTES } from '../../lib/previewKinds';
import type { PreviewProgress } from '../../hooks/useDrivePreview';
import { DriveFileIcon } from '../DriveFileIcon';
import { ImagePreviewer } from '../previewers/ImagePreviewer';
import { SpreadsheetPreviewer } from '../previewers/SpreadsheetPreviewer';
import { TextPreviewer } from '../previewers/TextPreviewer';
import { DocxPreviewer } from '../previewers/DocxPreviewer';
import { AudioPreviewer, PdfPreviewer, VideoPreviewer } from '../previewers/MediaPreviewers';
import { GenericPreviewer } from '../previewers/GenericPreviewer';
import { PreviewDetailsPanel } from './PreviewDetailsPanel';

interface DrivePreviewModalProps {
  file: DriveFileRecord;
  folderPath: string;
  position: number;
  count: number;
  hasPrev: boolean;
  hasNext: boolean;
  blob: Blob | null;
  url: string | null;
  loading: boolean;
  progress: PreviewProgress | null;
  error: string | null;
  /** Desativa atalhos enquanto outro modal (mover, renomear...) estiver aberto. */
  keyboardSuspended: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onRetry: () => void;
  onDownload: () => void;
  onRename: () => void;
  onMove: () => void;
  onToggleStar: () => void;
  canDelete?: boolean;
  onDelete: () => void;
}

const PANEL_KEY = 'gestao360:drive:preview-panel';

function readPanelPref(): boolean {
  try {
    return window.localStorage.getItem(PANEL_KEY) !== 'closed';
  } catch (storageErr: unknown) {
    console.warn('[DriveFiles] preferência do painel indisponível:', storageErr instanceof Error ? storageErr.name : 'UnknownError');
    return true;
  }
}

export const DrivePreviewModal: React.FC<DrivePreviewModalProps> = (props) => {
  const { file, blob, url, loading, progress, error, keyboardSuspended, onPrev, onNext, onClose, hasPrev, hasNext } = props;
  const [panelOpen, setPanelOpen] = useState(readPanelPref);

  useEffect(() => {
    if (keyboardSuspended) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      else if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, hasPrev, keyboardSuspended, onClose, onNext, onPrev]);

  const togglePanel = () => {
    setPanelOpen((prev) => {
      try {
        window.localStorage.setItem(PANEL_KEY, prev ? 'closed' : 'open');
      } catch (storageErr: unknown) {
        console.warn('[DriveFiles] não foi possível salvar o painel:', storageErr instanceof Error ? storageErr.name : 'UnknownError');
      }
      return !prev;
    });
  };

  const kind = getPreviewKind(file.mime_type, file.file_name);
  const tooLarge = Number(file.size_bytes) > PREVIEW_MAX_BYTES;

  const renderBody = () => {
    if (kind === 'none' || tooLarge) {
      return <GenericPreviewer file={file} reason={getNoPreviewReason(file.file_name, Number(file.size_bytes))} onDownload={props.onDownload} />;
    }
    if (error) {
      return (
        <div className="m-auto text-center space-y-3 p-6 max-w-sm">
          <AlertTriangle size={26} className="mx-auto text-rose-500" />
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>
          <button type="button" onClick={props.onRetry} className="px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-xs font-black cursor-pointer">
            Tentar novamente
          </button>
        </div>
      );
    }
    if (loading || !blob || !url) {
      const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.loaded / progress.total) * 100)) : 0;
      return (
        <div className="m-auto w-full max-w-xs text-center space-y-3" aria-live="polite">
          <RefreshCw size={24} className="animate-spin text-blue-500 mx-auto" />
          <p className="text-xs font-bold text-neutral-500">Carregando pré-visualização segura...</p>
          <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
          {progress && progress.total > 0 && (
            <p className="text-[11px] font-semibold text-neutral-400">
              {formatBytes(progress.loaded)} de {formatBytes(progress.total)} ({pct}%)
            </p>
          )}
        </div>
      );
    }
    switch (kind) {
      case 'image':
        return <ImagePreviewer key={url} url={url} alt={file.file_name} />;
      case 'pdf':
        return <PdfPreviewer blob={blob} title={file.file_name} />;
      case 'spreadsheet':
        return <SpreadsheetPreviewer blob={blob} format="xlsx" />;
      case 'csv':
        return <SpreadsheetPreviewer blob={blob} format="csv" />;
      case 'text':
        return <TextPreviewer blob={blob} fileName={file.file_name} />;
      case 'docx':
        return <DocxPreviewer blob={blob} />;
      case 'video':
        return <VideoPreviewer url={url} title={file.file_name} />;
      case 'audio':
        return <AudioPreviewer url={url} title={file.file_name} />;
      default:
        return null;
    }
  };

  const navBtn =
    'absolute top-1/2 -translate-y-1/2 z-10 p-2.5 rounded-full bg-white/90 dark:bg-neutral-800/90 shadow-lg text-neutral-700 dark:text-neutral-100 hover:bg-white dark:hover:bg-neutral-700 cursor-pointer';

  return (
    <div className="fixed inset-0 z-[45] bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Pré-visualização de ${file.file_name}`}
        data-preview="true"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-neutral-900 w-full max-w-7xl h-[94vh] rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col"
      >
        <header className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0">
              <DriveFileIcon mime={file.mime_type} name={file.file_name} size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-neutral-900 dark:text-white truncate">{file.file_name}</h3>
              <p className="text-[11px] font-semibold text-neutral-500 truncate">
                {props.folderPath} • {formatBytes(file.size_bytes)}
                {props.count > 1 ? ` • ${props.position + 1} de ${props.count}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {file.web_view_link && (
              <a
                href={file.web_view_link}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir no Google Drive"
                aria-label="Abrir no Google Drive"
                className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
              >
                <ExternalLink size={16} />
              </a>
            )}
            <button type="button" onClick={props.onDownload} title="Baixar" aria-label="Baixar" className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer">
              <Download size={16} />
            </button>
            <button
              type="button"
              onClick={togglePanel}
              aria-pressed={panelOpen}
              title={panelOpen ? 'Ocultar detalhes' : 'Mostrar detalhes'}
              aria-label={panelOpen ? 'Ocultar detalhes' : 'Mostrar detalhes'}
              className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
            >
              {panelOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
            </button>
            <button type="button" onClick={onClose} title="Fechar (Esc)" aria-label="Fechar" className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
          <div className="relative flex-1 min-h-0 min-w-0 bg-neutral-50 dark:bg-neutral-950 p-3 sm:p-4 flex">
            {hasPrev && (
              <button type="button" onClick={onPrev} className={`${navBtn} left-3`} aria-label="Arquivo anterior (←)" title="Anterior (←)">
                <ChevronLeft size={18} />
              </button>
            )}
            {renderBody()}
            {hasNext && (
              <button type="button" onClick={onNext} className={`${navBtn} right-3`} aria-label="Próximo arquivo (→)" title="Próximo (→)">
                <ChevronRight size={18} />
              </button>
            )}
          </div>
          {panelOpen && (
            <PreviewDetailsPanel
              file={file}
              folderPath={props.folderPath}
              onRename={props.onRename}
              onMove={props.onMove}
              onToggleStar={props.onToggleStar}
              canDelete={props.canDelete}
              onDelete={props.onDelete}
            />
          )}
        </div>
      </div>
    </div>
  );
};
