import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import { 
  ArrowRightLeft, Wallet, Target, AlertTriangle, CheckCircle2, 
  Clock, Plus, Trash2, RefreshCw, Zap, ShieldAlert, FileSpreadsheet,
  ArrowRight, Info, Edit2, Link2, ChevronLeft, ChevronRight, Printer, X, Copy, Calendar
} from 'lucide-react';
import { showToast } from '../../components/ui/Toast';
import { Institution, AdminUser } from '../../types';
import { RemanejamentoPrintReport } from './RemanejamentoPrintReport';
import {
  getCurrentMonthId,
  formatMonthLabel,
  addMonthsToId,
  MonthlyRecord,
  ExtratoFile,
  InvoiceItem
} from './ComparativoExtratos';

export interface OriginAccount {
  id: string;
  code: string;
  name: string;
  bank: string;
  initialBalance: number;
}

export interface DestinationDemand {
  id: string;
  code: string;
  name: string;
  department: string;
  totalRequired: number;
  priority: 'Alta' | 'Média' | 'Normal';
}

export interface BalanceAllocation {
  id: string;
  originId: string;
  destinationId: string;
  amount: number;
  timestamp: string;
  observation?: string;
}

export interface ExtratoCategorySummary {
  categoryKey: 'fopag' | 'movimento' | 'educacao' | 'fus';
  code: string;
  name: string;
  department: string;
  priority: 'Alta' | 'Média' | 'Normal';
  total: number;
  totalExtrato: number;
  totalInvoices: number;
  filesCount: number;
  linesCount: number;
  invoicesCount: number;
  details: string[];
}

export const computeExtratoCategoryTotals = (
  files: ExtratoFile[] = [],
  invoices: InvoiceItem[] = []
): Record<'fopag' | 'movimento' | 'educacao' | 'fus', ExtratoCategorySummary> => {
  const totals: Record<'fopag' | 'movimento' | 'educacao' | 'fus', ExtratoCategorySummary> = {
    fopag: {
      categoryKey: 'fopag',
      code: 'FOPAG',
      name: 'Folha de Pagamento (FOPAG)',
      department: 'Recursos Humanos / FOPAG',
      priority: 'Alta',
      total: 0,
      totalExtrato: 0,
      totalInvoices: 0,
      filesCount: 0,
      linesCount: 0,
      invoicesCount: 0,
      details: []
    },
    movimento: {
      categoryKey: 'movimento',
      code: 'MOV',
      name: 'Conta Movimento Geral',
      department: 'Secretaria de Finanças',
      priority: 'Alta',
      total: 0,
      totalExtrato: 0,
      totalInvoices: 0,
      filesCount: 0,
      linesCount: 0,
      invoicesCount: 0,
      details: []
    },
    educacao: {
      categoryKey: 'educacao',
      code: 'EDU',
      name: 'Educação & FUNDEB',
      department: 'Secretaria de Educação',
      priority: 'Média',
      total: 0,
      totalExtrato: 0,
      totalInvoices: 0,
      filesCount: 0,
      linesCount: 0,
      invoicesCount: 0,
      details: []
    },
    fus: {
      categoryKey: 'fus',
      code: 'FUS',
      name: 'Fundo Municipal de Saúde (FUS)',
      department: 'Secretaria de Saúde',
      priority: 'Alta',
      total: 0,
      totalExtrato: 0,
      totalInvoices: 0,
      filesCount: 0,
      linesCount: 0,
      invoicesCount: 0,
      details: []
    }
  };

  const isFopagText = (t?: string) => /folha|fopag|sal[aá]rio|vencimento|servidor|remunera|inss folha|previd/i.test(t || '');
  const isEducacao = (c?: string, t?: string) => c === 'Educação' || c === 'FUNDEB' || /educa|fundeb|mde|escola|merenda|creche/i.test(t || '');
  const isFus = (c?: string, t?: string) => c === 'FUS / Saúde' || /fus|sa[uú]de|fms|hospital|upa|medicamento|m[eé]dic/i.test(t || '');
  const isMovimento = (c?: string, t?: string) => c === 'Movimento' || /movimento|corrente|operacional/i.test(t || '');

  // 1. Files & Lines
  files.forEach(f => {
    const fileIsFopag = isFopagText(f.fileName);
    const fileIsEdu = isEducacao(f.category, f.fileName);
    const fileIsFus = isFus(f.category, f.fileName);
    const fileIsMov = isMovimento(f.category, f.fileName);

    if (fileIsFopag) {
      totals.fopag.totalExtrato += f.totalAmount || 0;
      totals.fopag.filesCount++;
      totals.fopag.linesCount += f.lines?.length || 0;
      totals.fopag.details.push(f.fileName);
      return;
    }

    // Identifica linhas específicas de Folha dentro de outras contas (ex: Movimento)
    let fileFopagLinesTotal = 0;
    let fileFopagLinesCount = 0;
    if (f.lines && f.lines.length > 0) {
      f.lines.forEach(l => {
        if (isFopagText(l.account) || isFopagText(l.description)) {
          fileFopagLinesTotal += (l.amount || 0);
          fileFopagLinesCount++;
        }
      });
    }

    if (fileFopagLinesCount > 0) {
      totals.fopag.totalExtrato += fileFopagLinesTotal;
      totals.fopag.linesCount += fileFopagLinesCount;
      totals.fopag.details.push(`${f.fileName} (${fileFopagLinesCount} linhas Folha)`);
    }

    const netFileAmount = Math.max(0, (f.totalAmount || 0) - fileFopagLinesTotal);

    if (fileIsFus) {
      totals.fus.totalExtrato += netFileAmount;
      totals.fus.filesCount++;
      totals.fus.linesCount += Math.max(0, (f.lines?.length || 0) - fileFopagLinesCount);
      totals.fus.details.push(f.fileName);
    } else if (fileIsEdu) {
      totals.educacao.totalExtrato += netFileAmount;
      totals.educacao.filesCount++;
      totals.educacao.linesCount += Math.max(0, (f.lines?.length || 0) - fileFopagLinesCount);
      totals.educacao.details.push(f.fileName);
    } else if (fileIsMov) {
      totals.movimento.totalExtrato += netFileAmount;
      totals.movimento.filesCount++;
      totals.movimento.linesCount += Math.max(0, (f.lines?.length || 0) - fileFopagLinesCount);
      totals.movimento.details.push(f.fileName);
    }
  });

  // 2. Invoices (Notas Fiscais)
  invoices.forEach(inv => {
    const invDesc = [inv.description, inv.supplier, inv.number].filter(Boolean).join(' ');
    if (isFopagText(invDesc)) {
      totals.fopag.totalInvoices += inv.amount || 0;
      totals.fopag.invoicesCount++;
    } else if (isFus(inv.category, invDesc)) {
      totals.fus.totalInvoices += inv.amount || 0;
      totals.fus.invoicesCount++;
    } else if (isEducacao(inv.category, invDesc)) {
      totals.educacao.totalInvoices += inv.amount || 0;
      totals.educacao.invoicesCount++;
    } else if (isMovimento(inv.category, invDesc)) {
      totals.movimento.totalInvoices += inv.amount || 0;
      totals.movimento.invoicesCount++;
    }
  });

  totals.fopag.total = totals.fopag.totalExtrato + totals.fopag.totalInvoices;
  totals.movimento.total = totals.movimento.totalExtrato + totals.movimento.totalInvoices;
  totals.educacao.total = totals.educacao.totalExtrato + totals.educacao.totalInvoices;
  totals.fus.total = totals.fus.totalExtrato + totals.fus.totalInvoices;

  return totals;
};

export const getDestinationExtratoCategory = (
  dest: DestinationDemand
): 'fopag' | 'movimento' | 'educacao' | 'fus' | null => {
  const code = (dest.code || '').trim().toUpperCase();
  const name = (dest.name || '').toLowerCase();
  const dept = (dest.department || '').toLowerCase();

  if (code.includes('FOPAG') || code.includes('FOLHA') || /folha|fopag|sal[aá]rio|vencimento|servidor/i.test(name) || /folha|fopag/i.test(dept)) {
    return 'fopag';
  }
  if (code === 'MOV' || code === 'MOVIMENTO' || /movimento|operacional|conta corrente/i.test(name)) {
    return 'movimento';
  }
  if (code === 'EDU' || code === 'FUNDEB' || /educa|fundeb|mde/i.test(name) || /educa/i.test(dept)) {
    return 'educacao';
  }
  if (code === 'FUS' || code === 'SAUDE' || code === 'SAÚDE' || code === 'FMS' || /fus|sa[uú]de|fms|hospital/i.test(name) || /sa[uú]de/i.test(dept)) {
    return 'fus';
  }
  return null;
};

// Contas e Saldos de Origem Iniciais
const INITIAL_ORIGIN_ACCOUNTS: OriginAccount[] = [];

// Contas de Destino e Demandas Iniciais
const INITIAL_DESTINATION_DEMANDS: DestinationDemand[] = [];

interface RemanejamentoSaldosProps {
  currentInstitution?: Institution | null;
  currentUser?: AdminUser | null;
}

