import React, { useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { Award, Plus, ExternalLink, Trash2 } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import { PremiacaoConquista, PremiacoesBundle } from '../types';
import { logPremiacoesAudit } from '../premiacoesService';

interface HistoricoConquistasProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
}

export const HistoricoConquistas: React.FC<HistoricoConquistasProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh
}) => {
  const { conquistas, premiacoes } = bundle;
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    premiacao_id: '',
    premiacao_nome: '',
    edicao_nome: '',
    ano: String(new Date().getFullYear()),
    categoria_conquistada: 'Ouro',
    pontuacao_obtida: '',
    orgao_concedente: '',
    data_conquista: new Date().toISOString().slice(0, 10),
    certificado_url: '',
    observacoes: ''
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const linked = premiacoes.find(p => p.id === form.premiacao_id);
    const nome = form.premiacao_nome.trim() || linked?.nome || '';
    if (!nome) return;
    setIsSaving(true);
    try {
      const { error } = await supabase.from('edu_premiacoes_conquistas').insert({
        institution_id: institutionId,
        premiacao_id: form.premiacao_id || null,
        premiacao_nome: nome,
        edicao_nome: form.edicao_nome.trim() || null,
        ano: Number(form.ano) || new Date().getFullYear(),
        categoria_conquistada: form.categoria_conquistada.trim() || null,
        pontuacao_obtida: form.pontuacao_obtida !== '' ? Number(form.pontuacao_obtida) : null,
        orgao_concedente: form.orgao_concedente.trim() || linked?.orgao_responsavel || null,
        data_conquista: form.data_conquista || null,
        certificado_url: form.certificado_url.trim() || null,
        observacoes: form.observacoes.trim() || null,
        created_by: userName
      });
      if (error) throw error;
      await logPremiacoesAudit(institutionId, 'conquista', 'REGISTRAR', `Conquista "${nome}" (${form.categoria_conquistada}) registrada.`, userName);
      showToast('Conquista registrada no histórico oficial!', 'success');
      setShowModal(false);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao registrar conquista: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (c: PremiacaoConquista) => {
    if (!confirm(`Excluir conquista "${c.premiacao_nome}" (${c.ano})?`)) return;
    const { error } = await supabase.from('edu_premiacoes_conquistas').delete().eq('id', c.id).eq('institution_id', institutionId);
    if (!error) {
      showToast('Registro removido.', 'success');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex items-center justify-between">
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white font-['Montserrat']">
            Galeria & Histórico Oficial de Conquistas ({conquistas.length})
          </h3>
          <p className="text-xs text-slate-500">Registro permanente de selos, troféus e menções honrosas conquistados pelo município</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setShowModal(true)} className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5">
            <Plus size={14} /> Registrar Conquista
          </button>
        )}
      </div>

      {conquistas.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center">
          <Award size={36} className="mx-auto text-amber-400 mb-3" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhuma conquista registrada ainda</p>
          <p className="text-xs text-slate-400 mt-1">Registre os selos e reconhecimentos oficiais conquistados nas edições anteriores ou vigentes.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {conquistas.map(c => (
            <div key={c.id} className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/50 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 rounded-full text-[10px] font-black uppercase">
                    {c.ano} • {c.categoria_conquistada || 'Reconhecido'}
                  </span>
                  {canDelete && (
                    <button type="button" onClick={() => handleDelete(c)} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
                  )}
                </div>
                <h4 className="font-black text-sm text-slate-900 dark:text-white mt-2">{c.premiacao_nome}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{c.orgao_concedente || 'Órgão oficial'} {c.edicao_nome ? `• ${c.edicao_nome}` : ''}</p>
                {c.pontuacao_obtida != null && (
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-2">
                    Pontuação obtida: {c.pontuacao_obtida} pontos
                  </p>
                )}
                {c.observacoes && <p className="text-[11px] text-slate-500 mt-1.5">{c.observacoes}</p>}
              </div>
              {c.certificado_url && (
                <a href={c.certificado_url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline">
                  <ExternalLink size={12} /> Ver Certificado / Comprovante
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">Registrar Conquista Oficial</h3>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Vincular à Premiação do Catálogo</label>
                <select value={form.premiacao_id} onChange={e => setForm({ ...form, premiacao_id: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                  <option value="">Outra / Informar manualmente</option>
                  {premiacoes.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </div>
              {!form.premiacao_id && (
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Nome da Premiação *</label>
                  <input required value={form.premiacao_nome} onChange={e => setForm({ ...form, premiacao_nome: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Ano</label>
                  <input type="number" value={form.ano} onChange={e => setForm({ ...form, ano: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Categoria</label>
                  <input value={form.categoria_conquistada} onChange={e => setForm({ ...form, categoria_conquistada: e.target.value })} placeholder="Ouro, Prata..." className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Pontuação</label>
                  <input type="number" step="0.01" value={form.pontuacao_obtida} onChange={e => setForm({ ...form, pontuacao_obtida: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Link do Certificado / Publicação</label>
                <input type="url" value={form.certificado_url} onChange={e => setForm({ ...form, certificado_url: e.target.value })} placeholder="https://..." className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-amber-500 text-slate-950 rounded-xl font-black">Salvar Conquista</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
