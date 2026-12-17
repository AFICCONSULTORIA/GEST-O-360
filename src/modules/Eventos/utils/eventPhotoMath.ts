/**
 * Constantes exatas de impressão e composição de Fotos do Evento.
 * NÃO ALTERAR AS MEDIDAS DE IMPRESSÃO.
 */
export const EVENT_PHOTO_SPEC = {
  /** Folha A4 em pé (mm) */
  PAGE_WIDTH_MM: 210,
  PAGE_HEIGHT_MM: 297,
  /** Margens fixas na folha A4 (mm) */
  MARGIN_LEFT_MM: 12,
  MARGIN_TOP_MM: 8.5,
  /** Foto final em pé (mm) */
  PHOTO_WIDTH_MM: 70,
  PHOTO_HEIGHT_MM: 93,
  /** Foto girada 90° na folha A4 (mm) */
  CELL_WIDTH_MM: 93,
  CELL_HEIGHT_MM: 70,
  /** Grade por folha A4: 2 colunas x 4 linhas = 8 fotos, sem espaçamento */
  GRID_COLS: 2,
  GRID_ROWS: 4,
  PHOTOS_PER_SHEET: 8,
  /** Resolução mínima de saída de cada foto gerada (px) */
  OUTPUT_WIDTH_PX: 1100,
  OUTPUT_HEIGHT_PX: 1461,
  /** Dimensões de referência da moldura PNG transparente (px) */
  FRAME_REF_WIDTH: 700,
  FRAME_REF_HEIGHT: 930,
  /** Área da foto dentro da moldura 700x930 (px) */
  PHOTO_AREA_X: 30,
  PHOTO_AREA_Y: 30,
  PHOTO_AREA_WIDTH: 640,
  PHOTO_AREA_HEIGHT: 700,
  /** Tolerância para proporção 700 / 930 (~0.752688) */
  FRAME_ASPECT_TOLERANCE: 0.015,
} as const;

export interface SheetCalculation {
  photosCount: number;
  baseSheets: number;
  sheetsWithMargin: number;
  extraSheets: number;
}

/**
 * Calcula folhas A4 necessárias (8 fotos por folha, arredondando para cima)
 * e o total com 10% de sobra (também arredondado para cima).
 * Exemplos esperados:
 * - 8 fotos -> 1 folha
 * - 9 fotos -> 2 folhas
 * - 100 fotos -> 13 folhas e 15 com sobra
 * - 500 fotos -> 63 folhas e 70 com sobra
 */
export function calculatePhotoSheets(photosCount: number): SheetCalculation {
  const safePhotos = Number.isFinite(photosCount) ? Math.max(0, Math.floor(photosCount)) : 0;
  if (safePhotos === 0) {
    return {
      photosCount: 0,
      baseSheets: 0,
      sheetsWithMargin: 0,
      extraSheets: 0,
    };
  }

  const baseSheets = Math.ceil(safePhotos / EVENT_PHOTO_SPEC.PHOTOS_PER_SHEET);
  // Evita imprecisão binária de ponto flutuante (ex: 10 * 1.1 = 11.000000000000002)
  const sheetsWithMargin = Math.ceil(Number((baseSheets * 1.1).toFixed(6)));
  return {
    photosCount: safePhotos,
    baseSheets,
    sheetsWithMargin,
    extraSheets: sheetsWithMargin - baseSheets,
  };
}

export interface FrameValidationResult {
  valid: boolean;
  error?: string;
  ratio: number;
  expectedRatio: number;
}

/**
 * Valida se uma moldura PNG respeita a proporção 700 x 930.
 */
export function validateFrameDimensions(width: number, height: number): FrameValidationResult {
  const expectedRatio = EVENT_PHOTO_SPEC.FRAME_REF_WIDTH / EVENT_PHOTO_SPEC.FRAME_REF_HEIGHT;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return {
      valid: false,
      ratio: 0,
      expectedRatio,
      error: 'Não foi possível ler as dimensões da imagem enviada.',
    };
  }

  const ratio = width / height;
  const diff = Math.abs(ratio - expectedRatio);
  if (diff > EVENT_PHOTO_SPEC.FRAME_ASPECT_TOLERANCE) {
    return {
      valid: false,
      ratio,
      expectedRatio,
      error: `Proporção inválida (${width} × ${height} px). A moldura precisa seguir a proporção 700 × 930 (ex.: 700×930, 1100×1461 ou 1400×1860 px).`,
    };
  }

  return { valid: true, ratio, expectedRatio };
}

export interface CoverDrawRect {
  /** Posição X de desenho no destino (canvas) */
  dx: number;
  /** Posição Y de desenho no destino (canvas) */
  dy: number;
  /** Largura desenhada no destino */
  dw: number;
  /** Altura desenhada no destino */
  dh: number;
  /** Deslocamento máximo horizontal em pixels */
  maxPanX: number;
  /** Deslocamento máximo vertical em pixels */
  maxPanY: number;
}

