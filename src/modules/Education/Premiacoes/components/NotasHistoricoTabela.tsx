import React from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import { ESFERA_NOTA_LABELS, NotaEducacaoMunicipio } from '../types';
import { formatBRL } from './notasHelpers';

interface NotasHistoricoTabelaProps {
  notasMunicipio: NotaEducacaoMunicipio[];
  canEdit: boolean;
  canDelete: boolean;
  openEditModal: (n: NotaEducacaoMunicipio) => void;
  handleDelete: (n: NotaEducacaoMunicipio) => void;
}


/** Série histórica das notas oficiais lançadas (município e referências). */
export const NotasHistoricoTabela: React.FC<NotasHistoricoTabelaProps> = ({ notasMunicipio, canEdit, canDelete, openEditModal, handleDelete }) => {
  if (notasMunicipio.length === 0) return null;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs">
      <h3 className="text-sm font-black text-slate-900 dark:text-white font-['Montserrat'] mb-3">
        Série Histórica Registrada ({notasMunicipio.length})
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase text-slate-400">
              <th className="py-2 px-3">Ano</th>
              <th className="py-2 px-3">Referência</th>
              <th className="py-2 px-3 text-right">IDEB AI / AF</th>
              <th className="py-2 px-3 text-right">ICA %</th>
              <th className="py-2 px-3 text-right">EducAção MT</th>
              <th className="py-2 px-3 text-right">Part. SAEB</th>
              <th className="py-2 px-3 text-right">VAAR</th>
              <th className="py-2 px-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {notasMunicipio.map(n => (
              <tr key={n.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                <td className="py-2.5 px-3 font-black">{n.ano}</td>
                <td className="py-2.5 px-3 font-semibold text-indigo-600 dark:text-indigo-400">{ESFERA_NOTA_LABELS[n.esfera_referencia]}</td>
                <td className="py-2.5 px-3 text-right font-bold">{n.ideb_anos_iniciais ?? '—'} / {n.ideb_anos_finais ?? '—'}</td>
                <td className="py-2.5 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">{n.ica_alfabetizacao_pct != null ? `${n.ica_alfabetizacao_pct}%` : '—'}</td>
                <td className="py-2.5 px-3 text-right font-bold">{n.selo_educacao_mt_pts != null ? `${n.selo_educacao_mt_pts} pts` : '—'}</td>
                <td className="py-2.5 px-3 text-right">{n.participacao_saeb_pct != null ? `${n.participacao_saeb_pct}%` : '—'}</td>
                <td className="py-2.5 px-3 text-right">{formatBRL(n.vaar_valor_repassado)}</td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  {canEdit && <button type="button" onClick={() => openEditModal(n)} className="p-1.5 text-slate-400 hover:text-indigo-600"><Edit2 size={14} /></button>}
                  {canDelete && <button type="button" onClick={() => handleDelete(n)} className="p-1.5 text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
