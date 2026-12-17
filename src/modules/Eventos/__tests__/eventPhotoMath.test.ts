import { describe, expect, it } from 'vitest';
import { buildA4PrintHtml } from '../components/EventPhotosBuilderTab';
import {
  clearSavedLocalPhotoBatch,
  deleteLocalPhotoRecord,
  loadSavedLocalPhotoBatch,
  saveLocalPhotoRecord,
  updateLocalPhotoRecordMeta,
} from '../utils/eventPhotoLocalStore';
import {
  EVENT_PHOTO_SPEC,
  calculatePhotoSheets,
  checkPhotoFileSupport,
  computeCoverDrawRect,
  getScaledPhotoArea,
  paginatePrintSlots,
  validateFrameDimensions,
} from '../utils/eventPhotoMath';

describe('Fotos do Evento — Cálculo automático de folhas A4', () => {
  it('calcula 8 fotos = 1 folha e 9 fotos = 2 folhas', () => {
    expect(calculatePhotoSheets(8).baseSheets).toBe(1);
    expect(calculatePhotoSheets(9).baseSheets).toBe(2);
  });

  it('calcula 100 fotos = 13 folhas e 15 com 10% de sobra', () => {
    const res = calculatePhotoSheets(100);
    expect(res.baseSheets).toBe(13);
    expect(res.sheetsWithMargin).toBe(15);
    expect(res.extraSheets).toBe(2);
  });

  it('calcula 500 fotos = 63 folhas e 70 com 10% de sobra', () => {
    const res = calculatePhotoSheets(500);
    expect(res.baseSheets).toBe(63);
    expect(res.sheetsWithMargin).toBe(70);
    expect(res.extraSheets).toBe(7);
  });

  it('retorna zero para 0 ou valores negativos', () => {
    expect(calculatePhotoSheets(0)).toEqual({
      photosCount: 0,
      baseSheets: 0,
      sheetsWithMargin: 0,
      extraSheets: 0,
    });
    expect(calculatePhotoSheets(-5).baseSheets).toBe(0);
  });

  it('pagina corretamente 8 fotos em 1 folha e 9 fotos em 2 folhas (incluindo cópias)', () => {
    const eight = Array.from({ length: 8 }, (_, i) => ({ id: String(i), copies: 1 }));
    expect(paginatePrintSlots(eight)).toHaveLength(1);
    expect(paginatePrintSlots(eight)[0]).toHaveLength(8);

    const nine = Array.from({ length: 9 }, (_, i) => ({ id: String(i), copies: 1 }));
    expect(paginatePrintSlots(nine)).toHaveLength(2);
    expect(paginatePrintSlots(nine)[0]).toHaveLength(8);
    expect(paginatePrintSlots(nine)[1]).toHaveLength(1);

    const withCopies = [
      { id: 'a', copies: 5 },
      { id: 'b', copies: 4 },
    ];
    expect(paginatePrintSlots(withCopies)).toHaveLength(2);
  });
});

describe('Fotos do Evento — Validação da moldura PNG 700 x 930', () => {
  it('aceita exatamente 700x930 e múltiplos proporcionais', () => {
    expect(validateFrameDimensions(700, 930).valid).toBe(true);
    expect(validateFrameDimensions(1400, 1860).valid).toBe(true);
    expect(validateFrameDimensions(1100, 1461).valid).toBe(true);
  });

  it('recusa proporções diferentes com mensagem clara', () => {
    const square = validateFrameDimensions(1000, 1000);
    expect(square.valid).toBe(false);
    expect(square.error).toContain('700 × 930');

    const landscape = validateFrameDimensions(1920, 1080);
    expect(landscape.valid).toBe(false);
    expect(landscape.error).toContain('1920 × 1080');
  });
});

describe('Fotos do Evento — Encaixe sem distorção (retrato, paisagem e quadrada)', () => {
  const area = getScaledPhotoArea(
    EVENT_PHOTO_SPEC.OUTPUT_WIDTH_PX,
    EVENT_PHOTO_SPEC.OUTPUT_HEIGHT_PX
  );

  it('respeita área da foto x=30, y=30, 640x700 na proporção 700x930 e saída >= 1100x1461', () => {
    expect(EVENT_PHOTO_SPEC.OUTPUT_WIDTH_PX).toBeGreaterThanOrEqual(1100);
    expect(EVENT_PHOTO_SPEC.OUTPUT_HEIGHT_PX).toBeGreaterThanOrEqual(1461);

    const refArea = getScaledPhotoArea(700, 930);
    expect(refArea).toEqual({ x: 30, y: 30, width: 640, height: 700 });
  });

  it('não distorce foto em pé (retrato 1200x1800) e preenche toda a área', () => {
    const rect = computeCoverDrawRect(1200, 1800, area.x, area.y, area.width, area.height, 1, 0, 0);
    expect(rect.dw / rect.dh).toBeCloseTo(1200 / 1800, 5);
    expect(rect.dw).toBeGreaterThanOrEqual(area.width - 0.01);
    expect(rect.dh).toBeGreaterThanOrEqual(area.height - 0.01);
  });

  it('não distorce foto deitada (paisagem 2400x1600) e preenche toda a área', () => {
    const rect = computeCoverDrawRect(2400, 1600, area.x, area.y, area.width, area.height, 1, 0, 0);
    expect(rect.dw / rect.dh).toBeCloseTo(2400 / 1600, 5);
    expect(rect.dw).toBeGreaterThanOrEqual(area.width - 0.01);
    expect(rect.dh).toBeGreaterThanOrEqual(area.height - 0.01);
  });

  it('não distorce foto quadrada (1500x1500) e preserva proporção com zoom', () => {
    const rect = computeCoverDrawRect(1500, 1500, area.x, area.y, area.width, area.height, 1.5, 0.5, -0.5);
    expect(rect.dw / rect.dh).toBeCloseTo(1, 5);
    expect(rect.dw).toBeGreaterThanOrEqual(area.width * 1.5 - 0.01);
    expect(rect.dh).toBeGreaterThanOrEqual(area.height * 1.5 - 0.01);
  });
});

