import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getExtension, TEXT_MAX_BYTES } from '../../lib/previewKinds';

/** Texto monoespaçado (TXT, JSON formatado, MD, LOG), limitado a 1 MB exibido. */
export const TextPreviewer: React.FC<{ blob: Blob; fileName: string }> = ({ blob, fileName }) => {
  const [content, setContent] = useState<string | null>(null);
  const truncated = blob.size > TEXT_MAX_BYTES;

  useEffect(() => {
    let cancelled = false;
    setContent(null);
    void blob
      .slice(0, TEXT_MAX_BYTES)
      .text()
      .then((raw) => {
        let text = raw;
        if (getExtension(fileName) === 'json' && !truncated) {
          try {
            text = JSON.stringify(JSON.parse(raw), null, 2);
          } catch (jsonErr: unknown) {
            // JSON inválido: exibe o texto original
            console.warn('[DriveFiles] JSON não formatado:', jsonErr instanceof Error ? jsonErr.name : 'UnknownError');
          }
        }
        if (!cancelled) setContent(text);
      })
      .catch((readErr: unknown) => {
        console.warn('[DriveFiles] falha ao ler texto:', readErr instanceof Error ? readErr.name : 'UnknownError');
        if (!cancelled) setContent('Não foi possível ler o conteúdo deste arquivo.');
      });
    return () => {
      cancelled = true;
    };
  }, [blob, fileName, truncated]);

  if (content === null) {
    return (
      <div className="m-auto flex items-center gap-2 text-xs font-bold text-neutral-500">
        <RefreshCw size={16} className="animate-spin text-blue-500" /> Lendo arquivo...
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      {truncated && (
        <p className="mb-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold shrink-0">
          Exibindo apenas o primeiro 1 MB do arquivo.
        </p>
      )}
      <pre className="flex-1 min-h-0 overflow-auto p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[12px] leading-relaxed font-mono text-neutral-800 dark:text-neutral-100 whitespace-pre-wrap break-words">
        {content}
      </pre>
    </div>
  );
};
