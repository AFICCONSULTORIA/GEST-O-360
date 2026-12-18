import type { LucideIcon } from 'lucide-react';
import { Home, LifeBuoy, Settings } from 'lucide-react';
import type { AdminUser, Institution, View } from '../../types';
import { NAVBAR_CATEGORIES } from '../../lib/mockData';
import { hasPermission } from '../../lib/permissions';
import { isInstitutionModuleActive } from '../../lib/institutionModules';

export interface NavItem {
  id: View;
  label: string;
  icon: LucideIcon;
  categoryLabel: string;
}

export interface NavCategory {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
}

export interface NavAlert {
  id: number;
  text: string;
  type: string;
  view?: View;
}

export const HOME_ITEM: NavItem = { id: 'home', label: 'Início', icon: Home, categoryLabel: 'Geral' };

const SYSTEM_ITEMS: NavItem[] = [
  { id: 'settings', label: 'Configurações e Usuários', icon: Settings, categoryLabel: 'Sistema' },
  { id: 'support', label: 'Suporte & Ajuda', icon: LifeBuoy, categoryLabel: 'Sistema' },
];

/** Termos do dia a dia do servidor que levam ao módulo certo na busca. */
const SEARCH_KEYWORDS: Partial<Record<View, string>> = {
  controls: 'auditoria controle interno pendencias',
  accounting_changes: 'contabil suplementacao dotacao orcamento',
  fleet_fuel: 'abastecimento combustivel veiculo motorista gasolina diesel tanque',
  calendar: 'prazo obrigacao agenda tce aplic rreo rgf',
  norms: 'instrucao normativa manual',
  risk: 'matriz de riscos',
  pntp: 'transparencia atricon selo',
  mayor: 'indicadores painel executivo',
  certificates: 'cnd certidao negativa regularidade',
  course_certificates: 'certificado curso evento qr code',
  laws: 'lei decreto portaria legislacao',
  diario_oficial: 'publicacao edicao',
  protocol: 'processo requerimento tramitacao',
  doc_numbers: 'oficio memorando numero documento',
  orders: 'compra solicitacao cotacao',
  contracts: 'licitacao pregao dispensa aditivo fornecedor 14133',
  reports: 'imprimir pdf planilha',
  patrimonio: 'bens tombamento inventario',
  templates: 'modelo timbre documento',
  drive_files: 'arquivo municipal pasta drive documento nuvem',
  education: 'aluno escola turma matricula boletim creche eleicao votacao professor diario premiacoes selo ouro alfabetizacao unicef educacao mt',
  administracao: 'rh servidor cargo salario pessoal',
  financas: 'orcamento empenho receita despesa saldo remanejamento',
  saude: 'sus paciente consulta farmacia medicamento prontuario',
  servicos_publicos: 'iluminacao limpeza buraco',
  meio_ambiente: 'denuncia licenca arvore',
  assistencia_social: 'cras creas familia beneficio',
  ouvidoria: 'reclamacao manifestacao elogio e-sic',
  institutional_site: 'portal pagina banner',
  institutional_email: 'webmail mensagem',
  noticias: 'materia publicacao projeto',
  eventos: 'evento qrcode qr code recado mensagem homenagem cartao equipe ambiente',
  forms: 'pesquisa enquete questionario',
  communication: 'whatsapp mensagem disparo',
  camara: 'vereador sessao materia legislativa',
  recreacao: 'jogo minigame mini game pausa intervalo descansar desestressar diversao bem estar cafe corrida manutencao tetris arquivos blocos termo palavra wordle respiracao zen memoria cartas subway surfers prefeitura rush corredor 3d',
  settings: 'usuario permissao secretaria departamento',
  support: 'ajuda chamado atendimento',
};

export function canAccessView(user: AdminUser | null, institution: Institution | null, view: View): boolean {
  if (view === 'home') return true;
  return hasPermission(user, view, 'view') && isInstitutionModuleActive(institution, view);
}

export function getAllowedCategories(user: AdminUser | null, institution: Institution | null): NavCategory[] {
  return NAVBAR_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    icon: category.icon,
    items: category.items
      .map((item) => ({
        id: item.id as View,
        label: item.label,
        icon: item.icon,
        categoryLabel: category.label,
      }))
      .filter((item) => canAccessView(user, institution, item.id)),
  })).filter((category) => category.items.length > 0);
}

export function getAllowedItems(user: AdminUser | null, institution: Institution | null): NavItem[] {
  return [
    HOME_ITEM,
    ...getAllowedCategories(user, institution).flatMap((category) => category.items),
    ...SYSTEM_ITEMS.filter((item) => canAccessView(user, institution, item.id)),
  ];
}

export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Busca sem acento; todas as palavras digitadas precisam aparecer. Acerto no nome vem primeiro. */
export function searchItems(items: NavItem[], query: string): NavItem[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;

  return items
    .map((item) => {
      const label = normalizeText(item.label);
      const haystack = `${label} ${normalizeText(item.categoryLabel)} ${SEARCH_KEYWORDS[item.id] || ''}`;
      if (!words.every((word) => haystack.includes(word))) return { item, score: 0 };
      if (label.startsWith(words[0])) return { item, score: 3 };
      return { item, score: words.every((word) => label.includes(word)) ? 2 : 1 };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

/** Lê a tela a partir da URL (ex.: /servidores#/contracts). */
export function parseViewHash(hash: string): string | null {
  const match = /^#\/([a-z_]+)$/.exec(hash);
  return match ? match[1] : null;
}
