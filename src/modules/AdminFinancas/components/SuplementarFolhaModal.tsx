import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X,
  Upload,
  Plus,
  Trash2,
  Search,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Users,
  ArrowRightLeft,
  PlusCircle,
  RefreshCw,
  FileText,
  MinusCircle,
} from 'lucide-react';
import {
  ParsedInconsistenciaFolhaDocument,
  ParsedInconsistenciaFolhaItem,
  parseInconsistenciaFolhaPdf,
} from '../utils/fiorilliFichasParser';
import { showToast } from '../../../components/ui/Toast';
import type { ContabilidadeFicha } from '../ContabilidadeSuplementacao';

export interface FolhaOriginAllocation {
  id: string;
  fichaOrigem: string;
  valor: string;
}

export interface FolhaSuplementacaoRow {
  id: string;
  selected: boolean;
  ficha: string;
  codigoLocal: string;
  unidade: string;
  funcional: string;
  acaoDescricao: string;
  natureza: string;
  especificacao: string;
  fonteStn: string;
  complFonteStn: string;
  fonteResumo: string;
  valorInput: string;
  modo: 'anulacao' | 'direto';
  origens: FolhaOriginAllocation[];
}

export interface FolhaBatchCommitItem {
  ficha: string;
  valor: number;
  modo: 'anulacao' | 'direto';
  origens: Array<{ fichaOrigem: string; valor: number }>;
  meta: {
    codigoLocal: string;
    unidade: string;
    funcional: string;
    acaoDescricao: string;
    natureza: string;
    especificacao: string;
    fonteResumo: string;
  };
}

export interface FolhaBatchCommitPayload {
  action: 'suplementar' | 'negativar';
  referencia: string;
  decreto: string;
  data: string;
  exercicio?: number;
  itens: FolhaBatchCommitItem[];
}

