/** Parser CSV simples (RFC 4180: aspas, aspas escapadas e quebras dentro de aspas). */

export interface ParsedTable {
  rows: string[][];
  /** Linhas totais encontradas (pode ser maior que rows.length). */
  totalRows: number;
  truncated: boolean;
}

/** Detecta o separador mais frequente na primeira linha (fora de aspas). */
export function detectDelimiter(text: string): string {
  const firstLine: string[] = [];
  let inQuotes = false;
  for (const ch of text.slice(0, 4096)) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes) firstLine.push(ch);
  }
  const candidates = [';', ',', '\t', '|'];
  let best = ',';
  let bestCount = 0;
  for (const c of candidates) {
    const count = firstLine.filter((ch) => ch === c).length;
    if (count > bestCount) {
      best = c;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(input: string, maxRows: number, delimiter = detectDelimiter(input)): ParsedTable {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let totalRows = 0;
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushRow = () => {
    row.push(field);
    field = '';
    const isBlank = row.length === 1 && row[0] === '';
    if (!isBlank) {
      totalRows += 1;
      if (rows.length < maxRows) rows.push(row);
    }
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      pushRow();
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) pushRow();

  return { rows, totalRows, truncated: totalRows > rows.length };
}