/**
 * Calcula o retângulo de desenho em modo "cover" (sem distorcer retratos,
 * paisagens ou quadradas) dentro de uma área alvo, aplicando zoom e pan.
 */
export function computeCoverDrawRect(
  naturalWidth: number,
  naturalHeight: number,
  areaX: number,
  areaY: number,
  areaWidth: number,
  areaHeight: number,
  zoom = 1,
  offsetX = 0,
  offsetY = 0
): CoverDrawRect {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const safeZoom = Math.min(3, Math.max(1, Number.isFinite(zoom) ? zoom : 1));
  const clampedOffsetX = Math.min(1, Math.max(-1, Number.isFinite(offsetX) ? offsetX : 0));
  const clampedOffsetY = Math.min(1, Math.max(-1, Number.isFinite(offsetY) ? offsetY : 0));

  // Escala uniforme garante 0% de distorção (aspect ratio preservado)
  const baseScale = Math.max(areaWidth / safeW, areaHeight / safeH);
  const finalScale = baseScale * safeZoom;

  const dw = safeW * finalScale;
  const dh = safeH * finalScale;

  const maxPanX = Math.max(0, (dw - areaWidth) / 2);
  const maxPanY = Math.max(0, (dh - areaHeight) / 2);

  const centerX = areaX + (areaWidth - dw) / 2;
  const centerY = areaY + (areaHeight - dh) / 2;

  return {
    dx: centerX + clampedOffsetX * maxPanX,
    dy: centerY + clampedOffsetY * maxPanY,
    dw,
    dh,
    maxPanX,
    maxPanY,
  };
}

/**
 * Retorna a área da foto escalada para um canvas de dimensões arbitrárias
 * (mantendo exatamente x=30, y=30, 640x700 na moldura de 700x930).
 */
export function getScaledPhotoArea(canvasWidth: number, canvasHeight: number) {
  const scaleX = canvasWidth / EVENT_PHOTO_SPEC.FRAME_REF_WIDTH;
  const scaleY = canvasHeight / EVENT_PHOTO_SPEC.FRAME_REF_HEIGHT;
  return {
    x: EVENT_PHOTO_SPEC.PHOTO_AREA_X * scaleX,
    y: EVENT_PHOTO_SPEC.PHOTO_AREA_Y * scaleY,
    width: EVENT_PHOTO_SPEC.PHOTO_AREA_WIDTH * scaleX,
    height: EVENT_PHOTO_SPEC.PHOTO_AREA_HEIGHT * scaleY,
  };
}

/**
 * Pagina itens expandidos por cópias em folhas de até 8 fotos.
 */
export function paginatePrintSlots<T extends { copies: number }>(items: T[]): T[][] {
  const expanded: T[] = [];
  for (const item of items) {
    const count = Math.max(1, Math.floor(item.copies || 1));
    for (let i = 0; i < count; i++) {
      expanded.push(item);
    }
  }
  if (expanded.length === 0) return [];

  const sheets: T[][] = [];
  for (let i = 0; i < expanded.length; i += EVENT_PHOTO_SPEC.PHOTOS_PER_SHEET) {
    sheets.push(expanded.slice(i, i + EVENT_PHOTO_SPEC.PHOTOS_PER_SHEET));
  }
  return sheets;
}

const HEIC_REGEX = /\.(heic|heif)$/i;
const SUPPORTED_PHOTO_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/gif',
]);
const SUPPORTED_PHOTO_EXT = /\.(jpe?g|png|webp|bmp|gif)$/i;

export interface PhotoFileCheckResult {
  supported: boolean;
  reason?: string;
}

/**
 * Verifica se o arquivo de foto é suportado pelo navegador antes de carregar,
 * barrando arquivos inválidos e HEIC/HEIF com aviso claro sem travar o lote.
 */
export function checkPhotoFileSupport(file: { name: string; type: string; size?: number }): PhotoFileCheckResult {
  const name = file.name || 'arquivo';
  const type = (file.type || '').toLowerCase();

  if (HEIC_REGEX.test(name) || type === 'image/heic' || type === 'image/heif') {
    return {
      supported: false,
      reason: `"${name}" está no formato HEIC/HEIF, que não é suportado diretamente neste navegador. Converta para JPG ou PNG antes de adicionar.`,
    };
  }

  if (file.size !== undefined && file.size === 0) {
    return {
      supported: false,
      reason: `"${name}" está vazio ou corrompido.`,
    };
  }

  const hasValidMime = type !== '' && SUPPORTED_PHOTO_MIME.has(type);
  const hasValidExt = SUPPORTED_PHOTO_EXT.test(name);

  if (!hasValidMime && !hasValidExt) {
    return {
      supported: false,
      reason: `"${name}" não é uma imagem válida (use JPG, PNG ou WebP).`,
    };
  }

  return { supported: true };
}
