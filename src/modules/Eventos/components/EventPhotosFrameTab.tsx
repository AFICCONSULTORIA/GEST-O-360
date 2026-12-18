import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  Layers,
  Trash2,
  Upload,
} from 'lucide-react';
import type { EventPhotoConfig, EventPhotoSavedFrame } from '../types';
import { detectFrameTransparency, loadHtmlImage } from '../utils/eventPhotoCanvas';
import { EVENT_PHOTO_SPEC, validateFrameDimensions } from '../utils/eventPhotoMath';

interface EventPhotosFrameTabProps {
  config: EventPhotoConfig;
  frameDataUrl: string | null;
  uploadingFrame: boolean;
  onUploadFrame: (file: File, width: number, height: number) => Promise<void>;
  onSelectSavedFrame: (frame: EventPhotoSavedFrame) => Promise<void>;
  onDeleteSavedFrame: (frame: EventPhotoSavedFrame) => Promise<void>;
  onRemoveActiveFrame: () => Promise<void>;
}

export const EventPhotosFrameTab: React.FC<EventPhotosFrameTabProps> = ({
  config,
  frameDataUrl,
  uploadingFrame,
  onUploadFrame,
  onSelectSavedFrame,
  onDeleteSavedFrame,
  onRemoveActiveFrame,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [showPhotoGuide, setShowPhotoGuide] = useState(true);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    setWarningMsg(null);

    const isPng =
      file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    if (!isPng) {
      setErrorMsg(
        'Formato não aceito. Envie uma moldura no formato PNG transparente (.png) na proporção 700 × 930.'
      );
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    try {
      const img = await loadHtmlImage(tempUrl);
      const check = validateFrameDimensions(img.naturalWidth, img.naturalHeight);
      if (!check.valid) {
        setErrorMsg(check.error || 'Proporção inválida.');
        return;
      }

      const hasTransparency = detectFrameTransparency(img);
      if (!hasTransparency) {
        setWarningMsg(
          'Atenção: não foi detectada área transparente no centro desta imagem PNG. A foto ficará atrás da moldura — verifique se o miolo da arte está vazado/transparente.'
        );
      }

      await onUploadFrame(file, img.naturalWidth, img.naturalHeight);
    } catch (err) {
      console.error('[Eventos/Moldura] Erro ao validar moldura:', err);
      setErrorMsg('Não foi possível ler a imagem PNG selecionada. Verifique se o arquivo é válido.');
    } finally {
      URL.revokeObjectURL(tempUrl);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const photoAreaLeftPct = (EVENT_PHOTO_SPEC.PHOTO_AREA_X / EVENT_PHOTO_SPEC.FRAME_REF_WIDTH) * 100;
  const photoAreaTopPct = (EVENT_PHOTO_SPEC.PHOTO_AREA_Y / EVENT_PHOTO_SPEC.FRAME_REF_HEIGHT) * 100;
  const photoAreaWidthPct =
    (EVENT_PHOTO_SPEC.PHOTO_AREA_WIDTH / EVENT_PHOTO_SPEC.FRAME_REF_WIDTH) * 100;
  const photoAreaHeightPct =
    (EVENT_PHOTO_SPEC.PHOTO_AREA_HEIGHT / EVENT_PHOTO_SPEC.FRAME_REF_HEIGHT) * 100;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Coluna de Upload e Regras */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-neutral-900 dark:text-neutral-100">
                Moldura PNG do Evento
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Envie uma moldura PNG com fundo transparente na proporção{' '}
                <strong>700 × 930</strong>. Você pode trocar ou adicionar outras molduras quando quiser.
              </p>
            </div>
            {frameDataUrl && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800 shrink-0">
                <CheckCircle2 size={13} />
                Ativa
              </span>
            )}
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/png,.png"
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
          />

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFileChange(e.dataTransfer.files?.[0] || null);
            }}
            onClick={() => inputRef.current?.click()}
            className="border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-blue-500 dark:hover:border-blue-400 rounded-2xl p-8 text-center cursor-pointer transition-colors bg-neutral-50/70 dark:bg-neutral-950/50"
          >
            <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
              <Upload size={22} />
            </div>
            <p className="text-sm font-extrabold text-neutral-800 dark:text-neutral-100">
              {uploadingFrame
                ? 'Enviando moldura...'
                : frameDataUrl
                  ? 'Clique ou arraste outro PNG para trocar a moldura'
                  : 'Clique ou arraste a moldura PNG transparente aqui'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Apenas PNG transparente · Proporção obrigatória 700 × 930 (ex.: 700×930, 1100×1461 ou 1400×1860 px)
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
            >
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {warningMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{warningMsg}</span>
            </div>
          )}

          {/* Especificações técnicas da área da foto */}
          <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200/80 dark:border-neutral-800 p-4 text-xs text-neutral-600 dark:text-neutral-300 space-y-1.5">
            <p className="font-extrabold text-neutral-800 dark:text-neutral-100">
              Gabarito da Moldura (não alterar):
            </p>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                Proporção da arte: <strong>700 × 930</strong> (saída final gerada em <strong>1100 × 1461 px</strong> / <strong>70 × 93 mm</strong>).
              </li>
              <li>
                Janela da foto na base 700 × 930: início em <strong>x = 30, y = 30</strong> com tamanho <strong>640 × 700</strong>.
              </li>
              <li>
                A moldura é armazenada em espaço privado da instituição (sem link público) e fica em cache no navegador para continuar funcionando offline.
              </li>
            </ul>
          </div>

          {frameDataUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
              <div className="text-xs text-neutral-600 dark:text-neutral-300">
                <strong>Arquivo atual:</strong> {config.frame_file_name || 'moldura.png'}
                {config.frame_width && config.frame_height
                  ? ` (${config.frame_width} × ${config.frame_height} px)`
                  : ''}
              </div>
              <button
                type="button"
                onClick={() => void onRemoveActiveFrame()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
              >
                <Trash2 size={14} />
                Remover moldura ativa
              </button>
            </div>
          )}
        </div>

        {/* Molduras já enviadas neste evento (para alternar depois) */}
        {config.saved_frames && config.saved_frames.length > 0 && (
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Layers size={16} className="text-blue-600 dark:text-blue-400" />
              <h4 className="text-xs font-black uppercase tracking-wider text-neutral-800 dark:text-neutral-100">
                Molduras enviadas neste evento ({config.saved_frames.length})
              </h4>
            </div>
            <div className="space-y-2">
              {config.saved_frames.map((frame) => {
                const isActive = frame.storage_path === config.frame_storage_path;
                return (
                  <div
                    key={frame.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border text-xs ${
                      isActive
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-950/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-900 dark:text-neutral-100 truncate">
                        {frame.name}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {frame.width} × {frame.height} px
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isActive ? (
                        <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/50">
                          Em uso
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onSelectSavedFrame(frame)}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-extrabold bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 hover:border-blue-500 transition-colors cursor-pointer"
                        >
                          Usar esta
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteSavedFrame(frame)}
                        title={`Excluir "${frame.name}"`}
                        aria-label={`Excluir moldura ${frame.name}`}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Coluna de Prévia */}
      <div className="lg:col-span-5">
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Eye size={16} className="text-blue-600 dark:text-blue-400" />
              <h4 className="text-sm font-black text-neutral-900 dark:text-neutral-100">
                Prévia da Moldura
              </h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showPhotoGuide}
                onChange={(e) => setShowPhotoGuide(e.target.checked)}
                className="rounded border-neutral-300 text-blue-600 focus:ring-blue-500"
              />
              Mostrar área da foto
            </label>
          </div>

          <div
            className="relative w-full max-w-[300px] mx-auto rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-700 shadow-inner"
            style={{
              aspectRatio: '700 / 930',
              backgroundImage:
                'linear-gradient(45deg, #e5e7eb 25%, transparent 25%), linear-gradient(-45deg, #e5e7eb 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e7eb 75%), linear-gradient(-45deg, transparent 75%, #e5e7eb 75%)',
              backgroundSize: '18px 18px',
              backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
              backgroundColor: '#f9fafb',
            }}
          >
            {showPhotoGuide && (
              <div
                className="absolute border-2 border-dashed border-blue-500/80 bg-blue-500/10 flex items-center justify-center pointer-events-none"
                style={{
                  left: `${photoAreaLeftPct}%`,
                  top: `${photoAreaTopPct}%`,
                  width: `${photoAreaWidthPct}%`,
                  height: `${photoAreaHeightPct}%`,
                }}
              >
                <span className="px-2 py-1 rounded-lg bg-blue-600/85 text-white text-[10px] font-extrabold text-center shadow">
                  Área da Foto
                  <br />
                  640 × 700 (x:30, y:30)
                </span>
              </div>
            )}

            {frameDataUrl ? (
              <img
                src={frameDataUrl}
                alt="Prévia da moldura PNG do evento"
                className="relative z-10 w-full h-full object-contain pointer-events-none"
              />
            ) : (
              <div className="relative z-10 w-full h-full flex flex-col items-center justify-center p-6 text-center text-neutral-500">
                <ImageIcon size={36} className="mb-2 text-neutral-400" />
                <p className="text-xs font-bold">Nenhuma moldura enviada</p>
                <p className="text-[11px] mt-1">
                  Envie um PNG transparente 700 × 930 para ver a sobreposição aqui.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
