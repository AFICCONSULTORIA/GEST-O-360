import ExcelJS from 'exceljs';
import { FleetVehicle } from '../../../../lib/api/fleetFuel';
import { parseExcelDate } from '../../../../lib/api/fleetFuelAudit';
import { readSpreadsheetRows } from '../../../../utils/spreadsheet';

export interface ParsedAdvanceRow {
  rowKey: string;
  excelRowNumber: number;
  orderNumber?: string;
  plate: string;
  vehicleMatched?: FleetVehicle;
  driverName: string;
  stationName: string;
  dateIso: string; // YYYY-MM-DD
  dateLabel: string;
  odometer: number;
  liters: number;
  totalValue: number;
  notes: string;
  odometerPhotoFile?: File;
  odometerPhotoPreview?: string;
  odometerPhotoUrl?: string;
  odometerPhotoHint?: string;
  pumpPhotoFile?: File;
  pumpPhotoPreview?: string;
  pumpPhotoUrl?: string;
  pumpPhotoHint?: string;
  isValid: boolean;
  validationError?: string;
}

function normalizeHeader(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizePlate(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function parseBrNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const cleaned = String(raw || '')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return 0;
  // Se tiver vírgula e ponto (ex: 1.234,56), remove pontos de milhar e troca vírgula por ponto
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (cleaned.includes(',')) {
    return Number(cleaned.replace(',', '.')) || 0;
  }
  return Number(cleaned) || 0;
}

function parseCellDateToIso(raw: unknown): { iso: string; label: string } {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const iso = raw.toISOString().slice(0, 10);
    return { iso, label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` };
  }
  const str = String(raw || '').trim();
  if (!str) {
    const today = new Date().toISOString().slice(0, 10);
    return { iso: today, label: `${today.slice(8, 10)}/${today.slice(5, 7)}/${today.slice(0, 4)}` };
  }
  const brMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(str);
  if (brMatch) {
    const dd = brMatch[1].padStart(2, '0');
    const mm = brMatch[2].padStart(2, '0');
    const yyyy = brMatch[3].length === 2 ? `20${brMatch[3]}` : brMatch[3];
    return { iso: `${yyyy}-${mm}-${dd}`, label: `${dd}/${mm}/${yyyy}` };
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    return {
      iso: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`,
      label: `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`,
    };
  }
  const parsed = parseExcelDate(raw);
  if (parsed) {
    const iso = parsed.slice(0, 10);
    return { iso, label: `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` };
  }
  const today = new Date().toISOString().slice(0, 10);
  return { iso: today, label: `${today.slice(8, 10)}/${today.slice(5, 7)}/${today.slice(0, 4)}` };
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object') {
    const obj = val as { text?: string; result?: unknown; richText?: Array<{ text: string }> };
    if (typeof obj.text === 'string') return obj.text;
    if (Array.isArray(obj.richText)) return obj.richText.map((r) => r.text).join('');
    if (obj.result !== undefined) return String(obj.result);
  }
  return String(val);
}

/** Comprime uma foto (extraída do Excel ou selecionada manualmente) para JPEG leve antes do upload. */
export async function compressAdvancePhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.size <= 350 * 1024) return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Imagem inválida'));
      el.src = objectUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
    );
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function validateAdvanceRow(row: ParsedAdvanceRow): ParsedAdvanceRow {
  const errors: string[] = [];
  if (!row.vehicleMatched) {
    errors.push(row.plate ? `Placa "${row.plate}" não encontrada na frota` : 'Placa não informada');
  }
  if (!row.driverName.trim()) errors.push('Motorista obrigatório');
  if (!row.odometer || row.odometer <= 0) errors.push('Odômetro (KM) inválido');
  if (!row.liters || row.liters <= 0) errors.push('Litragem inválida');
  if (!row.totalValue || row.totalValue <= 0) errors.push('Valor total (R$) inválido');

  // Regra de trava física do tanque (exceto veículos Top-Off)
  if (
    row.vehicleMatched &&
    row.vehicleMatched.tank_capacity > 0 &&
    !row.vehicleMatched.always_full_tank &&
    row.liters > row.vehicleMatched.tank_capacity
  ) {
    errors.push(
      `Litros (${row.liters}L) excede o tanque do veículo (${row.vehicleMatched.tank_capacity}L)`
    );
  }

  return {
    ...row,
    isValid: errors.length === 0,
    validationError: errors.length > 0 ? errors.join(' · ') : undefined,
  };
}

