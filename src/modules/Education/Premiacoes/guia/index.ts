import type { Premiacao } from '../types';
import { GUIA_CONDICIONALIDADES } from './guiaCondicionalidades';
import { GUIA_PREMIACOES } from './guiaPremiacoes';
import type { GuiaGrupo, GuiaPasso, GuiaPrograma } from './guiaTypes';

export * from './guiaTypes';

const GUIA_COMPLETO: Record<string, GuiaPrograma> = {
  ...GUIA_CONDICIONALIDADES,
  ...GUIA_PREMIACOES
};

export function getGuiaPrograma(codigo: string | null | undefined): GuiaPrograma | null {
  if (!codigo) return null;
  return GUIA_COMPLETO[codigo] || null;
}

export function getGuiaPasso(programaCodigo: string, passoCodigo: string | null | undefined): GuiaPasso | null {
  if (!passoCodigo) return null;
  return GUIA_COMPLETO[programaCodigo]?.passos[passoCodigo] || null;
}

/** Define em qual grupo do ambiente a premiação/programa aparece. */
export function getGrupoPremiacao(p: Premiacao): GuiaGrupo {
  const guia = getGuiaPrograma(p.codigo);
  if (guia) return guia.grupo;
  if (p.classificacao === 'financiamento') return 'condicionalidade';
  if (p.classificacao === 'programa_politica') return 'programa';
  return 'premiacao';
}
