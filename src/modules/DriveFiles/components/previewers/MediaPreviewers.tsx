import React from 'react';
import { Music } from 'lucide-react';

/** PDF ocupando toda a altura útil do modal (visualizador nativo do navegador). */
export const PdfPreviewer: React.FC<{ url: string; title: string }> = ({ url, title }) => (
  <iframe src={url} title={title} className="w-full h-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white" />
);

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