interface ColMap {
  orderNumber?: number;
  plate?: number;
  driver?: number;
  date?: number;
  station?: number;
  odometer?: number;
  liters?: number;
  totalValue?: number;
  notes?: number;
  odoPhoto?: number;
  pumpPhoto?: number;
}

function detectColumns(headers: string[]): ColMap {
  const map: ColMap = {};
  headers.forEach((raw, idx) => {
    const h = normalizeHeader(raw);
    if (!h) return;
    if (!map.orderNumber && (h.includes('adt') || h.includes('numero') || h.includes('ordem'))) {
      map.orderNumber = idx;
    } else if (!map.plate && (h.includes('placa') || h.includes('veiculo'))) {
      map.plate = idx;
    } else if (!map.driver && (h.includes('motorista') || h.includes('condutor') || h.includes('servidor'))) {
      map.driver = idx;
    } else if (!map.date && h.includes('data')) {
      map.date = idx;
    } else if (!map.station && (h.includes('posto') || h.includes('fornecedor') || h.includes('cidade'))) {
      map.station = idx;
    } else if (!map.odometer && (h.includes('odometro') || h === 'km' || h.includes('quilometr'))) {
      map.odometer = idx;
    } else if (!map.liters && (h.includes('litro') || h.includes('litragem') || h.includes('qtd'))) {
      map.liters = idx;
    } else if (!map.totalValue && (h.includes('valor') || h.includes('total') || h.includes('pago') || h.includes('r$'))) {
      map.totalValue = idx;
    } else if (!map.odoPhoto && (h.includes('foto odometro') || h.includes('foto km') || h.includes('odometro foto'))) {
      map.odoPhoto = idx;
    } else if (!map.pumpPhoto && (h.includes('foto bomba') || h.includes('foto cupom') || h.includes('comprovante') || h.includes('nota'))) {
      map.pumpPhoto = idx;
    } else if (!map.notes && (h.includes('destino') || h.includes('observ') || h.includes('viagem') || h.includes('motivo'))) {
      map.notes = idx;
    }
  });
  return map;
}

