/** Helpers compartilhados das telas de Notas & Comparativo. */
export const getSeloEducacaoBadge = (pts?: number | null) => {
  if (pts == null) return { label: 'Não lançado', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' };
  if (pts >= 490) return { label: 'Diamante (490+)', cls: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300' };
  if (pts >= 465) return { label: 'Ouro (465–489)', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' };
  if (pts >= 446) return { label: 'Prata (446–464)', cls: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200' };
  if (pts >= 426) return { label: 'Bronze (426–445)', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' };
  return { label: 'Abaixo do Bronze (<426)', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' };
};

export type NumericFormKey =
  | 'ideb_anos_iniciais' | 'ideb_anos_finais' | 'ica_alfabetizacao_pct' | 'selo_educacao_mt_pts'
  | 'saeb_lp_2ano' | 'saeb_mat_2ano' | 'saeb_lp_5ano' | 'saeb_mat_5ano' | 'saeb_lp_9ano' | 'saeb_mat_9ano'
  | 'participacao_saeb_pct' | 'aprovacao_pct' | 'reprovacao_pct' | 'abandono_pct';

export const formatBRL = (val?: number | null) => {
  if (val == null) return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
};
