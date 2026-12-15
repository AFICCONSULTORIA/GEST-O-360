import React, { useMemo } from 'react';
import { ArrowRight, CalendarClock, CheckCircle2, FolderOpen, ListChecks, ShieldAlert, Sparkles, Trophy } from 'lucide-react';
import type { Premiacao, PremiacoesBundle } from '../../types';
import { getGrupoPremiacao } from '../../guia';
import { calculatePremiacaoProgress } from '../../premiacoesService';
import { CONDICIONALIDADES_CATALOG } from '../../seedCondicionalidades';

interface PainelConformidadeProps {
  bundle: PremiacoesBundle;
  canEdit: boolean;
  isSeeding: boolean;
  onSeedCatalog: () => void;
  onOpenPremiacao: (id: string) => void;
  onOpenPasta: () => void;
}

const PASSOS_COMO_USAR = [
  { n: 1, t: 'Escolha', d: 'uma condicionalidade ou premiação' },
  { n: 2, t: 'Siga', d: 'o passo a passo indicado' },
  { n: 3, t: 'Junte', d: 'os arquivos em cada passo' },
  { n: 4, t: 'Baixe', d: 'o dossiê pronto para envio' }
];

const formatDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR');

export const PainelConformidade: React.FC<PainelConformidadeProps> = ({
  bundle,
  canEdit,
  isSeeding,
  onSeedCatalog,
  onOpenPremiacao,
  onOpenPasta
}) => {
  const { premiacoes, requisitos, documentos, prazos } = bundle;

  const itens = useMemo(
    () =>
      premiacoes.map(p => {
        const prog = calculatePremiacaoProgress(p.id, requisitos, documentos);
        const proximo = requisitos.find(r => r.premiacao_id === p.id && (r.status === 'pendente' || r.status === 'em_andamento'));
        return { p, prog, proximo, grupo: getGrupoPremiacao(p) };
      }),
    [premiacoes, requisitos, documentos]
  );

  const condicionalidades = itens.filter(i => i.grupo === 'condicionalidade');
  const premiacoesFoco = itens.filter(i => i.grupo === 'premiacao' && (i.p.rumo_ao_ouro || i.p.prioridade === 'maxima'));
  const faltamNoCatalogo = CONDICIONALIDADES_CATALOG.filter(c => !premiacoes.some(p => p.codigo === c.codigo));

  const passosPendentes = requisitos.filter(r => r.status === 'pendente' || r.status === 'em_andamento').length;
  const arquivos = documentos.filter(d => d.situacao_validacao !== 'rejeitado').length;
  const condEmDia = condicionalidades.filter(i => i.prog.requisitosAplicaveis > 0 && i.prog.percentualPreparacao === 100).length;

  const proximosPrazos = useMemo(() => {
    const hoje = new Date().toISOString().slice(0, 10);
    const dePassos = requisitos
      .filter(r => r.prazo && r.status !== 'concluido' && r.status !== 'nao_aplicavel')
      .map(r => ({ id: r.id, data: r.prazo as string, titulo: r.titulo, premiacaoId: r.premiacao_id }));
    const doCalendario = prazos
      .filter(pz => !pz.concluido && pz.data_evento.slice(0, 10) >= hoje)
      .map(pz => ({ id: pz.id, data: pz.data_evento, titulo: pz.titulo, premiacaoId: pz.premiacao_id || null }));
    return [...dePassos, ...doCalendario].sort((a, b) => a.data.localeCompare(b.data)).slice(0, 6);
  }, [requisitos, prazos]);

  const nomeDe = (id: string | null) => {
    const p = premiacoes.find(x => x.id === id);
    return p ? p.sigla || p.nome : '';
  };

  const renderCard = ({ p, prog, proximo }: { p: Premiacao; prog: ReturnType<typeof calculatePremiacaoProgress>; proximo?: { titulo: string } }) => (
    <button
      key={p.id}
      type="button"
      onClick={() => onOpenPremiacao(p.id)}
      className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors group"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-black text-slate-900 dark:text-white">{p.sigla || p.nome}</p>
        <span className={`text-xs font-black ${prog.percentualPreparacao === 100 ? 'text-emerald-600' : 'text-slate-500'}`}>{prog.percentualPreparacao}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-2.5">
        <div className={`h-full ${prog.percentualPreparacao === 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`} style={{ width: `${prog.percentualPreparacao}%` }} />
      </div>
      {proximo ? (
        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
          <span className="font-bold text-indigo-600 dark:text-indigo-400">Próximo: </span>{proximo.titulo}
        </p>
      ) : (
        <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1"><CheckCircle2 size={12} /> Tudo concluído</p>
      )}
      {prog.documentosFaltantes > 0 && <p className="text-[10px] font-bold text-rose-600 mt-1">{prog.documentosFaltantes} passo(s) sem arquivo</p>}
    </button>
  );

  return (
    <div className="space-y-6">
      {/* COMO USAR */}
      <section className="rounded-3xl p-5 md:p-6 bg-gradient-to-br from-indigo-600 to-indigo-800 text-white">
        <h2 className="text-lg md:text-xl font-black font-['Montserrat']">Guia de Conformidade da Educação Municipal</h2>
        <p className="text-xs text-indigo-100 mt-1">Condicionalidades (VAAR, Fundeb, BNCC, PME, Censo, PNAE) e premiações em um só lugar — com o passo a passo e a pasta de arquivos de cada exigência.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-4">
          {PASSOS_COMO_USAR.map(s => (
            <div key={s.n} className="rounded-xl bg-white/10 px-3 py-2.5">
              <p className="text-xs font-black"><span className="opacity-60">{s.n}.</span> {s.t}</p>
              <p className="text-[11px] text-indigo-100">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {(premiacoes.length === 0 || faltamNoCatalogo.length > 0) && canEdit && (
        <section className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900">
          <Sparkles size={18} className="text-amber-600 shrink-0" />
          <p className="flex-1 text-xs text-amber-900 dark:text-amber-200">
            {premiacoes.length === 0
              ? 'O guia ainda não foi carregado para este município.'
              : `Novos itens disponíveis no guia: ${faltamNoCatalogo.map(c => c.sigla).join(', ')}.`}
          </p>
          <button type="button" onClick={onSeedCatalog} disabled={isSeeding} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black">
            {isSeeding ? 'Carregando...' : premiacoes.length === 0 ? 'Carregar guia oficial' : 'Atualizar guia'}
          </button>
        </section>
      )}

      {/* NÚMEROS ESSENCIAIS */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { icon: ShieldAlert, label: 'Condicionalidades em dia', value: `${condEmDia}/${condicionalidades.length}`, tone: 'text-rose-600' },
          { icon: Trophy, label: 'Premiações em foco', value: String(premiacoesFoco.length), tone: 'text-amber-600' },
          { icon: ListChecks, label: 'Passos a fazer', value: String(passosPendentes), tone: 'text-indigo-600' },
          { icon: FolderOpen, label: 'Arquivos juntados', value: String(arquivos), tone: 'text-emerald-600', onClick: onOpenPasta }
        ].map(k => (
          <button
            key={k.label}
            type="button"
            onClick={k.onClick}
            disabled={!k.onClick}
            className="text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 enabled:hover:border-indigo-400"
          >
            <k.icon size={16} className={k.tone} />
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{k.value}</p>
            <p className="text-[11px] font-bold text-slate-500">{k.label}</p>
          </button>
        ))}
      </section>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <section>
            <h3 className="text-xs font-black uppercase tracking-widest text-rose-600 dark:text-rose-400 mb-3 flex items-center gap-1.5"><ShieldAlert size={13} /> Condicionalidades & obrigações legais</h3>
            <div className="grid sm:grid-cols-2 gap-3">{condicionalidades.map(renderCard)}</div>
          </section>
          {premiacoesFoco.length > 0 && (
            <section>
              <h3 className="text-xs font-black uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-3 flex items-center gap-1.5"><Trophy size={13} /> Premiações em foco</h3>
              <div className="grid sm:grid-cols-2 gap-3">{premiacoesFoco.map(renderCard)}</div>
            </section>
          )}
        </div>

        <section className="space-y-3">
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-1.5"><CalendarClock size={13} /> Próximos prazos</h3>
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {proximosPrazos.length === 0 && (
              <p className="p-4 text-xs text-slate-500">Nenhum prazo definido. Informe o prazo interno em cada passo do guia.</p>
            )}
            {proximosPrazos.map(pz => (
              <button
                key={pz.id}
                type="button"
                disabled={!pz.premiacaoId}
                onClick={() => pz.premiacaoId && onOpenPremiacao(pz.premiacaoId)}
                className="w-full text-left p-3 flex items-center gap-3 enabled:hover:bg-slate-50 dark:enabled:hover:bg-slate-800/50"
              >
                <span className="text-[11px] font-black text-indigo-600 dark:text-indigo-400 w-16 shrink-0">{formatDate(pz.data)}</span>
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{pz.titulo}</span>
                  <span className="block text-[10px] text-slate-500 truncate">{nomeDe(pz.premiacaoId)}</span>
                </span>
                {pz.premiacaoId && <ArrowRight size={13} className="text-slate-400 shrink-0" />}
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
