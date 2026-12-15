import React, { useMemo, useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { ClipboardList, Plus, Search, Trash2, Edit2, Repeat, AlertTriangle } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import {
  PremiacaoTarefa,
  PremiacoesBundle,
  TAREFA_SITUACAO_LABELS,
  TarefaPrioridade,
  TarefaSituacao
} from '../types';
import { logPremiacoesAudit } from '../premiacoesService';

interface PlanoAcaoManagerProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
}

export const PlanoAcaoManager: React.FC<PlanoAcaoManagerProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh
}) => {
  const { tarefas, premiacoes, requisitos, indicadores } = bundle;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todas');
  const [premFilter, setPremFilter] = useState('todas');

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    nome: '',
    descricao: '',
    premiacao_id: '',
    requisito_id: '',
    indicador_id: '',
    escola_ou_setor: '',
    responsavel_nome: '',
    data_inicio: '',
    prazo_final: '',
    prioridade: 'alta' as TarefaPrioridade,
    situacao: 'nao_iniciada' as TarefaSituacao,
    percentual_conclusao: '0',
    recorrente: false,
    periodicidade_recorrencia: 'Mensal',
    observacoes: ''
  });
  const [isSaving, setIsSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tarefas.filter(t => {
      if (statusFilter !== 'todas' && t.situacao !== statusFilter) return false;
      if (premFilter !== 'todas' && t.premiacao_id !== premFilter) return false;
      if (q && !`${t.nome} ${t.responsavel_nome || ''} ${t.escola_ou_setor || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tarefas, search, statusFilter, premFilter]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      nome: '',
      descricao: '',
      premiacao_id: premiacoes[0]?.id || '',
      requisito_id: '',
      indicador_id: '',
      escola_ou_setor: '',
      responsavel_nome: '',
      data_inicio: new Date().toISOString().slice(0, 10),
      prazo_final: '',
      prioridade: 'alta',
      situacao: 'nao_iniciada',
      percentual_conclusao: '0',
      recorrente: false,
      periodicidade_recorrencia: 'Mensal',
      observacoes: ''
    });
    setShowModal(true);
  };

  const openEdit = (t: PremiacaoTarefa) => {
    setEditingId(t.id);
    setForm({
      nome: t.nome,
      descricao: t.descricao || '',
      premiacao_id: t.premiacao_id || '',
      requisito_id: t.requisito_id || '',
      indicador_id: t.indicador_id || '',
      escola_ou_setor: t.escola_ou_setor || '',
      responsavel_nome: t.responsavel_nome || '',
      data_inicio: t.data_inicio || '',
      prazo_final: t.prazo_final || '',
      prioridade: t.prioridade,
      situacao: t.situacao,
      percentual_conclusao: String(t.percentual_conclusao),
      recorrente: t.recorrente,
      periodicidade_recorrencia: t.periodicidade_recorrencia || 'Mensal',
      observacoes: t.observacoes || ''
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        institution_id: institutionId,
        nome: form.nome.trim(),
        descricao: form.descricao.trim() || null,
        premiacao_id: form.premiacao_id || null,
        requisito_id: form.requisito_id || null,
        indicador_id: form.indicador_id || null,
        escola_ou_setor: form.escola_ou_setor.trim() || null,
        responsavel_nome: form.responsavel_nome.trim() || null,
        data_inicio: form.data_inicio || null,
        prazo_final: form.prazo_final || null,
        prioridade: form.prioridade,
        situacao: form.situacao,
        percentual_conclusao: form.situacao === 'concluida' ? 100 : Math.min(100, Math.max(0, Number(form.percentual_conclusao) || 0)),
        recorrente: form.recorrente,
        periodicidade_recorrencia: form.recorrente ? form.periodicidade_recorrencia : null,
        observacoes: form.observacoes.trim() || null,
        updated_at: new Date().toISOString()
      };

      if (editingId) {
        const { error } = await supabase.from('edu_premiacoes_tarefas').update(payload).eq('id', editingId).eq('institution_id', institutionId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('edu_premiacoes_tarefas').insert({ ...payload, created_by: userName });
        if (error) throw error;
      }
      await logPremiacoesAudit(institutionId, 'tarefa', editingId ? 'ATUALIZAR' : 'CRIAR', `Tarefa "${payload.nome}" salva no Plano de Ação.`, userName);
      showToast('Tarefa salva no Plano de Ação.', 'success');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao salvar tarefa: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickStatus = async (t: PremiacaoTarefa, situacao: TarefaSituacao) => {
    const { error } = await supabase
      .from('edu_premiacoes_tarefas')
      .update({
        situacao,
        percentual_conclusao: situacao === 'concluida' ? 100 : t.percentual_conclusao,
        updated_at: new Date().toISOString()
      })
      .eq('id', t.id)
      .eq('institution_id', institutionId);
    if (!error) await onRefresh();
  };

  const handleDelete = async (t: PremiacaoTarefa) => {
    if (!confirm(`Excluir a tarefa "${t.nome}"?`)) return;
    const { error } = await supabase.from('edu_premiacoes_tarefas').delete().eq('id', t.id).eq('institution_id', institutionId);
    if (!error) {
      showToast('Tarefa removida.', 'success');
      await onRefresh();
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar ação, servidor responsável ou escola..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
            <option value="todas">Todas Situações</option>
            {Object.entries(TAREFA_SITUACAO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={premFilter} onChange={e => setPremFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold max-w-[220px]">
            <option value="todas">Todas Premiações</option>
            {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
          </select>
        </div>

        {canEdit && (
          <button type="button" onClick={openNew} className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs self-start lg:self-auto">
            <Plus size={14} /> Nova Ação
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs">
        {filtered.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <ClipboardList size={32} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhuma ação encontrada no Plano de Ação</p>
            <p className="text-xs text-slate-400 mt-1">Crie tarefas manualmente ou transforme requisitos diretamente pelo Catálogo de Premiações.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Ação / Premiação</th>
                  <th className="py-2.5 px-3">Escola / Setor</th>
                  <th className="py-2.5 px-3">Responsável</th>
                  <th className="py-2.5 px-3">Prazo</th>
                  <th className="py-2.5 px-3">Progresso</th>
                  <th className="py-2.5 px-3">Situação</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => {
                  const prem = premiacoes.find(p => p.id === t.premiacao_id);
                  const isLate = Boolean(t.prazo_final && t.prazo_final < todayIso && t.situacao !== 'concluida' && t.situacao !== 'nao_aplicavel');
                  return (
                    <tr key={t.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white">{t.nome}</span>
                          {t.recorrente && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 rounded text-[9px] font-bold">
                              <Repeat size={9} /> {t.periodicidade_recorrencia}
                            </span>
                          )}
                        </div>
                        {prem && <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">{prem.sigla || prem.nome}</span>}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{t.escola_ou_setor || 'Secretaria'}</td>
                      <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">{t.responsavel_nome || 'A definir'}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {t.prazo_final ? (
                          <span className={`inline-flex items-center gap-1 font-bold ${isLate ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'}`}>
                            {isLate && <AlertTriangle size={12} />}
                            {new Date(`${t.prazo_final}T00:00:00`).toLocaleDateString('pt-BR')}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="py-3 px-3 w-28">
                        <div className="flex items-center gap-1.5">
                          <div className="h-1.5 flex-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${t.percentual_conclusao}%` }} />
                          </div>
                          <span className="font-bold text-[10px]">{t.percentual_conclusao}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {canEdit ? (
                          <select
                            value={t.situacao}
                            onChange={e => handleQuickStatus(t, e.target.value as TarefaSituacao)}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold"
                          >
                            {Object.entries(TAREFA_SITUACAO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        ) : (
                          <span className="font-bold">{TAREFA_SITUACAO_LABELS[t.situacao]}</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {canEdit && (
                          <button type="button" onClick={() => openEdit(t)} className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg"><Edit2 size={14} /></button>
                        )}
                        {canDelete && (
                          <button type="button" onClick={() => handleDelete(t)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"><Trash2 size={14} /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL TAREFA */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">
              {editingId ? 'Editar Ação do Plano' : 'Nova Ação do Plano'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Nome da Ação *</label>
                <input required value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Descrição</label>
                <textarea rows={2} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Premiação</label>
                  <select value={form.premiacao_id} onChange={e => setForm({ ...form, premiacao_id: e.target.value, requisito_id: '' })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="">Geral</option>
                    {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Indicador / Meta</label>
                  <select value={form.indicador_id} onChange={e => setForm({ ...form, indicador_id: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="">Opcional</option>
                    {indicadores.map(i => <option key={i.id} value={i.id}>{i.codigo} - {i.nome}</option>)}
                  </select>
                </div>
              </div>
              {form.premiacao_id && (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Requisito Relacionado</label>
                  <select value={form.requisito_id} onChange={e => setForm({ ...form, requisito_id: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="">Opcional</option>
                    {requisitos.filter(r => r.premiacao_id === form.premiacao_id).map(r => (
                      <option key={r.id} value={r.id}>{r.codigo ? `${r.codigo} — ` : ''}{r.titulo}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Escola ou Setor</label>
                  <input value={form.escola_ou_setor} onChange={e => setForm({ ...form, escola_ou_setor: e.target.value })} placeholder="Ex: Coordenação Pedagógica" className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Servidor Responsável</label>
                  <input value={form.responsavel_nome} onChange={e => setForm({ ...form, responsavel_nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Início</label>
                  <input type="date" value={form.data_inicio} onChange={e => setForm({ ...form, data_inicio: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Prazo Final</label>
                  <input type="date" value={form.prazo_final} onChange={e => setForm({ ...form, prazo_final: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">% Conclusão</label>
                  <input type="number" min="0" max="100" value={form.percentual_conclusao} onChange={e => setForm({ ...form, percentual_conclusao: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Prioridade</label>
                  <select value={form.prioridade} onChange={e => setForm({ ...form, prioridade: e.target.value as TarefaPrioridade })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="critica">Crítica</option>
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="baixa">Baixa</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Situação</label>
                  <select value={form.situacao} onChange={e => setForm({ ...form, situacao: e.target.value as TarefaSituacao })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    {Object.entries(TAREFA_SITUACAO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 font-bold cursor-pointer">
                  <input type="checkbox" checked={form.recorrente} onChange={e => setForm({ ...form, recorrente: e.target.checked })} />
                  Tarefa Recorrente
                </label>
                {form.recorrente && (
                  <select value={form.periodicidade_recorrencia} onChange={e => setForm({ ...form, periodicidade_recorrencia: e.target.value })} className="px-2.5 py-1.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="Semanal">Semanal</option>
                    <option value="Mensal">Mensal</option>
                    <option value="Bimestral">Bimestral</option>
                    <option value="Semestral">Semestral</option>
                  </select>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">Salvar Ação</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
