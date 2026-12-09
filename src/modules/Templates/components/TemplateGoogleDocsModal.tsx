import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { downloadDriveFile, manageDriveEditSession } from '../../../lib/api/driveFiles';
import { showToast } from '../../../components/ui/Toast';
import { WebDocument } from '../types';

interface TemplateGoogleDocsModalProps {
  doc: WebDocument;
  onClose: (markAsFinalized?: boolean) => void;
}

export const TemplateGoogleDocsModal: React.FC<TemplateGoogleDocsModalProps> = ({
  doc,
  onClose,
}) => {
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const permissionIdRef = useRef<string | null>(null);

  const driveFileId = doc.driveFileId || '';

  const endSession = async (useKeepalive = false) => {
    const permId = permissionIdRef.current;
    if (!permId || !driveFileId) return;
    permissionIdRef.current = null;
    try {
      await manageDriveEditSession({
        mode: 'end',
        driveFileId,
        permissionId: permId,
        keepalive: useKeepalive,
      });
    } catch {
      // Melhor esforço ao revogar permissão temporária
    }
  };

  useEffect(() => {
    if (!driveFileId) {
      setLoading(false);
      setError('Identificador do Google Docs não encontrado para este documento.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const handlePageExit = () => {
      void endSession(true);
    };
    window.addEventListener('pagehide', handlePageExit);
    window.addEventListener('beforeunload', handlePageExit);

    manageDriveEditSession({ mode: 'start', driveFileId })
      .then((res) => {
        if (cancelled) {
          if (res.permissionId) {
            void manageDriveEditSession({
              mode: 'end',
              driveFileId,
              permissionId: res.permissionId,
              keepalive: true,
            });
          }
          return;
        }
        permissionIdRef.current = res.permissionId || null;
        setEmbedUrl(res.embedUrl || null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível iniciar o editor do Google Docs. Verifique se o Google Drive está conectado.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', handlePageExit);
      window.removeEventListener('beforeunload', handlePageExit);
      void endSession(true);
    };
  }, [driveFileId]);

  const handleDownloadPdf = async () => {
    if (!driveFileId || downloading) return;
    setDownloading(true);
    try {
      await downloadDriveFile({
        drive_file_id: driveFileId,
        mime_type: 'application/vnd.google-apps.document',
        file_name: doc.title,
      });
      showToast('PDF timbrado exportado do Google Docs!', 'success');
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao exportar PDF do Google Docs.',
        'error'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleFinish = async (finalized: boolean) => {
    await endSession();
    onClose(finalized);
  };

  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-[#F9F9F8] dark:bg-neutral-950">
      {/* Top Toolbar */}
      <header className="px-4 sm:px-6 py-3 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              void handleFinish(false);
            }}
            className="h-9 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ChevronLeft size={15} />
            <span>Voltar aos Modelos</span>
          </button>

          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <FileText size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-neutral-900 dark:text-white truncate m-0">
              {doc.title}
            </h2>
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 m-0 truncate">
              Google Docs embutido com Papel Timbrado · salvamento automático no Drive
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={downloading}
            onClick={() => {
              void handleDownloadPdf();
            }}
            className="h-9 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download size={14} />
            <span>{downloading ? 'Gerando PDF...' : 'Baixar PDF'}</span>
          </button>

          {doc.webViewLink && (
            <a
              href={doc.webViewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 text-xs font-bold text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5"
            >
              <span>Nova aba</span>
              <ExternalLink size={13} />
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              void handleFinish(true);
            }}
            className="h-9 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <CheckCircle2 size={14} />
            <span>Concluir e Salvar</span>
          </button>
        </div>
      </header>

      {/* Live Google Docs Body */}
      <div className="flex-1 min-h-0 flex flex-col">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-sm text-neutral-500 dark:text-neutral-400">
            <RefreshCw size={24} className="animate-spin text-blue-600" />
            <span>Abrindo Google Docs com o Papel Timbrado oficial...</span>
          </div>
        ) : error || !embedUrl ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center max-w-md mx-auto">
            <ShieldAlert size={30} className="text-amber-600" />
            <p className="text-sm font-bold text-neutral-800 dark:text-neutral-100 m-0">
              {error || 'Editor do Google Docs indisponível no momento.'}
            </p>
            <button
              type="button"
              onClick={() => {
                void handleFinish(false);
              }}
              className="h-10 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
            >
              Voltar aos Modelos
            </button>
          </div>
        ) : (
          <iframe
            src={embedUrl}
            title={`Google Docs: ${doc.title}`}
            className="w-full flex-1 border-0 bg-white"
            allow="clipboard-read; clipboard-write"
          />
        )}
      </div>
    </div>
  );
};
