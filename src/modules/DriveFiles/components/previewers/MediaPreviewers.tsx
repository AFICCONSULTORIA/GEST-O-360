import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Music, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    pdfWorkerUrl || `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '6.5.438'}/build/pdf.worker.min.mjs`;
}

/**
 * Visualizador de PDF em canvas (PDF.js): evita que navegadores com
 * "Sempre baixar PDF" ou extensões disparem download de arquivo UUID via <iframe src="blob:...">
 */
export const PdfPreviewer: React.FC<{ blob: Blob; title: string }> = ({ blob, title }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1.25);
  const [numPages, setNumPages] = useState(0);
  const [rendering, setRendering] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    const renderPdf = async () => {
      setRendering(true);
      setRenderError(null);
      try {
        const buffer = await blob.arrayBuffer();
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) return;
        setNumPages(pdfDoc.numPages);

        const host = containerRef.current;
        if (!host) return;
        host.innerHTML = '';

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const maxPages = Math.min(pdfDoc.numPages, 50);

        for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) return;

          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = 'block mx-auto bg-white shadow-md rounded-lg border border-neutral-200 dark:border-neutral-800 max-w-full h-auto';

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          host.appendChild(canvas);

          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : 'Não foi possível renderizar este PDF.');
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    void renderPdf();
    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [blob, scale]);

  return (
    <div className="w-full h-full flex flex-col min-h-0 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
      <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-bold text-neutral-600 dark:text-neutral-300 truncate">
          {title} {numPages > 0 ? `· ${numPages} ${numPages === 1 ? 'página' : 'páginas'}` : ''}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.25).toFixed(2))))}
            title="Diminuir zoom"
            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
          >
            <ZoomOut size={15} />
          </button>
          <span className="text-[11px] font-bold text-neutral-500 w-11 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.25).toFixed(2))))}
            title="Aumentar zoom"
            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
          >
            <ZoomIn size={15} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto p-4 relative">
        {renderError ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 p-6">
            <AlertTriangle size={24} className="text-rose-500" />
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 max-w-sm">
              {renderError}
            </p>
          </div>
        ) : (
          <>
            {rendering && (
              <div className="flex items-center justify-center gap-2 py-4 text-xs font-semibold text-neutral-500">
                <RefreshCw size={14} className="animate-spin text-blue-500" />
                <span>Renderizando páginas do PDF...</span>
              </div>
            )}
            <div ref={containerRef} className="flex flex-col items-center gap-4" />
          </>
        )}
      </div>
    </div>
  );
};

/** Player nativo de vídeo a partir do Blob baixado. */
export const VideoPreviewer: React.FC<{ url: string; title: string }> = ({ url, title }) => (
  <video src={url} controls preload="metadata" aria-label={title} className="max-w-full max-h-full m-auto rounded-xl bg-black shadow-md">
    Seu navegador não reproduz este vídeo.
  </video>
);

/** Player nativo de áudio a partir do Blob baixado. */
export const AudioPreviewer: React.FC<{ url: string; title: string }> = ({ url, title }) => (
  <div className="m-auto w-full max-w-md text-center space-y-4 p-6">
    <div className="w-16 h-16 mx-auto rounded-2xl bg-violet-50 dark:bg-violet-950/40 text-violet-600 flex items-center justify-center">
      <Music size={28} />
    </div>
    <p className="text-sm font-black text-neutral-800 dark:text-neutral-100 break-words">{title}</p>
    <audio src={url} controls preload="metadata" aria-label={title} className="w-full">
      Seu navegador não reproduz este áudio.
    </audio>
  </div>
);
