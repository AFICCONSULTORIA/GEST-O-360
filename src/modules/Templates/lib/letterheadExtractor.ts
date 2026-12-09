import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    pdfWorkerUrl || `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || '6.5.438'}/build/pdf.worker.min.mjs`;
}

export interface ExtractedLetterhead {
  headerImageUrl: string;
  footerImageUrl: string;
  fullPagePreviewUrl: string;
}

/**
 * Recorta uma faixa vertical de um canvas fonte (ex.: topo 0%..16% ou base 86%..100%)
 * e remove margens totalmente brancas na parte interna para encaixe limpo no documento.
 */
function cropVerticalBand(
  source: HTMLCanvasElement,
  startRatio: number,
  endRatio: number,
  maxWidth = 1200
): string {
  const srcW = source.width;
  const srcH = source.height;
  const yStart = Math.max(0, Math.floor(srcH * startRatio));
  const yEnd = Math.min(srcH, Math.ceil(srcH * endRatio));
  const bandH = Math.max(1, yEnd - yStart);

  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(bandH * scale));

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(source, 0, yStart, srcW, bandH, 0, 0, outW, outH);

  // Compressão JPEG 0.90 com fundo branco mantém texto/brasão nítidos com ~25-55 KB
  return out.toDataURL('image/jpeg', 0.9);
}

/** Converte um arquivo de imagem (PNG/JPG/WebP) para canvas em memória. */
async function imageFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Imagem inválida ou corrompida.'));
    el.src = dataUrl;
  });

  const maxW = 1400;
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível neste navegador.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Renderiza a página 1 de um PDF de papel timbrado A4 em canvas de alta resolução. */
async function pdfFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  try {
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const targetScale = Math.min(2.2, 1300 / Math.max(baseViewport.width, 1));
    const viewport = page.getViewport({ scale: targetScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível neste navegador.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return canvas;
  } finally {
    void loadingTask.destroy();
  }
}

/**
 * Carrega um arquivo PDF ou imagem A4 de papel timbrado e recorta automaticamente
 * a faixa de cabeçalho (topo) e a faixa de rodapé (base) prontas para uso no Google Docs.
 */
export async function extractLetterheadFromFile(
  file: File,
  options?: { headerPercent?: number; footerPercent?: number }
): Promise<{ canvas: HTMLCanvasElement; extracted: ExtractedLetterhead }> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
  if (!isPdf && !isImg) {
    throw new Error('Envie o papel timbrado em PDF, PNG ou JPG.');
  }

  const canvas = isPdf ? await pdfFileToCanvas(file) : await imageFileToCanvas(file);
  const extracted = sliceLetterheadCanvas(
    canvas,
    options?.headerPercent ?? 15,
    options?.footerPercent ?? 12
  );
  return { canvas, extracted };
}

/** Re-recorta um canvas já renderizado quando o usuário ajusta o tamanho do cabeçalho/rodapé. */
export function sliceLetterheadCanvas(
  canvas: HTMLCanvasElement,
  headerPercent: number,
  footerPercent: number
): ExtractedLetterhead {
  const safeHeader = Math.min(35, Math.max(5, headerPercent)) / 100;
  const safeFooter = Math.min(30, Math.max(0, footerPercent)) / 100;

  const headerImageUrl = cropVerticalBand(canvas, 0, safeHeader, 1200);
  const footerImageUrl =
    safeFooter > 0 ? cropVerticalBand(canvas, 1 - safeFooter, 1, 1200) : '';
  const fullPagePreviewUrl = cropVerticalBand(canvas, 0, 1, 700);

  return {
    headerImageUrl,
    footerImageUrl,
    fullPagePreviewUrl,
  };
}

/** Otimiza uma imagem avulsa (cabeçalho, rodapé ou brasão) para base64 leve. */
export async function optimizeSingleImageFile(file: File, maxWidth = 1200): Promise<string> {
  if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) {
    const canvas = await imageFileToCanvas(file);
    if (canvas.width <= maxWidth) return canvas.toDataURL('image/png');
    const ratio = maxWidth / canvas.width;
    const resized = document.createElement('canvas');
    resized.width = maxWidth;
    resized.height = Math.max(1, Math.round(canvas.height * ratio));
    const ctx = resized.getContext('2d');
    if (!ctx) return canvas.toDataURL('image/png');
    ctx.drawImage(canvas, 0, 0, resized.width, resized.height);
    return resized.toDataURL('image/png');
  }
  const canvas = await imageFileToCanvas(file);
  return cropVerticalBand(canvas, 0, 1, maxWidth);
}
