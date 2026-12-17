import type { LocalPhotoBatchItem } from '../types';
import {
  EVENT_PHOTO_SPEC,
  computeCoverDrawRect,
  getScaledPhotoArea,
} from './eventPhotoMath';

/**
 * Carrega uma imagem HTML a partir de URL (Object URL ou Data URL).
 */
export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        reject(new Error('Imagem com dimensões inválidas.'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
    img.src = src;
  });
}

/**
 * Verifica se um PNG possui ao menos pixels transparentes na região da foto (x=30, y=30, 640x700).
 * Retorna true se houver transparência detectada.
 */
export function detectFrameTransparency(img: HTMLImageElement): boolean {
  const sampleW = 140;
  const sampleH = 186;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;

  ctx.clearRect(0, 0, sampleW, sampleH);
  ctx.drawImage(img, 0, 0, sampleW, sampleH);

  const area = getScaledPhotoArea(sampleW, sampleH);
  const data = ctx.getImageData(
    Math.floor(area.x),
    Math.floor(area.y),
    Math.max(1, Math.floor(area.width)),
    Math.max(1, Math.floor(area.height))
  ).data;

  let transparentPixels = 0;
  const totalPixels = data.length / 4;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 245) {
      transparentPixels++;
    }
  }
  return totalPixels > 0 && transparentPixels / totalPixels > 0.05;
}

/**
 * Desenha a composição completa (foto recortada sem distorção + moldura PNG por cima)
 * no canvas de destino.
 */
export function drawFramedPhotoOnCanvas(
  canvas: HTMLCanvasElement,
  photoImg: HTMLImageElement,
  frameImg: HTMLImageElement | null,
  options: {
    zoom: number;
    offsetX: number;
    offsetY: number;
  }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const area = getScaledPhotoArea(w, h);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Fundo branco limpo para impressão
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Recorta estritamente na área da foto (x=30, y=30, 640x700 em 700x930)
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x, area.y, area.width, area.height);
  ctx.clip();

  const rect = computeCoverDrawRect(
    photoImg.naturalWidth,
    photoImg.naturalHeight,
    area.x,
    area.y,
    area.width,
    area.height,
    options.zoom,
    options.offsetX,
    options.offsetY
  );

  ctx.drawImage(photoImg, rect.dx, rect.dy, rect.dw, rect.dh);
  ctx.restore();

  // Moldura transparente sempre por cima
  if (frameImg) {
    ctx.drawImage(frameImg, 0, 0, w, h);
  }
  ctx.restore();
}

/**
 * Gera um canvas em alta resolução (>= 1100 x 1461 px) da foto com moldura.
 * Quando `rotate90ForPrint` é true, retorna o canvas já girado 90° (1461 x 1100 px)
 * para encaixe exato nas células de 93 x 70 mm na folha A4.
 */
export async function renderHighResFramedPhotoCanvas(
  item: LocalPhotoBatchItem,
  frameImg: HTMLImageElement | null,
  rotate90ForPrint = false
): Promise<HTMLCanvasElement> {
  const photoImg = await loadHtmlImage(item.objectUrl);

  const portraitCanvas = document.createElement('canvas');
  portraitCanvas.width = EVENT_PHOTO_SPEC.OUTPUT_WIDTH_PX;
  portraitCanvas.height = EVENT_PHOTO_SPEC.OUTPUT_HEIGHT_PX;

  drawFramedPhotoOnCanvas(portraitCanvas, photoImg, frameImg, {
    zoom: item.zoom,
    offsetX: item.offsetX,
    offsetY: item.offsetY,
  });

  if (!rotate90ForPrint) {
    return portraitCanvas;
  }

  // Rotaciona 90° no sentido horário: 1100x1461 -> 1461x1100 (para 93x70 mm)
  const rotatedCanvas = document.createElement('canvas');
  rotatedCanvas.width = EVENT_PHOTO_SPEC.OUTPUT_HEIGHT_PX;
  rotatedCanvas.height = EVENT_PHOTO_SPEC.OUTPUT_WIDTH_PX;
  const rctx = rotatedCanvas.getContext('2d');
  if (!rctx) return portraitCanvas;

  rctx.imageSmoothingEnabled = true;
  rctx.imageSmoothingQuality = 'high';
  rctx.translate(rotatedCanvas.width, 0);
  rctx.rotate(Math.PI / 2);
  rctx.drawImage(portraitCanvas, 0, 0);

  return rotatedCanvas;
}

/**
 * Exporta uma foto do lote como arquivo JPG (>= 1100 x 1461 px) diretamente no navegador.
 */
export async function downloadFramedPhotoJpg(
  item: LocalPhotoBatchItem,
  frameImg: HTMLImageElement | null,
  eventSlug?: string
): Promise<void> {
  const canvas = await renderHighResFramedPhotoCanvas(item, frameImg, false);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.94)
  );
  if (!blob) {
    throw new Error('Não foi possível gerar o arquivo JPG.');
  }

  const baseName = item.fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const prefix = eventSlug ? `${eventSlug}-` : 'foto-evento-';
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}${baseName || 'foto'}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * Converte File ou Blob em Data URL para cache local/offline da moldura.
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo da moldura.'));
    reader.readAsDataURL(blob);
  });
}
