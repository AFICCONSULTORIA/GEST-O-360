import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Images,
  Loader2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { FleetVehicle } from '../../../../lib/api/fleetFuel';
import {
  registerAdvanceTravelFuelOrder,
  uploadFuelDocumentPhoto,
} from '../../../../lib/api/fleetFuelAudit';
import { showToast } from '../../../../components/ui/Toast';
import {
  compressAdvancePhoto,
  downloadAdvanceExcelTemplate,
  parseAdvanceSpreadsheetWithPhotos,
  ParsedAdvanceRow,
} from './advanceImportUtils';

interface AdvanceBatchImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicles: FleetVehicle[];
  institutionId: string;
  authorizedByName: string;
  onSuccess: () => void;
}

export const AdvanceBatchImportModal: React.FC<AdvanceBatchImportModalProps> = ({
  isOpen,
  onClose,
  vehicles,
  institutionId,
  authorizedByName,
  onSuccess,
}) => {
  const [rows, setRows] = useState<ParsedAdvanceRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const sheetInputRef = useRef<HTMLInputElement>(null);
  const batchPhotosInputRef = useRef<HTMLInputElement>(null);

  // Revoga ObjectURLs ao fechar/desmontar para evitar vazamento de memória
  const revokeRowPreviews = (list: ParsedAdvanceRow[]) => {
    for (const r of list) {
      if (r.odometerPhotoPreview?.startsWith('blob:')) URL.revokeObjectURL(r.odometerPhotoPreview);
      if (r.pumpPhotoPreview?.startsWith('blob:')) URL.revokeObjectURL(r.pumpPhotoPreview);
    }
  };

  useEffect(() => {
    if (!isOpen && rows.length > 0) {
      revokeRowPreviews(rows);
      setRows([]);
      setFileName('');
      setImportErrors([]);
      setProgressText('');
    }
  }, [isOpen]);

  const validRows = useMemo(() => rows.filter((r) => r.isValid), [rows]);
  const invalidCount = rows.length - validRows.length;
  const photosCount = useMemo(
    () =>
      rows.reduce(
        (acc, r) =>
          acc +
          (r.odometerPhotoFile || r.odometerPhotoUrl ? 1 : 0) +
          (r.pumpPhotoFile || r.pumpPhotoUrl ? 1 : 0),
        0
      ),
    [rows]
  );

  if (!isOpen) return null;

  const handleSpreadsheetFile = async (file: File) => {
    setParsing(true);
    setImportErrors([]);
    try {
      const parsed = await parseAdvanceSpreadsheetWithPhotos(file, vehicles);
      revokeRowPreviews(rows);
      setRows(parsed);
      setFileName(file.name);
      if (parsed.length === 0) {
        showToast('Nenhuma linha com dados de adiantamento foi encontrada na planilha.', 'warning');
      } else {
        const embeddedPhotos = parsed.reduce(
          (acc, r) => acc + (r.odometerPhotoFile ? 1 : 0) + (r.pumpPhotoFile ? 1 : 0),
          0
        );
        showToast(
          embeddedPhotos > 0
            ? `${parsed.length} adiantamento(s) lidos e ${embeddedPhotos} foto(s) extraídas da planilha!`
            : `${parsed.length} adiantamento(s) lidos da planilha.`,
          'success'
        );
      }
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao ler a planilha de adiantamentos.',
        'error'
      );
    } finally {
      setParsing(false);
    }
  };

  /** Vincula um lote de fotos selecionadas pelo nome do arquivo indicado na planilha. */
  const handleBatchPhotosSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const filesArr = Array.from(fileList);
    const byName = new Map<string, File>();
    for (const f of filesArr) {
      byName.set(f.name.trim().toLowerCase(), f);
      const noExt = f.name.replace(/\.[^.]+$/, '').trim().toLowerCase();
      if (!byName.has(noExt)) byName.set(noExt, f);
    }

    let matched = 0;
    setRows((prev) =>
      prev.map((row) => {
        let next = row;
        const odoKey = (row.odometerPhotoHint || '').trim().toLowerCase();
        const odoFile = odoKey ? byName.get(odoKey) || byName.get(odoKey.replace(/\.[^.]+$/, '')) : undefined;
        if (odoFile) {
          if (next.odometerPhotoPreview?.startsWith('blob:')) URL.revokeObjectURL(next.odometerPhotoPreview);
          next = {
            ...next,
            odometerPhotoFile: odoFile,
            odometerPhotoPreview: URL.createObjectURL(odoFile),
          };
          matched += 1;
        }

        const pumpKey = (row.pumpPhotoHint || '').trim().toLowerCase();
        const pumpFile = pumpKey ? byName.get(pumpKey) || byName.get(pumpKey.replace(/\.[^.]+$/, '')) : undefined;
        if (pumpFile) {
          if (next.pumpPhotoPreview?.startsWith('blob:')) URL.revokeObjectURL(next.pumpPhotoPreview);
          next = {
            ...next,
            pumpPhotoFile: pumpFile,
            pumpPhotoPreview: URL.createObjectURL(pumpFile),
          };
          matched += 1;
        }
        return next;
      })
    );

    if (matched > 0) {
      showToast(`${matched} foto(s) vinculadas automaticamente pelo nome do arquivo!`, 'success');
    } else {
      showToast(
        'Nenhuma foto coincidiu com os nomes informados na planilha. Você pode anexar clicando direto em cada linha.',
        'info'
      );
    }
  };

  const handleRowPhotoChange = (rowKey: string, slot: 'odometer' | 'pump', file: File) => {
    const previewUrl = URL.createObjectURL(file);
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (slot === 'odometer') {
          if (row.odometerPhotoPreview?.startsWith('blob:')) URL.revokeObjectURL(row.odometerPhotoPreview);
          return { ...row, odometerPhotoFile: file, odometerPhotoPreview: previewUrl };
        }
        if (row.pumpPhotoPreview?.startsWith('blob:')) URL.revokeObjectURL(row.pumpPhotoPreview);
        return { ...row, pumpPhotoFile: file, pumpPhotoPreview: previewUrl };
      })
    );
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => {
      const target = prev.find((r) => r.rowKey === rowKey);
      if (target) revokeRowPreviews([target]);
      return prev.filter((r) => r.rowKey !== rowKey);
    });
  };

  const handleImportAll = async () => {
    if (validRows.length === 0) {
      showToast('Não há linhas válidas para importar.', 'warning');
      return;
    }

    setImporting(true);
    setImportErrors([]);
    let successCount = 0;
    const errors: string[] = [];

    try {
      for (let i = 0; i < validRows.length; i += 1) {
        const row = validRows[i];
        setProgressText(
          `Importando ${i + 1} de ${validRows.length}: ${row.plate} (${row.driverName})...`
        );

        try {
          let odoUrl = row.odometerPhotoUrl;
          let pumpUrl = row.pumpPhotoUrl;

          if (row.odometerPhotoFile) {
            const compressed = await compressAdvancePhoto(row.odometerPhotoFile);
            odoUrl = await uploadFuelDocumentPhoto(compressed, 'odometers');
          }
          if (row.pumpPhotoFile) {
            const compressed = await compressAdvancePhoto(row.pumpPhotoFile);
            pumpUrl = await uploadFuelDocumentPhoto(compressed, 'pumps');
          }

          await registerAdvanceTravelFuelOrder({
            order_number: row.orderNumber,
            vehicle_id: row.vehicleMatched!.id,
            driver_name: row.driverName,
            station_name: row.stationName,
            liters_supplied: row.liters,
            odometer_reading: row.odometer,
            total_value: row.totalValue,
            supplied_at: row.dateIso,
            odometer_photo_url: odoUrl,
            pump_photo_url: pumpUrl,
            notes: row.notes,
            authorized_by_name: authorizedByName,
            institution_id: institutionId,
          });
          successCount += 1;
        } catch (rowErr: unknown) {
          const msg = rowErr instanceof Error ? rowErr.message : 'Erro desconhecido';
          errors.push(`Linha ${row.excelRowNumber} (${row.plate}): ${msg}`);
        }
      }

      if (errors.length > 0) setImportErrors(errors);

      if (successCount > 0) {
        showToast(
          errors.length === 0
            ? `${successCount} adiantamento(s) importados com sucesso!`
            : `${successCount} importado(s) e ${errors.length} com erro.`,
          errors.length === 0 ? 'success' : 'warning'
        );
        onSuccess();
        if (errors.length === 0) onClose();
      } else {
        showToast('Nenhum adiantamento pôde ser importado. Verifique os erros abaixo.', 'error');
      }
    } finally {
      setImporting(false);
      setProgressText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-neutral-950/70 backdrop-blur-xs overflow-y-auto"
      onClick={() => !importing && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Importar Adiantamentos por Planilha com Fotos"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-6xl bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-cyan-600/10 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300 flex items-center justify-center shrink-0">
              <FileSpreadsheet size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-black text-neutral-900 dark:text-white truncate m-0">
                Importar Adiantamentos (Planilha + Fotos)
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 m-0">
                Importe uma planilha Excel (.xlsx) já com as fotos do odômetro e da bomba coladas nas células — ou anexe as fotos por linha.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {/* Ações de Modelo + Upload */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-cyan-200/80 dark:border-cyan-900/60 bg-cyan-50/50 dark:bg-cyan-950/20 p-4 flex flex-col justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                  Passo 1 · Planilha Pronta
                </span>
                <h3 className="text-sm font-black text-neutral-900 dark:text-white mt-1 mb-1">
                  Baixar Modelo Excel (.xlsx)
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 m-0 leading-relaxed">
                  Já vem com todas as colunas de adiantamento e espaço para <strong>colar as fotos do odômetro e da bomba direto na planilha</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void downloadAdvanceExcelTemplate(vehicles);
                }}
                className="h-9 px-3.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download size={14} />
                <span>Baixar Planilha Modelo</span>
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleSpreadsheetFile(f);
              }}
              onClick={() => sheetInputRef.current?.click()}
              className={`lg:col-span-2 rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                dragActive
                  ? 'border-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/40'
                  : fileName
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50/70 dark:bg-neutral-800/40 hover:border-cyan-400'
              }`}
            >
              <input
                ref={sheetInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleSpreadsheetFile(f);
                  e.target.value = '';
                }}
              />
              {parsing ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <Loader2 size={24} className="animate-spin text-cyan-600" />
                  <p className="text-xs font-bold text-cyan-700 dark:text-cyan-300 m-0">
                    Lendo planilha e extraindo fotos embutidas...
                  </p>
                </div>
              ) : (
                <>
                  <div className="w-11 h-11 rounded-2xl bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 flex items-center justify-center mb-2">
                    <UploadCloud size={22} />
                  </div>
                  <p className="text-sm font-black text-neutral-900 dark:text-white m-0">
                    {fileName
                      ? `Planilha carregada: ${fileName}`
                      : 'Arraste a planilha de Adiantamentos (.xlsx ou .csv) aqui'}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 m-0">
                    Fotos coladas nas células do Excel são extraídas automaticamente para cada linha.
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Barra de Resumo + Vincular Lote de Fotos */}
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200/80 dark:border-neutral-800">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 size={14} />
                  <span>{validRows.length} pronto(s) para importar</span>
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                    <AlertTriangle size={14} />
                    <span>{invalidCount} com pendência</span>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 text-cyan-700 dark:text-cyan-300">
                  <Camera size={14} />
                  <span>{photosCount} foto(s) vinculada(s)</span>
                </span>
              </div>

              <div>
                <input
                  ref={batchPhotosInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleBatchPhotosSelected(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => batchPhotosInputRef.current?.click()}
                  className="h-8 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center gap-1.5 cursor-pointer"
                  title="Selecionar várias fotos para vincular pelo nome informado na planilha"
                >
                  <Images size={13} />
                  <span>Vincular lote de fotos</span>
                </button>
              </div>
            </div>
          )}

          {/* Tabela de Pré-visualização */}
          {rows.length > 0 && (
            <div className="border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-800/70 text-[10px] font-black uppercase tracking-wider text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                    <th className="px-3 py-2.5">Placa / Veículo</th>
                    <th className="px-3 py-2.5">Motorista & Posto</th>
                    <th className="px-3 py-2.5">Data</th>
                    <th className="px-3 py-2.5 text-right">KM</th>
                    <th className="px-3 py-2.5 text-right">Litros</th>
                    <th className="px-3 py-2.5 text-right">Valor (R$)</th>
                    <th className="px-3 py-2.5 text-center">Foto Odômetro</th>
                    <th className="px-3 py-2.5 text-center">Foto Bomba</th>
                    <th className="px-3 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
                  {rows.map((row) => (
                    <tr
                      key={row.rowKey}
                      className={
                        row.isValid
                          ? 'bg-white dark:bg-neutral-900'
                          : 'bg-rose-50/40 dark:bg-rose-950/20'
                      }
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-black text-neutral-900 dark:text-white">
                          {row.plate || '—'}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate max-w-[160px]">
                          {row.vehicleMatched
                            ? `${row.vehicleMatched.brand} ${row.vehicleMatched.model}`
                            : 'Não encontrado'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-neutral-800 dark:text-neutral-100 truncate max-w-[180px]">
                          {row.driverName || '—'}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate max-w-[180px]">
                          {row.stationName}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-neutral-600 dark:text-neutral-300">
                        {row.dateLabel}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-neutral-800 dark:text-neutral-100">
                        {row.odometer > 0 ? row.odometer.toLocaleString('pt-BR') : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-neutral-800 dark:text-neutral-100">
                        {row.liters > 0 ? `${row.liters.toFixed(2)} L` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {row.totalValue > 0
                          ? `R$ ${row.totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : '—'}
                      </td>

                      {/* Slot Foto Odômetro */}
                      <td className="px-3 py-2 text-center">
                        <label className="inline-flex flex-col items-center gap-1 cursor-pointer group">
                          {row.odometerPhotoPreview || row.odometerPhotoUrl ? (
                            <img
                              src={row.odometerPhotoPreview || row.odometerPhotoUrl}
                              alt="Odômetro"
                              className="w-12 h-9 object-cover rounded-lg border border-emerald-400 shadow-2xs group-hover:opacity-80"
                            />
                          ) : (
                            <span className="px-2 py-1 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-[10px] font-bold text-neutral-500 hover:border-cyan-500 hover:text-cyan-600 inline-flex items-center gap-1">
                              <Camera size={11} />
                              <span>Anexar</span>
                            </span>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleRowPhotoChange(row.rowKey, 'odometer', f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </td>

                      {/* Slot Foto Bomba */}
                      <td className="px-3 py-2 text-center">
                        <label className="inline-flex flex-col items-center gap-1 cursor-pointer group">
                          {row.pumpPhotoPreview || row.pumpPhotoUrl ? (
                            <img
                              src={row.pumpPhotoPreview || row.pumpPhotoUrl}
                              alt="Bomba"
                              className="w-12 h-9 object-cover rounded-lg border border-emerald-400 shadow-2xs group-hover:opacity-80"
                            />
                          ) : (
                            <span className="px-2 py-1 rounded-lg border border-dashed border-neutral-300 dark:border-neutral-700 text-[10px] font-bold text-neutral-500 hover:border-cyan-500 hover:text-cyan-600 inline-flex items-center gap-1">
                              <Camera size={11} />
                              <span>Anexar</span>
                            </span>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleRowPhotoChange(row.rowKey, 'pump', f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </td>

                      <td className="px-3 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {row.isValid ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-black">
                              OK
                            </span>
                          ) : (
                            <span
                              title={row.validationError}
                              className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 text-[10px] font-bold max-w-[140px] truncate"
                            >
                              {row.validationError}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={importing}
                            onClick={() => handleRemoveRow(row.rowKey)}
                            className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                            title="Remover linha"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {importErrors.length > 0 && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-4 space-y-1.5">
              <p className="text-xs font-black text-rose-800 dark:text-rose-300 m-0">
                Ocorrências na importação:
              </p>
              <ul className="m-0 pl-4 text-xs text-rose-700 dark:text-rose-300 space-y-0.5">
                {importErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/70 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            {progressText ||
              (rows.length > 0
                ? 'Cada linha válida será lançada na sequência oficial ADT-0001... com odômetro e média atualizados.'
                : 'Baixe o modelo ou envie sua planilha para começar.')}
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="h-10 px-4 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={importing || validRows.length === 0}
              onClick={() => {
                void handleImportAll();
              }}
              className="h-10 px-5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
            >
              {importing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              <span>
                {importing
                  ? 'Importando...'
                  : `Importar ${validRows.length} Adiantamento${validRows.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
