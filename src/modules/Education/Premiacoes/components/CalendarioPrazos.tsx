import React, { useMemo, useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { Calendar, Plus, Bell, CheckCircle2, Trash2, Clock } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import { PRAZO_TIPOS_LABELS, PrazoTipoEvento, PremiacaoPrazo, PremiacoesBundle } from '../types';
import { logPremiacoesAudit } from '../premiacoesService';

interface CalendarioPrazosProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
}

export const CalendarioPrazos: React.FC<CalendarioPrazosProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh
}) => {
  const { prazos, premiacoes } = bundle;
  const [premFilter, setPremFilter] = useState('todas');
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    titulo: '',
    tipo_evento: 'entrega_documentos' as PrazoTipoEvento,
    premiacao_id: premiacoes[0]?.id || '',
    data_evento: '',
    data_fim: '',
    responsavel_nome: '',
    alertas_dias: [30, 15, 7, 1] as number[],
    observacoes: ''
  });

  const filtered = useMemo(() => {
    return prazos.filter(p => premFilter === 'todas' || p.premiacao_id === premFilter);
  }, [prazos, premFilter]);

  const getDaysDiff = (isoDate: string) => {
    const target = new Date(`${isoDate}T00:00:00`).getTime();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((target - today.getTime()) / 86400000);
  };

  const toggleAlertDay = (day: number) => {
    setForm(prev => ({
      ...prev,
      alertas_dias: prev.alertas_dias.includes(day)
        ? prev.alertas_dias.filter(d => d !== day)
        : [...prev.alertas_dias, day].sort((a, b) => b - a)
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titulo.trim() || !form.data_evento) return;
    setIsSaving(true);
    try {
      const { error } = await supabase.from('edu_premiacoes_prazos').insert({
        institution_id: institutionId,
        titulo: form.titulo.trim(),
        tipo_evento: form.tipo_evento,
        premiacao_id: form.premiacao_id || null,
        data_evento: form.data_evento,
        data_fim: form.data_fim || null,
        responsavel_nome: form.responsavel_nome.trim() || null,
        alertas_dias: form.alertas_dias,
        observacoes: form.observacoes.trim() || null
      });
      if (error) throw error;
      await logPremiacoesAudit(institutionId, 'prazo', 'CRIAR', `Prazo "${form.titulo.trim()}" agendado para ${form.data_evento}.`, userName);
      showToast('Prazo registrado no calendário.', 'success');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao salvar prazo: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleConcluido = async (pr: PremiacaoPrazo) => {
    const { error } = await supabase
      .from('edu_premiacoes_prazos')
      .update({ concluido: !pr.concluido })
      .eq('id', pr.id)
      .eq('institution_id', institutionId);
    if (!error) await onRefresh();
  };

  const handleDelete = async (pr: PremiacaoPrazo) => {
    if (!confirm(`Remover prazo "${pr.titulo}"?`)) return;
    const { error } = await supabase.from('edu_premiacoes_prazos').delete().eq('id', pr.id).eq('institution_id', institutionId);
    if (!error) {
      showToast('Prazo removido.', 'success');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <select value={premFilter} onChange={e => setPremFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
            <option value="todas">Todas as Premiações</option>
            {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
          </select>
          <span className="text-xs text-slate-500">Alertas automáticos configuráveis: 30, 15, 7 e 1 dia</span>
        </div>

        {canEdit && (
          <button type="button" onClick={() => setShowModal(true)} className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5">
            <Plus size={14} /> Novo Prazo / Evento
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-2.5">
        {filtered.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <Calendar size={32} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhum prazo cadastrado</p>
            <p className="text-xs text-slate-400 mt-1">Cadastre datas de inscrição, provas, entregas de documentos e divulgação de resultados.</p>
          </div>
        ) : (
          filtered.map(pr => {
            const prem = premiacoes.find(p => p.id === pr.premiacao_id);
            const diff = getDaysDiff(pr.data_evento);
            const activeAlert = !pr.concluido && diff >= 0 && pr.alertas_dias.some(d => diff <= d);
            const overdue = !pr.concluido && diff < 0;

            return (
              <div key={pr.id} className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                pr.concluido
                  ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900 opacity-75'
                  : overdue
                    ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
                    : activeAlert
                      ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900'
                      : 'bg-slate-50/50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}>
                <div className="flex items-start gap-3">
                  <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center shrink-0">
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 block">
                      {new Date(`${pr.data_evento}T00:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}
                    </span>
                    <span className="text-[10px] text-slate-400">{pr.data_evento.slice(0, 4)}</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded text-[9px] font-black uppercase">
                        {PRAZO_TIPOS_LABELS[pr.tipo_evento]}
                      </span>
                      {prem && <span className="text-[10px] font-bold text-slate-500">{prem.sigla || prem.nome}</span>}
                      {activeAlert && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500 text-slate-950 rounded-full text-[9px] font-black">
                          <Bell size={9} /> Faltam {diff} dia(s)
                        </span>
                      )}
                      {overdue && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-600 text-white rounded-full text-[9px] font-black">
                          <Clock size={9} /> Atrasado ({Math.abs(diff)}d)
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1">{pr.titulo}</h4>
                    <p className="text-[11px] text-slate-500">
                      Responsável: {pr.responsavel_nome || 'A definir'} • Alertas: {pr.alertas_dias.join(', ')} dias antes
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canEdit && (
                    <button type="button" onClick={() => handleToggleConcluido(pr)} className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${pr.concluido ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'}`}>
                      <CheckCircle2 size={13} /> {pr.concluido ? 'Concluído' : 'Concluir'}
                    </button>
                  )}
                  {canDelete && (
                    <button type="button" onClick={() => handleDelete(pr)} className="p-2 text-slate-400 hover:text-rose-600 rounded-xl"><Trash2 size={14} /></button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">Novo Prazo / Evento</h3>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Título *</label>
                <input required value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} placeholder="Ex: Envio de evidências Selo Alfabetização" className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Tipo de Evento</label>
                  <select value={form.tipo_evento} onChange={e => setForm({ ...form, tipo_evento: e.target.value as PrazoTipoEvento })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    {Object.entries(PRAZO_TIPOS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Premiação</label>
                  <select value={form.premiacao_id} onChange={e => setForm({ ...form, premiacao_id: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="">Geral</option>
                    {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Data *</label>
                  <input type="date" required value={form.data_evento} onChange={e => setForm({ ...form, data_evento: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Responsável</label>
                  <input value={form.responsavel_nome} onChange={e => setForm({ ...form, responsavel_nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Alertas de Antecedência</label>
                <div className="flex gap-2">
                  {[30, 15, 7, 1].map(d => (
                    <button key={d} type="button" onClick={() => toggleAlertDay(d)} className={`px-3 py-1.5 rounded-xl font-bold border ${form.alertas_dias.includes(d) ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>
                      {d}d
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">Salvar Prazo</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