interface SuplementarFolhaModalProps {
  isOpen: boolean;
  onClose: () => void;
  fichas: ContabilidadeFicha[];
  exercicio: number;
  institutionName?: string;
  userName?: string;
  defaultDecreto?: string;
  defaultData?: string;
  initialParsedDoc?: ParsedInconsistenciaFolhaDocument | null;
  onCommitBatch: (payload: FolhaBatchCommitPayload) => Promise<void>;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getSaldoFicha(f: ContabilidadeFicha): number {
  return Number((f.dotacaoAtual + f.totalSuplementado - f.totalDescontado).toFixed(2));
}

function normalizeFichaKey(raw: string): string {
  const trimmed = String(raw || '').trim();
  const stripped = trimmed.replace(/^0+/, '');
  return stripped || '0';
}

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatNumberPtBr(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatCurrencyInputPtBr(raw: string): string {
  const cleaned = raw.replace(/[^\d,]/g, '');
  if (!cleaned) return '';
  const commaIdx = cleaned.indexOf(',');
  const intRaw = commaIdx >= 0 ? cleaned.slice(0, commaIdx) : cleaned;
  const decRaw = commaIdx >= 0 ? cleaned.slice(commaIdx + 1).replace(/,/g, '').slice(0, 2) : null;
  if (!intRaw && decRaw === null) return '';
  const intNum = intRaw ? Number(intRaw) : 0;
  const intFormatted = Number.isFinite(intNum) ? intNum.toLocaleString('pt-BR') : intRaw;
  return decRaw !== null ? `${intFormatted},${decRaw}` : intFormatted;
}

function finalizeCurrencyInputPtBr(raw: string): string {
  const formatted = formatCurrencyInputPtBr(raw);
  if (!formatted) return '';
  if (!formatted.includes(',')) return `${formatted},00`;
  const [intPart, decPart = ''] = formatted.split(',');
  return `${intPart},${decPart.padEnd(2, '0').slice(0, 2)}`;
}

function parseCurrencyInputPtBr(raw: string): number {
  if (!raw) return 0;
  const normalized = raw.trim().replace(/\./g, '').replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function extractFonteTokens(fonteText: string): string[] {
  const matches = (fonteText || '').match(/\d\.\d{3}(?:\.\d{4})?/g) || [];
  const baseMatches = (fonteText || '').match(/\b[12]\.\d{3}\b/g) || [];
  return Array.from(new Set([...matches, ...baseMatches]));
}

function isFonteCompatible(targetFonte: string, originFonte: string): boolean {
  if (!targetFonte || !originFonte) return false;
  const targetTokens = extractFonteTokens(targetFonte);
  const originTokens = extractFonteTokens(originFonte);
  if (targetTokens.length === 0 || originTokens.length === 0) {
    return originFonte.includes(targetFonte.split(' ')[0]);
  }
  // Primeiro checa correspondência exata (ex: 1.540.1070), depois base STN (ex: 1.540 ou 1.500)
  return targetTokens.some((t) =>
    originTokens.some((o) => o === t || o.startsWith(t) || t.startsWith(o))
  );
}

function mapParsedItemToRow(
  item: ParsedInconsistenciaFolhaItem,
  hasBaseFichas: boolean
): FolhaSuplementacaoRow {
  return {
    id: generateUUID(),
    selected: true,
    ficha: item.ficha,
    codigoLocal: item.codigoLocal,
    unidade: item.unidade,
    funcional: item.funcional,
    acaoDescricao: item.acaoDescricao,
    natureza: item.natureza,
    especificacao: item.especificacao,
    fonteStn: item.fonteStn,
    complFonteStn: item.complFonteStn,
    fonteResumo: item.fonteResumo,
    valorInput: item.valorSuplementar > 0 ? formatNumberPtBr(item.valorSuplementar) : '',
    modo: hasBaseFichas ? 'anulacao' : 'direto',
    origens: [{ id: generateUUID(), fichaOrigem: '', valor: '' }],
  };
}

export const SuplementarFolhaModal: React.FC<SuplementarFolhaModalProps> = ({
  isOpen,
  onClose,
  fichas,
  exercicio,
  institutionName,
  userName,
  defaultDecreto = '',
  defaultData,
  initialParsedDoc,
  onCommitBatch,
}) => {
  const now = new Date();
  const [referencia, setReferencia] = useState<string>(
    `Folha de Pagamento - ${MONTH_NAMES[now.getMonth()]}/${exercicio}`
  );
  const [decreto, setDecreto] = useState<string>(defaultDecreto);
  const [dataLanc, setDataLanc] = useState<string>(defaultData || now.toISOString().slice(0, 10));
  const [docExercicio, setDocExercicio] = useState<number>(exercicio);
  const [docMunicipio, setDocMunicipio] = useState<string>('');
  const [rows, setRows] = useState<FolhaSuplementacaoRow[]>([]);
  const [fonteFilter, setFonteFilter] = useState<string>('todas');
  const [parsingPdf, setParsingPdf] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);

  // Picker de ficha de origem
  const [pickerContext, setPickerContext] = useState<{
    rowId: string;
    originId: string;
  } | null>(null);
  const [pickerSearch, setPickerSearch] = useState<string>('');

  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setConfirmClearAll(false);
      return;
    }
    if (defaultDecreto && !decreto) setDecreto(defaultDecreto);
    if (defaultData) setDataLanc(defaultData);
  }, [isOpen, defaultDecreto, defaultData]);

  useEffect(() => {
    if (initialParsedDoc && initialParsedDoc.itens.length > 0) {
      const hasPositiveBase = fichas.some((f) => getSaldoFicha(f) > 0);
      setRows(initialParsedDoc.itens.map((it) => mapParsedItemToRow(it, hasPositiveBase)));
      setDocExercicio(initialParsedDoc.exercicio || exercicio);
      setDocMunicipio(initialParsedDoc.municipio || '');
      setFonteFilter('todas');
    }
  }, [initialParsedDoc, exercicio]);

  const fichaByNormKey = useMemo(() => {
    const map = new Map<string, ContabilidadeFicha>();
    for (const f of fichas) {
      map.set(normalizeFichaKey(f.ficha), f);
    }
    return map;
  }, [fichas]);

  // Total já alocado por ficha de origem em todas as linhas selecionadas (para evitar estourar saldo)
  const allocatedByOrigin = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      if (!r.selected || r.modo !== 'anulacao') continue;
      for (const orig of r.origens) {
        if (!orig.fichaOrigem) continue;
        const val = parseCurrencyInputPtBr(orig.valor);
        if (val <= 0) continue;
        const k = normalizeFichaKey(orig.fichaOrigem);
        map.set(k, Number(((map.get(k) || 0) + val).toFixed(2)));
      }
    }
    return map;
  }, [rows]);

  // Resumo por Fonte STN
  const fonteSummary = useMemo(() => {
    const map = new Map<string, { fonte: string; count: number; total: number }>();
    for (const r of rows) {
      if (!r.selected) continue;
      const key = r.fonteResumo || r.fonteStn || 'Sem Fonte';
      const val = parseCurrencyInputPtBr(r.valorInput);
      const existing = map.get(key) || { fonte: key, count: 0, total: 0 };
      existing.count += 1;
      existing.total = Number((existing.total + val).toFixed(2));
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.fonte.localeCompare(b.fonte, 'pt-BR'));
  }, [rows]);

  // Totais gerais do lote
  const stats = useMemo(() => {
    let selectedCount = 0;
    let totalNecessario = 0;
    let totalCoberto = 0;
    let fullyCoveredCount = 0;

    for (const r of rows) {
      if (!r.selected) continue;
      const val = parseCurrencyInputPtBr(r.valorInput);
      if (val <= 0) continue;
      selectedCount += 1;
      totalNecessario = Number((totalNecessario + val).toFixed(2));

      if (r.modo === 'direto') {
        totalCoberto = Number((totalCoberto + val).toFixed(2));
        fullyCoveredCount += 1;
      } else {
        const coveredRow = r.origens.reduce((acc, o) => {
          if (!o.fichaOrigem) return acc;
          return acc + parseCurrencyInputPtBr(o.valor);
        }, 0);
        totalCoberto = Number((totalCoberto + coveredRow).toFixed(2));
        if (coveredRow + 0.001 >= val) {
          fullyCoveredCount += 1;
        }
      }
    }

    return {
      selectedCount,
      totalNecessario,
      totalCoberto,
      faltaCobrir: Number(Math.max(0, totalNecessario - totalCoberto).toFixed(2)),
      fullyCoveredCount,
    };
  }, [rows]);

  const visibleRows = useMemo(() => {
    if (fonteFilter === 'todas') return rows;
    return rows.filter((r) => (r.fonteResumo || r.fonteStn || 'Sem Fonte') === fonteFilter);
  }, [rows, fonteFilter]);

  if (!isOpen) return null;

  const handleUploadFolhaPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsingPdf(true);
    try {
      const parsed = await parseInconsistenciaFolhaPdf(file);
      if (!parsed.itens || parsed.itens.length === 0) {
        showToast(
          'Nenhuma ficha de inconsistência foi encontrada neste PDF. Verifique se é o relatório "Inconsistência de Saldo das Fichas" do Fiorilli.',
          'warning'
        );
        return;
      }
      const hasPositiveBase = fichas.some((f) => getSaldoFicha(f) > 0);
      setRows(parsed.itens.map((it) => mapParsedItemToRow(it, hasPositiveBase)));
      setDocExercicio(parsed.exercicio || exercicio);
      setDocMunicipio(parsed.municipio || '');
      setFonteFilter('todas');
      setConfirmClearAll(false);
      showToast(
        `${parsed.itens.length} ficha(s) da folha carregadas (${formatBRL(parsed.totalSuplementar)})!`,
        'success'
      );
    } catch (err: unknown) {
      console.error('[SuplementarFolha] Erro ao ler PDF:', err);
      showToast(
        `Erro ao ler PDF da folha: ${err instanceof Error ? err.message : 'arquivo inválido.'}`,
        'error'
      );
    } finally {
      setParsingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const handleClearAllRows = () => {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      return;
    }
    const count = rows.length;
    setRows([]);
    setFonteFilter('todas');
    setDocMunicipio('');
    setPickerContext(null);
    setConfirmClearAll(false);
    showToast(`${count} ficha(s) da folha removidas da lista.`, 'info');
  };

  const handleAddManualRow = () => {
    setConfirmClearAll(false);
    const hasPositiveBase = fichas.some((f) => getSaldoFicha(f) > 0);
    setRows((prev) => [
      ...prev,
      {
        id: generateUUID(),
        selected: true,
        ficha: '',
        codigoLocal: '',
        unidade: '',
        funcional: '',
        acaoDescricao: '',
        natureza: '3.1.90.00.00',
        especificacao: 'APLICAÇÕES DIRETAS',
        fonteStn: '1.500',
        complFonteStn: '',
        fonteResumo: '1.500',
        valorInput: '',
        modo: hasPositiveBase ? 'anulacao' : 'direto',
        origens: [{ id: generateUUID(), fichaOrigem: '', valor: '' }],
      },
    ]);
  };

  const updateRow = (rowId: string, updater: (r: FolhaSuplementacaoRow) => FolhaSuplementacaoRow) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? updater(r) : r)));
  };

  const setAllModo = (modo: 'anulacao' | 'direto') => {
    setRows((prev) => prev.map((r) => ({ ...r, modo })));
  };

  const buildCommitItems = (action: 'suplementar' | 'negativar'): FolhaBatchCommitItem[] | null => {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      showToast('Selecione ao menos uma ficha da folha.', 'warning');
      return null;
    }

    const itens: FolhaBatchCommitItem[] = [];
    for (const r of selectedRows) {
      const cleanFicha = r.ficha.trim();
      if (!cleanFicha) {
        showToast('Existe uma linha selecionada sem número de ficha.', 'warning');
        return null;
      }
      const formattedFicha =
        /^\d+$/.test(cleanFicha) && cleanFicha.length < 3 ? cleanFicha.padStart(3, '0') : cleanFicha;
      const valor = parseCurrencyInputPtBr(r.valorInput);
      if (valor <= 0) {
        showToast(`Informe um valor maior que zero para a Ficha ${formattedFicha}.`, 'warning');
        return null;
      }

      if (action === 'suplementar' && r.modo === 'anulacao') {
        const validOrigens = r.origens
          .map((o) => ({
            fichaOrigem: o.fichaOrigem.trim(),
            valor: parseCurrencyInputPtBr(o.valor),
          }))
          .filter((o) => o.fichaOrigem && o.valor > 0);

        if (validOrigens.length === 0) {
          showToast(
            `Ficha ${formattedFicha}: escolha ao menos uma ficha de origem ou mude para "Crédito Direto".`,
            'warning'
          );
          return null;
        }
        for (const o of validOrigens) {
          if (normalizeFichaKey(o.fichaOrigem) === normalizeFichaKey(formattedFicha)) {
            showToast(
              `Ficha ${formattedFicha}: a ficha de origem não pode ser igual à ficha da folha.`,
              'warning'
            );
            return null;
          }
        }

        itens.push({
          ficha: formattedFicha,
          valor,
          modo: 'anulacao',
          origens: validOrigens,
          meta: {
            codigoLocal: r.codigoLocal,
            unidade: r.unidade,
            funcional: r.funcional,
            acaoDescricao: r.acaoDescricao,
            natureza: r.natureza,
            especificacao: r.especificacao,
            fonteResumo: r.fonteResumo || r.fonteStn,
          },
        });
      } else {
        itens.push({
          ficha: formattedFicha,
          valor,
          modo: 'direto',
          origens: [],
          meta: {
            codigoLocal: r.codigoLocal,
            unidade: r.unidade,
            funcional: r.funcional,
            acaoDescricao: r.acaoDescricao,
            natureza: r.natureza,
            especificacao: r.especificacao,
            fonteResumo: r.fonteResumo || r.fonteStn,
          },
        });
      }
    }

    return itens;
  };

  const handleSubmit = async (action: 'suplementar' | 'negativar') => {
    const itens = buildCommitItems(action);
    if (!itens || itens.length === 0) return;

    setSaving(true);
    try {
      await onCommitBatch({
        action,
        referencia: referencia.trim() || 'Suplementação da Folha',
        decreto: decreto.trim(),
        data: dataLanc || new Date().toISOString().slice(0, 10),
        exercicio: docExercicio || exercicio,
        itens,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handlePrintMapaFolha = () => {
    const selectedRows = rows.filter((r) => r.selected && r.ficha.trim() && parseCurrencyInputPtBr(r.valorInput) > 0);
    if (selectedRows.length === 0) {
      showToast('Não há fichas selecionadas para imprimir o mapa da folha.', 'warning');
      return;
    }

    const win = window.open('', '_blank', 'width=1120,height=780');
    if (!win) {
      showToast('Permita pop-ups para imprimir o mapa da folha.', 'warning');
      return;
    }

    const dataBr = dataLanc ? dataLanc.split('-').reverse().join('/') : new Date().toLocaleDateString('pt-BR');
    const origensConsolidadas = new Map<
      string,
      { fichaOrigem: string; desc: string; fonte: string; totalRetirado: number; destinos: string[] }
    >();

    const rowsHtml = selectedRows
      .map((r, idx) => {
        const val = parseCurrencyInputPtBr(r.valorInput);
        let origemLabel = '<span style="color:#047857;font-weight:700">Crédito Direto (Excesso/Superávit)</span>';
        if (r.modo === 'anulacao') {
          const validOrig = r.origens.filter((o) => o.fichaOrigem && parseCurrencyInputPtBr(o.valor) > 0);
          if (validOrig.length > 0) {
            origemLabel = validOrig
              .map((o) => {
                const v = parseCurrencyInputPtBr(o.valor);
                const fObj = fichaByNormKey.get(normalizeFichaKey(o.fichaOrigem));
                const existing = origensConsolidadas.get(o.fichaOrigem) || {
                  fichaOrigem: o.fichaOrigem,
                  desc: fObj?.acaoDescricao || fObj?.orgao || '—',
                  fonte: fObj?.fonteRecurso || '—',
                  totalRetirado: 0,
                  destinos: [],
                };
                existing.totalRetirado = Number((existing.totalRetirado + v).toFixed(2));
                existing.destinos.push(`Ficha ${r.ficha} (${formatBRL(v)})`);
                origensConsolidadas.set(o.fichaOrigem, existing);
                return `<strong>Ficha ${o.fichaOrigem}</strong> (${formatBRL(v)})`;
              })
              .join('<br/>');
          } else {
            origemLabel = '<span style="color:#d97706;font-weight:700">Origem a definir</span>';
          }
        }

        return `
          <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'}">
            <td style="text-align:center;font-weight:800;color:#4338ca">Ficha ${r.ficha}</td>
            <td>
              <strong>${r.acaoDescricao || r.especificacao || 'Folha de Pagamento'}</strong>
              <div style="font-size:10px;color:#64748b">
                ${[r.codigoLocal, r.unidade, r.funcional].filter(Boolean).join(' • ')}
              </div>
              <div style="font-size:10px;color:#6d28d9;font-family:monospace">
                ${[r.natureza, r.especificacao].filter(Boolean).join(' - ')}
              </div>
            </td>
            <td style="font-family:monospace;font-size:10.5px;font-weight:700;text-align:center">${r.fonteResumo || r.fonteStn || '—'}</td>
            <td class="num" style="color:#047857">+ ${formatBRL(val)}</td>
            <td style="font-size:10.5px">${origemLabel}</td>
          </tr>
        `;
      })
      .join('');

    const origList = Array.from(origensConsolidadas.values()).sort((a, b) =>
      a.fichaOrigem.localeCompare(b.fichaOrigem, 'pt-BR', { numeric: true })
    );
    const totalRetiradoOrigens = origList.reduce((acc, o) => acc + o.totalRetirado, 0);

    const origensHtml =
      origList.length > 0
        ? `
        <h2 style="font-size:12px;text-transform:uppercase;margin:16px 0 6px;color:#1e293b;border-left:4px solid #be123c;padding-left:8px;">
          Resumo Consolidado de Anulações (Fichas de Origem)
        </h2>
        <table>
          <thead>
            <tr>
              <th style="width:90px;text-align:center">Ficha Origem</th>
              <th>Projeto/Atividade</th>
              <th style="width:150px">Fonte</th>
              <th>Destinada para (Folha)</th>
              <th style="width:130px;text-align:right">Total Anulado (-)</th>
            </tr>
          </thead>
          <tbody>
            ${origList
              .map(
                (o) => `
              <tr>
                <td style="text-align:center;font-weight:800;color:#be123c">Ficha ${o.fichaOrigem}</td>
                <td>${o.desc}</td>
                <td style="font-family:monospace;font-size:10px">${o.fonte}</td>
                <td style="font-size:10px">${o.destinos.join(' • ')}</td>
                <td class="num" style="color:#be123c">- ${formatBRL(o.totalRetirado)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
          <tfoot>
            <tr style="background:#f1f5f9">
              <td colspan="4" style="text-align:right;font-weight:800">TOTAL ANULADO DAS ORIGENS:</td>
              <td class="num" style="color:#be123c">- ${formatBRL(totalRetiradoOrigens)}</td>
            </tr>
          </tfoot>
        </table>
      `
        : '';

    const fonteSummaryHtml = fonteSummary
      .map(
        (fs) =>
          `<div class="card"><div class="lbl">Fonte ${fs.fonte} (${fs.count} ficha${fs.count > 1 ? 's' : ''})</div><div class="val">${formatBRL(fs.total)}</div></div>`
      )
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Mapa de Suplementação da Folha — ${referencia}</title>
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 14px; }
          .header { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
          h1 { font-size: 16px; margin: 2px 0; }
          .cards { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
          .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 7px 11px; background: #f8fafc; min-width: 150px; }
          .card .lbl { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; }
          .card .val { font-size: 13px; font-weight: 800; margin-top: 2px; font-variant-numeric: tabular-nums; }
          table { width: 100%; border-collapse: collapse; margin-top: 4px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: middle; }
          th { background: #1e293b; color: #fff; font-size: 9.5px; text-transform: uppercase; }
          .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; }
          .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 32px; padding: 0 24px; page-break-inside: avoid; }
          .sig { border-top: 1px solid #334155; padding-top: 6px; text-align: center; font-size: 10px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div style="font-size:10px;font-weight:700;color:#475569;text-transform:uppercase">${docMunicipio || institutionName || 'CONTABILIDADE MUNICIPAL'}</div>
            <h1>Mapa de Suplementação da Folha de Pagamento</h1>
            <div>Referência: <strong>${referencia}</strong> &bull; Exercício: <strong>${docExercicio}</strong> &bull; Data: <strong>${dataBr}</strong> ${decreto ? `&bull; Decreto: <strong>${decreto}</strong>` : ''}</div>
          </div>
          <div style="text-align:right;font-size:10px;color:#64748b">
            Emitido em ${new Date().toLocaleDateString('pt-BR')}<br/>
            Responsável: ${userName || 'Contabilidade'}
          </div>
        </div>

        <div class="cards">
          <div class="card" style="background:#eef2ff;border-color:#c7d2fe"><div class="lbl">Total Geral Folha (${stats.selectedCount} fichas)</div><div class="val" style="color:#4338ca">${formatBRL(stats.totalNecessario)}</div></div>
          ${fonteSummaryHtml}
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:76px;text-align:center">Ficha</th>
              <th>Unidade / Funcional / Natureza</th>
              <th style="width:105px;text-align:center">Fonte STN</th>
              <th style="width:125px;text-align:right">Suplementar (+)</th>
              <th style="width:240px">Origem / Cobertura</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr style="background:#f1f5f9">
              <td colspan="3" style="text-align:right;font-weight:800">TOTAL A SUPLEMENTAR NA FOLHA (${selectedRows.length} FICHAS):</td>
              <td class="num" style="color:#047857">+ ${formatBRL(stats.totalNecessario)}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>

        ${origensHtml}

        <div class="signatures">
          <div class="sig">Contabilidade / Responsável Técnico</div>
          <div class="sig">Departamento de Pessoal / Controle Interno</div>
        </div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  // Contexto ativo do Picker de Origem
  const activePickerRow = pickerContext ? rows.find((r) => r.id === pickerContext.rowId) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-2 sm:p-4 print:hidden">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 max-w-6xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* HEADER */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-neutral-800 flex flex-wrap items-start justify-between gap-3 bg-gradient-to-r from-emerald-50/70 via-white to-indigo-50/50 dark:from-emerald-950/30 dark:via-neutral-900 dark:to-indigo-950/20">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Users size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  Suplementação da Folha de Pagamento
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                  Incorporação Folha
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                Importe o PDF <strong>Inconsistência de Saldo das Fichas</strong> (Fiorilli) ou adicione fichas manualmente para suplementar a folha em lote.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={pdfInputRef}
              type="file"
              accept=".pdf"
              onChange={handleUploadFolhaPdf}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => pdfInputRef.current?.click()}
              disabled={parsingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              {parsingPdf ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}
              <span>{parsingPdf ? 'Lendo PDF...' : 'Importar PDF da Folha'}</span>
            </button>

            <button
              type="button"
              onClick={handleAddManualRow}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-slate-50 dark:hover:bg-neutral-700 text-slate-700 dark:text-neutral-200 text-xs font-bold transition-colors"
            >
              <Plus size={14} />
              <span>Adicionar Ficha</span>
            </button>

            {rows.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllRows}
                onBlur={() => setConfirmClearAll(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                  confirmClearAll
                    ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600 shadow-sm'
                    : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                }`}
                title="Remover todas as fichas carregadas da lista da folha"
              >
                <Trash2 size={14} />
                <span>{confirmClearAll ? `Confirmar (${rows.length})?` : 'Excluir Todos'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-neutral-800"
              title="Fechar"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* CORPO */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* METADADOS DO LOTE */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs bg-slate-50 dark:bg-neutral-800/50 p-3.5 rounded-xl border border-slate-200 dark:border-neutral-800">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                Referência / Competência da Folha
              </label>
              <input
                type="text"
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                placeholder="Ex: Folha de Pagamento - Dezembro/2026"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-semibold text-slate-800 dark:text-white"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                Nº do Decreto / Documento
              </label>
              <input
                type="text"
                value={decreto}
                onChange={(e) => setDecreto(e.target.value)}
                placeholder="Ex: Dec. 024/2026"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-semibold text-slate-800 dark:text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-black uppercase text-slate-500 mb-1">
                Data do Lançamento
              </label>
              <input
                type="date"
                value={dataLanc}
                onChange={(e) => setDataLanc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 font-semibold text-slate-800 dark:text-white"
              />
            </div>
          </div>

          {rows.length === 0 ? (
            /* ESTADO VAZIO */
            <div className="border-2 border-dashed border-slate-200 dark:border-neutral-700 rounded-2xl p-10 text-center space-y-3 bg-slate-50/50 dark:bg-neutral-950/30">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <FileText size={28} />
              </div>
              <h5 className="text-base font-black text-slate-800 dark:text-white">
                Envie o PDF de Inconsistência de Saldo das Fichas (Folha)
              </h5>
              <p className="text-xs text-slate-500 dark:text-neutral-400 max-w-lg mx-auto">
                O sistema lê automaticamente todas as fichas insuficientes do relatório Fiorilli (ex: Fichas 70, 71, 82, 84, 85, 127...), identifica cada <strong>Fonte STN / Complemento</strong> e o valor exato a suplementar.
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  disabled={parsingPdf}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                >
                  <Upload size={15} />
                  <span>Selecionar PDF da Folha</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddManualRow}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-slate-700 dark:text-neutral-200 text-xs font-bold"
                >
                  <Plus size={15} />
                  <span>Lançar Manualmente</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* CARDS DE RESUMO */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-neutral-800/60 border border-slate-200 dark:border-neutral-700">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Fichas da Folha</div>
                  <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {stats.selectedCount} <span className="text-xs font-semibold text-slate-400">de {rows.length}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {stats.fullyCoveredCount} coberta(s) 100%
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50">
                  <div className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">
                    Total Necessário (Folha)
                  </div>
                  <div className="text-lg font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                    {formatBRL(stats.totalNecessario)}
                  </div>
                  <div className="text-[10px] text-indigo-600/80 dark:text-indigo-300/70">
                    Soma das fichas selecionadas
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50">
                  <div className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                    Total Coberto
                  </div>
                  <div className="text-lg font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {formatBRL(stats.totalCoberto)}
                  </div>
                  <div className="text-[10px] text-emerald-600/80 dark:text-emerald-300/70">
                    Origens + Crédito Direto
                  </div>
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    stats.faltaCobrir > 0.001
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50'
                      : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase text-slate-500">Falta Cobrir</div>
                  <div
                    className={`text-lg font-black tabular-nums ${
                      stats.faltaCobrir > 0.001
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {formatBRL(stats.faltaCobrir)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {stats.faltaCobrir <= 0.001 ? 'Pronto para lançar!' : 'Defina as origens abaixo'}
                  </div>
                </div>
              </div>

              {/* RESUMO POR FONTE STN + AÇÕES EM LOTE */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFonteFilter('todas')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      fonteFilter === 'todas'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                        : 'bg-white dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 border-slate-200 dark:border-neutral-700 hover:bg-slate-50'
                    }`}
                  >
                    Todas as Fontes ({rows.length})
                  </button>
                  {fonteSummary.map((fs) => (
                    <button
                      key={fs.fonte}
                      type="button"
                      onClick={() => setFonteFilter(fonteFilter === fs.fonte ? 'todas' : fs.fonte)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        fonteFilter === fs.fonte
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100'
                      }`}
                    >
                      <span className="font-mono">{fs.fonte}</span> • {formatBRL(fs.total)} ({fs.count})
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllModo('anulacao')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-neutral-800 hover:bg-indigo-100 text-slate-700 dark:text-neutral-200 transition-colors"
                    title="Definir todas as fichas como Anulação de Origem"
                  >
                    Todas: Anulação
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllModo('direto')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-neutral-800 hover:bg-emerald-100 text-slate-700 dark:text-neutral-200 transition-colors"
                    title="Definir todas as fichas como Crédito Direto (Excesso/Superávit)"
                  >
                    Todas: Crédito Direto
                  </button>
                </div>
              </div>

              {/* LISTA DE FICHAS DA FOLHA */}
              <div className="space-y-3">
                {visibleRows.map((row) => {
                  const baseFicha = row.ficha ? fichaByNormKey.get(normalizeFichaKey(row.ficha)) : undefined;
                  const saldoBase = baseFicha ? getSaldoFicha(baseFicha) : null;
                  const valorRow = parseCurrencyInputPtBr(row.valorInput);
                  const totalOrigRow =
                    row.modo === 'direto'
                      ? valorRow
                      : row.origens.reduce(
                          (acc, o) => (o.fichaOrigem ? acc + parseCurrencyInputPtBr(o.valor) : acc),
                          0
                        );
                  const faltaRow = Number(Math.max(0, valorRow - totalOrigRow).toFixed(2));
                  const isCovered = valorRow > 0 && faltaRow <= 0.001;

                  return (
                    <div
                      key={row.id}
                      className={`rounded-xl border p-3.5 transition-all ${
                        !row.selected
                          ? 'opacity-55 bg-slate-50 dark:bg-neutral-900 border-slate-200 dark:border-neutral-800'
                          : isCovered
                          ? 'bg-emerald-50/30 dark:bg-emerald-950/15 border-emerald-200 dark:border-emerald-900/60'
                          : 'bg-white dark:bg-neutral-900 border-slate-200 dark:border-neutral-800'
                      }`}
                    >
                      {/* LINHA SUPERIOR DA FICHA */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              updateRow(row.id, (prev) => ({ ...prev, selected: e.target.checked }))
                            }
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {row.acaoDescricao ? (
                                <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-black text-xs">
                                  Ficha {row.ficha}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  value={row.ficha}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    const matched = fichaByNormKey.get(normalizeFichaKey(val));
                                    updateRow(row.id, (prev) => ({
                                      ...prev,
                                      ficha: val,
                                      codigoLocal: matched?.cloc || prev.codigoLocal,
                                      unidade: matched?.orgao || prev.unidade,
                                      acaoDescricao: matched?.acaoDescricao || prev.acaoDescricao,
                                      natureza: matched?.categoria || prev.natureza,
                                      especificacao: matched?.especificacao || prev.especificacao,
                                      fonteResumo: matched?.fonteRecurso || prev.fonteResumo,
                                    }));
                                  }}
                                  placeholder="Nº Ficha"
                                  className="w-24 px-2 py-0.5 rounded-md border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 font-black text-xs text-indigo-800 dark:text-indigo-200"
                                />
                              )}

                              <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                                {row.acaoDescricao || baseFicha?.acaoDescricao || 'Folha de Pagamento'}
                              </span>

                              {row.fonteResumo && (
                                <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-mono text-[10px] font-bold">
                                  Fonte STN: {row.fonteResumo}
                                </span>
                              )}

                              {baseFicha ? (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                                    (saldoBase || 0) < 0
                                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                      : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300'
                                  }`}
                                >
                                  Saldo na Base: {formatBRL(saldoBase || 0)}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                                  Nova ficha (será cadastrada)
                                </span>
                              )}

                              {row.selected && isCovered && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-black">
                                  <CheckCircle2 size={11} />
                                  Coberta
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
                              {(row.codigoLocal || row.unidade) && (
                                <span>
                                  {[row.codigoLocal, row.unidade].filter(Boolean).join(' - ')}
                                </span>
                              )}
                              {row.funcional && <span className="font-mono">{row.funcional}</span>}
                              {row.natureza && (
                                <span className="font-mono text-violet-700 dark:text-violet-300 font-semibold">
                                  {row.natureza}
                                  {row.especificacao ? ` (${row.especificacao})` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* VALOR + MODO + REMOVER */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="w-36">
                            <label className="block text-[9px] font-bold uppercase text-slate-400 mb-0.5">
                              Valor Folha (R$)
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.valorInput}
                              onChange={(e) =>
                                updateRow(row.id, (prev) => ({
                                  ...prev,
                                  valorInput: formatCurrencyInputPtBr(e.target.value),
                                }))
                              }
                              onBlur={() =>
                                updateRow(row.id, (prev) => ({
                                  ...prev,
                                  valorInput: finalizeCurrencyInputPtBr(prev.valorInput),
                                }))
                              }
                              placeholder="0,00"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-800 text-xs font-black text-right text-slate-900 dark:text-white tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block text-[9px] font-bold uppercase text-slate-400 mb-0.5">
                              Modalidade
                            </label>
                            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-neutral-800 p-0.5">
                              <button
                                type="button"
                                onClick={() => updateRow(row.id, (prev) => ({ ...prev, modo: 'anulacao' }))}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                                  row.modo === 'anulacao'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-neutral-300'
                                }`}
                              >
                                <ArrowRightLeft size={11} />
                                <span>Anulação</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => updateRow(row.id, (prev) => ({ ...prev, modo: 'direto' }))}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                                  row.modo === 'direto'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-neutral-300'
                                }`}
                              >
                                <PlusCircle size={11} />
                                <span>Direto</span>
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setRows((prev) => prev.filter((item) => item.id !== row.id))}
                            className="mt-3 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Remover ficha da lista"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* SEÇÃO DE FICHAS DE ORIGEM (QUANDO ANULAÇÃO) */}
                      {row.selected && row.modo === 'anulacao' && (
                        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-neutral-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                              Retirar saldo de (Anulação):
                              {faltaRow > 0.001 && (
                                <span className="ml-2 text-amber-600 dark:text-amber-400">
                                  • Falta alocar {formatBRL(faltaRow)}
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(row.id, (prev) => ({
                                  ...prev,
                                  origens: [
                                    ...prev.origens,
                                    { id: generateUUID(), fichaOrigem: '', valor: '' },
                                  ],
                                }))
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold"
                            >
                              <Plus size={11} />
                              <span>Mais uma origem</span>
                            </button>
                          </div>

                          {row.origens.map((orig) => {
                            const origObj = orig.fichaOrigem
                              ? fichaByNormKey.get(normalizeFichaKey(orig.fichaOrigem))
                              : undefined;
                            const origSaldoBase = origObj ? getSaldoFicha(origObj) : null;
                            const origValNum = parseCurrencyInputPtBr(orig.valor);
                            const totalAllocatedThisOrigin = origObj
                              ? allocatedByOrigin.get(normalizeFichaKey(origObj.ficha)) || 0
                              : 0;
                            const saldoRestanteAposLote =
                              origSaldoBase !== null
                                ? Number((origSaldoBase - totalAllocatedThisOrigin).toFixed(2))
                                : null;
                            const fonteOk =
                              !row.fonteResumo ||
                              !origObj?.fonteRecurso ||
                              isFonteCompatible(row.fonteResumo, origObj.fonteRecurso);

                            return (
                              <div
                                key={orig.id}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50/80 dark:bg-neutral-800/40 p-2 rounded-lg border border-slate-200/80 dark:border-neutral-800 text-xs"
                              >
                                <div className="sm:col-span-6 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPickerContext({ rowId: row.id, originId: orig.id });
                                      setPickerSearch('');
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-left flex items-center justify-between gap-2 hover:border-indigo-400 transition-colors"
                                  >
                                    {origObj ? (
                                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-black text-[10px] shrink-0">
                                          Ficha {origObj.ficha}
                                        </span>
                                        <span className="font-semibold text-slate-800 dark:text-neutral-100 truncate text-[11px]">
                                          {origObj.acaoDescricao || origObj.especificacao}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-[11px] font-bold text-slate-400">
                                        Escolher Ficha de Origem (Saldo Positivo)...
                                      </span>
                                    )}
                                    <span className="text-[10px] font-bold text-indigo-600 shrink-0">
                                      Selecionar
                                    </span>
                                  </button>

                                  {origObj && (
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px]">
                                      <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-mono font-bold">
                                        Fonte: {origObj.fonteRecurso || '—'}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded font-black tabular-nums ${
                                          (saldoRestanteAposLote ?? 0) < -0.001
                                            ? 'bg-red-600 text-white'
                                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200'
                                        }`}
                                      >
                                        Restante pós-folha: {formatBRL(saldoRestanteAposLote ?? 0)}
                                      </span>
                                      {!fonteOk && (
                                        <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                                          <AlertTriangle size={10} />
                                          Fonte diferente ({row.fonteResumo})
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <div className="sm:col-span-4">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={orig.valor}
                                    onChange={(e) =>
                                      updateRow(row.id, (prev) => ({
                                        ...prev,
                                        origens: prev.origens.map((o) =>
                                          o.id === orig.id
                                            ? { ...o, valor: formatCurrencyInputPtBr(e.target.value) }
                                            : o
                                        ),
                                      }))
                                    }
                                    onBlur={() =>
                                      updateRow(row.id, (prev) => ({
                                        ...prev,
                                        origens: prev.origens.map((o) =>
                                          o.id === orig.id
                                            ? { ...o, valor: finalizeCurrencyInputPtBr(o.valor) }
                                            : o
                                        ),
                                      }))
                                    }
                                    placeholder="Valor a retirar (0,00)"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-black text-right tabular-nums"
                                  />
                                </div>

                                <div className="sm:col-span-2 flex items-center justify-end gap-1">
                                  {faltaRow > 0.001 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const sugestao = Number((origValNum + faltaRow).toFixed(2));
                                        updateRow(row.id, (prev) => ({
                                          ...prev,
                                          origens: prev.origens.map((o) =>
                                            o.id === orig.id
                                              ? { ...o, valor: formatNumberPtBr(sugestao) }
                                              : o
                                          ),
                                        }));
                                      }}
                                      className="px-2 py-1 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-black"
                                      title="Preencher o valor restante desta ficha da folha"
                                    >
                                      Completar
                                    </button>
                                  )}
                                  {row.origens.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateRow(row.id, (prev) => ({
                                          ...prev,
                                          origens: prev.origens.filter((o) => o.id !== orig.id),
                                        }))
                                      }
                                      className="p-1 text-rose-500 hover:bg-rose-50 rounded-md"
                                      title="Remover origem"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* FOOTER */}
        <div className="p-4 border-t border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {rows.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handlePrintMapaFolha}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-slate-50 dark:hover:bg-neutral-700 text-xs font-bold text-slate-700 dark:text-neutral-200"
                >
                  <Printer size={14} />
                  <span>Imprimir Mapa da Folha</span>
                </button>
                <button
                  type="button"
                  disabled={saving || stats.selectedCount === 0}
                  onClick={() => handleSubmit('negativar')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-40"
                  title="Lança os valores como desconto nas fichas para marcá-las em Sinal Vermelho e cobrir depois"
                >
                  <MinusCircle size={14} />
                  <span>Lançar como Déficit</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-slate-600 dark:text-neutral-300"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving || stats.selectedCount === 0}
              onClick={() => handleSubmit('suplementar')}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm disabled:opacity-40"
            >
              <CheckCircle2 size={15} />
              <span>
                {saving
                  ? 'Salvando...'
                  : `Confirmar Suplementação da Folha (${stats.selectedCount})`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* POPUP DE SELEÇÃO DE FICHA DE ORIGEM */}
      {pickerContext && activePickerRow && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-2 sm:p-4"
          onClick={() => setPickerContext(null)}
        >
          <div
            className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200 dark:border-neutral-800 max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-base font-black text-slate-900 dark:text-white">
                  Escolher Ficha de Origem (Saldo Positivo)
                </h5>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Para suplementar a <strong>Ficha {activePickerRow.ficha}</strong> ({activePickerRow.acaoDescricao || 'Folha'}) • Fonte STN:{' '}
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                    {activePickerRow.fonteResumo || activePickerRow.fonteStn || 'Não informada'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerContext(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-800/60">
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Buscar ficha de origem por número, ação, órgão ou fonte (ex: 1.540, 1.500)..."
                  className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800">
              {(() => {
                const q = pickerSearch.trim().toLowerCase();
                const targetFonte = activePickerRow.fonteResumo || activePickerRow.fonteStn;
                const list = fichas
                  .filter(
                    (f) =>
                      normalizeFichaKey(f.ficha) !== normalizeFichaKey(activePickerRow.ficha) &&
                      getSaldoFicha(f) > 0
                  )
                  .filter((f) => {
                    if (!q) return true;
                    return (
                      f.ficha.toLowerCase().includes(q) ||
                      (f.acaoDescricao || '').toLowerCase().includes(q) ||
                      (f.orgao || '').toLowerCase().includes(q) ||
                      (f.fonteRecurso || '').toLowerCase().includes(q) ||
                      (f.categoria || '').toLowerCase().includes(q)
                    );
                  })
                  .sort((a, b) => {
                    const aCompat = isFonteCompatible(targetFonte, a.fonteRecurso || '') ? 0 : 1;
                    const bCompat = isFonteCompatible(targetFonte, b.fonteRecurso || '') ? 0 : 1;
                    if (aCompat !== bCompat) return aCompat - bCompat;
                    return a.ficha.localeCompare(b.ficha, 'pt-BR', { numeric: true });
                  });

                if (list.length === 0) {
                  return (
                    <div className="p-8 text-center text-sm text-slate-400">
                      Nenhuma ficha com saldo positivo encontrada. Importe o PDF de Fichas da Despesa ou use o modo <strong>Crédito Direto</strong>.
                    </div>
                  );
                }

                return list.map((f) => {
                  const saldoBaseF = getSaldoFicha(f);
                  const jaAlocado = allocatedByOrigin.get(normalizeFichaKey(f.ficha)) || 0;
                  const saldoDisp = Number((saldoBaseF - jaAlocado).toFixed(2));
                  const isCompat = isFonteCompatible(targetFonte, f.fonteRecurso || '');

                  return (
                    <button
                      key={f.ficha}
                      type="button"
                      onClick={() => {
                        const rowVal = parseCurrencyInputPtBr(activePickerRow.valorInput);
                        const coveredOther = activePickerRow.origens.reduce((acc, o) => {
                          if (o.id === pickerContext.originId || !o.fichaOrigem) return acc;
                          return acc + parseCurrencyInputPtBr(o.valor);
                        }, 0);
                        const needed = Math.max(0, Number((rowVal - coveredOther).toFixed(2)));
                        const autoFill =
                          needed > 0 && saldoDisp > 0
                            ? formatNumberPtBr(Math.min(needed, saldoDisp))
                            : '';

                        updateRow(pickerContext.rowId, (prev) => ({
                          ...prev,
                          origens: prev.origens.map((o) =>
                            o.id === pickerContext.originId
                              ? {
                                  ...o,
                                  fichaOrigem: f.ficha,
                                  valor: o.valor ? o.valor : autoFill,
                                }
                              : o
                          ),
                        }));
                        setPickerContext(null);
                      }}
                      className="w-full px-4 py-3 text-left hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isCompat && (
                            <span
                              className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black"
                              title="Mesma Fonte STN"
                            >
                              ★ Mesma Fonte
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-black text-xs">
                            Ficha {f.ficha}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                            {f.acaoDescricao || f.especificacao}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
                          <span>{f.orgao}</span>
                          <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                            Fonte: {f.fonteRecurso || '—'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {jaAlocado > 0 && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                            Alocado nesta folha: {formatBRL(jaAlocado)}
                          </span>
                        )}
                        <span
                          className={`px-3 py-1 rounded-xl font-black text-xs sm:text-sm tabular-nums ${
                            saldoDisp <= 0
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                          }`}
                        >
                          {formatBRL(saldoDisp)}
                        </span>
                      </div>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