describe('Fotos do Evento — Validação de arquivos inválidos e HEIC', () => {
  it('recusa HEIC/HEIF com aviso claro', () => {
    const heicByExt = checkPhotoFileSupport({ name: 'IMG_001.HEIC', type: '', size: 120000 });
    expect(heicByExt.supported).toBe(false);
    expect(heicByExt.reason).toContain('HEIC');

    const heicByMime = checkPhotoFileSupport({
      name: 'foto',
      type: 'image/heic',
      size: 120000,
    });
    expect(heicByMime.supported).toBe(false);
  });

  it('recusa arquivos inválidos ou vazios', () => {
    expect(checkPhotoFileSupport({ name: 'doc.pdf', type: 'application/pdf', size: 1000 }).supported).toBe(false);
    expect(checkPhotoFileSupport({ name: 'vazio.jpg', type: 'image/jpeg', size: 0 }).supported).toBe(false);
  });

  it('aceita JPG, PNG e WebP válidos', () => {
    expect(checkPhotoFileSupport({ name: 'crianca.jpg', type: 'image/jpeg', size: 50000 }).supported).toBe(true);
    expect(checkPhotoFileSupport({ name: 'foto.png', type: 'image/png', size: 50000 }).supported).toBe(true);
    expect(checkPhotoFileSupport({ name: 'foto.webp', type: 'image/webp', size: 50000 }).supported).toBe(true);
  });
});

describe('Fotos do Evento — Medidas exatas de impressão A4 e marcas de corte com border', () => {
  it('gera HTML A4 em pé (210x297 mm), margem 0, grade 2x4 (93x70 mm) em 12mm/8.5mm e marcas via border', () => {
    const html = buildA4PrintHtml([['data:image/jpeg;base64,AAA']], 'Evento Teste');
    expect(html).toContain('size: 210mm 297mm');
    expect(html).toContain('margin: 0');
    expect(html).toContain('left: 12mm');
    expect(html).toContain('top: 8.5mm');
    expect(html).toContain('grid-template-columns: repeat(2, 93mm)');
    expect(html).toContain('grid-template-rows: repeat(4, 70mm)');
    expect(html).toContain('gap: 0');
    expect(html).toContain('border-left: 0.35mm solid #000000');
    expect(html).toContain('border-top: 0.35mm solid #000000');
  });
});

describe('Fotos do Evento — Persistência local do lote e botão Excluir Tudo', () => {
  it('salva fotos localmente por evento, atualiza ajustes e exclui tudo sem afetar outros eventos', async () => {
    const originalCreate = URL.createObjectURL;
    URL.createObjectURL = () => 'blob:mock-local';

    try {
      const blob = new Blob(['fake-image-bytes'], { type: 'image/jpeg' });
      await saveLocalPhotoRecord(
        'evt-A',
        {
          id: 'p1',
          fileName: 'foto1.jpg',
          objectUrl: 'blob:mock-1',
          naturalWidth: 1200,
          naturalHeight: 1600,
          offsetX: 0,
          offsetY: 0,
          zoom: 1,
          copies: 1,
        },
        blob
      );
      await saveLocalPhotoRecord(
        'evt-A',
        {
          id: 'p2',
          fileName: 'foto2.jpg',
          objectUrl: 'blob:mock-2',
          naturalWidth: 1200,
          naturalHeight: 1600,
          offsetX: 0,
          offsetY: 0,
          zoom: 1,
          copies: 2,
        },
        blob
      );
      await saveLocalPhotoRecord(
        'evt-B',
        {
          id: 'p3',
          fileName: 'foto-outro.jpg',
          objectUrl: 'blob:mock-3',
          naturalWidth: 1200,
          naturalHeight: 1600,
          offsetX: 0,
          offsetY: 0,
          zoom: 1,
          copies: 1,
        },
        blob
      );

      await updateLocalPhotoRecordMeta('p1', { zoom: 1.5, offsetX: 0.2, copies: 3 });

      const loadedA = await loadSavedLocalPhotoBatch('evt-A');
      expect(loadedA).toHaveLength(2);
      expect(loadedA.find((p) => p.id === 'p1')).toMatchObject({
        zoom: 1.5,
        offsetX: 0.2,
        copies: 3,
      });

      await deleteLocalPhotoRecord('p2');
      expect(await loadSavedLocalPhotoBatch('evt-A')).toHaveLength(1);

      await clearSavedLocalPhotoBatch('evt-A');
      expect(await loadSavedLocalPhotoBatch('evt-A')).toHaveLength(0);
      // Outro evento permanece intacto
      expect(await loadSavedLocalPhotoBatch('evt-B')).toHaveLength(1);
      await clearSavedLocalPhotoBatch('evt-B');
    } finally {
      URL.createObjectURL = originalCreate;
    }
  });
});

