import React, { useState } from 'react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import {
  CLASSIFICACAO_LABELS,
  ESFERA_LABELS,
  PRIORIDADE_LABELS,
  Premiacao,
  PremiacaoClassificacao,
  PremiacaoEsfera,
  PremiacaoPrioridade,
  PremiacaoStatus,
  STATUS_PREMIACAO_LABELS
} from '../types';
import { logPremiacoesAudit, premiacoesErrorMessage } from '../premiacoesService';

interface PremiacaoFormModalProps {
  institutionId: string;
  userName: string;
  editing: Premiacao | null;
  onClose: () => void;
  onSaved: (id: string | null) => Promise<void>;
}

const inputCls = 'w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700';

export const PremiacaoFormModal: React.FC<PremiacaoFormModalProps> = ({ institutionId, userName, editing, onClose, onSaved }) => {
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    codigo: editing?.codigo || '',
    nome: editing?.nome || '',
    sigla: editing?.sigla || '',
    descricao: editing?.descricao || '',
    esfera: (editing?.esfera || 'nacional') as PremiacaoEsfera,
    classificacao: (editing?.classificacao || 'premiacao') as PremiacaoClassificacao,
    prioridade: (editing?.prioridade || 'alta') as PremiacaoPrioridade,
    rumo_ao_ouro: editing?.rumo_ao_ouro || false,
    orgao_responsavel: editing?.orgao_responsavel || '',
    link_regulamento: editing?.link_regulamento || '',
    responsavel_nome: editing?.responsavel_nome || '',
    status: (editing?.status || 'em_andamento') as PremiacaoStatus
  });

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(prev => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.codigo.trim() || !form.nome.trim()) return;
    setIsSaving(true);
    try {
      const payload = {
        institution_id: institutionId,
        codigo: form.codigo.trim().toUpperCase(),
        nome: form.nome.trim(),
        sigla: form.sigla.trim() || null,
        descricao: form.descricao.trim() || null,
        esfera: form.esfera,
        classificacao: form.classificacao,
        prioridade: form.prioridade,
        rumo_ao_ouro: form.rumo_ao_ouro,
        orgao_responsavel: form.orgao_responsavel.trim() || null,
        link_regulamento: form.link_regulamento.trim() || null,
        responsavel_nome: form.responsavel_nome.trim() || null,
        status: form.status,
        updated_by: userName,
        updated_at: new Date().toISOString()
      };

      if (editing) {
        const { error } = await supabase.from('edu_premiacoes').update(payload).eq('id', editing.id).eq('institution_id', institutionId);
        if (error) throw error;
        await logPremiacoesAudit(institutionId, 'premiacao', 'ATUALIZAR', `"${payload.nome}" atualizada.`, userName, editing.id);
        showToast('Item atualizado.', 'success');
        await onSaved(editing.id);
      } else {
        const { data, error } = await supabase.from('edu_premiacoes').insert({ ...payload, created_by: userName }).select().single();
        if (error) throw error;
        await logPremiacoesAudit(institutionId, 'premiacao', 'CRIAR', `Novo item "${payload.nome}" cadastrado.`, userName, data?.id);
        showToast('Novo item cadastrado! Agora adicione os passos.', 'success');
        await onSaved(data?.id || null);
      }
    } catch (err) {
      showToast(`Erro ao salvar: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
        <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">
          {editing ? 'Editar premiação / condicionalidade' : 'Nova premiação ou condicionalidade'}
        </h3>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold text-slate-500 block mb-1">Código *</label>
              <input required value={form.codigo} onChange={e => set('codigo', e.target.value)} placeholder="EX: MEC-2027" className={inputCls} />
            </div>
            <div className="col-span-2">
              <label className="font-bold text-slate-500 block mb-1">Nome curto (menu)</label>
              <input value={form.sigla} onChange={e => set('sigla', e.target.value)} placeholder="Ex: Selo Alfabetização" className={inputCls} />
            </div>
          </div>
          <div>
            <label className="font-bold text-slate-500 block mb-1">Nome oficial *</label>
            <input required value={form.nome} onChange={e => set('nome', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="font-bold text-slate-500 block mb-1">Descrição</label>
            <textarea rows={2} value={form.descricao} onChange={e => set('descricao', e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-bold text-slate-500 block mb-1">Esfera</label>
              <select value={form.esfera} onChange={e => set('esfera', e.target.value as PremiacaoEsfera)} className={inputCls}>
                {Object.entries(ESFERA_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">Tipo</label>
              <select value={form.classificacao} onChange={e => set('classificacao', e.target.value as PremiacaoClassificacao)} className={inputCls}>
                {Object.entries(CLASSIFICACAO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">Prioridade</label>
              <select value={form.prioridade} onChange={e => set('prioridade', e.target.value as PremiacaoPrioridade)} className={inputCls}>
                {Object.entries(PRIORIDADE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">Situação</label>
              <select value={form.status} onChange={e => set('status', e.target.value as PremiacaoStatus)} className={inputCls}>
                {Object.entries(STATUS_PREMIACAO_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-bold text-slate-500 block mb-1">Órgão responsável</label>
              <input value={form.orgao_responsavel} onChange={e => set('orgao_responsavel', e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="font-bold text-slate-500 block mb-1">Responsável municipal</label>
              <input value={form.responsavel_nome} onChange={e => set('responsavel_nome', e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="font-bold text-slate-500 block mb-1">Link do regulamento oficial</label>
            <input type="url" value={form.link_regulamento} onChange={e => set('link_regulamento', e.target.value)} placeholder="https://..." className={inputCls} />
          </div>
          <label className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300 cursor-pointer pt-1">
            <input type="checkbox" checked={form.rumo_ao_ouro} onChange={e => set('rumo_ao_ouro', e.target.checked)} />
            Destacar como premiação em foco (Rumo ao Ouro)
          </label>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={onClose} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
            <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">
              {isSaving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
