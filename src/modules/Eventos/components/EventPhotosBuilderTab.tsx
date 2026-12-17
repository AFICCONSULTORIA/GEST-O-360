import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  Copy,
  Download,
  ImagePlus,
  Laptop,
  Minus,
  Move,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  WifiOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { showToast } from '../../../components/ui/Toast';
import type { Institution } from '../../../types';
import {
  deleteAllSyncedEventPhotoItems,
  deleteSyncedEventPhotoItem,
  listSyncedEventPhotoItems,
  updateSyncedEventPhotoMeta,
  uploadSyncedEventPhotoItem,
} from '../services/eventPhotosService';
import type { LocalPhotoBatchItem } from '../types';
import {
  downloadFramedPhotoJpg,
  drawFramedPhotoOnCanvas,
  loadHtmlImage,
  renderHighResFramedPhotoCanvas,
} from '../utils/eventPhotoCanvas';
import {
  EVENT_PHOTO_SPEC,
  calculatePhotoSheets,
  checkPhotoFileSupport,
  computeCoverDrawRect,
  getScaledPhotoArea,
  paginatePrintSlots,
} from '../utils/eventPhotoMath';

interface EventPhotosBuilderTabProps {
  projectId: string;
  institutionId: string;
  actorName: string;
  currentInstitution?: Institution | null;
  eventTitle: string;
  eventSlug: string;
  frameDataUrl: string | null;
  onGoToFrameTab: () => void;
}

const PREVIEW_W = 350;
const PREVIEW_H = 465;

interface PhotoCardEditorProps {
  item: LocalPhotoBatchItem;
  index: number;
  frameImg: HTMLImageElement | null;
  eventSlug: string;
  onUpdate: (id: string, patch: Partial<LocalPhotoBatchItem>) => void;
  onRemove: (id: string) => void;
}

