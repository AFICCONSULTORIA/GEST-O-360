import React, { useMemo, useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { School, Plus, RefreshCw, AlertTriangle, Edit2, Trash2, Search } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import { PremiacaoEscolaResultado, PremiacoesBundle } from '../types';
import { logPremiacoesAudit } from '../premiacoesService';

interface AcompanhamentoEscolasProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
}

export const AcompanhamentoEscolas: React.FC<AcompanhamentoEscolasProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh
}) => {
  const { escolasResultados, premiacoes, realStats } = bundle;

  const [search, setSearch] = useState('');
  const [anoFilter, setAnoFilter] = useState<string>('todos');
  const [etapaFilter, setEtapaFilter] = useState<string>('todas');
  const [premFilter, setPremFilter] = useState<string>('todas');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [form, setForm] = useState({
    school_id: '',
    school_name: '',
    diretor_nome: '',
    ano: String(new Date().getFullYear()),
    etapa: 'Anos Iniciais',
    turma: 'Todas',
    qtd_estudantes: '',
    alfabetizacao_pct: '',
    portugues_nota: '',
    matematica_nota: '',
    ideb: '',
    frequencia_pct: '',
    aprovacao_pct: '',
    reprovacao_pct: '',
    abandono_pct: '',
    participacao_avaliacoes_pct: '',
    metas_alcancadas: '0',
    metas_pendentes: '0',
    premiacoes_ids: [] as string[],
    observacoes: ''
  });

  const anosDisponiveis = useMemo(
    () => Array.from(new Set<number>(escolasResultados.map(e => Number(e.ano)))).sort((a, b) => b - a),
    [escolasResultados]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return escolasResultados.filter(sc => {
      if (anoFilter !== 'todos' && String(sc.ano) !== anoFilter) return false;
      if (etapaFilter !== 'todas' && sc.etapa !== etapaFilter) return false;
      if (premFilter !== 'todas' && !(sc.premiacoes_ids || []).includes(premFilter)) return false;
      if (q && !`${sc.school_name} ${sc.diretor_nome || ''} ${sc.turma}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [escolasResultados, search, anoFilter, etapaFilter, premFilter]);

  const handleSyncFromRealSchools = async () => {
    if (realStats.schools.length === 0) {
      showToast('Nenhuma escola cadastrada em edu_schools para importar.', 'warning');
      return;
    }
    setIsSaving(true);
    try {
      const anoAtual = new Date().getFullYear();
      const rows = realStats.schools.map(sc => ({
        institution_id: institutionId,
        school_id: sc.id,
        school_name: sc.name,
        diretor_nome: sc.principal_name || null,
        ano: anoAtual,
        etapa: 'Geral',
        turma: 'Todas',
        qtd_estudantes: sc.studentsCount || null
      }));

      const { error } = await supabase
        .from('edu_premiacoes_escolas_resultados')
        .upsert(rows, { onConflict: 'institution_id,school_name,ano,etapa,turma', ignoreDuplicates: true });

      if (error) throw error;
      showToast(`${rows.length} escola(s) da rede municipal sincronizada(s) para ${anoAtual}.`, 'success');
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao sincronizar escolas: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const openEdit = (sc: PremiacaoEscolaResultado) => {
    setEditingId(sc.id);
    setForm({
      school_id: sc.school_id || '',
      school_name: sc.school_name,
      diretor_nome: sc.diretor_nome || '',
      ano: String(sc.ano),
      etapa: sc.etapa,
      turma: sc.turma,
      qtd_estudantes: sc.qtd_estudantes != null ? String(sc.qtd_estudantes) : '',
      alfabetizacao_pct: sc.alfabetizacao_pct != null ? String(sc.alfabetizacao_pct) : '',
      portugues_nota: sc.portugues_nota != null ? String(sc.portugues_nota) : '',
      matematica_nota: sc.matematica_nota != null ? String(sc.matematica_nota) : '',
      ideb: sc.ideb != null ? String(sc.ideb) : '',
      frequencia_pct: sc.frequencia_pct != null ? String(sc.frequencia_pct) : '',
      aprovacao_pct: sc.aprovacao_pct != null ? String(sc.aprovacao_pct) : '',
      reprovacao_pct: sc.reprovacao_pct != null ? String(sc.reprovacao_pct) : '',
      abandono_pct: sc.abandono_pct != null ? String(sc.abandono_pct) : '',
      participacao_avaliacoes_pct: sc.participacao_avaliacoes_pct != null ? String(sc.participacao_avaliacoes_pct) : '',
      metas_alcancadas: String(sc.metas_alcancadas || 0),
      metas_pendentes: String(sc.metas_pendentes || 0),
      premiacoes_ids: sc.premiacoes_ids || [],
      observacoes: sc.observacoes || ''
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.school_name.trim()) return;
    setIsSaving(true);
    try {
      const toNum = (v: string) => (v !== '' ? Number(v) : null);
      const payload = {
        institution_id: institutionId,
        school_id: form.school_id || null,
        school_name: form.school_name.trim(),
        diretor_nome: form.diretor_nome.trim() || null,
        ano: Number(form.ano) || new Date().getFullYear(),
        etapa: form.etapa.trim() || 'Geral',
        turma: form.turma.trim() || 'Todas',
        qtd_estudantes: toNum(form.qtd_estudantes),
        alfabetizacao_pct: toNum(form.alfabetizacao_pct),
        portugues_nota: toNum(form.portugues_nota),
        matematica_nota: toNum(form.matematica_nota),
        ideb: toNum(form.ideb),
        frequencia_pct: toNum(form.frequencia_pct),
        aprovacao_pct: toNum(form.aprovacao_pct),
        reprovacao_pct: toNum(form.reprovacao_pct),
        abandono_pct: toNum(form.abandono_pct),
        participacao_avaliacoes_pct: toNum(form.participacao_avaliacoes_pct),
        metas_alcancadas: Number(form.metas_alcancadas) || 0,
        metas_pendentes: Number(form.metas_pendentes) || 0,
        premiacoes_ids: form.premiacoes_ids,
        observacoes: form.observacoes.trim() || null,
        updated_at: new Date().toISOString()
      };

      if (editingId) {
        const { error } = await supabase.from('edu_premiacoes_escolas_resultados').update(payload).eq('id', editingId).eq('institution_id', institutionId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('edu_premiacoes_escolas_resultados').insert(payload);
        if (error) throw error;
      }
      await logPremiacoesAudit(institutionId, 'escola_resultado', editingId ? 'ATUALIZAR' : 'CRIAR', `Resultado da escola "${payload.school_name}" (${payload.ano}) salvo.`, userName);
      showToast('Resultado escolar salvo com sucesso.', 'success');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao salvar resultado: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (sc: PremiacaoEscolaResultado) => {
    if (!confirm(`Remover registro de "${sc.school_name}" (${sc.ano})?`)) return;
    const { error } = await supabase.from('edu_premiacoes_escolas_resultados').delete().eq('id', sc.id).eq('institution_id', institutionId);
    if (!error) {
      showToast('Registro escolar removido.', 'success');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar escola, diretor ou turma..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          </div>
          <select value={anoFilter} onChange={e => setAnoFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
            <option value="todos">Todos os Anos</option>
            {anosDisponiveis.map(a => <option key={a} value={String(a)}>{a}</option>)}
          </select>
          <select value={etapaFilter} onChange={e => setEtapaFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
            <option value="todas">Todas Etapas</option>
            <option value="Geral">Geral</option>
            <option value="Educação Infantil">Educação Infantil</option>
            <option value="Anos Iniciais">Anos Iniciais (1º-5º)</option>
            <option value="Anos Finais">Anos Finais (6º-9º)</option>
          </select>
          <select value={premFilter} onChange={e => setPremFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold max-w-[200px]">
            <option value="todas">Todas Premiações</option>
            {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
          </select>
        </div>

        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleSyncFromRealSchools} disabled={isSaving} className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
              <RefreshCw size={13} className={isSaving ? 'animate-spin' : ''} /> Importar Escolas da Rede ({realStats.schools.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm({
                  school_id: '', school_name: '', diretor_nome: '', ano: String(new Date().getFullYear()),
                  etapa: 'Anos Iniciais', turma: 'Todas', qtd_estudantes: '', alfabetizacao_pct: '',
                  portugues_nota: '', matematica_nota: '', ideb: '', frequencia_pct: '', aprovacao_pct: '',
                  reprovacao_pct: '', abandono_pct: '', participacao_avaliacoes_pct: '',
                  metas_alcancadas: '0', metas_pendentes: '0', premiacoes_ids: [], observacoes: ''
                });
                setShowModal(true);
              }}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Plus size={14} /> Lançar Resultado
            </button>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs">
        {filtered.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <School size={32} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhum resultado escolar registrado</p>
            <p className="text-xs text-slate-400 mt-1">Importe as escolas cadastradas na rede municipal ou lance manualmente os resultados por ano, etapa e turma.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Escola / Diretor</th>
                  <th className="py-2.5 px-3">Ano / Etapa</th>
                  <th className="py-2.5 px-3 text-right">Alunos</th>
                  <th className="py-2.5 px-3 text-right">Alfab. %</th>
                  <th className="py-2.5 px-3 text-right">Port / Mat</th>
                  <th className="py-2.5 px-3 text-right">IDEB</th>
                  <th className="py-2.5 px-3 text-right">Freq. %</th>
                  <th className="py-2.5 px-3 text-center">Intervenção</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(sc => {
                  const needsIntervention =
                    (sc.alfabetizacao_pct != null && sc.alfabetizacao_pct < 60) ||
                    (sc.frequencia_pct != null && sc.frequencia_pct < 75) ||
                    (sc.abandono_pct != null && sc.abandono_pct > 5);
                  return (
                    <tr key={sc.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-900 dark:text-white">{sc.school_name}</p>
                        <p className="text-[10px] text-slate-400">{sc.diretor_nome || 'Diretor não informado'}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{sc.ano}</span>
                        <span className="block text-[10px] text-slate-400">{sc.etapa} • {sc.turma}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold">{sc.qtd_estudantes ?? '—'}</td>
                      <td className="py-3 px-3 text-right font-black text-indigo-600 dark:text-indigo-400">
                        {sc.alfabetizacao_pct != null ? `${sc.alfabetizacao_pct}%` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold">
                        {sc.portugues_nota ?? '—'} / {sc.matematica_nota ?? '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-black">{sc.ideb ?? '—'}</td>
                      <td className="py-3 px-3 text-right font-semibold">
                        {sc.frequencia_pct != null ? `${sc.frequencia_pct}%` : '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {needsIntervention ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-full text-[10px] font-black">
                            <AlertTriangle size={10} /> Prioritária
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full text-[10px] font-bold">
                            Regular
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {canEdit && <button type="button" onClick={() => openEdit(sc)} className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-lg"><Edit2 size={14} /></button>}
                        {canDelete && <button type="button" onClick={() => handleDelete(sc)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"><Trash2 size={14} /></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL RESULTADO ESCOLAR */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">
              {editingId ? 'Editar Resultado Escolar' : 'Lançar Resultado Escolar'}
            </h3>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Nome da Escola *</label>
                  <input required value={form.school_name} onChange={e => setForm({ ...form, school_name: e.target.value })} list="edu-schools-list" className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                  <datalist id="edu-schools-list">
                    {realStats.schools.map(s => <option key={s.id} value={s.name} />)}
                  </datalist>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Diretor Responsável</label>
                  <input value={form.diretor_nome} onChange={e => setForm({ ...form, diretor_nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Ano</label>
                  <input type="number" value={form.ano} onChange={e => setForm({ ...form, ano: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Etapa</label>
                  <select value={form.etapa} onChange={e => setForm({ ...form, etapa: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="Geral">Geral</option>
                    <option value="Educação Infantil">Educação Infantil</option>
                    <option value="Anos Iniciais">Anos Iniciais</option>
                    <option value="Anos Finais">Anos Finais</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Turma</label>
                  <input value={form.turma} onChange={e => setForm({ ...form, turma: e.target.value })} placeholder="Ex: 2º Ano A / Todas" className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Estudantes</label>
                  <input type="number" value={form.qtd_estudantes} onChange={e => setForm({ ...form, qtd_estudantes: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Alfabetização (%)</label>
                  <input type="number" step="0.1" value={form.alfabetizacao_pct} onChange={e => setForm({ ...form, alfabetizacao_pct: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Português</label>
                  <input type="number" step="0.1" value={form.portugues_nota} onChange={e => setForm({ ...form, portugues_nota: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Matemática</label>
                  <input type="number" step="0.1" value={form.matematica_nota} onChange={e => setForm({ ...form, matematica_nota: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">IDEB</label>
                  <input type="number" step="0.1" value={form.ideb} onChange={e => setForm({ ...form, ideb: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Frequência (%)</label>
                  <input type="number" step="0.1" value={form.frequencia_pct} onChange={e => setForm({ ...form, frequencia_pct: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Aprovação (%)</label>
                  <input type="number" step="0.1" value={form.aprovacao_pct} onChange={e => setForm({ ...form, aprovacao_pct: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Reprovação (%)</label>
                  <input type="number" step="0.1" value={form.reprovacao_pct} onChange={e => setForm({ ...form, reprovacao_pct: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Abandono (%)</label>
                  <input type="number" step="0.1" value={form.abandono_pct} onChange={e => setForm({ ...form, abandono_pct: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">Salvar Resultado</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
