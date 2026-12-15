import React, { useMemo, useState } from 'react';
import { AlertCircle, ChevronRight, Download, ExternalLink, FileText, Folder, Search } from 'lucide-react';
import type { PremiacoesBundle } from '../../types';
import { exportDossiePdf } from '../../guia/dossiePdf';

interface PastaEvidenciasProps {
  bundle: PremiacoesBundle;
  institutionName: string;
  onOpenPremiacao: (id: string) => void;
}

/**
 * Pasta de Evidências: todos os arquivos juntados, organizados por
 * premiação/condicionalidade → passo, com destaque para o que ainda falta.
 */
export const PastaEvidencias: React.FC<PastaEvidenciasProps> = ({ bundle, institutionName, onOpenPremiacao }) => {
  const [busca, setBusca] = useState('');
  const [soFaltando, setSoFaltando] = useState(false);

  const pastas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return bundle.premiacoes
      .map(p => {
        const passos = bundle.requisitos
          .filter(r => r.premiacao_id === p.id && r.status !== 'nao_aplicavel')
          .map(r => {
            const arquivos = bundle.documentos.filter(d => d.requisito_id === r.id && d.situacao_validacao !== 'rejeitado');
            return { r, arquivos, faltando: r.exige_documento && arquivos.length === 0 };
          })
          .filter(x => (soFaltando ? x.faltando : true))
          .filter(x =>
            !termo ||
            x.r.titulo.toLowerCase().includes(termo) ||
            x.arquivos.some(a => a.nome.toLowerCase().includes(termo) || (a.arquivo_nome || '').toLowerCase().includes(termo))
          );
        const avulsos = bundle.documentos.filter(
          d => d.premiacao_id === p.id && !d.requisito_id && (!termo || d.nome.toLowerCase().includes(termo))
        );
        const total = passos.reduce((acc, x) => acc + x.arquivos.length, 0) + avulsos.length;
        const faltando = passos.filter(x => x.faltando).length;
        return { p, passos, avulsos: soFaltando ? [] : avulsos, total, faltando };
      })
      .filter(f => f.passos.length > 0 || f.avulsos.length > 0);
  }, [bundle, busca, soFaltando]);

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white font-['Montserrat'] flex items-center gap-2"><Folder size={18} className="text-amber-500" /> Pasta de Evidências</h2>
          <p className="text-xs text-slate-500">Todos os arquivos juntados no guia, organizados por exigência e por passo. Para incluir arquivos, abra o passo correspondente no guia.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar arquivo ou passo..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 px-3 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={soFaltando} onChange={e => setSoFaltando(e.target.checked)} />
            Só passos sem arquivo
          </label>
        </div>
      </section>

      {pastas.length === 0 && (
        <div className="p-10 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-sm text-slate-500">
          {soFaltando ? 'Nenhum passo sem arquivo. Tudo comprovado!' : 'Nenhum arquivo encontrado.'}
        </div>
      )}

      {pastas.map(({ p, passos, avulsos, total, faltando }) => (
        <section key={p.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden">
          <header className="flex flex-wrap items-center gap-3 px-5 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
            <Folder size={16} className="text-amber-500" />
            <button type="button" onClick={() => onOpenPremiacao(p.id)} className="flex-1 min-w-0 text-left text-sm font-black text-slate-900 dark:text-white hover:text-indigo-600 truncate">
              {p.sigla || p.nome}
            </button>
            <span className="text-[11px] font-bold text-slate-500">{total} arquivo(s)</span>
            {faltando > 0 && <span className="text-[11px] font-bold text-rose-600">{faltando} sem arquivo</span>}
            <button type="button" onClick={() => exportDossiePdf(p, bundle, institutionName)} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold flex items-center gap-1">
              <Download size={12} /> Dossiê
            </button>
          </header>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {passos.map(({ r, arquivos, faltando: semArquivo }) => (
              <div key={r.id} className="px-5 py-3">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <ChevronRight size={12} className="text-slate-400" /> {r.titulo}
                </p>
                {semArquivo && (
                  <button type="button" onClick={() => onOpenPremiacao(p.id)} className="ml-5 mt-1 text-[11px] font-bold text-rose-600 flex items-center gap-1 hover:underline">
                    <AlertCircle size={12} /> Falta juntar arquivo — abrir passo
                  </button>
                )}
                {arquivos.length > 0 && (
                  <ul className="ml-5 mt-1.5 space-y-1">
                    {arquivos.map(a => (
                      <li key={a.id} className="flex items-center gap-2 text-xs">
                        <FileText size={13} className="text-slate-400 shrink-0" />
                        <span className="flex-1 truncate text-slate-600 dark:text-slate-300">{a.nome}</span>
                        <span className="text-[10px] text-slate-400 hidden sm:inline">{new Date(a.created_at).toLocaleDateString('pt-BR')}</span>
                        {a.arquivo_url && (
                          <a href={a.arquivo_url} target="_blank" rel="noreferrer" className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-0.5">
                            Abrir <ExternalLink size={11} />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {avulsos.length > 0 && (
              <div className="px-5 py-3">
                <p className="text-xs font-bold text-slate-500">Outros arquivos (sem passo vinculado)</p>
                <ul className="ml-5 mt-1.5 space-y-1">
                  {avulsos.map(a => (
                    <li key={a.id} className="flex items-center gap-2 text-xs">
                      <FileText size={13} className="text-slate-400 shrink-0" />
                      <span className="flex-1 truncate text-slate-600 dark:text-slate-300">{a.nome}</span>
                      {a.arquivo_url && (
                        <a href={a.arquivo_url} target="_blank" rel="noreferrer" className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-0.5">
                          Abrir <ExternalLink size={11} />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  );
};