export const RemanejamentoSaldos: React.FC<RemanejamentoSaldosProps> = ({ currentInstitution, currentUser }) => {
  const instId = currentInstitution?.id || currentUser?.institution_id || 'default';
  const [origins, setOrigins] = useState<OriginAccount[]>(INITIAL_ORIGIN_ACCOUNTS);
  const [destinations, setDestinations] = useState<DestinationDemand[]>(INITIAL_DESTINATION_DEMANDS);
  const [allocations, setAllocations] = useState<BalanceAllocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Integração com Extratos da Secretaria de Finanças
  const [selectedCompetence, setSelectedCompetence] = useState<string>(() => getCurrentMonthId());
  const [monthlyHistory, setMonthlyHistory] = useState<Record<string, MonthlyRecord>>({});
  const [isSyncingExtratos, setIsSyncingExtratos] = useState<boolean>(false);

  // Load from Supabase (filtrado por institution_id e competence_month para histórico mensal independente)
  useEffect(() => {
    let isCancelled = false;

    const fetchData = async () => {
      setIsLoading(true);
      setExpandedPartialOriginId(null);
      setAmountInput('');
      setObservationInput('');
      try {
        const [originsRes, destsRes, allocsRes] = await Promise.all([
          supabase
            .from('fin_remanejamento_origens')
            .select('*')
            .eq('institution_id', instId)
            .eq('competence_month', selectedCompetence)
            .order('created_at', { ascending: true }),
          supabase
            .from('fin_remanejamento_destinos')
            .select('*')
            .eq('institution_id', instId)
            .eq('competence_month', selectedCompetence)
            .order('created_at', { ascending: true }),
          supabase
            .from('fin_remanejamento_alocacoes')
            .select('*')
            .eq('institution_id', instId)
            .eq('competence_month', selectedCompetence)
            .order('created_at', { ascending: false })
        ]);

        if (isCancelled) return;

        if (originsRes.error) console.error('Erro ao carregar origens:', originsRes.error);
        if (destsRes.error) console.error('Erro ao carregar destinos:', destsRes.error);
        if (allocsRes.error) console.error('Erro ao carregar alocações:', allocsRes.error);

        setOrigins((originsRes.data || []).map(o => ({
          id: o.id, code: o.code || '', name: o.name, bank: o.bank || '', initialBalance: Number(o.initial_balance)
        })));
        setDestinations((destsRes.data || []).map(d => ({
          id: d.id, code: d.code || '', name: d.name, department: d.department || '', totalRequired: Number(d.total_required), priority: d.priority || 'Normal'
        })));
        setAllocations((allocsRes.data || []).map(a => ({
          id: a.id, originId: a.origin_id, destinationId: a.destination_id, amount: Number(a.amount), observation: a.observation || '', timestamp: a.timestamp_text || new Date(a.created_at).toLocaleTimeString('pt-BR')
        })));
      } catch (error) {
        console.error('Erro ao carregar dados:', error);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };
    fetchData();
    return () => { isCancelled = true; };
  }, [instId, selectedCompetence]);

  // Carrega histórico de extratos da instituição (do localStorage e do Supabase)
  useEffect(() => {
    let isCancelled = false;

    const loadExtratosHistory = async () => {
      let localMap: Record<string, MonthlyRecord> = {};
      const rawScoped = localStorage.getItem(`fin_monthly_history_${instId}`);
      const rawLegacy = instId === 'default' ? localStorage.getItem('fin_monthly_history') : null;
      const rawSource = rawScoped || rawLegacy;

      if (rawSource) {
        try {
          const parsed = JSON.parse(rawSource) as Record<string, any>;
          Object.entries(parsed).forEach(([mId, rec]) => {
            if (/^\d{4}-\d{2}$/.test(mId) && rec) {
              localMap[mId] = rec;
            }
          });
        } catch {
          localMap = {};
        }
      }

      if (!isCancelled && Object.keys(localMap).length > 0) {
        setMonthlyHistory(localMap);
      }

      try {
        const { data, error } = await supabase
          .from('fin_competencia_registros')
          .select('month_id, month_label, files, invoices, notes, saved_at')
          .eq('institution_id', instId)
          .order('month_id', { ascending: true })
          .limit(60);

        if (isCancelled) return;

        if (!error && Array.isArray(data)) {
          const merged: Record<string, MonthlyRecord> = { ...localMap };
          data.forEach(row => {
            const mId = row.month_id as string;
            if (!mId) return;
            merged[mId] = {
              monthId: mId,
              monthLabel: row.month_label || formatMonthLabel(mId),
              files: (row.files as ExtratoFile[]) || [],
              invoices: (row.invoices as InvoiceItem[]) || [],
              savedAt: row.saved_at || new Date().toISOString(),
              notes: row.notes || undefined
            };
          });
          setMonthlyHistory(merged);
        }
      } catch (err) {
        console.warn('Erro ao carregar extratos do Supabase:', err);
      }
    };

    loadExtratosHistory();
    return () => { isCancelled = true; };
  }, [instId]);

  const currentMonthRecord = useMemo(() => {
    return monthlyHistory[selectedCompetence] || {
      monthId: selectedCompetence,
      monthLabel: formatMonthLabel(selectedCompetence),
      files: [],
      invoices: [],
      savedAt: ''
    };
  }, [monthlyHistory, selectedCompetence]);

  const extratoSummaries = useMemo(() => {
    return computeExtratoCategoryTotals(
      currentMonthRecord.files || [],
      currentMonthRecord.invoices || []
    );
  }, [currentMonthRecord]);

  const grandTotalExtratos = useMemo(() => {
    return (
      extratoSummaries.fopag.total +
      extratoSummaries.movimento.total +
      extratoSummaries.educacao.total +
      extratoSummaries.fus.total
    );
  }, [extratoSummaries]);

  // SINCRONIZAÇÃO DAS DEMANDAS DE DESTINO COM OS EXTRATOS (FOPAG, MOVIMENTO, EDUCAÇÃO E FUS)
  const handleSyncWithExtratos = async (targetCategoryKey?: 'fopag' | 'movimento' | 'educacao' | 'fus') => {
    setIsSyncingExtratos(true);
    const keysToSync: ('fopag' | 'movimento' | 'educacao' | 'fus')[] = targetCategoryKey 
      ? [targetCategoryKey] 
      : ['fopag', 'movimento', 'educacao', 'fus'];

    let updatedCount = 0;
    let createdCount = 0;
    let failedCount = 0;
    let lastErrorMessage = '';
    const currentDestinations = [...destinations];
    const newDestinationsList = [...destinations];

    for (const key of keysToSync) {
      const summary = extratoSummaries[key];
      const existingDest = currentDestinations.find(d => getDestinationExtratoCategory(d) === key);

      if (existingDest) {
        const { error } = await supabase
          .from('fin_remanejamento_destinos')
          .update({
            total_required: summary.total
          })
          .eq('id', existingDest.id)
          .eq('institution_id', instId);

        if (error) {
          console.error('Falha ao atualizar destino remoto:', error);
          failedCount++;
          lastErrorMessage = error.message;
          continue;
        }

        const idx = newDestinationsList.findIndex(d => d.id === existingDest.id);
        if (idx >= 0) {
          newDestinationsList[idx] = {
            ...newDestinationsList[idx],
            totalRequired: summary.total
          };
          updatedCount++;
        }
      } else {
        const newRecord = {
          code: summary.code,
          name: summary.name,
          department: summary.department,
          total_required: summary.total,
          priority: summary.priority,
          institution_id: instId,
          competence_month: selectedCompetence
        };

        const { data, error } = await supabase
          .from('fin_remanejamento_destinos')
          .insert(newRecord)
          .select()
          .single();

        if (data && !error) {
          newDestinationsList.push({
            id: data.id,
            code: data.code || summary.code,
            name: data.name,
            department: data.department || summary.department,
            totalRequired: Number(data.total_required),
            priority: (data.priority as 'Alta' | 'Média' | 'Normal') || summary.priority
          });
          createdCount++;
        } else {
          console.error('Falha ao criar destino a partir do extrato:', error);
          failedCount++;
          lastErrorMessage = error?.message || 'Erro desconhecido ao salvar no banco';
        }
      }
    }

    setDestinations(newDestinationsList);
    setIsSyncingExtratos(false);

    if (failedCount > 0 && updatedCount === 0 && createdCount === 0) {
      showToast(`Não foi possível salvar a sincronização no banco: ${lastErrorMessage}`, 'error');
    } else if (failedCount > 0) {
      showToast(`Sincronização parcial (${updatedCount} atualizadas, ${createdCount} criadas, ${failedCount} com erro: ${lastErrorMessage}).`, 'warning');
    } else if (targetCategoryKey) {
      const summary = extratoSummaries[targetCategoryKey];
      showToast(`${summary.name}: valor atualizado para ${formatCurrency(summary.total)} a partir dos extratos de ${formatMonthLabel(selectedCompetence)}.`, 'success');
    } else {
      showToast(`Painel de Destino sincronizado com os extratos de ${formatMonthLabel(selectedCompetence)} (${updatedCount} atualizadas, ${createdCount} criadas).`, 'success');
    }
  };

  // Fluxo Direto "Destino em Foco" + Parcial Inline + Filtros Rápidos
  const [selectedOriginId, setSelectedOriginId] = useState<string>('');
  const [selectedDestinationId, setSelectedDestinationId] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [observationInput, setObservationInput] = useState<string>('');
  const [expandedPartialOriginId, setExpandedPartialOriginId] = useState<string | null>(null);
  const [savingOriginId, setSavingOriginId] = useState<string | null>(null);
  const [hideEmptyOrigins, setHideEmptyOrigins] = useState<boolean>(false);
  const [onlyPendingDestinations, setOnlyPendingDestinations] = useState<boolean>(false);

  // Garante que sempre haja uma origem/destino válidos selecionados quando as listas são carregadas
  useEffect(() => {
    if (origins.length === 0) {
      if (selectedOriginId !== '') setSelectedOriginId('');
      return;
    }
    if (!selectedOriginId || !origins.some(o => o.id === selectedOriginId)) {
      setSelectedOriginId(origins[0].id);
    }
  }, [origins, selectedOriginId]);

  useEffect(() => {
    if (destinations.length === 0) {
      if (selectedDestinationId !== '') setSelectedDestinationId('');
      return;
    }
    if (!selectedDestinationId || !destinations.some(d => d.id === selectedDestinationId)) {
      setSelectedDestinationId(destinations[0].id);
    }
  }, [destinations, selectedDestinationId]);

  // Modais de Criação e Edição
  const [showAddOriginModal, setShowAddOriginModal] = useState<boolean>(false);
  const [showAddDestModal, setShowAddDestModal] = useState<boolean>(false);
  const [newOrigin, setNewOrigin] = useState({ code: '', name: '', bank: '', initialBalance: '' });
  const [newDest, setNewDest] = useState({ code: '', name: '', department: '', totalRequired: '', priority: 'Normal' as 'Alta' | 'Média' | 'Normal' });
  const [editingOriginId, setEditingOriginId] = useState<string | null>(null);
  const [editingDestId, setEditingDestId] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{ id: string | null, type: 'origin' | 'dest' | 'allocation' } | null>(null);
  const [showResetConfirmModal, setShowResetConfirmModal] = useState<boolean>(false);

  // Utilitário de Formatação de Moeda
  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  // Conversor flexível de texto monetário para float (suporta '1.500.000,00' ou '1500000.00')
  const parseBRLToNumber = (valStr: string): number => {
    if (!valStr) return 0;
    const cleaned = valStr.toString().trim();
    if (cleaned.includes(',')) {
      const sanitized = cleaned.replace(/\./g, '').replace(',', '.');
      return parseFloat(sanitized) || 0;
    }
    return parseFloat(cleaned) || 0;
  };

  // Máscara de Moeda (formata ao digitar: ex 1000 => "10,00")
  const applyCurrencyMask = (value: string) => {
    let v = value.replace(/\D/g, '');
    if (v === '') return '';
    v = parseInt(v, 10).toString();
    if (v === 'NaN') v = '0';
    v = v.padStart(3, '0');
    const parteInteira = v.slice(0, -2);
    const parteDecimal = v.slice(-2);
    const parteInteiraFormatada = parteInteira.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${parteInteiraFormatada},${parteDecimal}`;
  };

  // CÁLCULOS DINÂMICOS (CA01 & CA02)
  const getOriginTotals = (originId: string) => {
    const origin = origins.find(o => o.id === originId);
    const initial = origin ? origin.initialBalance : 0;
    const totalDebited = allocations
      .filter(a => a.originId === originId)
      .reduce((acc, curr) => acc + curr.amount, 0);
    const remainingBalance = initial - totalDebited;
    return { initial, totalDebited, remainingBalance };
  };

  const getDestinationTotals = (destId: string) => {
    const dest = destinations.find(d => d.id === destId);
    const totalRequired = dest ? dest.totalRequired : 0;
    const totalAllocated = allocations
      .filter(a => a.destinationId === destId)
      .reduce((acc, curr) => acc + curr.amount, 0);
    const pendingDemand = Math.max(0, totalRequired - totalAllocated);
    const progressPercent = totalRequired > 0 ? Math.min(100, (totalAllocated / totalRequired) * 100) : 0;
    const isLiquidated = totalAllocated >= totalRequired;
    const surplus = totalAllocated > totalRequired ? totalAllocated - totalRequired : 0;
    return { totalRequired, totalAllocated, pendingDemand, progressPercent, isLiquidated, surplus };
  };

  // CÁLCULOS GERAIS DA TELA
  const grandTotalOriginAvailable = origins.reduce((acc, o) => acc + getOriginTotals(o.id).remainingBalance, 0);
  const grandTotalDemandsRequired = destinations.reduce((acc, d) => acc + d.totalRequired, 0);
  const grandTotalAllocated = allocations.reduce((acc, a) => acc + a.amount, 0);
  const totalLiquidatedDestinations = destinations.filter(d => getDestinationTotals(d.id).isLiquidated).length;

  // VALIDAÇÃO EM TEMPO REAL NO FORMULÁRIO PARCIAL INLINE (CA03 & CA04)
  const numericAmount = parseBRLToNumber(amountInput);
  const partialOriginId = expandedPartialOriginId || selectedOriginId;
  const currentSelectedOriginTotals = getOriginTotals(partialOriginId);
  const currentSelectedDestTotals = getDestinationTotals(selectedDestinationId);

  const isInsufficientBalance = numericAmount > currentSelectedOriginTotals.remainingBalance;
  const willCauseSurplus = numericAmount > currentSelectedDestTotals.pendingDemand && currentSelectedDestTotals.pendingDemand > 0;
  const surplusAmountAlert = willCauseSurplus ? numericAmount - currentSelectedDestTotals.pendingDemand : 0;

  const selectedDestObj = destinations.find(d => d.id === selectedDestinationId) || null;
  const nextPendingDestination = destinations.find(
    d => d.id !== selectedDestinationId && !getDestinationTotals(d.id).isLiquidated
  ) || null;

  const visibleOrigins = useMemo(() => {
    if (!hideEmptyOrigins) return origins;
    return origins.filter(o => getOriginTotals(o.id).remainingBalance > 0);
  }, [origins, allocations, hideEmptyOrigins]);

  const visibleDestinations = useMemo(() => {
    if (!onlyPendingDestinations) return destinations;
    return destinations.filter(d => !getDestinationTotals(d.id).isLiquidated);
  }, [destinations, allocations, onlyPendingDestinations]);

  const hiddenEmptyOriginsCount = origins.length - visibleOrigins.length;
  const hiddenLiquidatedDestsCount = destinations.length - visibleDestinations.length;

  const handlePrintReport = () => {
    window.print();
  };

  // EXECUTAR ALOCAÇÃO DIRETA (1 CLIQUE OU PARCIAL INLINE)
  const executeDirectAllocation = async (
    originId: string,
    destId: string,
    amount: number,
    customObservation?: string
  ) => {
    if (!originId || !destId) {
      showToast('Selecione uma conta de origem e uma demanda de destino válidas.', 'warning');
      return;
    }

    if (amount <= 0) {
      showToast('Informe um valor válido maior que zero.', 'warning');
      return;
    }

    const originTotals = getOriginTotals(originId);
    if (amount > originTotals.remainingBalance + 0.001) {
      showToast('Saldo insuficiente na conta de origem para esta operação.', 'error');
      return;
    }

    const originObj = origins.find(o => o.id === originId);
    const destObj = destinations.find(d => d.id === destId);
    const prevDestTotals = getDestinationTotals(destId);

    setIsSaving(true);
    setSavingOriginId(originId);
    const timestampStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const observationStr = customObservation?.trim()
      || `Remanejamento ${originObj?.code || ''} → ${destObj?.code || ''}`.trim();

    try {
      const { data, error } = await supabase
        .from('fin_remanejamento_alocacoes')
        .insert({
          institution_id: instId,
          competence_month: selectedCompetence,
          origin_id: originId,
          destination_id: destId,
          amount,
          observation: observationStr,
          timestamp_text: timestampStr
        })
        .select()
        .single();

      if (data && !error) {
        const newAlloc: BalanceAllocation = {
          id: data.id,
          originId: data.origin_id,
          destinationId: data.destination_id,
          amount: Number(data.amount),
          timestamp: data.timestamp_text || timestampStr,
          observation: data.observation || ''
        };
        setAllocations(prev => [newAlloc, ...prev]);
        setAmountInput('');
        setObservationInput('');
        setExpandedPartialOriginId(null);

        const reachedFull = prevDestTotals.totalRequired > 0
          && !prevDestTotals.isLiquidated
          && (prevDestTotals.totalAllocated + amount) >= prevDestTotals.totalRequired - 0.001;

        if (reachedFull && destObj) {
          showToast(`${destObj.name} liquidada 100% com ${formatCurrency(amount)}!`, 'success');
        } else {
          showToast(`Transferido ${formatCurrency(amount)} de ${originObj?.code || 'Origem'} para ${destObj?.code || 'Destino'}.`, 'success');
        }
      } else {
        console.error('Erro ao salvar alocação:', error);
        showToast(`Erro ao salvar alocação: ${error?.message || 'verifique sua conexão e permissões.'}`, 'error');
      }
    } finally {
      setIsSaving(false);
      setSavingOriginId(null);
    }
  };

  const handleTogglePartialOrigin = (originId: string) => {
    if (expandedPartialOriginId === originId) {
      setExpandedPartialOriginId(null);
      setAmountInput('');
      setObservationInput('');
      return;
    }
    setSelectedOriginId(originId);
    setExpandedPartialOriginId(originId);
    setAmountInput('');
    setObservationInput('');
  };

  // REVERSÃO DE ALOCAÇÃO
  const handleRemoveAllocation = (allocId: string) => {
    setItemToDelete({ id: allocId, type: 'allocation' });
  };

  // SIMULAÇÃO DO EXEMPLO DA ESPECIFICAÇÃO
  const handleRunExampleSimulation = () => {
    const fpmAccount = origins.find(o => o.id === 'fpm');
    const icmsAccount = origins.find(o => o.id === 'icms');
    const movDest = destinations.find(d => d.id === 'movimento');

    if (!fpmAccount || !icmsAccount || !movDest) return;

    // Limpa alocações prévias da conta movimento para mostrar limpo
    const filteredAllocations = allocations.filter(a => a.destinationId !== 'movimento');

    const alloc1: BalanceAllocation = {
      id: `alloc-ex-1-${Date.now()}`,
      originId: 'fpm',
      destinationId: 'movimento',
      amount: 200000.00,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      observation: 'Exemplo Req: Transferência FPM -> MOVIMENTO'
    };

    const alloc2: BalanceAllocation = {
      id: `alloc-ex-2-${Date.now()}`,
      originId: 'icms',
      destinationId: 'movimento',
      amount: 127698.66,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      observation: 'Exemplo Req: Cobertura final ICMS -> MOVIMENTO'
    };

    setAllocations([alloc1, alloc2, ...filteredAllocations]);
    setSelectedOriginId('fpm');
    setSelectedDestinationId('movimento');
  };

  // ADICIONAR OU EDITAR CONTA DE ORIGEM
  const handleAddOriginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrigin.name || !newOrigin.initialBalance) return;

    const parsedBalance = parseBRLToNumber(newOrigin.initialBalance);
    setIsSaving(true);
    let saved = false;

    try {
      if (editingOriginId) {
        const { error } = await supabase
          .from('fin_remanejamento_origens')
          .update({
            code: newOrigin.code,
            name: newOrigin.name,
            bank: newOrigin.bank,
            initial_balance: parsedBalance
          })
          .eq('id', editingOriginId)
          .eq('institution_id', instId);

        if (!error) {
          setOrigins(prev => prev.map(o => o.id === editingOriginId ? {
            ...o,
            code: newOrigin.code || o.code,
            name: newOrigin.name,
            bank: newOrigin.bank || o.bank,
            initialBalance: parsedBalance
          } : o));
          saved = true;
          showToast('Conta de origem atualizada com sucesso.', 'success');
        } else {
          console.error('Erro ao atualizar conta:', error);
          showToast(`Erro ao atualizar conta: ${error.message}`, 'error');
        }
      } else {
        const { data, error } = await supabase
          .from('fin_remanejamento_origens')
          .insert({
            institution_id: instId,
            competence_month: selectedCompetence,
            code: newOrigin.code || `CONTA-${origins.length + 1}`,
            name: newOrigin.name,
            bank: newOrigin.bank || 'Banco Convencional',
            initial_balance: parsedBalance
          })
          .select()
          .single();

        if (data && !error) {
          const created: OriginAccount = {
            id: data.id,
            code: data.code || '',
            name: data.name,
            bank: data.bank || '',
            initialBalance: Number(data.initial_balance)
          };
          setOrigins(prev => [...prev, created]);
          if (!selectedOriginId) setSelectedOriginId(created.id);
          saved = true;
          showToast('Conta de origem salva com sucesso.', 'success');
        } else {
          console.error('Erro ao criar conta:', error);
          showToast(`Erro ao criar conta: ${error?.message || 'verifique suas permissões.'}`, 'error');
        }
      }
    } finally {
      setIsSaving(false);
      if (saved) {
        setNewOrigin({ code: '', name: '', bank: '', initialBalance: '' });
        setEditingOriginId(null);
        setShowAddOriginModal(false);
      }
    }
  };

  const handleEditOrigin = (origin: OriginAccount, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingOriginId(origin.id);
    setNewOrigin({
      code: origin.code,
      name: origin.name,
      bank: origin.bank,
      initialBalance: formatCurrency(origin.initialBalance).replace('R$', '').trim()
    });
    setShowAddOriginModal(true);
  };

  const handleDeleteOrigin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setItemToDelete({ id, type: 'origin' });
  };

  // ADICIONAR OU EDITAR DEMANDA DE DESTINO
  const handleAddDestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDest.name || !newDest.totalRequired) return;

    const parsedRequired = parseBRLToNumber(newDest.totalRequired);
    setIsSaving(true);
    let saved = false;

    try {
      if (editingDestId) {
        const { error } = await supabase
          .from('fin_remanejamento_destinos')
          .update({
            code: newDest.code,
            name: newDest.name,
            department: newDest.department,
            total_required: parsedRequired,
            priority: newDest.priority
          })
          .eq('id', editingDestId)
          .eq('institution_id', instId);

        if (!error) {
          setDestinations(prev => prev.map(d => d.id === editingDestId ? {
            ...d,
            code: newDest.code || d.code,
            name: newDest.name,
            department: newDest.department || d.department,
            totalRequired: parsedRequired,
            priority: newDest.priority
          } : d));
          saved = true;
          showToast('Demanda de destino atualizada com sucesso.', 'success');
        } else {
          console.error('Erro ao atualizar demanda:', error);
          showToast(`Erro ao atualizar demanda: ${error.message}`, 'error');
        }
      } else {
        const { data, error } = await supabase
          .from('fin_remanejamento_destinos')
          .insert({
            institution_id: instId,
            competence_month: selectedCompetence,
            code: newDest.code || `DEST-${destinations.length + 1}`,
            name: newDest.name,
            department: newDest.department || 'Geral',
            total_required: parsedRequired,
            priority: newDest.priority
          })
          .select()
          .single();
          
        if (data && !error) {
          const created: DestinationDemand = {
            id: data.id,
            code: data.code || '',
            name: data.name,
            department: data.department || '',
            totalRequired: Number(data.total_required),
            priority: (data.priority as 'Alta' | 'Média' | 'Normal') || 'Normal'
          };
          setDestinations(prev => [...prev, created]);
          if (!selectedDestinationId) setSelectedDestinationId(created.id);
          saved = true;
          showToast('Demanda de destino salva com sucesso.', 'success');
        } else {
          console.error('Erro ao criar demanda:', error);
          showToast(`Erro ao criar demanda: ${error?.message || 'verifique suas permissões.'}`, 'error');
        }
      }
    } finally {
      setIsSaving(false);
      if (saved) {
        setNewDest({ code: '', name: '', department: '', totalRequired: '', priority: 'Normal' });
        setEditingDestId(null);
        setShowAddDestModal(false);
      }
    }
  };

  const handleEditDest = (dest: DestinationDemand, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingDestId(dest.id);
    setNewDest({
      code: dest.code,
      name: dest.name,
      department: dest.department,
      totalRequired: formatCurrency(dest.totalRequired).replace('R$', '').trim(),
      priority: dest.priority
    });
    setShowAddDestModal(true);
  };

  const handleDeleteDest = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setItemToDelete({ id, type: 'dest' });
  };

  const confirmDeletion = async () => {
    if (!itemToDelete || !itemToDelete.id) return;
    
    setIsSaving(true);
    try {
      if (itemToDelete.type === 'origin') {
        const { error } = await supabase
          .from('fin_remanejamento_origens')
          .delete()
          .eq('id', itemToDelete.id)
          .eq('institution_id', instId);
        if (!error) {
          setOrigins(prev => prev.filter(o => o.id !== itemToDelete.id));
          setAllocations(prev => prev.filter(a => a.originId !== itemToDelete.id));
          if (selectedOriginId === itemToDelete.id) setSelectedOriginId('');
          showToast('Conta de origem excluída com sucesso.', 'success');
        } else {
          console.error('Erro ao excluir conta:', error);
          showToast(`Erro ao excluir conta: ${error.message}`, 'error');
        }
      } else if (itemToDelete.type === 'dest') {
        const { error } = await supabase
          .from('fin_remanejamento_destinos')
          .delete()
          .eq('id', itemToDelete.id)
          .eq('institution_id', instId);
        if (!error) {
          setDestinations(prev => prev.filter(d => d.id !== itemToDelete.id));
          setAllocations(prev => prev.filter(a => a.destinationId !== itemToDelete.id));
          if (selectedDestinationId === itemToDelete.id) setSelectedDestinationId('');
          showToast('Demanda de destino excluída com sucesso.', 'success');
        } else {
          console.error('Erro ao excluir demanda:', error);
          showToast(`Erro ao excluir demanda: ${error.message}`, 'error');
        }
      } else if (itemToDelete.type === 'allocation') {
        const { error } = await supabase
          .from('fin_remanejamento_alocacoes')
          .delete()
          .eq('id', itemToDelete.id)
          .eq('institution_id', instId);
        if (!error) {
          setAllocations(prev => prev.filter(a => a.id !== itemToDelete.id));
          showToast('Alocação estornada com sucesso.', 'success');
        } else {
          console.error('Erro ao remover alocação:', error);
          showToast(`Erro ao remover alocação: ${error.message}`, 'error');
        }
      }
    } finally {
      setIsSaving(false);
      setItemToDelete(null);
    }
  };

  // COPIAR CONTAS DE ORIGEM DO MÊS ANTERIOR (COM SALDO DE FECHAMENTO)
  const previousCompetence = addMonthsToId(selectedCompetence, -1);

  const handleCopyPreviousMonthOrigins = async () => {
    setIsSaving(true);
    try {
      const [prevOriginsRes, prevAllocsRes] = await Promise.all([
        supabase
          .from('fin_remanejamento_origens')
          .select('*')
          .eq('institution_id', instId)
          .eq('competence_month', previousCompetence)
          .order('created_at', { ascending: true }),
        supabase
          .from('fin_remanejamento_alocacoes')
          .select('origin_id, amount')
          .eq('institution_id', instId)
          .eq('competence_month', previousCompetence)
      ]);

      if (prevOriginsRes.error) {
        showToast(`Erro ao buscar contas de ${formatMonthLabel(previousCompetence)}: ${prevOriginsRes.error.message}`, 'error');
        return;
      }

      const prevOrigins = prevOriginsRes.data || [];
      if (prevOrigins.length === 0) {
        showToast(`Não há contas de origem cadastradas em ${formatMonthLabel(previousCompetence)}.`, 'warning');
        return;
      }

      const debitedByOrigin = new Map<string, number>();
      (prevAllocsRes.data || []).forEach(a => {
        debitedByOrigin.set(a.origin_id, (debitedByOrigin.get(a.origin_id) || 0) + Number(a.amount || 0));
      });

      const rowsToInsert = prevOrigins.map(o => {
        const remaining = Math.max(0, Number(o.initial_balance || 0) - (debitedByOrigin.get(o.id) || 0));
        return {
          institution_id: instId,
          competence_month: selectedCompetence,
          code: o.code || '',
          name: o.name,
          bank: o.bank || '',
          initial_balance: remaining
        };
      });

      const { data: inserted, error: insertErr } = await supabase
        .from('fin_remanejamento_origens')
        .insert(rowsToInsert)
        .select();

      if (insertErr) {
        showToast(`Erro ao copiar contas: ${insertErr.message}`, 'error');
        return;
      }

      const mapped: OriginAccount[] = (inserted || []).map(o => ({
        id: o.id,
        code: o.code || '',
        name: o.name,
        bank: o.bank || '',
        initialBalance: Number(o.initial_balance)
      }));
      setOrigins(prev => [...prev, ...mapped]);
      showToast(
        `${mapped.length} conta(s) copiada(s) de ${formatMonthLabel(previousCompetence)} com saldo restante. Ajuste os valores se necessário.`,
        'success'
      );
    } finally {
      setIsSaving(false);
    }
  };

  // RESET DA COMPETÊNCIA ATUAL
  const handleResetAll = async () => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('fin_remanejamento_alocacoes')
        .delete()
        .eq('institution_id', instId)
        .eq('competence_month', selectedCompetence);
      if (!error) {
        setAllocations([]);
        showToast(`Saldos de ${formatMonthLabel(selectedCompetence)} restaurados com sucesso.`, 'success');
      } else {
        console.error('Erro ao restaurar saldos:', error);
        showToast(`Erro ao restaurar saldos: ${error.message}`, 'error');
      }
    } finally {
      setIsSaving(false);
      setShowResetConfirmModal(false);
    }
  };

  return (
    <>
    <div className="space-y-6 animate-in fade-in duration-300 font-['Inter'] print:hidden">
      
      {/* PAINEL SUPERIOR - RESUMO & AÇÕES RÁPIDAS */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-7 shadow-sm border border-slate-200/90 dark:border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-xs uppercase tracking-widest mb-1">
              <ArrowRightLeft size={14} /> Distribuição Orçamentária & Cobertura
            </div>
            <h3 className="text-xl md:text-2xl font-black font-['Montserrat'] tracking-tight text-slate-900 dark:text-white">
              Matriz de Remanejamento de Saldos
            </h3>
            <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1 max-w-2xl">
              Escolha a demanda de destino à direita e clique na conta de origem à esquerda para digitar e confirmar o valor da transferência.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* SELETOR DE COMPETÊNCIA (HISTÓRICO MENSAL INDEPENDENTE) */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setSelectedCompetence(prev => addMonthsToId(prev, -1))}
                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
                title="Competência Anterior"
              >
                <ChevronLeft size={15} />
              </button>
              <div className="flex items-center gap-1.5 px-2.5 text-xs font-black text-slate-900 dark:text-white">
                <Calendar size={14} className="text-indigo-600 dark:text-indigo-400" />
                <span>{formatMonthLabel(selectedCompetence)}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCompetence(prev => addMonthsToId(prev, 1))}
                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
                title="Próxima Competência"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrintReport}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#003B6F] hover:bg-[#002b52] text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all"
              title="Imprimir ou salvar em PDF o Mapa de Remanejamento para Tesouraria/Banco"
            >
              <Printer size={15} /> Imprimir Relatório
            </button>
            <button
              type="button"
              onClick={() => setShowResetConfirmModal(true)}
              disabled={allocations.length === 0 || isSaving}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs uppercase tracking-wider border border-slate-200 dark:border-slate-700 transition-all"
            >
              <RefreshCw size={15} /> Restaurar Saldos
            </button>
          </div>
        </div>

        {/* MÉTRICAS CHAVE */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-700/60">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-bold">Saldos Origem Disponíveis</p>
            <p className="text-xl md:text-2xl font-black mt-1 font-['Montserrat'] text-slate-900 dark:text-white">{formatCurrency(grandTotalOriginAvailable)}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-700/60">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-bold">Necessidades Demandadas</p>
            <p className="text-xl md:text-2xl font-black mt-1 font-['Montserrat'] text-slate-900 dark:text-white">{formatCurrency(grandTotalDemandsRequired)}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-700/60">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-bold">Total Remanejado</p>
            <p className="text-xl md:text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 font-['Montserrat']">{formatCurrency(grandTotalAllocated)}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-700/60">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-bold">Demandas Liquidadas</p>
            <p className="text-xl md:text-2xl font-black text-amber-600 dark:text-amber-400 mt-1 font-['Montserrat']">
              {totalLiquidatedDestinations} de {destinations.length}{' '}
              <span className="text-xs font-normal">
                ({destinations.length > 0 ? Math.round((totalLiquidatedDestinations / destinations.length) * 100) : 0}%)
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* FAIXA HORIZONTAL DE VÍNCULO COM EXTRATOS DA COMPETÊNCIA */}
      <div className="bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/40 dark:from-slate-900 dark:via-indigo-950/20 dark:to-emerald-950/20 border border-indigo-200/70 dark:border-indigo-900/50 rounded-2xl p-4 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-bold text-xs uppercase tracking-wider">
              <Link2 size={14} />
              <span>Extratos da Competência</span>
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-700 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setSelectedCompetence(prev => addMonthsToId(prev, -1))}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
                title="Mês Anterior"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-xs font-black text-indigo-950 dark:text-indigo-200 px-2.5">
                {formatMonthLabel(selectedCompetence)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedCompetence(prev => addMonthsToId(prev, 1))}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
                title="Próximo Mês"
              >
                <ChevronRight size={14} />
              </button>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              Total apurado:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400 font-black font-['Montserrat']">
                {formatCurrency(grandTotalExtratos)}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['fopag', 'movimento', 'educacao', 'fus'] as const).map(catKey => {
              const sum = extratoSummaries[catKey];
              const isDestLinked = destinations.some(d => getDestinationExtratoCategory(d) === catKey);
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => handleSyncWithExtratos(catKey)}
                  disabled={isSyncingExtratos}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-all ${
                    isDestLinked
                      ? 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800/70 hover:border-indigo-400 shadow-2xs'
                      : 'bg-white/60 dark:bg-slate-900/40 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                  title={`Clique para sincronizar ${sum.name}`}
                >
                  <span className="font-black text-[10px] uppercase text-slate-600 dark:text-slate-300">{sum.code}</span>
                  <span className="font-bold text-indigo-950 dark:text-indigo-200">{formatCurrency(sum.total)}</span>
                  {isDestLinked ? (
                    <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                  ) : (
                    <Plus size={12} className="text-indigo-500 shrink-0" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleSyncWithExtratos()}
              disabled={isSyncingExtratos}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl transition-all text-xs font-bold flex items-center gap-1.5 shadow-sm"
              title="Sincronizar todas as 4 demandas com os extratos do mês"
            >
              <RefreshCw size={13} className={isSyncingExtratos ? 'animate-spin' : ''} />
              <span>Sincronizar Todos</span>
            </button>
          </div>
        </div>
      </div>

      {/* SEÇÃO PRINCIPAL: FLUXO DIRETO "DESTINO EM FOCO" + ENVIO EM 1 CLIQUE */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">

        {/* COLUNA ESQUERDA (7/12): CONTAS DE ORIGEM COM ENVIO EM 1 CLIQUE */}
        <div className="xl:col-span-7 bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-5 shadow-sm flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center gap-2.5 text-[#003B6F] dark:text-blue-400 font-bold">
              <div className="p-2 bg-blue-50 dark:bg-blue-900/30 rounded-xl">
                <Wallet size={18} />
              </div>
              <div>
                <h3 className="text-base font-black tracking-tight font-['Montserrat'] text-neutral-900 dark:text-white">
                  1. Contas de Origem (Saída)
                </h3>
                <p className="text-[11px] text-neutral-500 font-normal">
                  {origins.length} conta(s) • Clique na conta para informar o valor a transferir ao alvo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHideEmptyOrigins(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                  hideEmptyOrigins
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-[#003B6F] dark:text-blue-300 border-blue-200 dark:border-blue-800'
                    : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                {hideEmptyOrigins ? `Zeradas ocultas (${hiddenEmptyOriginsCount})` : 'Ocultar zeradas'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddOriginModal(true)}
                className="flex items-center gap-1 px-3 py-1.5 bg-[#003B6F] hover:bg-[#002b52] text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                title="Adicionar Nova Conta de Origem"
              >
                <Plus size={14} />
                <span>Nova Conta</span>
              </button>
            </div>
          </div>

          {/* FAIXA CONTEXTUAL DO DESTINO EM FOCO */}
          <div className={`mb-3 px-3.5 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${
            selectedDestObj
              ? currentSelectedDestTotals.isLiquidated
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                : 'bg-indigo-50/60 dark:bg-indigo-950/25 border-indigo-200/80 dark:border-indigo-900/60'
              : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800'
          }`}>
            {selectedDestObj ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <Target size={15} className={currentSelectedDestTotals.isLiquidated ? 'text-emerald-600 shrink-0' : 'text-indigo-600 dark:text-indigo-400 shrink-0'} />
                  <span className="text-xs text-neutral-600 dark:text-neutral-300 truncate">
                    Alvo atual:{' '}
                    <strong className="text-neutral-900 dark:text-white">
                      {selectedDestObj.code} — {selectedDestObj.name}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {currentSelectedDestTotals.isLiquidated ? (
                    <>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-full text-[11px] font-black">
                        <CheckCircle2 size={12} /> 100% Liquidada
                      </span>
                      {nextPendingDestination && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDestinationId(nextPendingDestination.id);
                            setExpandedPartialOriginId(null);
                          }}
                          className="px-2.5 py-1 bg-[#003B6F] hover:bg-[#002b52] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
                        >
                          <span>Próxima ({nextPendingDestination.code})</span>
                          <ArrowRight size={12} />
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-xs font-black font-['Montserrat'] text-indigo-900 dark:text-indigo-200">
                      Falta: {formatCurrency(currentSelectedDestTotals.pendingDemand)}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className="text-xs text-neutral-500">
                Cadastre ou selecione uma demanda de destino à direita para habilitar o envio em 1 clique.
              </span>
            )}
          </div>

          {/* LISTA COMPACTA DE CONTAS DE ORIGEM */}
          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {origins.length === 0 && !isLoading && (
              <div className="text-center py-10 px-4 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
                <div className="w-11 h-11 bg-blue-50 dark:bg-blue-950/50 text-[#003B6F] dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-2">
                  <Wallet size={22} />
                </div>
                <h4 className="font-bold text-sm text-neutral-800 dark:text-neutral-200">
                  Nenhuma Conta de Origem em {formatMonthLabel(selectedCompetence)}
                </h4>
                <p className="text-xs text-neutral-500 mt-1 max-w-xs mx-auto">
                  Cadastre as contas bancárias desta competência ou copie a estrutura do mês anterior.
                </p>
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleCopyPreviousMonthOrigins}
                    className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs rounded-xl transition-all inline-flex items-center gap-1.5"
                  >
                    <Copy size={14} /> Copiar de {formatMonthLabel(previousCompetence)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddOriginModal(true)}
                    className="px-4 py-2 bg-[#003B6F] hover:bg-[#002b52] text-white font-bold text-xs rounded-xl shadow-sm transition-all inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} /> Adicionar Conta
                  </button>
                </div>
              </div>
            )}

            {origins.length > 0 && visibleOrigins.length === 0 && (
              <div className="text-center py-8 px-4 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
                <p className="text-xs font-semibold text-neutral-500">
                  Todas as {origins.length} contas de origem estão com saldo zerado.
                </p>
                <button
                  type="button"
                  onClick={() => setHideEmptyOrigins(false)}
                  className="mt-2 text-xs font-bold text-[#003B6F] dark:text-blue-400 hover:underline"
                >
                  Mostrar contas zeradas
                </button>
              </div>
            )}

            {visibleOrigins.map(origin => {
              const { initial, totalDebited, remainingBalance } = getOriginTotals(origin.id);
              const remainingPercent = initial > 0 ? Math.max(0, Math.min(100, (remainingBalance / initial) * 100)) : 0;
              const isEmpty = remainingBalance <= 0;
              const isLow = remainingBalance > 0 && remainingBalance <= initial * 0.1;
              const quickSendAmount = selectedDestObj && !currentSelectedDestTotals.isLiquidated
                ? Math.max(0, Math.min(remainingBalance, currentSelectedDestTotals.pendingDemand))
                : 0;
              const isPartialOpen = expandedPartialOriginId === origin.id;
              const isThisOriginSaving = savingOriginId === origin.id;

              return (
                <div
                  key={origin.id}
                  onClick={() => {
                    if (!isEmpty && selectedDestObj && !isPartialOpen) {
                      handleTogglePartialOrigin(origin.id);
                    }
                  }}
                  className={`p-3 rounded-2xl border transition-all ${
                    isPartialOpen
                      ? 'border-[#003B6F] dark:border-blue-500 bg-blue-50/35 dark:bg-blue-950/20 shadow-sm ring-1 ring-[#003B6F]/15'
                      : isEmpty
                        ? 'border-neutral-100 dark:border-neutral-800/70 bg-neutral-50/40 dark:bg-neutral-900/30 opacity-65'
                        : 'border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/35 dark:bg-neutral-900/40 hover:border-blue-300 dark:hover:border-blue-800 cursor-pointer'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    {/* INFO DA CONTA */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded text-[10px] font-black uppercase shrink-0">
                          {origin.code}
                        </span>
                        <h4 className="font-bold text-sm text-neutral-900 dark:text-white truncate">
                          {origin.name}
                        </h4>
                        {origin.bank && (
                          <span className="text-[11px] text-neutral-400 truncate hidden md:inline">
                            • {origin.bank}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center gap-2.5">
                        <div className="h-1.5 w-24 sm:w-28 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden shrink-0">
                          <div
                            className={`h-full transition-all duration-500 rounded-full ${
                              isEmpty ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-[#003B6F] dark:bg-blue-500'
                            }`}
                            style={{ width: `${remainingPercent}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-neutral-500 truncate">
                          Inicial {formatCurrency(initial)}
                          {totalDebited > 0 && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold"> • -{formatCurrency(totalDebited)}</span>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* SALDO + AÇÕES DIRETAS */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <div className="text-left sm:text-right mr-1">
                        <span className="text-[9px] text-neutral-400 uppercase font-bold block leading-none">Disponível</span>
                        <span className={`text-sm font-black font-['Montserrat'] ${
                          isEmpty ? 'text-rose-600 dark:text-rose-400' :
                          isLow ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}>
                          {formatCurrency(remainingBalance)}
                        </span>
                      </div>

                      {!isEmpty && selectedDestObj && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTogglePartialOrigin(origin.id);
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                            isPartialOpen
                              ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-300 dark:hover:bg-neutral-700'
                              : 'bg-[#003B6F] hover:bg-[#002b52] text-white shadow-xs active:scale-[0.98]'
                          }`}
                          title={isPartialOpen ? 'Fechar digitação' : `Digitar valor para transferir para ${selectedDestObj.name}`}
                        >
                          {isPartialOpen ? (
                            <>
                              <X size={13} />
                              <span>Fechar</span>
                            </>
                          ) : (
                            <>
                              <span>Transferir</span>
                              <ArrowRight size={13} />
                            </>
                          )}
                        </button>
                      )}

                      {isEmpty && (
                        <span className="px-2 py-1 bg-neutral-200/80 dark:bg-neutral-800 text-neutral-500 rounded-lg text-[10px] font-bold uppercase">
                          Zerada
                        </span>
                      )}

                      <div className="flex items-center gap-0.5 pl-1 border-l border-neutral-200 dark:border-neutral-800">
                        <button
                          type="button"
                          onClick={(e) => handleEditOrigin(origin, e)}
                          className="p-1.5 text-neutral-400 hover:text-[#003B6F] dark:hover:text-blue-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-all"
                          title="Editar Conta"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteOrigin(origin.id, e)}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-all"
                          title="Excluir Conta"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* MINI-FORMULÁRIO INLINE PARA VALOR PARCIAL / OBSERVAÇÃO */}
                  {isPartialOpen && selectedDestObj && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (isInsufficientBalance || numericAmount <= 0) return;
                        executeDirectAllocation(origin.id, selectedDestObj.id, numericAmount, observationInput);
                      }}
                      className="mt-2.5 pt-2.5 border-t border-blue-200/70 dark:border-blue-900/50 space-y-2 animate-in slide-in-from-top-1 duration-150"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-4 relative">
                          <span className="absolute left-2.5 top-2 text-neutral-400 font-bold text-xs">R$</span>
                          <input
                            type="text"
                            autoFocus
                            value={amountInput}
                            onChange={(e) => setAmountInput(applyCurrencyMask(e.target.value))}
                            placeholder="Digite o valor..."
                            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white font-bold text-xs focus:ring-2 focus:ring-[#003B6F] outline-none"
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <input
                            type="text"
                            value={observationInput}
                            onChange={(e) => setObservationInput(e.target.value)}
                            placeholder="Observação opcional..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white text-xs focus:ring-2 focus:ring-[#003B6F] outline-none"
                          />
                        </div>
                        <div className="sm:col-span-3 flex gap-1.5">
                          <button
                            type="submit"
                            disabled={isSaving || isInsufficientBalance || numericAmount <= 0}
                            className="flex-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-neutral-300 dark:disabled:bg-neutral-800 disabled:text-neutral-500 text-white rounded-lg text-xs font-bold transition-colors"
                          >
                            {isThisOriginSaving ? 'Salvando...' : 'Confirmar'}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-neutral-500">
                          Destino: <strong className="text-neutral-800 dark:text-neutral-200">{selectedDestObj.code} — {selectedDestObj.name}</strong>
                        </span>
                        <div className="flex items-center gap-2.5">
                          {quickSendAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => setAmountInput(applyCurrencyMask(quickSendAmount.toFixed(2)))}
                              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                              title="Preencher o menor valor entre o saldo disponível e a pendência do destino"
                            >
                              Preencher máx. ({formatCurrency(quickSendAmount)})
                            </button>
                          )}
                          {remainingBalance > 0 && remainingBalance !== quickSendAmount && (
                            <button
                              type="button"
                              onClick={() => setAmountInput(applyCurrencyMask(remainingBalance.toFixed(2)))}
                              className="text-[11px] font-bold text-[#003B6F] dark:text-blue-400 hover:underline"
                              title="Preencher 100% do saldo disponível desta conta"
                            >
                              Todo saldo ({formatCurrency(remainingBalance)})
                            </button>
                          )}
                        </div>
                      </div>

                      {isInsufficientBalance && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                          <ShieldAlert size={13} /> Saldo insuficiente nesta conta (máx. {formatCurrency(remainingBalance)}).
                        </p>
                      )}
                      {willCauseSurplus && !isInsufficientBalance && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1">
                          <AlertTriangle size={13} /> Excede a pendência de {selectedDestObj.code} em {formatCurrency(surplusAmountAlert)} (superávit).
                        </p>
                      )}
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* COLUNA DIREITA (5/12): DEMANDAS DE DESTINO (ESCOLHER O ALVO) */}
        <div className="xl:col-span-5 bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-5 shadow-sm flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400 font-bold">
              <div className="p-2 bg-emerald-50 dark:bg-emerald-900/30 rounded-xl">
                <Target size={18} />
              </div>
              <div>
                <h3 className="text-base font-black tracking-tight font-['Montserrat'] text-neutral-900 dark:text-white">
                  2. Demandas de Destino (Alvo)
                </h3>
                <p className="text-[11px] text-neutral-500 font-normal">
                  Clique na demanda que deseja cobrir agora
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyPendingDestinations(prev => !prev)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                  onlyPendingDestinations
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                {onlyPendingDestinations ? `Liquidadas ocultas (${hiddenLiquidatedDestsCount})` : 'Só pendentes'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddDestModal(true)}
                className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
                title="Adicionar Nova Demanda Manual"
              >
                <Plus size={14} />
                <span>Nova</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {destinations.length === 0 && !isLoading && (
              <div className="text-center py-8 px-4 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
                <div className="w-11 h-11 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto mb-2">
                  <FileSpreadsheet size={22} />
                </div>
                <h4 className="font-bold text-sm text-neutral-800 dark:text-neutral-200">
                  Nenhuma Demanda de Destino
                </h4>
                <p className="text-xs text-neutral-500 mt-1 max-w-xs mx-auto">
                  Importe automaticamente as 4 demandas dos extratos de {formatMonthLabel(selectedCompetence)}:
                </p>
                <button
                  type="button"
                  onClick={() => handleSyncWithExtratos()}
                  disabled={isSyncingExtratos}
                  className="mt-3.5 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs rounded-xl shadow-md transition-all inline-flex items-center gap-2"
                >
                  <Zap size={14} />
                  <span>Importar 4 Demandas dos Extratos</span>
                </button>
              </div>
            )}

            {destinations.length > 0 && visibleDestinations.length === 0 && (
              <div className="text-center py-8 px-4 border border-dashed border-emerald-200 dark:border-emerald-900 rounded-2xl bg-emerald-50/30 dark:bg-emerald-950/20">
                <CheckCircle2 size={28} className="mx-auto text-emerald-500 mb-2" />
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  Todas as demandas estão 100% liquidadas!
                </p>
                <button
                  type="button"
                  onClick={() => setOnlyPendingDestinations(false)}
                  className="mt-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:underline"
                >
                  Mostrar demandas liquidadas
                </button>
              </div>
            )}

            {visibleDestinations.map(dest => {
              const { totalRequired, totalAllocated, pendingDemand, progressPercent, isLiquidated, surplus } = getDestinationTotals(dest.id);
              const isSelected = selectedDestinationId === dest.id;
              const linkedCategory = getDestinationExtratoCategory(dest);
              const categorySummary = linkedCategory ? extratoSummaries[linkedCategory] : null;
              const isSyncedWithExtrato = categorySummary && totalRequired === categorySummary.total && categorySummary.total > 0;

              return (
                <div
                  key={dest.id}
                  onClick={() => {
                    setSelectedDestinationId(dest.id);
                    setExpandedPartialOriginId(null);
                  }}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/25 shadow-sm ring-2 ring-emerald-500/20'
                      : 'border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/35 dark:bg-neutral-900/40 hover:border-emerald-300 dark:hover:border-emerald-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded text-[10px] font-black uppercase">
                          {dest.code}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                          dest.priority === 'Alta' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' :
                          dest.priority === 'Média' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' :
                          'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                        }`}>
                          {dest.priority}
                        </span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 bg-emerald-600 text-white rounded text-[9px] font-black uppercase tracking-wider">
                            Alvo Atual
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-neutral-900 dark:text-white mt-1 truncate">
                        {dest.name}
                      </h4>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        {isLiquidated ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#00A86B]/15 text-[#00A86B] border border-[#00A86B]/30 rounded-full text-[10px] font-black">
                            <CheckCircle2 size={11} /> Liquidada
                          </span>
                        ) : (
                          <>
                            <span className="text-[9px] text-neutral-400 uppercase font-bold block leading-none">Falta</span>
                            <span className="text-sm font-black font-['Montserrat'] text-neutral-900 dark:text-white">
                              {formatCurrency(pendingDemand)}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 pl-1 border-l border-neutral-200 dark:border-neutral-800">
                        <button
                          type="button"
                          onClick={(e) => handleEditDest(dest, e)}
                          className="p-1 text-neutral-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded-md transition-all"
                          title="Editar Demanda"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteDest(dest.id, e)}
                          className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-md transition-all"
                          title="Excluir Demanda"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* BARRA COMPACTA DE COBERTURA */}
                  <div className="mt-2">
                    <div className="h-1.5 w-full bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 rounded-full ${
                          isLiquidated ? 'bg-[#00A86B]' : 'bg-gradient-to-r from-blue-500 to-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, progressPercent)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 mt-1 gap-2">
                      <span className="truncate">
                        <strong className="text-emerald-600 dark:text-emerald-400">{formatCurrency(totalAllocated)}</strong> / {formatCurrency(totalRequired)} ({progressPercent.toFixed(0)}%)
                      </span>
                      {categorySummary && !isSyncedWithExtrato && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSyncWithExtratos(linkedCategory!);
                          }}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 shrink-0"
                          title="Atualizar total da demanda para o valor apurado no extrato"
                        >
                          <RefreshCw size={10} /> Extrato: {formatCurrency(categorySummary.total)}
                        </button>
                      )}
                      {categorySummary && isSyncedWithExtrato && (
                        <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-0.5 shrink-0">
                          <Link2 size={10} /> Extrato OK
                        </span>
                      )}
                    </div>
                  </div>

                  {/* MINI-RESUMO DE ORIGENS ALOCADAS NESTE DESTINO (COM ESTORNO RÁPIDO) */}
                  {(() => {
                    const destAllocs = allocations.filter(a => a.destinationId === dest.id);
                    if (destAllocs.length === 0) return null;
                    return (
                      <div className="mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/80 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold text-neutral-400 uppercase mr-0.5">Origens:</span>
                        {destAllocs.map(alloc => {
                          const orig = origins.find(o => o.id === alloc.originId);
                          return (
                            <span
                              key={alloc.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[10px] font-semibold text-neutral-700 dark:text-neutral-200"
                              title={alloc.observation || `Transferido às ${alloc.timestamp}`}
                            >
                              <strong className="text-[#003B6F] dark:text-blue-400">{orig?.code || 'ORIG'}</strong>
                              <span>{formatCurrency(alloc.amount)}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveAllocation(alloc.id);
                                }}
                                className="ml-0.5 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                                title="Estornar este lançamento"
                              >
                                <X size={10} />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {surplus > 0 && (
                    <div className="mt-1.5 px-2 py-1 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 rounded-lg text-[10px] flex items-center gap-1">
                      <Info size={11} /> Superávit: +{formatCurrency(surplus)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* HISTÓRICO & EXTRATO DE ALOCAÇÕES REALIZADAS */}
      <div className="bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 md:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-neutral-100 dark:border-neutral-800">
          <div>
            <h3 className="text-xl font-black text-[#003B6F] dark:text-white font-['Montserrat'] flex items-center gap-2">
              <FileSpreadsheet size={22} /> Extrato de Remanejamentos Efetuados
            </h3>
            <p className="text-xs text-neutral-500 mt-1">
              Registro auditável de transferências entre saldos bancários de origem e necessidades de destino.
            </p>
          </div>
          <div className="text-xs text-neutral-500 font-semibold bg-neutral-100 dark:bg-neutral-800 px-4 py-2 rounded-xl">
            Total de Registros: <strong className="text-neutral-900 dark:text-white">{allocations.length}</strong>
          </div>
        </div>

        {allocations.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-neutral-200 dark:border-neutral-800 rounded-2xl">
            <Clock size={36} className="mx-auto text-neutral-300 dark:text-neutral-700 mb-3" />
            <h4 className="font-bold text-neutral-700 dark:text-neutral-300 text-sm">Nenhum remanejamento registrado</h4>
            <p className="text-xs text-neutral-400 max-w-md mx-auto mt-1">
              Selecione uma demanda de destino à direita e clique em <strong>Enviar</strong> nas contas de origem à esquerda para registrar sua primeira transferência.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-black uppercase tracking-widest text-neutral-400">
                  <th className="py-3 px-4">Horário</th>
                  <th className="py-3 px-4">Conta de Origem (Débito)</th>
                  <th className="py-3 px-4">Conta de Destino (Crédito)</th>
                  <th className="py-3 px-4 text-right">Valor Retirado</th>
                  <th className="py-3 px-4">Observação</th>
                  <th className="py-3 px-4 text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                {allocations.map((alloc) => {
                  const orig = origins.find(o => o.id === alloc.originId);
                  const dest = destinations.find(d => d.id === alloc.destinationId);

                  return (
                    <tr 
                      key={alloc.id}
                      className="border-b border-neutral-100 dark:border-neutral-800/60 hover:bg-neutral-50 dark:hover:bg-neutral-800/30 transition-colors text-sm"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs text-neutral-500">
                        {alloc.timestamp}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-neutral-900 dark:text-white">
                        <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded text-[10px] font-bold mr-2">
                          {orig?.code || 'N/A'}
                        </span>
                        {orig?.name || alloc.originId}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-emerald-600 dark:text-emerald-400">
                        <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 rounded text-[10px] font-bold mr-2">
                          {dest?.code || 'N/A'}
                        </span>
                        {dest?.name || alloc.destinationId}
                      </td>
                      <td className="py-3.5 px-4 text-right font-black font-['Montserrat'] text-neutral-900 dark:text-white">
                        {formatCurrency(alloc.amount)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-500 max-w-xs truncate">
                        {alloc.observation || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => handleRemoveAllocation(alloc.id)}
                          className="p-2 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-all"
                          title="Desfazer / Estornar este lançamento"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL ADICIONAR ORIGEM */}
      {showAddOriginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-black text-[#003B6F] dark:text-white mb-4">
              {editingOriginId ? 'Editar Conta de Origem' : 'Nova Conta de Origem (Saldo)'}
            </h3>
            <form onSubmit={handleAddOriginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Código Identificador</label>
                <input
                  type="text"
                  placeholder="Ex: 007-ROYALTY"
                  value={newOrigin.code}
                  onChange={e => setNewOrigin({ ...newOrigin, code: e.target.value })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Nome da Conta / Fonte</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Fundo Especial de Saúde"
                  value={newOrigin.name}
                  onChange={e => setNewOrigin({ ...newOrigin, name: e.target.value })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Dados Bancários / Descrição</label>
                <input
                  type="text"
                  placeholder="Ex: Banco do Brasil Ag 1234 C/C 9999"
                  value={newOrigin.bank}
                  onChange={e => setNewOrigin({ ...newOrigin, bank: e.target.value })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Saldo Inicial (R$)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-neutral-400 font-bold text-sm">R$</span>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 1.500.000,00"
                    value={newOrigin.initialBalance}
                    onChange={e => setNewOrigin({ ...newOrigin, initialBalance: applyCurrencyMask(e.target.value) })}
                    className="w-full pl-10 pr-3 py-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                  />
                </div>
                {newOrigin.initialBalance && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
                    Valor formatado: {formatCurrency(parseBRLToNumber(newOrigin.initialBalance))}
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddOriginModal(false);
                    setEditingOriginId(null);
                    setNewOrigin({ code: '', name: '', bank: '', initialBalance: '' });
                  }}
                  className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 bg-[#003B6F] disabled:opacity-60 text-white rounded-xl text-xs font-bold"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Conta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADICIONAR DESTINO */}
      {showAddDestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-black text-[#003B6F] dark:text-white mb-4">
              {editingDestId ? 'Editar Demanda de Destino' : 'Nova Conta de Destino (Demanda)'}
            </h3>
            <form onSubmit={handleAddDestSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Código Identificador</label>
                <input
                  type="text"
                  placeholder="Ex: DEST-06"
                  value={newDest.code}
                  onChange={e => setNewDest({ ...newDest, code: e.target.value })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Nome da Demanda / Projeto</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Reforma da Escola Central"
                  value={newDest.name}
                  onChange={e => setNewDest({ ...newDest, name: e.target.value })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Secretaria / Departamento</label>
                <input
                  type="text"
                  placeholder="Ex: Secretaria de Obras"
                  value={newDest.department}
                  onChange={e => setNewDest({ ...newDest, department: e.target.value })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Valor Total Geral Exigido (R$)</label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-neutral-400 font-bold text-sm">R$</span>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 350.000,00"
                    value={newDest.totalRequired}
                    onChange={e => setNewDest({ ...newDest, totalRequired: applyCurrencyMask(e.target.value) })}
                    className="w-full pl-10 pr-3 py-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                  />
                </div>
                {newDest.totalRequired && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
                    Valor formatado: {formatCurrency(parseBRLToNumber(newDest.totalRequired))}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-500 mb-1">Prioridade</label>
                <select
                  value={newDest.priority}
                  onChange={e => setNewDest({ ...newDest, priority: e.target.value as any })}
                  className="w-full p-2.5 border rounded-xl dark:bg-neutral-900 dark:border-neutral-800 text-sm font-semibold"
                >
                  <option value="Alta">Alta</option>
                  <option value="Média">Média</option>
                  <option value="Normal">Normal</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDestModal(false);
                    setEditingDestId(null);
                    setNewDest({ code: '', name: '', department: '', totalRequired: '', priority: 'Normal' });
                  }}
                  className="px-4 py-2 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 bg-[#00A86B] disabled:opacity-60 text-white rounded-xl text-xs font-bold"
                >
                  {isSaving ? 'Salvando...' : 'Salvar Demanda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {itemToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md animate-in fade-in">
          <div className="bg-white dark:bg-[#1f1f1f] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-full bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
              <Trash2 size={32} />
            </div>
            <h3 className="text-xl font-black text-neutral-900 dark:text-white mb-2">
              Confirmar Exclusão
            </h3>
            <p className="text-sm text-neutral-500 mb-6 leading-relaxed">
              {itemToDelete.type === 'origin' && 'Tem certeza que deseja excluir esta conta de origem? Todos os remanejamentos vinculados também serão removidos.'}
              {itemToDelete.type === 'dest' && 'Tem certeza que deseja excluir esta demanda de destino? Todos os remanejamentos vinculados também serão removidos.'}
              {itemToDelete.type === 'allocation' && 'Tem certeza que deseja estornar e excluir este lançamento de remanejamento?'}
              <br/><strong className="text-rose-500">Esta ação não pode ser desfeita.</strong>
            </p>
            <div className="flex justify-stretch w-full gap-3">
              <button
                onClick={() => setItemToDelete(null)}
                className="flex-1 px-4 py-3 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-xl text-sm font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={confirmDeletion}
                className="flex-1 px-4 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold shadow-lg shadow-rose-600/20 transition-colors"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE RESTAURAÇÃO DE SALDOS */}
      {showResetConfirmModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md animate-in fade-in">
          <div className="bg-white dark:bg-[#1f1f1f] border border-neutral-200 dark:border-neutral-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4">
              <RefreshCw size={30} />
            </div>
            <h3 className="text-xl font-black text-neutral-900 dark:text-white mb-2">
              Restaurar Saldos Originais
            </h3>
            <p className="text-sm text-neutral-500 mb-6 leading-relaxed">
              Deseja limpar todos os {allocations.length} remanejamento(s) de <strong>{formatMonthLabel(selectedCompetence)}</strong> e restaurar os saldos iniciais desta competência?
              <br />
              <span className="text-xs text-neutral-400">Os demais meses permanecerão intactos.</span>
              <br />
              <strong className="text-rose-500">Esta ação não pode ser desfeita.</strong>
            </p>
            <div className="flex justify-stretch w-full gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                disabled={isSaving}
                className="flex-1 px-4 py-3 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-xl text-sm font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                disabled={isSaving}
                className="flex-1 px-4 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-sm font-bold shadow-lg shadow-rose-600/20 transition-colors"
              >
                {isSaving ? 'Restaurando...' : 'Restaurar'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>

    {/* RELATÓRIO IMPRIMÍVEL PARA TESOURARIA / BANCO (VISÍVEL APENAS NA IMPRESSÃO A4) */}
    <RemanejamentoPrintReport
      currentInstitution={currentInstitution}
      competenceLabel={formatMonthLabel(selectedCompetence)}
      origins={origins}
      destinations={destinations}
      allocations={allocations}
      getOriginTotals={getOriginTotals}
      getDestinationTotals={getDestinationTotals}
      formatCurrency={formatCurrency}
    />
    </>
  );
};