function extractPhotoHintOrUrl(rawText: string): { url?: string; hint?: string } {
  const clean = rawText.trim();
  if (!clean) return {};
  if (/^https?:\/\//i.test(clean)) return { url: clean };
  return { hint: clean };
}

/**
 * Lê uma planilha de Adiantamentos (.xlsx ou .csv) e extrai automaticamente
 * os dados e as fotos embutidas em cada linha do Excel!
 */
export async function parseAdvanceSpreadsheetWithPhotos(
  file: File,
  vehicles: FleetVehicle[]
): Promise<ParsedAdvanceRow[]> {
  const vehiclesByPlate = new Map<string, FleetVehicle>();
  for (const v of vehicles) {
    vehiclesByPlate.set(normalizePlate(v.plate), v);
  }

  const lower = file.name.toLowerCase();

  // Caminho 1: XLSX com suporte completo a FOTOS EMBUTIDAS nas células via ExcelJS
  if (lower.endsWith('.xlsx')) {
    const buffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new Error('A planilha não possui nenhuma aba válida.');

    // Detecta linha de cabeçalho (primeiras 5 linhas)
    let headerRowIdx = 1;
    let headers: string[] = [];
    for (let r = 1; r <= Math.min(5, worksheet.rowCount); r += 1) {
      const rowVals: string[] = [];
      const row = worksheet.getRow(r);
      row.eachCell({ includeEmpty: true }, (cell, colNum) => {
        rowVals[colNum - 1] = cellValueToString(cell.value);
      });
      const colCheck = detectColumns(rowVals);
      if (colCheck.plate !== undefined || colCheck.driver !== undefined || colCheck.liters !== undefined) {
        headerRowIdx = r;
        headers = rowVals;
        break;
      }
    }

    const cols = detectColumns(headers);
    if (cols.plate === undefined) {
      throw new Error(
        'Não encontramos a coluna "Placa" na planilha. Baixe o modelo padrão ou renomeie o cabeçalho.'
      );
    }

    // Mapeia todas as imagens embutidas na planilha por linha (1-based) e coluna (0-based)
    const imagesByRow = new Map<number, Array<{ col0: number; file: File; previewUrl: string }>>();
    const embeddedImages = worksheet.getImages();
    for (const imgRef of embeddedImages) {
      try {
        const media = workbook.getImage(Number(imgRef.imageId));
        if (!media || !media.buffer) continue;
        const row1 = Math.floor(imgRef.range.tl.nativeRow) + 1;
        const col0 = Math.floor(imgRef.range.tl.nativeCol);
        const ext = (media.extension || 'jpeg').toLowerCase();
        const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
        const rawBytes = new Uint8Array(media.buffer as ArrayBuffer);
        const blob = new Blob([rawBytes], { type: mime });
        const imgFile = new File([blob], `linha${row1}_col${col0 + 1}.${ext}`, { type: mime });
        const previewUrl = URL.createObjectURL(blob);
        const list = imagesByRow.get(row1) || [];
        list.push({ col0, file: imgFile, previewUrl });
        imagesByRow.set(row1, list);
      } catch {
        // Ignora imagem malformada sem abortar a importação
      }
    }

    const parsed: ParsedAdvanceRow[] = [];
    for (let r = headerRowIdx + 1; r <= worksheet.rowCount; r += 1) {
      const row = worksheet.getRow(r);
      const getVal = (colIdx?: number) =>
        colIdx !== undefined ? row.getCell(colIdx + 1).value : undefined;

      const rawPlate = cellValueToString(getVal(cols.plate)).trim();
      const rawDriver = cellValueToString(getVal(cols.driver)).trim();
      const rawLiters = parseBrNumber(getVal(cols.liters));
      const rawTotal = parseBrNumber(getVal(cols.totalValue));
      const rawOdo = parseBrNumber(getVal(cols.odometer));

      // Ignora linhas totalmente em branco
      if (!rawPlate && !rawDriver && rawLiters === 0 && rawTotal === 0) continue;

      const normPlate = normalizePlate(rawPlate);
      const vehicleMatched = vehiclesByPlate.get(normPlate);
      const { iso: dateIso, label: dateLabel } = parseCellDateToIso(getVal(cols.date));

      const odoText = extractPhotoHintOrUrl(cellValueToString(getVal(cols.odoPhoto)));
      const pumpText = extractPhotoHintOrUrl(cellValueToString(getVal(cols.pumpPhoto)));

      // Associa fotos embutidas da linha (por coluna exata ou por ordem da esquerda para a direita)
      const rowImgs = (imagesByRow.get(r) || []).sort((a, b) => a.col0 - b.col0);
      let odometerPhotoFile: File | undefined;
      let odometerPhotoPreview: string | undefined;
      let pumpPhotoFile: File | undefined;
      let pumpPhotoPreview: string | undefined;

      for (const img of rowImgs) {
        if (cols.odoPhoto !== undefined && img.col0 === cols.odoPhoto && !odometerPhotoFile) {
          odometerPhotoFile = img.file;
          odometerPhotoPreview = img.previewUrl;
        } else if (cols.pumpPhoto !== undefined && img.col0 === cols.pumpPhoto && !pumpPhotoFile) {
          pumpPhotoFile = img.file;
          pumpPhotoPreview = img.previewUrl;
        } else if (!odometerPhotoFile) {
          odometerPhotoFile = img.file;
          odometerPhotoPreview = img.previewUrl;
        } else if (!pumpPhotoFile) {
          pumpPhotoFile = img.file;
          pumpPhotoPreview = img.previewUrl;
        }
      }

      parsed.push(
        validateAdvanceRow({
          rowKey: `adv-row-${r}-${Date.now()}`,
          excelRowNumber: r,
          orderNumber: cellValueToString(getVal(cols.orderNumber)).trim() || undefined,
          plate: rawPlate.toUpperCase(),
          vehicleMatched,
          driverName: rawDriver,
          stationName:
            cellValueToString(getVal(cols.station)).trim() || 'Posto em Viagem (Adiantamento)',
          dateIso,
          dateLabel,
          odometer: rawOdo,
          liters: rawLiters,
          totalValue: rawTotal,
          notes: cellValueToString(getVal(cols.notes)).trim(),
          odometerPhotoFile,
          odometerPhotoPreview,
          odometerPhotoUrl: odoText.url,
          odometerPhotoHint: odoText.hint,
          pumpPhotoFile,
          pumpPhotoPreview,
          pumpPhotoUrl: pumpText.url,
          pumpPhotoHint: pumpText.hint,
          isValid: false,
        })
      );
    }

    return parsed;
  }

  // Caminho 2: CSV / planilhas simples (sem imagens embutidas; suporta links ou vínculo de pasta de fotos)
  const parsedSheet = await readSpreadsheetRows(file);
  const firstSheetName = parsedSheet.sheetNames[0];
  const rawRows = firstSheetName ? parsedSheet.objectsBySheet[firstSheetName] || [] : [];
  if (rawRows.length === 0) return [];
  const keys = Object.keys(rawRows[0] || {});
  const cols = detectColumns(keys);

  return rawRows
    .map((obj, idx): ParsedAdvanceRow | null => {
      const getByIdx = (c?: number) => (c !== undefined ? obj[keys[c]] : undefined);
      const rawPlate = cellValueToString(getByIdx(cols.plate)).trim();
      const rawDriver = cellValueToString(getByIdx(cols.driver)).trim();
      const rawLiters = parseBrNumber(getByIdx(cols.liters));
      const rawTotal = parseBrNumber(getByIdx(cols.totalValue));
      const rawOdo = parseBrNumber(getByIdx(cols.odometer));
      if (!rawPlate && !rawDriver && rawLiters === 0 && rawTotal === 0) return null;

      const { iso: dateIso, label: dateLabel } = parseCellDateToIso(getByIdx(cols.date));
      const odoText = extractPhotoHintOrUrl(cellValueToString(getByIdx(cols.odoPhoto)));
      const pumpText = extractPhotoHintOrUrl(cellValueToString(getByIdx(cols.pumpPhoto)));

      return validateAdvanceRow({
        rowKey: `adv-csv-${idx + 2}-${Date.now()}`,
        excelRowNumber: idx + 2,
        orderNumber: cellValueToString(getByIdx(cols.orderNumber)).trim() || undefined,
        plate: rawPlate.toUpperCase(),
        vehicleMatched: vehiclesByPlate.get(normalizePlate(rawPlate)),
        driverName: rawDriver,
        stationName:
          cellValueToString(getByIdx(cols.station)).trim() || 'Posto em Viagem (Adiantamento)',
        dateIso,
        dateLabel,
        odometer: rawOdo,
        liters: rawLiters,
        totalValue: rawTotal,
        notes: cellValueToString(getByIdx(cols.notes)).trim(),
        odometerPhotoUrl: odoText.url,
        odometerPhotoHint: odoText.hint,
        pumpPhotoUrl: pumpText.url,
        pumpPhotoHint: pumpText.hint,
        isValid: false,
      });
    })
    .filter((item): item is ParsedAdvanceRow => item !== null);
}

/** Gera e baixa a Planilha Modelo (.xlsx) de Adiantamentos já pronta para colar fotos nas células. */
export async function downloadAdvanceExcelTemplate(vehicles: FleetVehicle[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Adiantamentos de Viagem');

  ws.columns = [
    { header: 'Nº Adiantamento (Opcional)', key: 'orderNumber', width: 22 },
    { header: 'Placa', key: 'plate', width: 14 },
    { header: 'Motorista', key: 'driver', width: 28 },
    { header: 'Data (DD/MM/AAAA)', key: 'date', width: 18 },
    { header: 'Posto / Cidade', key: 'station', width: 28 },
    { header: 'Odômetro (KM)', key: 'odometer', width: 16 },
    { header: 'Litros', key: 'liters', width: 12 },
    { header: 'Valor Total (R$)', key: 'totalValue', width: 16 },
    { header: 'Destino / Observação', key: 'notes', width: 32 },
    { header: 'Foto Odômetro (Cole aqui ou nome)', key: 'odoPhoto', width: 30 },
    { header: 'Foto Bomba / Cupom (Cole aqui ou nome)', key: 'pumpPhoto', width: 32 },
  ];

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0E7490' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 28;

  const samplePlate = vehicles[0]?.plate || 'ABC1D23';
  const today = new Date();
  const sampleDate = `${String(today.getDate()).padStart(2, '0')}/${String(
    today.getMonth() + 1
  ).padStart(2, '0')}/${today.getFullYear()}`;

  const exRow = ws.addRow({
    orderNumber: '',
    plate: samplePlate,
    driver: 'Nome do Motorista',
    date: sampleDate,
    station: 'Auto Posto Rodovia - Barra do Garças',
    odometer: vehicles[0]?.current_odometer ? vehicles[0].current_odometer + 150 : 45200,
    liters: 42.5,
    totalValue: 265.2,
    notes: 'Viagem TFD / Cuiabá - MT',
    odoPhoto: '',
    pumpPhoto: '',
  });
  exRow.height = 56;
  exRow.font = { italic: true, color: { argb: 'FF475569' } };

  // Prepara 20 linhas extras com altura confortável caso o usuário queira colar fotos direto no Excel
  for (let i = 3; i <= 22; i += 1) {
    ws.getRow(i).height = 48;
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'modelo_importacao_adiantamentos_frota.xlsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
