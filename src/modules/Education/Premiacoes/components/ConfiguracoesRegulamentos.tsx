import React from 'react';
import { ExternalLink, ShieldCheck, History, Sparkles, BookOpen } from 'lucide-react';
import { FONTES_OFICIAIS, PremiacoesBundle } from '../types';

interface ConfiguracoesRegulamentosProps {
  bundle: PremiacoesBundle;
  canEdit: boolean;
  userRoleLabel: string;
  onSeedCatalog: () => void;
  isSeeding: boolean;
}

export const ConfiguracoesRegulamentos: React.FC<ConfiguracoesRegulamentosProps> = ({
  bundle,
  canEdit,
  userRoleLabel,
  onSeedCatalog,
  isSeeding
}) => {
  const { auditLogs } = bundle;

  return (
    <div className="space-y-6">
      {/* FONTES OFICIAIS & GOVERNANÇA */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white font-['Montserrat'] flex items-center gap-2">
              <BookOpen size={18} className="text-indigo-500" /> Fontes Oficiais de Critérios & Regulamentos
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Regra fundamental: antes de fixar uma meta como obrigatória, confira o regulamento oficial da edição vigente.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onSeedCatalog}
              disabled={isSeeding}
              className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Sparkles size={14} /> {isSeeding ? 'Sincronizando...' : 'Completar Catálogo Oficial Padrão'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {FONTES_OFICIAIS.map(f => (
            <a
              key={f.url}
              href={f.url}
              target="_blank"
              rel="noreferrer"
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-indigo-400 transition-all group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                  {f.nome}
                </span>
                <ExternalLink size={13} className="text-slate-400 group-hover:text-indigo-500 shrink-0" />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{f.foco}</p>
            </a>
          ))}
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 flex items-center gap-3 text-xs">
          <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
          <div>
            <strong className="text-emerald-900 dark:text-emerald-200">Perfil Atual & Permissões:</strong>{' '}
            <span className="text-emerald-800 dark:text-emerald-300">
              {userRoleLabel} — {canEdit ? 'Permissão de cadastro, edição e validação habilitada.' : 'Modo consulta (somente leitura).'}
            </span>
          </div>
        </div>
      </div>

      {/* TRILHA DE AUDITORIA (HISTÓRICO DE ALTERAÇÕES) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
        <h3 className="text-base font-black text-slate-900 dark:text-white font-['Montserrat'] flex items-center gap-2 mb-4">
          <History size={18} className="text-indigo-500" /> Histórico de Alterações & Auditoria ({auditLogs.length})
        </h3>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">Nenhuma alteração registrada ainda.</p>
        ) : (
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {auditLogs.map(log => (
              <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="px-1.5 py-0.5 bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded text-[9px] font-black uppercase mr-2">
                    {log.entidade} • {log.acao}
                  </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{log.descricao}</span>
                </div>
                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                  {log.usuario_nome || 'Sistema'} • {new Date(log.created_at).toLocaleString('pt-BR')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
