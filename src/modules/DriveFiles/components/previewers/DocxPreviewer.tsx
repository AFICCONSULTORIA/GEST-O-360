import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { sanitizeRichHtml } from '../../../../utils/sanitizeHtml';

/** DOCX convertido para HTML com mammoth e SEMPRE sanitizado (DOMPurify) antes de renderizar. */
export const DocxPreviewer: React.FC<{ blob: Blob }> = ({ blob }) => {
  const [sanitizedHtml, setSanitizedHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSanitizedHtml(null);
    setError(null);
    const run = async () => {
      try {
        const mammoth = await import('mammoth');
        const result = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
        if (!cancelled) setSanitizedHtml(sanitizeRichHtml(result.value));
      } catch (convertErr: unknown) {
        console.warn('[DriveFiles] falha ao converter DOCX:', convertErr instanceof Error ? convertErr.name : 'UnknownError');
        if (!cancelled) setError('Não foi possível converter este documento. Baixe o arquivo para abri-lo no seu editor.');
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [blob]);

  if (error) {
    return (
      <div className="m-auto text-center text-xs font-semibold text-rose-600 dark:text-rose-400 p-6 space-y-2">
        <AlertTriangle size={22} className="mx-auto" />
        <p>{error}</p>
      </div>
    );
  }
  if (sanitizedHtml === null) {
    return (
      <div className="m-auto flex items-center gap-2 text-xs font-bold text-neutral-500">
        <RefreshCw size={16} className="animate-spin text-blue-500" /> Convertendo documento...
      </div>
    );
  }
  return (
    <div className="w-full h-full overflow-auto">
      <article
        className="prose prose-sm dark:prose-invert max-w-3xl mx-auto bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-8 shadow-sm"
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    </div>
  );
};
