import React, { useMemo, useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { Target, Plus, TrendingUp, History, Edit2, Trash2, Search } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import {
  AREA_INDICADOR_LABELS,
  IndicadorArea,
  IndicadorTipoValor,
  PremiacaoIndicador,
  PremiacoesBundle
} from '../types';
import { logPremiacoesAudit } from '../premiacoesService';

interface MetasIndicadoresProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
}

export const MetasIndicadores: React.FC<MetasIndicadoresProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh
}) => {
  const { indicadores, premiacoes, vinculos, historicoIndicadores } = bundle;
  const [areaFilter, setAreaFilter] = useState<string>('todas');
  const [premFilter, setPremFilter] = useState<string>('todas');
  const [search, setSearch] = useState('');

  const [showIndModal, setShowIndModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [indForm, setIndForm] = useState({
    codigo: '',
    nome: '',
    descricao: '',
    area: 'alfabetizacao' as IndicadorArea,
    tipo_valor: 'percentual' as IndicadorTipoValor,
    unidade: '%',
    valor_atual: '',
    valor_qualitativo: '',
    meta_desejada: '',
    meta_qualitativa: '',
    fonte_dados: '',
    periodicidade: 'Bimestral',
    responsavel_nome: '',
    premiacoes_ids: [] as string[]
  });

  const [histModalInd, setHistModalInd] = useState<PremiacaoIndicador | null>(null);
  const [histForm, setHistForm] = useState({
    data_referencia: new Date().toISOString().slice(0, 10),
    ano: String(new Date().getFullYear()),
    periodo: '1º Bimestre',
    valor_numerico: '',
    valor_qualitativo: '',
    observacao: ''
  });

  const [isSaving, setIsSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indicadores.filter(ind => {
      if (areaFilter !== 'todas' && ind.area !== areaFilter) return false;
      if (premFilter !== 'todas') {
        const linked = vinculos.some(v => v.indicador_id === ind.id && v.premiacao_id === premFilter);
        if (!linked) return false;
      }
      if (q && !`${ind.codigo} ${ind.nome} ${ind.fonte_dados || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [indicadores, vinculos, areaFilter, premFilter, search]);

  const openNew = () => {
    setEditingId(null);
    setIndForm({
      codigo: `IND-${indicadores.length + 1}`,
      nome: '',
      descricao: '',
      area: 'alfabetizacao',
      tipo_valor: 'percentual',
      unidade: '%',
      valor_atual: '',
      valor_qualitativo: '',
      meta_desejada: '',
      meta_qualitativa: '',
      fonte_dados: '',
      periodicidade: 'Bimestral',
      responsavel_nome: '',
      premiacoes_ids: []
    });
    setShowIndModal(true);
  };

  const openEdit = (ind: PremiacaoIndicador) => {
    setEditingId(ind.id);
    const linkedIds = vinculos.filter(v => v.indicador_id === ind.id).map(v => v.premiacao_id);
    setIndForm({
      codigo: ind.codigo,
      nome: ind.nome,
      descricao: ind.descricao || '',
      area: ind.area,
      tipo_valor: ind.tipo_valor,
      unidade: ind.unidade || '',
      valor_atual: ind.valor_atual != null ? String(ind.valor_atual) : '',
      valor_qualitativo: ind.valor_qualitativo || '',
      meta_desejada: ind.meta_desejada != null ? String(ind.meta_desejada) : '',
      meta_qualitativa: ind.meta_qualitativa || '',
      fonte_dados: ind.fonte_dados || '',
      periodicidade: ind.periodicidade || 'Bimestral',
      responsavel_nome: ind.responsavel_nome || '',
      premiacoes_ids: linkedIds
    });
    setShowIndModal(true);
  };

  const handleSaveIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indForm.codigo.trim() || !indForm.nome.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        institution_id: institutionId,
        codigo: indForm.codigo.trim().toUpperCase(),
        nome: indForm.nome.trim(),
        descricao: indForm.descricao.trim() || null,
        area: indForm.area,
        tipo_valor: indForm.tipo_valor,
        unidade: indForm.unidade.trim() || null,
        valor_atual: indForm.valor_atual !== '' ? Number(indForm.valor_atual) : null,
        valor_qualitativo: indForm.valor_qualitativo.trim() || null,
        meta_desejada: indForm.meta_desejada !== '' ? Number(indForm.meta_desejada) : null,
        meta_qualitativa: indForm.meta_qualitativa.trim() || null,
        fonte_dados: indForm.fonte_dados.trim() || null,
        periodicidade: indForm.periodicidade.trim() || null,
        responsavel_nome: indForm.responsavel_nome.trim() || null,
        ultima_atualizacao: new Date().toISOString().slice(0, 10),
        updated_at: new Date().toISOString()
      };

      let targetId = editingId;
      if (editingId) {
        const { error } = await supabase
          .from('edu_premiacoes_indicadores')
          .update(payload)
          .eq('id', editingId)
          .eq('institution_id', institutionId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from('edu_premiacoes_indicadores')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        targetId = data.id;
      }

      if (targetId) {
        await supabase
          .from('edu_premiacoes_indicadores_vinculos')
          .delete()
          .eq('indicador_id', targetId)
          .eq('institution_id', institutionId);

        if (indForm.premiacoes_ids.length > 0) {
          await supabase.from('edu_premiacoes_indicadores_vinculos').insert(
            indForm.premiacoes_ids.map(pid => ({
              institution_id: institutionId,
              indicador_id: targetId,
              premiacao_id: pid
            }))
          );
        }
      }

      await logPremiacoesAudit(institutionId, 'indicador', editingId ? 'ATUALIZAR' : 'CRIAR', `Indicador "${payload.nome}" salvo.`, userName, targetId || undefined);
      showToast('Indicador salvo com sucesso.', 'success');
      setShowIndModal(false);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao salvar indicador: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteIndicator = async (ind: PremiacaoIndicador) => {
    if (!confirm(`Excluir o indicador "${ind.nome}" e seu histórico?`)) return;
    const { error } = await supabase.from('edu_premiacoes_indicadores').delete().eq('id', ind.id).eq('institution_id', institutionId);
    if (error) {
      showToast(`Erro ao excluir: ${error.message}`, 'error');
      return;
    }
    showToast('Indicador excluído.', 'success');
    await onRefresh();
  };

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!histModalInd) return;
    setIsSaving(true);
    try {
      const valNum = histForm.valor_numerico !== '' ? Number(histForm.valor_numerico) : null;
      const { error } = await supabase.from('edu_premiacoes_indicadores_historico').insert({
        institution_id: institutionId,
        indicador_id: histModalInd.id,
        data_referencia: histForm.data_referencia,
        ano: Number(histForm.ano) || new Date().getFullYear(),
        periodo: histForm.periodo.trim() || null,
        valor_numerico: valNum,
        valor_qualitativo: histForm.valor_qualitativo.trim() || null,
        observacao: histForm.observacao.trim() || null,
        registrado_por: userName
      });
      if (error) throw error;

      // Atualiza valor atual do indicador com a medição mais recente
      await supabase
        .from('edu_premiacoes_indicadores')
        .update({
          valor_atual: valNum ?? histModalInd.valor_atual,
          valor_qualitativo: histForm.valor_qualitativo.trim() || histModalInd.valor_qualitativo,
          ultima_atualizacao: histForm.data_referencia,
          updated_at: new Date().toISOString()
        })
        .eq('id', histModalInd.id)
        .eq('institution_id', institutionId);

      await logPremiacoesAudit(
        institutionId,
        'indicador_medicao',
        'MEDICAO',
        `Nova medição registrada para "${histModalInd.nome}" (${histForm.periodo}: ${valNum ?? histForm.valor_qualitativo}).`,
        userName,
        histModalInd.id
      );

      showToast('Medição registrada e valor atual atualizado!', 'success');
      setHistModalInd(null);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao registrar medição: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const togglePremId = (pid: string) => {
    setIndForm(prev => ({
      ...prev,
      premiacoes_ids: prev.premiacoes_ids.includes(pid)
        ? prev.premiacoes_ids.filter(id => id !== pid)
        : [...prev.premiacoes_ids, pid]
    }));
  };

  return (
    <div className="space-y-5">
      {/* BARRA DE CONTROLES */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar indicador por nome, código ou fonte..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <select
            value={areaFilter}
            onChange={e => setAreaFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="todas">Todas as Áreas</option>
            {Object.entries(AREA_INDICADOR_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <select
            value={premFilter}
            onChange={e => setPremFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold max-w-[220px]"
          >
            <option value="todas">Todas as Premiações</option>
            {premiacoes.map(p => (
              <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>
            ))}
          </select>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs self-start lg:self-auto"
          >
            <Plus size={14} /> Novo Indicador
          </button>
        )}
      </div>

      {/* GRID DE INDICADORES */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map(ind => {
          const linkedPremIds = vinculos.filter(v => v.indicador_id === ind.id).map(v => v.premiacao_id);
          const linkedPrems = premiacoes.filter(p => linkedPremIds.includes(p.id));
          const histCount = historicoIndicadores.filter(h => h.indicador_id === ind.id).length;
          const pct =
            ind.tipo_valor !== 'qualitativo' && ind.valor_atual != null && ind.meta_desejada != null && ind.meta_desejada > 0
              ? Math.min(100, Math.round((ind.valor_atual / ind.meta_desejada) * 100))
              : null;

          return (
            <div key={ind.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded text-[9px] font-black text-slate-600 dark:text-slate-300">
                      {ind.codigo}
                    </span>
                    <span className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded text-[10px] font-bold">
                      {AREA_INDICADOR_LABELS[ind.area]}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEdit(ind)}
                        className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg"
                        title="Editar indicador"
                      >
                        <Edit2 size={13} />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteIndicator(ind)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        title="Excluir indicador"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-2">{ind.nome}</h4>
                {ind.descricao && <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{ind.descricao}</p>}

                <div className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[9px] font-bold uppercase text-slate-400 block">Valor Atual</span>
                    <span className="text-base font-black text-slate-900 dark:text-white font-['Montserrat']">
                      {ind.tipo_valor === 'qualitativo'
                        ? ind.valor_qualitativo || 'Não informado'
                        : ind.valor_atual != null
                          ? `${ind.valor_atual}${ind.unidade ? ` ${ind.unidade}` : ''}`
                          : 'Não lançado'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[9px] font-bold uppercase text-slate-400 block">Meta Desejada</span>
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {ind.tipo_valor === 'qualitativo'
                        ? ind.meta_qualitativa || 'A definir'
                        : ind.meta_desejada != null
                          ? `${ind.meta_desejada}${ind.unidade ? ` ${ind.unidade}` : ''}`
                          : 'A definir'}
                    </span>
                  </div>
                </div>

                {pct !== null && (
                  <div className="mt-2">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap gap-1">
                  {linkedPrems.map(lp => (
                    <span key={lp.id} className="px-1.5 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-900 rounded text-[9px] font-bold">
                      {lp.sigla || lp.codigo}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                <span className="text-slate-400 truncate">
                  {ind.fonte_dados || 'Fonte oficial'} • {ind.periodicidade || 'Periódico'}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistModalInd(ind);
                      setHistForm({
                        data_referencia: new Date().toISOString().slice(0, 10),
                        ano: String(new Date().getFullYear()),
                        periodo: 'Medição Atual',
                        valor_numerico: '',
                        valor_qualitativo: '',
                        observacao: ''
                      });
                    }}
                    className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-lg font-bold flex items-center gap-1 shrink-0"
                  >
                    <History size={11} /> Lançar ({histCount})
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL INDICADOR */}
      {showIndModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">
              {editingId ? 'Editar Indicador Educacional' : 'Novo Indicador Educacional'}
            </h3>
            <form onSubmit={handleSaveIndicator} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Código *</label>
                  <input required value={indForm.codigo} onChange={e => setIndForm({ ...indForm, codigo: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div className="col-span-2">
                  <label className="font-bold text-slate-500 block mb-1">Área Responsável</label>
                  <select value={indForm.area} onChange={e => setIndForm({ ...indForm, area: e.target.value as IndicadorArea })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    {Object.entries(AREA_INDICADOR_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Nome do Indicador *</label>
                <input required value={indForm.nome} onChange={e => setIndForm({ ...indForm, nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Tipo de Valor</label>
                  <select value={indForm.tipo_valor} onChange={e => setIndForm({ ...indForm, tipo_valor: e.target.value as IndicadorTipoValor })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="percentual">Percentual (%)</option>
                    <option value="numerico">Numérico (nota/pontos)</option>
                    <option value="quantitativo">Quantitativo (qtd)</option>
                    <option value="qualitativo">Qualitativo (texto)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Unidade</label>
                  <input value={indForm.unidade} onChange={e => setIndForm({ ...indForm, unidade: e.target.value })} placeholder="%, pts, alunos..." className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>

              {indForm.tipo_valor === 'qualitativo' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Situação Atual</label>
                    <input value={indForm.valor_qualitativo} onChange={e => setIndForm({ ...indForm, valor_qualitativo: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Meta Qualitativa</label>
                    <input value={indForm.meta_qualitativa} onChange={e => setIndForm({ ...indForm, meta_qualitativa: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Valor Atual</label>
                    <input type="number" step="0.01" value={indForm.valor_atual} onChange={e => setIndForm({ ...indForm, valor_atual: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-500 block mb-1">Meta Desejada</label>
                    <input type="number" step="0.01" value={indForm.meta_desejada} onChange={e => setIndForm({ ...indForm, meta_desejada: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Fonte dos Dados</label>
                  <input value={indForm.fonte_dados} onChange={e => setIndForm({ ...indForm, fonte_dados: e.target.value })} placeholder="INEP, SEDUC-MT, Censo..." className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Responsável</label>
                  <input value={indForm.responsavel_nome} onChange={e => setIndForm({ ...indForm, responsavel_nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-500 block mb-1">Premiações Vinculadas</label>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl border dark:border-slate-700">
                  {premiacoes.map(p => {
                    const active = indForm.premiacoes_ids.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => togglePremId(p.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {p.sigla || p.codigo}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowIndModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">Salvar Indicador</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LANÇAR MEDIÇÃO / HISTÓRICO */}
      {histModalInd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-base font-black text-slate-900 dark:text-white mb-1">Registrar Medição Real</h3>
            <p className="text-xs text-slate-500 mb-4">{histModalInd.nome}</p>
            <form onSubmit={handleSaveMeasurement} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Data de Referência</label>
                  <input type="date" required value={histForm.data_referencia} onChange={e => setHistForm({ ...histForm, data_referencia: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Período</label>
                  <input value={histForm.periodo} onChange={e => setHistForm({ ...histForm, periodo: e.target.value })} placeholder="Ex: 2º Bimestre" className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              {histModalInd.tipo_valor === 'qualitativo' ? (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Resultado Qualitativo *</label>
                  <input required value={histForm.valor_qualitativo} onChange={e => setHistForm({ ...histForm, valor_qualitativo: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              ) : (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Valor Apurado ({histModalInd.unidade || ''}) *</label>
                  <input type="number" step="0.01" required value={histForm.valor_numerico} onChange={e => setHistForm({ ...histForm, valor_numerico: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              )}
              <div>
                <label className="font-bold text-slate-500 block mb-1">Observação / Fonte</label>
                <textarea rows={2} value={histForm.observacao} onChange={e => setHistForm({ ...histForm, observacao: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setHistModalInd(null)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold">Salvar Medição</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
