import React, { useMemo, useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import {
  BarChart3,
  Plus,
  Edit2,
  Trash2,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  AlertTriangle,
  ArrowRightLeft,
  School,
  Landmark,
  Award,
  ArrowRight
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line
} from 'recharts';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import {
  ESFERA_NOTA_LABELS,
  EsferaReferenciaNota,
  NotaEducacaoMunicipio,
  PremiacoesBundle
} from '../types';
import { logPremiacoesAudit } from '../premiacoesService';
import { NotasHistoricoTabela } from './NotasHistoricoTabela';
import { NumericFormKey, formatBRL, getSeloEducacaoBadge } from './notasHelpers';

interface NotasComparativoDashboardProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
  onOpenVaarChecklist?: () => void;
}


export const NotasComparativoDashboard: React.FC<NotasComparativoDashboardProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh,
  onOpenVaarChecklist
}) => {
  const { notasMunicipio, escolasResultados } = bundle;

  const municipioNotas = useMemo(
    () => notasMunicipio.filter(n => n.esfera_referencia === 'municipio').sort((a, b) => b.ano - a.ano),
    [notasMunicipio]
  );

  const anosDisponiveis = useMemo(
    () => Array.from(new Set<number>(notasMunicipio.map(n => Number(n.ano)))).sort((a, b) => b - a),
    [notasMunicipio]
  );

  const [selectedYear, setSelectedYear] = useState<number>(() => anosDisponiveis[0] || new Date().getFullYear());
  const [compareMode, setCompareMode] = useState<'anos' | 'esferas' | 'escolas'>('anos');
  const [yearA, setYearA] = useState<number>(() => anosDisponiveis[1] || anosDisponiveis[0] || new Date().getFullYear() - 1);
  const [yearB, setYearB] = useState<number>(() => anosDisponiveis[0] || new Date().getFullYear());
  const [schoolAId, setSchoolAId] = useState<string>('');
  const [schoolBId, setSchoolBId] = useState<string>('');

  // Modal de lançamento/edição
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    ano: String(new Date().getFullYear()),
    esfera_referencia: 'municipio' as EsferaReferenciaNota,
    ideb_anos_iniciais: '',
    ideb_anos_finais: '',
    ica_alfabetizacao_pct: '',
    selo_educacao_mt_pts: '',
    saeb_lp_2ano: '',
    saeb_mat_2ano: '',
    saeb_lp_5ano: '',
    saeb_mat_5ano: '',
    saeb_lp_9ano: '',
    saeb_mat_9ano: '',
    participacao_saeb_pct: '',
    aprovacao_pct: '',
    reprovacao_pct: '',
    abandono_pct: '',
    vaar_habilitado: 'indefinido',
    vaar_valor_repassado: '',
    fonte_dados: 'INEP / SAEB / SEDUC-MT',
    observacoes: ''
  });

  const activeYear = anosDisponiveis.includes(selectedYear) ? selectedYear : (anosDisponiveis[0] || new Date().getFullYear());
  const currentMunNota = useMemo(
    () => notasMunicipio.find(n => n.ano === activeYear && n.esfera_referencia === 'municipio') || municipioNotas[0] || null,
    [notasMunicipio, activeYear, municipioNotas]
  );
  const currentMetaNota = useMemo(
    () => notasMunicipio.find(n => n.ano === activeYear && n.esfera_referencia === 'meta') || null,
    [notasMunicipio, activeYear]
  );

  // Comparativo Ano A vs Ano B
  const notaAnoA = municipioNotas.find(n => n.ano === yearA) || municipioNotas[1] || null;
  const notaAnoB = municipioNotas.find(n => n.ano === yearB) || municipioNotas[0] || null;

  const yearComparisonRows = useMemo(() => {
    const metrics: Array<{ label: string; key: keyof NotaEducacaoMunicipio; unit: string; invertGood?: boolean }> = [
      { label: 'IDEB — Anos Iniciais', key: 'ideb_anos_iniciais', unit: '' },
      { label: 'IDEB — Anos Finais', key: 'ideb_anos_finais', unit: '' },
      { label: 'Alfabetização (ICA 2º Ano)', key: 'ica_alfabetizacao_pct', unit: '%' },
      { label: 'Selo EducAção MT', key: 'selo_educacao_mt_pts', unit: ' pts' },
      { label: 'SAEB Português (5º Ano)', key: 'saeb_lp_5ano', unit: '' },
      { label: 'SAEB Matemática (5º Ano)', key: 'saeb_mat_5ano', unit: '' },
      { label: 'SAEB Português (9º Ano)', key: 'saeb_lp_9ano', unit: '' },
      { label: 'SAEB Matemática (9º Ano)', key: 'saeb_mat_9ano', unit: '' },
      { label: 'Participação SAEB (Piso VAAR 80%)', key: 'participacao_saeb_pct', unit: '%' },
      { label: 'Taxa de Aprovação', key: 'aprovacao_pct', unit: '%' },
      { label: 'Taxa de Reprovação', key: 'reprovacao_pct', unit: '%', invertGood: true },
      { label: 'Taxa de Abandono', key: 'abandono_pct', unit: '%', invertGood: true }
    ];

    return metrics.map(m => {
      const valA = notaAnoA?.[m.key] != null ? Number(notaAnoA[m.key]) : null;
      const valB = notaAnoB?.[m.key] != null ? Number(notaAnoB[m.key]) : null;
      const delta = valA != null && valB != null ? Number((valB - valA).toFixed(2)) : null;
      return { ...m, valA, valB, delta };
    });
  }, [notaAnoA, notaAnoB]);

  const historyLineData = useMemo(() => {
    return [...municipioNotas]
      .sort((a, b) => a.ano - b.ano)
      .map(n => ({
        ano: String(n.ano),
        IDEB_AI: n.ideb_anos_iniciais ?? null,
        IDEB_AF: n.ideb_anos_finais ?? null,
        ICA_Pct: n.ica_alfabetizacao_pct ?? null,
        Part_SAEB: n.participacao_saeb_pct ?? null
      }));
  }, [municipioNotas]);

  // Comparativo Esferas (Município x Meta x Estado MT x Brasil no ano selecionado)
  const sphereComparisonChart = useMemo(() => {
    const mun = notasMunicipio.find(n => n.ano === activeYear && n.esfera_referencia === 'municipio');
    const meta = notasMunicipio.find(n => n.ano === activeYear && n.esfera_referencia === 'meta');
    const mt = notasMunicipio.find(n => n.ano === activeYear && n.esfera_referencia === 'estado_mt');
    const br = notasMunicipio.find(n => n.ano === activeYear && n.esfera_referencia === 'brasil');

    return [
      {
        indicador: 'IDEB AI (×10)',
        Municipio: mun?.ideb_anos_iniciais != null ? Number((mun.ideb_anos_iniciais * 10).toFixed(1)) : 0,
        Meta: meta?.ideb_anos_iniciais != null ? Number((meta.ideb_anos_iniciais * 10).toFixed(1)) : 0,
        EstadoMT: mt?.ideb_anos_iniciais != null ? Number((mt.ideb_anos_iniciais * 10).toFixed(1)) : 0,
        Brasil: br?.ideb_anos_iniciais != null ? Number((br.ideb_anos_iniciais * 10).toFixed(1)) : 0
      },
      {
        indicador: 'IDEB AF (×10)',
        Municipio: mun?.ideb_anos_finais != null ? Number((mun.ideb_anos_finais * 10).toFixed(1)) : 0,
        Meta: meta?.ideb_anos_finais != null ? Number((meta.ideb_anos_finais * 10).toFixed(1)) : 0,
        EstadoMT: mt?.ideb_anos_finais != null ? Number((mt.ideb_anos_finais * 10).toFixed(1)) : 0,
        Brasil: br?.ideb_anos_finais != null ? Number((br.ideb_anos_finais * 10).toFixed(1)) : 0
      },
      {
        indicador: 'ICA Alfab. (%)',
        Municipio: mun?.ica_alfabetizacao_pct ?? 0,
        Meta: meta?.ica_alfabetizacao_pct ?? 0,
        EstadoMT: mt?.ica_alfabetizacao_pct ?? 0,
        Brasil: br?.ica_alfabetizacao_pct ?? 0
      },
      {
        indicador: 'Part. SAEB (%)',
        Municipio: mun?.participacao_saeb_pct ?? 0,
        Meta: meta?.participacao_saeb_pct ?? 80,
        EstadoMT: mt?.participacao_saeb_pct ?? 0,
        Brasil: br?.participacao_saeb_pct ?? 0
      },
      {
        indicador: 'Aprovação (%)',
        Municipio: mun?.aprovacao_pct ?? 0,
        Meta: meta?.aprovacao_pct ?? 0,
        EstadoMT: mt?.aprovacao_pct ?? 0,
        Brasil: br?.aprovacao_pct ?? 0
      }
    ];
  }, [notasMunicipio, activeYear]);

  // Comparativo Escola A vs Escola B
  const schoolA = escolasResultados.find(s => s.id === schoolAId) || escolasResultados[0] || null;
  const schoolB = escolasResultados.find(s => s.id === schoolBId) || escolasResultados[1] || null;

  const schoolCompareChart = useMemo(() => {
    if (!schoolA && !schoolB) return [];
    return [
      { metrica: 'Alfabetização (%)', EscolaA: schoolA?.alfabetizacao_pct ?? 0, EscolaB: schoolB?.alfabetizacao_pct ?? 0 },
      { metrica: 'Frequência (%)', EscolaA: schoolA?.frequencia_pct ?? 0, EscolaB: schoolB?.frequencia_pct ?? 0 },
      { metrica: 'Aprovação (%)', EscolaA: schoolA?.aprovacao_pct ?? 0, EscolaB: schoolB?.aprovacao_pct ?? 0 },
      { metrica: 'IDEB (×10)', EscolaA: schoolA?.ideb != null ? Number((schoolA.ideb * 10).toFixed(1)) : 0, EscolaB: schoolB?.ideb != null ? Number((schoolB.ideb * 10).toFixed(1)) : 0 }
    ];
  }, [schoolA, schoolB]);

  const openNewModal = (esfera: EsferaReferenciaNota = 'municipio') => {
    setEditingId(null);
    setForm({
      ano: String(activeYear),
      esfera_referencia: esfera,
      ideb_anos_iniciais: '',
      ideb_anos_finais: '',
      ica_alfabetizacao_pct: '',
      selo_educacao_mt_pts: '',
      saeb_lp_2ano: '',
      saeb_mat_2ano: '',
      saeb_lp_5ano: '',
      saeb_mat_5ano: '',
      saeb_lp_9ano: '',
      saeb_mat_9ano: '',
      participacao_saeb_pct: '',
      aprovacao_pct: '',
      reprovacao_pct: '',
      abandono_pct: '',
      vaar_habilitado: 'indefinido',
      vaar_valor_repassado: '',
      fonte_dados: 'INEP / SAEB / SEDUC-MT',
      observacoes: ''
    });
    setShowModal(true);
  };

  const openEditModal = (n: NotaEducacaoMunicipio) => {
    setEditingId(n.id);
    setForm({
      ano: String(n.ano),
      esfera_referencia: n.esfera_referencia,
      ideb_anos_iniciais: n.ideb_anos_iniciais != null ? String(n.ideb_anos_iniciais) : '',
      ideb_anos_finais: n.ideb_anos_finais != null ? String(n.ideb_anos_finais) : '',
      ica_alfabetizacao_pct: n.ica_alfabetizacao_pct != null ? String(n.ica_alfabetizacao_pct) : '',
      selo_educacao_mt_pts: n.selo_educacao_mt_pts != null ? String(n.selo_educacao_mt_pts) : '',
      saeb_lp_2ano: n.saeb_lp_2ano != null ? String(n.saeb_lp_2ano) : '',
      saeb_mat_2ano: n.saeb_mat_2ano != null ? String(n.saeb_mat_2ano) : '',
      saeb_lp_5ano: n.saeb_lp_5ano != null ? String(n.saeb_lp_5ano) : '',
      saeb_mat_5ano: n.saeb_mat_5ano != null ? String(n.saeb_mat_5ano) : '',
      saeb_lp_9ano: n.saeb_lp_9ano != null ? String(n.saeb_lp_9ano) : '',
      saeb_mat_9ano: n.saeb_mat_9ano != null ? String(n.saeb_mat_9ano) : '',
      participacao_saeb_pct: n.participacao_saeb_pct != null ? String(n.participacao_saeb_pct) : '',
      aprovacao_pct: n.aprovacao_pct != null ? String(n.aprovacao_pct) : '',
      reprovacao_pct: n.reprovacao_pct != null ? String(n.reprovacao_pct) : '',
      abandono_pct: n.abandono_pct != null ? String(n.abandono_pct) : '',
      vaar_habilitado: n.vaar_habilitado === true ? 'sim' : n.vaar_habilitado === false ? 'nao' : 'indefinido',
      vaar_valor_repassado: n.vaar_valor_repassado != null ? String(n.vaar_valor_repassado) : '',
      fonte_dados: n.fonte_dados || 'INEP / SAEB / SEDUC-MT',
      observacoes: n.observacoes || ''
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const toNum = (v: string) => (v !== '' ? Number(v) : null);
      const payload = {
        institution_id: institutionId,
        ano: Number(form.ano) || new Date().getFullYear(),
        esfera_referencia: form.esfera_referencia,
        ideb_anos_iniciais: toNum(form.ideb_anos_iniciais),
        ideb_anos_finais: toNum(form.ideb_anos_finais),
        ica_alfabetizacao_pct: toNum(form.ica_alfabetizacao_pct),
        selo_educacao_mt_pts: toNum(form.selo_educacao_mt_pts),
        saeb_lp_2ano: toNum(form.saeb_lp_2ano),
        saeb_mat_2ano: toNum(form.saeb_mat_2ano),
        saeb_lp_5ano: toNum(form.saeb_lp_5ano),
        saeb_mat_5ano: toNum(form.saeb_mat_5ano),
        saeb_lp_9ano: toNum(form.saeb_lp_9ano),
        saeb_mat_9ano: toNum(form.saeb_mat_9ano),
        participacao_saeb_pct: toNum(form.participacao_saeb_pct),
        aprovacao_pct: toNum(form.aprovacao_pct),
        reprovacao_pct: toNum(form.reprovacao_pct),
        abandono_pct: toNum(form.abandono_pct),
        vaar_habilitado: form.vaar_habilitado === 'sim' ? true : form.vaar_habilitado === 'nao' ? false : null,
        vaar_valor_repassado: toNum(form.vaar_valor_repassado),
        fonte_dados: form.fonte_dados.trim() || null,
        observacoes: form.observacoes.trim() || null,
        updated_by: userName,
        updated_at: new Date().toISOString()
      };

      if (editingId) {
        const { error } = await supabase
          .from('edu_premiacoes_notas_municipio')
          .update(payload)
          .eq('id', editingId)
          .eq('institution_id', institutionId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('edu_premiacoes_notas_municipio')
          .upsert(payload, { onConflict: 'institution_id,ano,esfera_referencia' });
        if (error) throw error;
      }

      await logPremiacoesAudit(
        institutionId,
        'notas_educacao',
        editingId ? 'ATUALIZAR' : 'LANCAR',
        `Notas (${ESFERA_NOTA_LABELS[form.esfera_referencia]}) do ano ${payload.ano} salvas.`,
        userName
      );
      showToast(`Notas de ${payload.ano} (${ESFERA_NOTA_LABELS[form.esfera_referencia]}) salvas com sucesso!`, 'success');
      setSelectedYear(payload.ano);
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao salvar notas: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (n: NotaEducacaoMunicipio) => {
    if (!confirm(`Excluir o registro de notas de ${n.ano} (${ESFERA_NOTA_LABELS[n.esfera_referencia]})?`)) return;
    const { error } = await supabase
      .from('edu_premiacoes_notas_municipio')
      .delete()
      .eq('id', n.id)
      .eq('institution_id', institutionId);
    if (!error) {
      showToast('Registro de notas removido.', 'success');
      await onRefresh();
    }
  };

  const seloBadge = getSeloEducacaoBadge(currentMunNota?.selo_educacao_mt_pts);
  const saebPart = currentMunNota?.participacao_saeb_pct;
  const vaarPartOk = saebPart != null && saebPart >= 80;

  return (
    <div className="space-y-6">
      {/* CABEÇALHO & AÇÕES */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 md:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            <BarChart3 size={12} /> Painel Oficial de Desempenho Educacional & VAAR/Fundeb
          </span>
          <h2 className="text-xl font-black text-slate-900 dark:text-white font-['Montserrat'] mt-1">
            Dashboard de Notas da Educação & Comparativos
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Acompanhe IDEB, SAEB, Alfabetização (ICA), Selo EducAção MT e VAAR/Fundeb — compare anos, metas, médias estadual/nacional e escolas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {anosDisponiveis.length > 0 && (
            <select
              value={activeYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black"
            >
              {anosDisponiveis.map(a => (
                <option key={a} value={a}>Ano-Base: {a}</option>
              ))}
            </select>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => openNewModal('municipio')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <Plus size={14} /> Lançar Notas / Referência
            </button>
          )}
        </div>
      </div>

      {/* 6 CARDS DAS NOTAS OFICIAIS DO MUNICÍPIO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <p className="text-[10px] font-bold uppercase text-slate-500">IDEB — Anos Iniciais ({activeYear})</p>
          <div className="flex items-baseline justify-between mt-1">
            <p className="text-3xl font-black text-indigo-600 dark:text-indigo-400 font-['Montserrat']">
              {currentMunNota?.ideb_anos_iniciais ?? '—'}
            </p>
            <span className="text-xs font-bold text-slate-500">
              Meta: <strong className="text-slate-800 dark:text-slate-200">{currentMetaNota?.ideb_anos_iniciais ?? '—'}</strong>
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            SAEB 5º Ano — LP: {currentMunNota?.saeb_lp_5ano ?? '—'} • Mat: {currentMunNota?.saeb_mat_5ano ?? '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <p className="text-[10px] font-bold uppercase text-slate-500">IDEB — Anos Finais ({activeYear})</p>
          <div className="flex items-baseline justify-between mt-1">
            <p className="text-3xl font-black text-violet-600 dark:text-violet-400 font-['Montserrat']">
              {currentMunNota?.ideb_anos_finais ?? '—'}
            </p>
            <span className="text-xs font-bold text-slate-500">
              Meta: <strong className="text-slate-800 dark:text-slate-200">{currentMetaNota?.ideb_anos_finais ?? '—'}</strong>
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            SAEB 9º Ano — LP: {currentMunNota?.saeb_lp_9ano ?? '—'} • Mat: {currentMunNota?.saeb_mat_9ano ?? '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <p className="text-[10px] font-bold uppercase text-slate-500">Alfabetização — ICA 2º Ano ({activeYear})</p>
          <div className="flex items-baseline justify-between mt-1">
            <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400 font-['Montserrat']">
              {currentMunNota?.ica_alfabetizacao_pct != null ? `${currentMunNota.ica_alfabetizacao_pct}%` : '—'}
            </p>
            <span className="text-xs font-bold text-slate-500">
              Meta: <strong className="text-slate-800 dark:text-slate-200">{currentMetaNota?.ica_alfabetizacao_pct != null ? `${currentMetaNota.ica_alfabetizacao_pct}%` : '—'}</strong>
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            2º Ano — LP: {currentMunNota?.saeb_lp_2ano ?? '—'} • Mat: {currentMunNota?.saeb_mat_2ano ?? '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Selo EducAção MT ({activeYear})</p>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${seloBadge.cls}`}>{seloBadge.label}</span>
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white font-['Montserrat'] mt-1">
            {currentMunNota?.selo_educacao_mt_pts != null ? `${currentMunNota.selo_educacao_mt_pts} pts` : '—'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Meta Ouro 2026: 465 pontos ou mais</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase text-slate-500">Participação SAEB (Piso VAAR)</p>
            {saebPart != null && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                vaarPartOk
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
              }`}>
                {vaarPartOk ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />}
                {vaarPartOk ? 'Atende VAAR (≥80%)' : 'Abaixo de 80%'}
              </span>
            )}
          </div>
          <p className="text-3xl font-black text-slate-900 dark:text-white font-['Montserrat'] mt-1">
            {saebPart != null ? `${saebPart}%` : '—'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Aprov.: {currentMunNota?.aprovacao_pct != null ? `${currentMunNota.aprovacao_pct}%` : '—'} • Abandono: {currentMunNota?.abandono_pct != null ? `${currentMunNota.abandono_pct}%` : '—'}
          </p>
        </div>

        <div className="bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/30 dark:to-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <Landmark size={12} /> VAAR / Fundeb ({activeYear})
              </p>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                currentMunNota?.vaar_habilitado === true
                  ? 'bg-emerald-600 text-white'
                  : currentMunNota?.vaar_habilitado === false
                    ? 'bg-rose-600 text-white'
                    : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
              }`}>
                {currentMunNota?.vaar_habilitado === true
                  ? 'Habilitado'
                  : currentMunNota?.vaar_habilitado === false
                    ? 'Não Habilitado'
                    : 'Em Verificação'}
              </span>
            </div>
            <p className="text-xl font-black text-emerald-950 dark:text-white font-['Montserrat'] mt-1.5">
              {formatBRL(currentMunNota?.vaar_valor_repassado)}
            </p>
          </div>
          {onOpenVaarChecklist && (
            <button
              type="button"
              onClick={onOpenVaarChecklist}
              className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              <span>Abrir Checklist das 5 Condicionalidades VAAR</span>
              <ArrowRight size={12} />
            </button>
          )}
        </div>
      </div>

      {/* CENTRAL DE COMPARATIVOS INTERATIVOS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 md:p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white font-['Montserrat'] flex items-center gap-2">
              <ArrowRightLeft size={18} className="text-indigo-500" /> Análise Comparativa
            </h3>
            <p className="text-xs text-slate-500">Alterne entre comparativo por anos, Município × Metas/Estado/Brasil ou entre Escolas da rede.</p>
          </div>

          <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setCompareMode('anos')}
              className={`px-3 py-1.5 rounded-lg transition-all ${compareMode === 'anos' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs' : 'text-slate-500'}`}
            >
              Ano × Ano
            </button>
            <button
              type="button"
              onClick={() => setCompareMode('esferas')}
              className={`px-3 py-1.5 rounded-lg transition-all ${compareMode === 'esferas' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs' : 'text-slate-500'}`}
            >
              Município × Meta / MT / Brasil
            </button>
            <button
              type="button"
              onClick={() => setCompareMode('escolas')}
              className={`px-3 py-1.5 rounded-lg transition-all ${compareMode === 'escolas' ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs' : 'text-slate-500'}`}
            >
              Escola × Escola
            </button>
          </div>
        </div>

        {/* MODO 1: ANO x ANO */}
        {compareMode === 'anos' && (
          <div className="space-y-5">
            {municipioNotas.length === 0 ? (
              <div className="text-center py-10 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <Award size={30} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhuma nota municipal lançada ainda</p>
                <p className="text-xs text-slate-400 mt-1">Cadastre as notas oficiais de 2 ou mais anos (ex: 2023, 2025, 2026) para visualizar a evolução e o comparativo automático.</p>
                {canEdit && (
                  <button type="button" onClick={() => openNewModal('municipio')} className="mt-3 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold">
                    + Lançar Primeiro Ano
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-slate-500">Comparar:</span>
                    <select value={notaAnoA?.ano || ''} onChange={e => setYearA(Number(e.target.value))} className="px-3 py-1.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold">
                      {municipioNotas.map(n => <option key={n.id} value={n.ano}>{n.ano}</option>)}
                    </select>
                    <span className="font-black text-slate-400">vs.</span>
                    <select value={notaAnoB?.ano || ''} onChange={e => setYearB(Number(e.target.value))} className="px-3 py-1.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold">
                      {municipioNotas.map(n => <option key={n.id} value={n.ano}>{n.ano}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  <div className="xl:col-span-7 overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase text-slate-400">
                          <th className="py-2 px-3">Indicador Educacional</th>
                          <th className="py-2 px-3 text-right">{notaAnoA?.ano || 'Ano A'}</th>
                          <th className="py-2 px-3 text-right">{notaAnoB?.ano || 'Ano B'}</th>
                          <th className="py-2 px-3 text-right">Variação (Δ)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {yearComparisonRows.map(r => {
                          const isPositive = r.delta != null && (r.invertGood ? r.delta < 0 : r.delta > 0);
                          const isNegative = r.delta != null && (r.invertGood ? r.delta > 0 : r.delta < 0);
                          return (
                            <tr key={r.key} className="border-b border-slate-100 dark:border-slate-800/60">
                              <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">{r.label}</td>
                              <td className="py-2.5 px-3 text-right text-slate-500">{r.valA != null ? `${r.valA}${r.unit}` : '—'}</td>
                              <td className="py-2.5 px-3 text-right font-black text-slate-900 dark:text-white">{r.valB != null ? `${r.valB}${r.unit}` : '—'}</td>
                              <td className="py-2.5 px-3 text-right font-black">
                                {r.delta == null ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  <span className={`inline-flex items-center gap-0.5 ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : isNegative ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                                    {r.delta > 0 ? <TrendingUp size={12} /> : r.delta < 0 ? <TrendingDown size={12} /> : <Minus size={12} />}
                                    {r.delta > 0 ? `+${r.delta}` : r.delta}{r.unit}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="xl:col-span-5 h-72">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Evolução Histórica (ICA % & Participação SAEB %)</p>
                    <ResponsiveContainer width="100%" height="90%">
                      <LineChart data={historyLineData} margin={{ top: 8, right: 12, left: -16, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                        <XAxis dataKey="ano" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line type="monotone" dataKey="ICA_Pct" name="Alfabetização ICA (%)" stroke="#10b981" strokeWidth={2.5} connectNulls />
                        <Line type="monotone" dataKey="Part_SAEB" name="Part. SAEB (%)" stroke="#4f46e5" strokeWidth={2.5} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* MODO 2: MUNICÍPIO x META / ESTADO MT / BRASIL */}
        {compareMode === 'esferas' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Comparativo do ano <strong>{activeYear}</strong>. Cadastre referências de <strong>Meta</strong>, <strong>Média MT</strong> e <strong>Brasil</strong> pelo botão ao lado.
              </p>
              {canEdit && (
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => openNewModal('meta')} className="px-2.5 py-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-xl text-[11px] font-bold">+ Meta {activeYear}</button>
                  <button type="button" onClick={() => openNewModal('estado_mt')} className="px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-[11px] font-bold">+ Média MT {activeYear}</button>
                  <button type="button" onClick={() => openNewModal('brasil')} className="px-2.5 py-1.5 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded-xl text-[11px] font-bold">+ Média Brasil {activeYear}</button>
                </div>
              )}
            </div>

            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sphereComparisonChart} margin={{ top: 8, right: 12, left: -16, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                  <XAxis dataKey="indicador" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Municipio" name="Município" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Meta" name="Meta Oficial" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="EstadoMT" name="Média MT" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Brasil" name="Média Brasil" fill="#64748b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* MODO 3: ESCOLA x ESCOLA */}
        {compareMode === 'escolas' && (
          <div className="space-y-4">
            {escolasResultados.length < 2 ? (
              <div className="text-center py-10 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                <School size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Cadastre ao menos 2 escolas em "Acompanhamento das Escolas"</p>
                <p className="text-xs text-slate-400 mt-1">Os resultados reais das unidades escolares aparecerão aqui automaticamente para comparação lado a lado.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-slate-500">Escola A:</span>
                  <select value={schoolA?.id || ''} onChange={e => setSchoolAId(e.target.value)} className="px-3 py-1.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold">
                    {escolasResultados.map(s => <option key={s.id} value={s.id}>{s.school_name} ({s.ano} • {s.etapa})</option>)}
                  </select>
                  <span className="font-black text-slate-400">vs.</span>
                  <span className="font-bold text-slate-500">Escola B:</span>
                  <select value={schoolB?.id || ''} onChange={e => setSchoolBId(e.target.value)} className="px-3 py-1.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold">
                    {escolasResultados.map(s => <option key={s.id} value={s.id}>{s.school_name} ({s.ano} • {s.etapa})</option>)}
                  </select>
                </div>

                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={schoolCompareChart} margin={{ top: 8, right: 12, left: -16, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                      <XAxis dataKey="metrica" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="EscolaA" name={schoolA?.school_name || 'Escola A'} fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="EscolaB" name={schoolB?.school_name || 'Escola B'} fill="#10b981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* HISTÓRICO DE REGISTROS CADASTRADOS */}
      <NotasHistoricoTabela notasMunicipio={notasMunicipio} canEdit={canEdit} canDelete={canDelete} openEditModal={openEditModal} handleDelete={handleDelete} />

      {/* MODAL LANÇAR / EDITAR NOTAS */}
      {showModal && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">
              {editingId ? 'Editar Notas Oficiais' : 'Lançar Notas da Educação / Referência'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Ano *</label>
                  <input type="number" required value={form.ano} onChange={e => setForm({ ...form, ano: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Esfera de Referência *</label>
                  <select value={form.esfera_referencia} onChange={e => setForm({ ...form, esfera_referencia: e.target.value as EsferaReferenciaNota })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700 font-bold">
                    {Object.entries(ESFERA_NOTA_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>

              {[
                { cols: 'sm:grid-cols-4', fields: [
                  ['ideb_anos_iniciais', 'IDEB Anos Iniciais', 'Ex: 6.2'],
                  ['ideb_anos_finais', 'IDEB Anos Finais', 'Ex: 5.4'],
                  ['ica_alfabetizacao_pct', 'ICA Alfabetização (%)', 'Ex: 74.5'],
                  ['selo_educacao_mt_pts', 'Selo EducAção MT (pts)', 'Ex: 468']
                ] },
                { cols: 'sm:grid-cols-6', fields: [
                  ['saeb_lp_2ano', 'LP 2º Ano', ''],
                  ['saeb_mat_2ano', 'Mat 2º Ano', ''],
                  ['saeb_lp_5ano', 'LP 5º Ano', ''],
                  ['saeb_mat_5ano', 'Mat 5º Ano', ''],
                  ['saeb_lp_9ano', 'LP 9º Ano', ''],
                  ['saeb_mat_9ano', 'Mat 9º Ano', '']
                ] },
                { cols: 'sm:grid-cols-4', fields: [
                  ['participacao_saeb_pct', 'Participação SAEB (%)', 'Piso 80%'],
                  ['aprovacao_pct', 'Aprovação (%)', ''],
                  ['reprovacao_pct', 'Reprovação (%)', ''],
                  ['abandono_pct', 'Abandono (%)', '']
                ] }
              ].map(row => (
                <div key={row.fields[0][0]} className={`grid grid-cols-2 ${row.cols} gap-2`}>
                  {(row.fields as Array<[NumericFormKey, string, string]>).map(([key, label, placeholder]) => (
                    <div key={key}>
                      <label className="font-bold text-slate-500 block mb-1">{label}</label>
                      <input type="number" step="0.1" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} placeholder={placeholder || undefined} className="w-full p-2 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                    </div>
                  ))}
                </div>
              ))}

              {form.esfera_referencia === 'municipio' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900">
                  <div>
                    <label className="font-bold text-emerald-800 dark:text-emerald-300 block mb-1">Status VAAR / Fundeb</label>
                    <select value={form.vaar_habilitado} onChange={e => setForm({ ...form, vaar_habilitado: e.target.value })} className="w-full p-2 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                      <option value="indefinido">Em Verificação</option>
                      <option value="sim">Habilitado (Aprovado)</option>
                      <option value="nao">Não Habilitado</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-emerald-800 dark:text-emerald-300 block mb-1">Complementação VAAR (R$)</label>
                    <input type="number" step="0.01" value={form.vaar_valor_repassado} onChange={e => setForm({ ...form, vaar_valor_repassado: e.target.value })} placeholder="Ex: 450000.00" className="w-full p-2 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">
                  {isSaving ? 'Salvando...' : 'Salvar Notas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
