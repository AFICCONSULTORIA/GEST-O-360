import React, { useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

/** Imagem com zoom (+ / − / ajustar à tela). */
export const ImagePreviewer: React.FC<{ url: string; alt: string }> = ({ url, alt }) => {
  // null = ajustar à área disponível
  const [zoom, setZoom] = useState<number | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);

  const current = zoom ?? 1;
  const zoomIn = () => setZoom(ZOOM_STEPS.find((z) => z > current) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]);
  const zoomOut = () => setZoom([...ZOOM_STEPS].reverse().find((z) => z < current) ?? ZOOM_STEPS[0]);
  const btn =
    'p-2 rounded-xl bg-white/90 dark:bg-neutral-800/90 hover:bg-white dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-100 shadow-sm cursor-pointer disabled:opacity-40';

  return (
    <div className="relative w-full h-full">
      <div className={`w-full h-full overflow-auto ${zoom === null ? 'flex items-center justify-center' : ''}`}>
        <img
          src={url}
          alt={alt}
          onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={zoom !== null && natural ? { width: natural.w * zoom, maxWidth: 'none' } : undefined}
          className={zoom === null ? 'max-h-full max-w-full object-contain rounded-xl shadow-md' : 'rounded-xl shadow-md m-auto'}
        />
      </div>
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 p-1 rounded-2xl bg-neutral-900/10 dark:bg-black/30 backdrop-blur-sm">
        <button type="button" onClick={zoomOut} disabled={current <= ZOOM_STEPS[0]} className={btn} aria-label="Diminuir zoom" title="Diminuir zoom">
          <ZoomOut size={15} />
        </button>
        <span className="min-w-[3.5rem] text-center text-[11px] font-black text-neutral-800 dark:text-neutral-100" aria-live="polite">
          {zoom === null ? 'Ajustado' : `${Math.round(current * 100)}%`}
        </span>
        <button
          type="button"
          onClick={zoomIn}
          disabled={current >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
          className={btn}
          aria-label="Aumentar zoom"
          title="Aumentar zoom"
        >
          <ZoomIn size={15} />
        </button>
        <button type="button" onClick={() => setZoom(null)} className={btn} aria-label="Ajustar à tela" title="Ajustar à tela">
          <Maximize2 size={15} />
        </button>
      </div>
    </div>
  );
};