const PhotoCardEditor: React.FC<PhotoCardEditorProps> = ({
  item,
  index,
  frameImg,
  eventSlug,
  onUpdate,
  onRemove,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    let active = true;
    loadHtmlImage(item.objectUrl)
      .then((img) => {
        if (!active) return;
        photoImgRef.current = img;
        setPhotoLoaded(true);
      })
      .catch(() => {
        if (active) setPhotoLoaded(false);
      });
    return () => {
      active = false;
    };
  }, [item.objectUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const photoImg = photoImgRef.current;
    if (!canvas || !photoImg || !photoLoaded) return;

    drawFramedPhotoOnCanvas(canvas, photoImg, frameImg, {
      zoom: item.zoom,
      offsetX: item.offsetX,
      offsetY: item.offsetY,
    });
  }, [photoLoaded, frameImg, item.zoom, item.offsetX, item.offsetY]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: item.offsetX,
      startOffsetY: item.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    const canvas = canvasRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !canvas) return;

    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;

    const deltaCanvasX = ((e.clientX - drag.startX) / bounds.width) * PREVIEW_W;
    const deltaCanvasY = ((e.clientY - drag.startY) / bounds.height) * PREVIEW_H;

    const area = getScaledPhotoArea(PREVIEW_W, PREVIEW_H);
    const rect = computeCoverDrawRect(
      item.naturalWidth,
      item.naturalHeight,
      area.x,
      area.y,
      area.width,
      area.height,
      item.zoom,
      0,
      0
    );

    const nextOffsetX =
      rect.maxPanX > 0.5
        ? Math.min(1, Math.max(-1, drag.startOffsetX + deltaCanvasX / rect.maxPanX))
        : 0;
    const nextOffsetY =
      rect.maxPanY > 0.5
        ? Math.min(1, Math.max(-1, drag.startOffsetY + deltaCanvasY / rect.maxPanY))
        : 0;

    onUpdate(item.id, { offsetX: nextOffsetX, offsetY: nextOffsetY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleSaveJpg = async () => {
    setDownloading(true);
    try {
      await downloadFramedPhotoJpg(item, frameImg, eventSlug);
      showToast(`JPG de "${item.fileName}" salvo em alta resolução (1100 × 1461 px)!`, 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao salvar JPG:', err);
      showToast('Não foi possível salvar o JPG desta foto.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-4 shadow-sm flex flex-col gap-3">
      {/* Cabeçalho do card */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Foto #{index + 1}
          </span>
          <p className="text-xs font-bold text-neutral-800 dark:text-neutral-100 truncate">
            {item.fileName}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.id)}
          title="Remover foto do lote"
          className="p-1.5 rounded-xl text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {/* Canvas interativo (arrastar para reposicionar) */}
      <div className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-950 select-none">
        <canvas
          ref={canvasRef}
          width={PREVIEW_W}
          height={PREVIEW_H}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full h-auto block touch-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{ aspectRatio: '700 / 930' }}
        />
        <div className="pointer-events-none absolute bottom-2 left-2 px-2 py-0.5 rounded-lg bg-black/55 text-white text-[10px] font-bold inline-flex items-center gap-1">
          <Move size={11} />
          Arraste para ajustar
        </div>
      </div>

      {/* Controle de Zoom */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
          <span>Zoom: {Math.round(item.zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => onUpdate(item.id, { zoom: 1, offsetX: 0, offsetY: 0 })}
            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
          >
            <RotateCcw size={11} />
            Centralizar
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdate(item.id, { zoom: Math.max(1, Number((item.zoom - 0.1).toFixed(2))) })
            }
            aria-label="Diminuir zoom"
            className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700"
          >
            <ZoomOut size={13} />
          </button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={item.zoom}
            onChange={(e) => onUpdate(item.id, { zoom: parseFloat(e.target.value) || 1 })}
            className="flex-1 accent-blue-600 cursor-pointer"
          />
          <button
            type="button"
            onClick={() =>
              onUpdate(item.id, { zoom: Math.min(3, Number((item.zoom + 0.1).toFixed(2))) })
            }
            aria-label="Aumentar zoom"
            className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>

      {/* Cópias + Salvar JPG */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 inline-flex items-center gap-1">
            <Copy size={12} />
            Cópias:
          </span>
          <div className="inline-flex items-center rounded-xl border border-neutral-200 dark:border-neutral-700 overflow-hidden bg-neutral-50 dark:bg-neutral-950">
            <button
              type="button"
              onClick={() => onUpdate(item.id, { copies: Math.max(1, item.copies - 1) })}
              aria-label="Reduzir cópias"
              className="px-2 py-1 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800"
            >
              <Minus size={12} />
            </button>
            <span className="px-2.5 text-xs font-black text-neutral-900 dark:text-neutral-100 min-w-[26px] text-center">
              {item.copies}
            </span>
            <button
              type="button"
              onClick={() => onUpdate(item.id, { copies: Math.min(40, item.copies + 1) })}
              aria-label="Aumentar cópias"
              className="px-2 py-1 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800"
            >
              <Plus size={12} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleSaveJpg()}
          disabled={downloading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-50"
        >
          <Download size={13} />
          {downloading ? 'Gerando...' : 'Salvar JPG'}
        </button>
      </div>
    </div>
  );
};

/**
 * Monta o HTML exato de impressão A4 (210 x 297 mm, @page margin 0,
 * 2 colunas x 4 linhas de 93 x 70 mm sem espaço, margens 12 mm esquerda e 8,5 mm topo,
 * e marcas de corte nas bordas da folha usando exclusivamente border no CSS).
 */
export function buildA4PrintHtml(sheetImageRows: string[][], documentTitle: string): string {
  const verticalXs = [
    EVENT_PHOTO_SPEC.MARGIN_LEFT_MM,
    EVENT_PHOTO_SPEC.MARGIN_LEFT_MM + EVENT_PHOTO_SPEC.CELL_WIDTH_MM,
    EVENT_PHOTO_SPEC.MARGIN_LEFT_MM + EVENT_PHOTO_SPEC.CELL_WIDTH_MM * 2,
  ]; // 12, 105, 198 mm

  const horizontalYs = [
    EVENT_PHOTO_SPEC.MARGIN_TOP_MM,
    EVENT_PHOTO_SPEC.MARGIN_TOP_MM + EVENT_PHOTO_SPEC.CELL_HEIGHT_MM,
    EVENT_PHOTO_SPEC.MARGIN_TOP_MM + EVENT_PHOTO_SPEC.CELL_HEIGHT_MM * 2,
    EVENT_PHOTO_SPEC.MARGIN_TOP_MM + EVENT_PHOTO_SPEC.CELL_HEIGHT_MM * 3,
    EVENT_PHOTO_SPEC.MARGIN_TOP_MM + EVENT_PHOTO_SPEC.CELL_HEIGHT_MM * 4,
  ]; // 8.5, 78.5, 148.5, 218.5, 288.5 mm

  const cropMarksHtml = [
    ...verticalXs.map(
      (x) =>
        `<div class="cut-v" style="left:${x}mm;top:0;"></div><div class="cut-v" style="left:${x}mm;bottom:0;"></div>`
    ),
    ...horizontalYs.map(
      (y) =>
        `<div class="cut-h" style="top:${y}mm;left:0;"></div><div class="cut-h" style="top:${y}mm;right:0;"></div>`
    ),
  ].join('');

  const sheetsHtml = sheetImageRows
    .map((slots) => {
      const cells = Array.from({ length: EVENT_PHOTO_SPEC.PHOTOS_PER_SHEET }, (_, idx) => {
        const src = slots[idx];
        return src
          ? `<div class="cell"><img src="${src}" alt="Foto ${idx + 1}" /></div>`
          : `<div class="cell cell-empty"></div>`;
      }).join('');

      return `<section class="sheet">${cropMarksHtml}<div class="grid">${cells}</div></section>`;
    })
    .join('');

  const safeTitle = documentTitle.replace(/[<>&"]/g, '');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: ${EVENT_PHOTO_SPEC.PAGE_WIDTH_MM}mm ${EVENT_PHOTO_SPEC.PAGE_HEIGHT_MM}mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: ${EVENT_PHOTO_SPEC.PAGE_WIDTH_MM}mm;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .sheet {
      position: relative;
      width: ${EVENT_PHOTO_SPEC.PAGE_WIDTH_MM}mm;
      height: ${EVENT_PHOTO_SPEC.PAGE_HEIGHT_MM}mm;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .grid {
      position: absolute;
      left: ${EVENT_PHOTO_SPEC.MARGIN_LEFT_MM}mm;
      top: ${EVENT_PHOTO_SPEC.MARGIN_TOP_MM}mm;
      width: ${EVENT_PHOTO_SPEC.CELL_WIDTH_MM * EVENT_PHOTO_SPEC.GRID_COLS}mm;
      height: ${EVENT_PHOTO_SPEC.CELL_HEIGHT_MM * EVENT_PHOTO_SPEC.GRID_ROWS}mm;
      display: grid;
      grid-template-columns: repeat(${EVENT_PHOTO_SPEC.GRID_COLS}, ${EVENT_PHOTO_SPEC.CELL_WIDTH_MM}mm);
      grid-template-rows: repeat(${EVENT_PHOTO_SPEC.GRID_ROWS}, ${EVENT_PHOTO_SPEC.CELL_HEIGHT_MM}mm);
      gap: 0;
    }
    .cell {
      width: ${EVENT_PHOTO_SPEC.CELL_WIDTH_MM}mm;
      height: ${EVENT_PHOTO_SPEC.CELL_HEIGHT_MM}mm;
      overflow: hidden;
    }
    .cell img {
      display: block;
      width: ${EVENT_PHOTO_SPEC.CELL_WIDTH_MM}mm;
      height: ${EVENT_PHOTO_SPEC.CELL_HEIGHT_MM}mm;
      object-fit: fill;
    }
    .cut-v {
      position: absolute;
      width: 0;
      height: 6mm;
      border-left: 0.35mm solid #000000;
    }
    .cut-h {
      position: absolute;
      height: 0;
      width: 8mm;
      border-top: 0.35mm solid #000000;
    }
  </style>
</head>
<body>${sheetsHtml}</body>
</html>`;
}

export const EventPhotosBuilderTab: React.FC<EventPhotosBuilderTabProps> = ({
  projectId,
  institutionId,
  actorName,
  currentInstitution,
  eventTitle,
  eventSlug,
  frameDataUrl,
  onGoToFrameTab,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const metaSaveTimersRef = useRef<Map<string, number>>(new Map());
  const [items, setItems] = useState<LocalPhotoBatchItem[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [deletingAll, setDeletingAll] = useState(false);
  const [usingLocalOnly, setUsingLocalOnly] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [frameImg, setFrameImg] = useState<HTMLImageElement | null>(null);
  const [printing, setPrinting] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Monitora status de conexão (a tela continua funcionando 100% se cair a internet)
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Carrega a moldura em memória para uso imediato e offline
  useEffect(() => {
    if (!frameDataUrl) {
      setFrameImg(null);
      return;
    }
    let active = true;
    loadHtmlImage(frameDataUrl)
      .then((img) => {
        if (active) setFrameImg(img);
      })
      .catch(() => {
        if (active) setFrameImg(null);
      });
    return () => {
      active = false;
    };
  }, [frameDataUrl]);

  const refreshSavedPhotos = useCallback(
    async (silent = false) => {
      if (silent) {
        setSyncing(true);
      } else {
        setLoadingSaved(true);
      }
      try {
        const res = await listSyncedEventPhotoItems(projectId, currentInstitution);
        setUsingLocalOnly(res.usingLocalFallback);
        setItems((prev) => {
          prev.forEach((p) => URL.revokeObjectURL(p.objectUrl));
          return res.items;
        });
      } catch (err) {
        console.warn('[Eventos/Fotos] Erro ao sincronizar fotos do evento:', err);
      } finally {
        setLoadingSaved(false);
        setSyncing(false);
      }
    },
    [projectId, currentInstitution]
  );

  // Carrega fotos salvas (nuvem privada + cache offline IndexedDB) ao abrir o evento
  useEffect(() => {
    void refreshSavedPhotos(false);
  }, [refreshSavedPhotos]);

  // Limpa URLs de objeto e timers pendentes ao desmontar
  const itemsRef = useRef<LocalPhotoBatchItem[]>([]);
  itemsRef.current = items;
  useEffect(() => {
    const timers = metaSaveTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.objectUrl));
    };
  }, []);

  const totalCopies = useMemo(
    () => items.reduce((sum, i) => sum + Math.max(1, i.copies), 0),
    [items]
  );

  const batchSheetCalc = useMemo(() => calculatePhotoSheets(totalCopies), [totalCopies]);

  const handleAddFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const nextWarnings: string[] = [];
    const added: LocalPhotoBatchItem[] = [];
    setUploadingCount(files.length);

    try {
      for (const file of files) {
        const check = checkPhotoFileSupport(file);
        if (!check.supported) {
          nextWarnings.push(check.reason || `"${file.name}" não pôde ser carregado.`);
          continue;
        }

        const objectUrl = URL.createObjectURL(file);
        try {
          const img = await loadHtmlImage(objectUrl);
          const savedItem = await uploadSyncedEventPhotoItem({
            projectId,
            institutionId,
            file,
            objectUrl,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            actorName,
            institution: currentInstitution,
          });
          added.push(savedItem);
        } catch {
          URL.revokeObjectURL(objectUrl);
          nextWarnings.push(
            `"${file.name}" está corrompido ou em formato não suportado por este navegador e foi ignorado.`
          );
        }
      }

      if (added.length > 0) {
        const syncedAny = added.some((a) => a.synced);
        setItems((prev) => [...prev, ...added]);
        showToast(
          syncedAny
            ? `${added.length} foto${added.length === 1 ? '' : 's'} salva${added.length === 1 ? '' : 's'} e sincronizada${added.length === 1 ? '' : 's'} (disponível no celular e no computador).`
            : `${added.length} foto${added.length === 1 ? '' : 's'} salva${added.length === 1 ? '' : 's'} localmente neste navegador.`,
          'success'
        );
      }

      if (nextWarnings.length > 0) {
        setWarnings((prev) => [...nextWarnings, ...prev].slice(0, 10));
        showToast(
          `${nextWarnings.length} arquivo${nextWarnings.length === 1 ? '' : 's'} ignorado${nextWarnings.length === 1 ? '' : 's'} (formato inválido ou HEIC).`,
          'warning'
        );
      }
    } finally {
      setUploadingCount(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUpdateItem = (id: string, patch: Partial<LocalPhotoBatchItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));

    // Persiste ajustes (posição, zoom, cópias) no cache local e na nuvem privada com debounce
    const existingTimer = metaSaveTimersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
    }
    const timerId = window.setTimeout(() => {
      metaSaveTimersRef.current.delete(id);
      void updateSyncedEventPhotoMeta(
        id,
        {
          ...(patch.offsetX !== undefined ? { offsetX: patch.offsetX } : {}),
          ...(patch.offsetY !== undefined ? { offsetY: patch.offsetY } : {}),
          ...(patch.zoom !== undefined ? { zoom: patch.zoom } : {}),
          ...(patch.copies !== undefined ? { copies: patch.copies } : {}),
        },
        currentInstitution
      );
    }, 220);
    metaSaveTimersRef.current.set(id, timerId);
  };

  const handleRemoveItem = (id: string) => {
    const existingTimer = metaSaveTimersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      metaSaveTimersRef.current.delete(id);
    }
    const target = itemsRef.current.find((i) => i.id === id);
    if (target) {
      void deleteSyncedEventPhotoItem(target, currentInstitution);
      URL.revokeObjectURL(target.objectUrl);
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleDeleteAllPhotos = async () => {
    if (items.length === 0) return;
    if (
      !window.confirm(
        `Deseja excluir TODAS as ${items.length} foto${items.length === 1 ? '' : 's'} salva${items.length === 1 ? '' : 's'} deste evento (no servidor e neste navegador)? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }
    setDeletingAll(true);
    try {
      metaSaveTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      metaSaveTimersRef.current.clear();
      await deleteAllSyncedEventPhotoItems(projectId, items, currentInstitution);
      items.forEach((item) => URL.revokeObjectURL(item.objectUrl));
      setItems([]);
      setWarnings([]);
      showToast('Todas as fotos deste evento foram excluídas.', 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao excluir todas as fotos:', err);
      showToast('Erro ao excluir todas as fotos.', 'error');
    } finally {
      setDeletingAll(false);
    }
  };

  const handlePrintA4 = async () => {
    if (items.length === 0) {
      showToast('Adicione pelo menos uma foto antes de imprimir.', 'warning');
      return;
    }

    setPrinting(true);
    try {
      // Renderiza cada foto única uma vez em 1461 x 1100 px (girada 90° para 93 x 70 mm)
      const renderedById = new Map<string, string>();
      for (const item of items) {
        const rotatedCanvas = await renderHighResFramedPhotoCanvas(item, frameImg, true);
        renderedById.set(item.id, rotatedCanvas.toDataURL('image/jpeg', 0.95));
      }

      const paginated = paginatePrintSlots<LocalPhotoBatchItem>(items);
      const sheetImageRows = paginated.map((sheet) =>
        sheet.map((slot) => renderedById.get(slot.id) || '')
      );

      const printHtml = buildA4PrintHtml(sheetImageRows, `Fotos - ${eventTitle}`);

      // Usa iframe oculto (100% offline e sem bloqueio de pop-up)
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc || !iframe.contentWindow) {
        document.body.removeChild(iframe);
        throw new Error('Não foi possível preparar a folha de impressão.');
      }

      doc.open();
      doc.write(printHtml);
      doc.close();

      // Aguarda carregamento de todas as imagens no iframe
      const imgs = Array.from(doc.querySelectorAll('img'));
      await Promise.all(
        imgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) {
                resolve();
              } else {
                img.onload = () => resolve();
                img.onerror = () => resolve();
              }
            })
        )
      );

      const cleanup = () => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      };

      iframe.contentWindow.onafterprint = cleanup;
      iframe.contentWindow.focus();
      iframe.contentWindow.print();

      // Fallback caso o navegador não dispare onafterprint
      window.setTimeout(cleanup, 60000);
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao preparar impressão A4:', err);
      showToast('Erro ao preparar a impressão A4.', 'error');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Faixa de Privacidade + Offline + Resumo do Lote */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                <Cloud size={13} />
                {usingLocalOnly
                  ? 'Modo local (aplique a migração SQL para sincronizar celular ↔ computador)'
                  : 'Sincronizado entre celular e computador (privado, sem links públicos)'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                <ShieldCheck size={12} />
                Acesso restrito ao evento
              </span>
              {isOffline && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
                  <WifiOff size={13} />
                  Sem internet — montagem e impressão continuam funcionando
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Folha A4 em pé (210 × 297 mm) · 8 fotos por folha (2 × 4 giradas 90°, 93 × 70 mm) · Margens 12 mm / 8,5 mm com marcas de corte.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/bmp,image/gif,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => void handleAddFiles(e.target.files)}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingCount > 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all disabled:opacity-50"
            >
              <ImagePlus size={15} />
              {uploadingCount > 0 ? `Enviando (${uploadingCount})...` : 'Adicionar Fotos'}
            </button>

            <button
              type="button"
              onClick={() => void refreshSavedPhotos(true)}
              disabled={syncing || isOffline}
              title="Buscar fotos recém-enviadas pelo celular"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors disabled:opacity-40"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Atualizando...' : 'Atualizar'}
            </button>

            <button
              type="button"
              onClick={() => void handlePrintA4()}
              disabled={items.length === 0 || printing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all disabled:opacity-40"
            >
              <Printer size={15} />
              {printing
                ? 'Preparando A4...'
                : `Imprimir A4 (${batchSheetCalc.baseSheets} folha${batchSheetCalc.baseSheets === 1 ? '' : 's'})`}
            </button>

            <button
              type="button"
              onClick={() => void handleDeleteAllPhotos()}
              disabled={items.length === 0 || deletingAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors disabled:opacity-40"
            >
              <Trash2 size={14} />
              {deletingAll ? 'Excluindo...' : 'Excluir Tudo'}
            </button>
          </div>
        </div>

        {/* Métricas do lote atual */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
          <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-950 p-3 border border-neutral-200/70 dark:border-neutral-800">
            <span className="text-[11px] font-bold text-neutral-500">Fotos no lote</span>
            <p className="text-xl font-black text-neutral-900 dark:text-neutral-100">
              {items.length}
            </p>
          </div>
          <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-950 p-3 border border-neutral-200/70 dark:border-neutral-800">
            <span className="text-[11px] font-bold text-neutral-500">Total de cópias</span>
            <p className="text-xl font-black text-neutral-900 dark:text-neutral-100">
              {totalCopies}
            </p>
          </div>
          <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-950 p-3 border border-neutral-200/70 dark:border-neutral-800">
            <span className="text-[11px] font-bold text-neutral-500">Folhas A4 geradas</span>
            <p className="text-xl font-black text-blue-600 dark:text-blue-400">
              {batchSheetCalc.baseSheets}
            </p>
          </div>
          <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-950 p-3 border border-neutral-200/70 dark:border-neutral-800">
            <span className="text-[11px] font-bold text-neutral-500">Moldura ativa</span>
            <p className="text-xs font-extrabold mt-1 text-neutral-800 dark:text-neutral-200">
              {frameImg ? (
                <span className="text-emerald-600 dark:text-emerald-400">Carregada (700×930)</span>
              ) : (
                <button
                  type="button"
                  onClick={onGoToFrameTab}
                  className="text-amber-600 dark:text-amber-400 underline"
                >
                  Enviar moldura PNG
                </button>
              )}
            </p>
          </div>
        </div>

        {/* Dica para celular */}
        <div className="sm:hidden flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[11px] text-blue-800 dark:text-blue-200">
          <Laptop size={14} className="shrink-0" />
          <span>Você pode montar e salvar JPG no celular; para imprimir em A4 exato, use o notebook.</span>
        </div>
      </div>

      {/* Aviso se não houver moldura ainda */}
      {!frameImg && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <span>
              Nenhuma moldura PNG está ativa para este evento. Você já pode testar as fotos, mas envie a moldura transparente (700 × 930) na aba <strong>Moldura</strong> antes de imprimir.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToFrameTab}
            className="px-3.5 py-2 rounded-xl font-extrabold bg-amber-600 text-white hover:bg-amber-700 shrink-0"
          >
            Ir para Moldura
          </button>
        </div>
      )}

      {/* Avisos de arquivos inválidos / HEIC (sem travar o lote) */}
      {warnings.length > 0 && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold inline-flex items-center gap-1.5">
              <AlertTriangle size={15} />
              Arquivos ignorados ({warnings.length})
            </span>
            <button
              type="button"
              onClick={() => setWarnings([])}
              className="text-[11px] font-bold underline"
            >
              Limpar avisos
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Área de Drop / Lista de fotos */}
      {loadingSaved ? (
        <div className="h-56 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 animate-pulse" />
      ) : items.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleAddFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="bg-white dark:bg-neutral-900 rounded-3xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-blue-500 dark:hover:border-blue-400 p-12 text-center cursor-pointer transition-colors shadow-sm"
        >
          <div className="w-16 h-16 mx-auto rounded-3xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
            <ImagePlus size={30} />
          </div>
          <h4 className="text-base font-black text-neutral-900 dark:text-neutral-100">
            Adicione as fotos do lote aqui
          </h4>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto mt-1.5">
            Clique ou arraste várias fotos (JPG, PNG ou WebP). Retratos, paisagens e fotos quadradas são ajustadas automaticamente sem distorção.
          </p>
        </div>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleAddFiles(e.dataTransfer.files);
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {items.map((item, idx) => (
            <PhotoCardEditor
              key={item.id}
              item={item}
              index={idx}
              frameImg={frameImg}
              eventSlug={eventSlug}
              onUpdate={handleUpdateItem}
              onRemove={handleRemoveItem}
            />
          ))}
        </div>
      )}
    </div>
  );
};
