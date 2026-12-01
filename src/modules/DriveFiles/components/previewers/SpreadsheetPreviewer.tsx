import React, { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { parseCsv, ParsedTable } from '../../lib/csv';
import { SPREADSHEET_MAX_ROWS } from '../../lib/previewKinds';

interface SheetData {
  name: string;
  table: ParsedTable;
}

async function readXlsx(blob: Blob): Promise<SheetData[]> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await blob.arrayBuffer());
  return workbook.worksheets.map((sheet) => {
    const rows: string[][] = [];
    const lastRow = Math.min(sheet.rowCount, SPREADSHEET_MAX_ROWS);
    const columns = Math.min(sheet.columnCount, 100);
    for (let r = 1; r <= lastRow; r += 1) {
      const row = sheet.getRow(r);
      const values: string[] = [];
      for (let c = 1; c <= columns; c += 1) values.push(row.getCell(c).text ?? '');
      rows.push(values);
    }
    return { name: sheet.name, table: { rows, totalRows: sheet.rowCount, truncated: sheet.rowCount > lastRow } };
  });
}

/** Tabela de planilha (XLSX via exceljs, com abas) ou CSV; exibe no máximo 500 linhas. */
export const SpreadsheetPreviewer: React.FC<{ blob: Blob; format: 'xlsx' | 'csv' }> = ({ blob, format }) => {
  const [sheets, setSheets] = useState<SheetData[] | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSheets(null);
    setError(null);
    setActive(0);
    const run = async () => {
      try {
        const result =
          format === 'xlsx' ? await readXlsx(blob) : [{ name: 'CSV', table: parseCsv(await blob.text(), SPREADSHEET_MAX_ROWS) }];
        if (!cancelled) setSheets(result);
      } catch (readErr: unknown) {
        console.warn('[DriveFiles] falha ao ler planilha:', readErr instanceof Error ? readErr.name : 'UnknownError');
        if (!cancelled) setError('Não foi possível ler esta planilha. Baixe o arquivo para abri-lo no seu editor.');
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [blob, format]);

  if (error) {
    return (
      <div className="m-auto text-center text-xs font-semibold text-rose-600 dark:text-rose-400 p-6 space-y-2">
        <AlertTriangle size={22} className="mx-auto" />
        <p>{error}</p>
      </div>
    );
  }
  if (!sheets) {
    return (
      <div className="m-auto flex items-center gap-2 text-xs font-bold text-neutral-500">
        <RefreshCw size={16} className="animate-spin text-blue-500" /> Lendo planilha...
      </div>
    );
  }

  const sheet = sheets[active] || sheets[0];
  const columnCount = sheet ? Math.max(0, ...sheet.table.rows.map((r) => r.length)) : 0;

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      {sheets.length > 1 && (
        <div role="tablist" aria-label="Abas da planilha" className="flex gap-1 overflow-x-auto pb-2 shrink-0">
          {sheets.map((s, i) => (
            <button
              key={`${s.name}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              onClick={() => setActive(i)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                i === active ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {sheet?.table.truncated && (
        <p className="mb-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold shrink-0">
          Exibindo as primeiras {SPREADSHEET_MAX_ROWS} de {sheet.table.totalRows} linhas. Baixe o arquivo para ver tudo.
        </p>
      )}
      <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
        {sheet && sheet.table.rows.length > 0 ? (
          <table className="text-[11px] border-collapse">
            <tbody>
              {sheet.table.rows.map((row, r) => (
                <tr key={r} className={r === 0 ? 'bg-neutral-50 dark:bg-neutral-800 font-bold' : ''}>
                  <th scope="row" className="w-12 sticky left-0 bg-neutral-100 dark:bg-neutral-800 px-2 py-1 text-neutral-400 font-semibold border border-neutral-200 dark:border-neutral-700 text-right">
                    {r + 1}
                  </th>
                  {Array.from({ length: columnCount }, (_, c) => (
                    <td key={c} className="px-2 py-1 border border-neutral-200 dark:border-neutral-700 whitespace-nowrap max-w-[320px] truncate text-neutral-800 dark:text-neutral-100" title={row[c] || ''}>
                      {row[c] || ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="p-6 text-center text-xs text-neutral-500">Esta aba está vazia.</p>
        )}
      </div>
    </div>
  );
};
