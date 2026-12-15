import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CalendarClock,
  Download,
  Edit2,
  ExternalLink,
  Landmark,
  Plus,
  Send,
  Target,
  Trash2
} from 'lucide-react';
import { supabase } from '../../../../../lib/supabase';
import { showToast } from '../../../../../components/ui/Toast';
import type { Premiacao, PremiacoesBundle } from '../../types';
import { GUIA_GRUPO_LABELS, getGrupoPremiacao, getGuiaPasso, getGuiaPrograma } from '../../guia';
import { exportDossiePdf } from '../../guia/dossiePdf';
import { calculatePremiacaoProgress, logPremiacoesAudit, premiacoesErrorMessage } from '../../premiacoesService';
import { PassoCard } from './PassoCard';

interface GuiaPassoAPassoProps {
  premiacao: Premiacao;
  bundle: PremiacoesBundle;
  institutionId: string;
  institutionName: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
  onEditPremiacao: (p: Premiacao) => void;
  onDeletePremiacao: (p: Premiacao) => void;
}

export const GuiaPassoAPasso: React.FC<GuiaPassoAPassoProps> = ({
  premiacao,
  bundle,
  institutionId,
  institutionName,
  userName,
  canEdit,
  canDelete,
  onRefresh,
  onEditPremiacao,
  onDeletePremiacao
}) => {
  const [somentePendentes, setSomentePendentes] = useState(false);
  const [novoPasso, setNovoPasso] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const guia = getGuiaPrograma(premiacao.codigo);
  const grupo = getGrupoPremiacao(premiacao);
  const progress = useMemo(
    () => calculatePremiacaoProgress(premiacao.id, bundle.requisitos, bundle.documentos),
    [premiacao.id, bundle.requisitos, bundle.documentos]
  );
  const passos = useMemo(
    () =>
      bundle.requisitos
        .filter(r => r.premiacao_id === premiacao.id)
        // Passos do guia oficial primeiro (pela ordem do código); passos próprios no final
        .sort((a, b) => {
          const la = (a.codigo || '').startsWith('LOCAL-') ? 1 : 0;
          const lb = (b.codigo || '').startsWith('LOCAL-') ? 1 : 0;
          if (la !== lb) return la - lb;
          return (a.codigo || a.created_at).localeCompare(b.codigo || b.created_at);
        }),
    [bundle.requisitos, premiacao.id]
  );
  const proximo = passos.find(p => p.status === 'pendente' || p.status === 'em_andamento') || null;
  const edicao =
    bundle.edicoes.find(e => e.premiacao_id === premiacao.id && e.ativa) ||
    bundle.edicoes.find(e => e.premiacao_id === premiacao.id) ||
    null;
  const totalArquivos = bundle.documentos.filter(d => d.premiacao_id === premiacao.id && d.situacao_validacao !== 'rejeitado').length;

  const visiveis = somentePendentes ? passos.filter(p => p.status === 'pendente' || p.status === 'em_andamento') : passos;

  const handleAddPasso = async (e: React.FormEvent) => {
    e.preventDefault();
    const titulo = novoPasso.trim();
    if (!titulo) return;
    setIsAdding(true);
    try {
      const { error } = await supabase.from('edu_premiacoes_requisitos').insert({
        institution_id: institutionId,
        premiacao_id: premiacao.id,
        edicao_id: edicao?.id || null,
        codigo: `LOCAL-${Date.now().toString(36).toUpperCase()}`,
        titulo,
        peso: 1,
        obrigatorio: true,
        exige_documento: true,
        status: 'pendente'
      });
      if (error) throw error;
      await logPremiacoesAudit(institutionId, 'requisito', 'CRIAR', `Passo "${titulo}" adicionado a ${premiacao.sigla || premiacao.nome}.`, userName);
      setNovoPasso('');
      showToast('Passo adicionado ao guia.', 'success');
      await onRefresh();
    } catch (err) {
      showToast(premiacoesErrorMessage(err), 'error');
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* CABEÇALHO */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className={`text-[10px] font-black uppercase tracking-widest ${grupo === 'condicionalidade' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
              {GUIA_GRUPO_LABELS[grupo]}
            </p>
            <h2 className="text-xl font-black text-slate-900 dark:text-white font-['Montserrat']">{premiacao.nome}</h2>
            {premiacao.orgao_responsavel && <p className="text-xs text-slate-500">{premiacao.orgao_responsavel}</p>}
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportDossiePdf(premiacao, bundle, institutionName)}
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5"
            >
              <Download size={14} /> Baixar dossiê
            </button>
            {premiacao.link_regulamento && (
              <a href={premiacao.link_regulamento} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5">
                <ExternalLink size={14} /> Fonte oficial
              </a>
            )}
            {canEdit && (
              <button type="button" onClick={() => onEditPremiacao(premiacao)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" aria-label="Editar">
                <Edit2 size={14} />
              </button>
            )}
            {canDelete && (
              <button type="button" onClick={() => onDeletePremiacao(premiacao)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-rose-600" aria-label="Excluir">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* RESUMO DO QUE IMPORTA */}
        <div className="grid md:grid-cols-2 gap-3 text-xs">
          <div className="space-y-2">
            {(guia?.porQueImporta || premiacao.descricao) && (
              <p className="flex gap-2 text-slate-700 dark:text-slate-200"><Target size={14} className="text-indigo-500 shrink-0 mt-0.5" /> {guia?.porQueImporta || premiacao.descricao}</p>
            )}
            {guia?.seNaoCumprir && (
              <p className="flex gap-2 text-rose-700 dark:text-rose-300 font-semibold"><AlertOctagon size={14} className="shrink-0 mt-0.5" /> {guia.seNaoCumprir}</p>
            )}
            {edicao?.meta_descricao && <p className="text-slate-500">Meta: {edicao.meta_descricao}</p>}
          </div>
          <div className="space-y-2">
            {guia?.baseLegal && <p className="flex gap-2 text-slate-600 dark:text-slate-300"><Landmark size={14} className="text-slate-400 shrink-0 mt-0.5" /> {guia.baseLegal}</p>}
            {guia?.ondeComprovar && <p className="flex gap-2 text-slate-600 dark:text-slate-300"><Send size={14} className="text-slate-400 shrink-0 mt-0.5" /> {guia.ondeComprovar}</p>}
            {guia?.prazoTipico && <p className="flex gap-2 text-slate-600 dark:text-slate-300"><CalendarClock size={14} className="text-slate-400 shrink-0 mt-0.5" /> {guia.prazoTipico}</p>}
          </div>
        </div>

        {/* PROGRESSO */}
        <div>
          <div className="flex items-center justify-between text-xs font-bold mb-1.5">
            <span className="text-slate-700 dark:text-slate-200">
              {progress.requisitosConcluidos} de {progress.requisitosAplicaveis} passos concluídos
            </span>
            <span className="text-slate-500">
              {totalArquivos} arquivo(s) na pasta
              {progress.documentosFaltantes > 0 && <span className="text-rose-600"> • {progress.documentosFaltantes} passo(s) sem arquivo</span>}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${progress.percentualPreparacao === 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`}
              style={{ width: `${progress.percentualPreparacao}%` }}
            />
          </div>
        </div>
      </section>

      {/* PASSO A PASSO */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">Passo a passo</h3>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-500 cursor-pointer">
            <input type="checkbox" checked={somentePendentes} onChange={e => setSomentePendentes(e.target.checked)} />
            Mostrar só o que falta
          </label>
        </div>

        {passos.length === 0 && (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
            Nenhum passo cadastrado ainda. Adicione abaixo os critérios do edital/regulamento.
          </div>
        )}

        {visiveis.map(passo => (
          <PassoCard
            key={passo.id}
            numero={passos.indexOf(passo) + 1}
            premiacao={premiacao}
            requisito={passo}
            guia={getGuiaPasso(premiacao.codigo, passo.codigo)}
            documentos={bundle.documentos.filter(d => d.requisito_id === passo.id)}
            isProximo={proximo?.id === passo.id}
            defaultOpen={proximo?.id === passo.id}
            institutionId={institutionId}
            userName={userName}
            canEdit={canEdit}
            onRefresh={onRefresh}
          />
        ))}

        {somentePendentes && visiveis.length === 0 && passos.length > 0 && (
          <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 text-center text-sm font-bold text-emerald-700 dark:text-emerald-300">
            Todos os passos foram concluídos. Baixe o dossiê para enviar ou arquivar.
          </div>
        )}

        {canEdit && (
          <form onSubmit={handleAddPasso} className="flex gap-2">
            <input
              value={novoPasso}
              onChange={e => setNovoPasso(e.target.value)}
              placeholder="Adicionar passo próprio (ex.: critério novo do edital)"
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 text-xs"
            />
            <button type="submit" disabled={isAdding || !novoPasso.trim()} className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50">
              <Plus size={14} /> Adicionar
            </button>
          </form>
        )}
      </section>
    </div>
  );
};
