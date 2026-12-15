/**
 * Tipos do Guia de Conformidade (conteúdo orientativo estático).
 * O conteúdo do guia é chaveado pelo `codigo` da premiação e do requisito
 * gravados no banco; status, responsáveis e arquivos continuam no Supabase.
 */

export type GuiaGrupo = 'condicionalidade' | 'premiacao' | 'programa';

export interface GuiaPasso {
  /** O que a Secretaria precisa fazer, em ordem. */
  comoFazer: string[];
  /** Arquivos/evidências que devem ser juntados neste passo. */
  evidencias: string[];
  /** Fundamento legal específico do passo (opcional). */
  baseLegal?: string;
  /** Alerta ou dica prática (erros comuns, prazos). */
  atencao?: string;
}

export interface GuiaPrograma {
  grupo: GuiaGrupo;
  /** Em uma frase: por que isso importa para o município. */
  porQueImporta: string;
  /** O que acontece se não cumprir (perda de recurso, inabilitação etc.). */
  seNaoCumprir?: string;
  baseLegal: string;
  /** Onde a comprovação é enviada (Simec, SIOPE, Educacenso, plataforma do selo...). */
  ondeComprovar: string;
  /** Janela usual de prazos — sempre conferir a portaria/edital do ano. */
  prazoTipico?: string;
  passos: Record<string, GuiaPasso>;
}

export const GUIA_GRUPO_LABELS: Record<GuiaGrupo, string> = {
  condicionalidade: 'Condicionalidades & Obrigações Legais',
  premiacao: 'Premiações & Selos',
  programa: 'Programas Federais'
};
