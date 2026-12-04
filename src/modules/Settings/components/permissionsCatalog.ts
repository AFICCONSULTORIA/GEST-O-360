import React from 'react';
import {
  Award,
  BookOpen,
  BookText,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  ClipboardList,
  Compass,
  FileBadge,
  FileText,
  Fuel,
  Globe,
  GraduationCap,
  HardDrive,
  HardHat,
  Headphones,
  HeartHandshake,
  HeartPulse,
  Home,
  Landmark,
  Layers,
  Leaf,
  LifeBuoy,
  Mail,
  Map,
  MessageSquare,
  Newspaper,
  Package,
  PieChart,
  Pill,
  Receipt,
  Scale,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Tractor,
  Trophy,
  Wallet,
  Wrench
} from 'lucide-react';
import { View } from '../../../types';

export type PermissionLevel = 'none' | 'view' | 'edit' | 'admin';

export interface PermissionDef {
  id: View;
  label: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  badge?: string;
  highlight?: boolean;
  keywords?: string;
}

export interface PermissionGroup {
  id: string;
  title: string;
  shortTitle: string;
  desc: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  items: PermissionDef[];
}

export interface RolePreset {
  id: string;
  name: string;
  category: 'Saúde' | 'Educação' | 'Governança' | 'Operacional' | 'Comunicação';
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  permissions: { id: View; level: PermissionLevel }[];
}

/**
 * Grupos alinhados à barra lateral real do Gestão 360 (NAVBAR_CATEGORIES + Sistema),
 * cobrindo todos os 45 módulos de `View` (incluindo `drive_files`).
 */
export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: 'controles',
    title: 'Controles, Auditoria & Compliance',
    shortTitle: 'Controles',
    desc: 'Auditoria interna, frotas, contabilidade, riscos, TCE e transparência PNTP.',
    icon: Shield,
    items: [
      { id: 'controls', label: 'Controles Internos & Compliance', desc: 'Monitoramento de procedimentos, pendências e apontamentos TCE.', icon: ClipboardList, keywords: 'auditoria controle interno pendencias tce' },
      { id: 'accounting_changes', label: 'Alterações na Contabilidade', desc: 'Solicitações contábeis, suplementações, trilha de auditoria e pareceres.', icon: Scale, keywords: 'contabil suplementacao dotacao orcamento' },
      { id: 'fleet_fuel', label: 'Controle & Auditoria de Frotas', desc: 'Ordens digitais de combustível, trava de tanque, canhotos e auditoria TCE.', icon: Fuel, badge: 'Frotas', highlight: true, keywords: 'abastecimento combustivel veiculo motorista gasolina diesel posto' },
      { id: 'calendar', label: 'Calendário TCE', desc: 'Calendário oficial de obrigações, prazos APLIC, RREO e RGF.', icon: Calendar, keywords: 'prazo obrigacao agenda tce aplic rreo rgf' },
      { id: 'norms', label: 'Normativas', desc: 'Instruções normativas, manuais e atos regulamentares internos.', icon: BookText, keywords: 'instrucao normativa manual decreto portaria' },
      { id: 'risk', label: 'Análise de Risco', desc: 'Identificação e matriz de tratamento de riscos da gestão.', icon: Shield, keywords: 'matriz riscos' },
      { id: 'pntp', label: 'Radar PNTP', desc: 'Evidências do PNTP e conformidade do portal de transparência Atricon.', icon: Compass, keywords: 'transparencia atricon selo' }
    ]
  },
  {
    id: 'gestao',
    title: 'Gestão Central, Arquivos & Contratos',
    shortTitle: 'Gestão',
    desc: 'Painel do prefeito, protocolo, contratos, certidões, arquivos (Drive) e fiscal.',
    icon: Briefcase,
    items: [
      { id: 'mayor', label: 'Visão do Prefeito', desc: 'Painel gerencial executivo e indicadores estratégicos.', icon: Sparkles, keywords: 'indicadores painel executivo gabinete' },
      { id: 'admin_financas', label: 'Administração & Finanças Integradas', desc: 'Painel integrado administrativo, financeiro e de execução orçamentária.', icon: Wallet, keywords: 'orcamento financeiro integrado' },
      { id: 'drive_files', label: 'Arquivo Municipal', desc: 'Ambiente próprio de pastas, documentos oficiais, uploads e busca de arquivos.', icon: HardDrive, badge: 'Arquivo', highlight: true, keywords: 'arquivo municipal pasta google drive documento nuvem' },
      { id: 'certificates', label: 'Banco de Certidões', desc: 'Certidões negativas de regularidade fiscal de empresas e pessoas.', icon: FileBadge, keywords: 'cnd certidao negativa regularidade' },
      { id: 'course_certificates', label: 'Emissor de Certificados', desc: 'Emissão e validação por QR Code de certificados de cursos e eventos.', icon: Award, keywords: 'certificado curso evento qr code' },
      { id: 'laws', label: 'Banco de Leis', desc: 'Repositório oficial de leis municipais, decretos e portarias.', icon: Scale, keywords: 'lei decreto portaria legislacao' },
      { id: 'diario_oficial', label: 'Diário Oficial Eletrônico', desc: 'Publicação de edições oficiais, decretos, leis e editais municipais.', icon: BookOpen, badge: 'Imprensa Oficial', highlight: true, keywords: 'publicacao edicao imprensa oficial' },
      { id: 'protocol', label: 'Protocolo Digital', desc: 'Processos digitais, requerimentos, memorandos e tramitação oficial.', icon: FileText, keywords: 'processo requerimento tramitacao' },
      { id: 'doc_numbers', label: 'Controle de Numeração', desc: 'Reserva e controle sequencial de ofícios, memorandos e portarias.', icon: Calculator, keywords: 'oficio memorando numero documento' },
      { id: 'orders', label: 'Pedidos (Obras/Veículos)', desc: 'Solicitações internas de compras, materiais de obras e veículos.', icon: ShoppingCart, keywords: 'compra solicitacao cotacao' },
      { id: 'contracts', label: 'Licitações & Contratos', desc: 'Contratos administrativos, aditivos e licitações (Lei 14.133).', icon: Briefcase, keywords: 'licitacao pregao dispensa aditivo fornecedor 14133' },
      { id: 'notafiscal', label: 'Nota Fiscal Eletrônica (NFS-e)', desc: 'Auditoria, consulta e acompanhamento fiscal de notas de serviço.', icon: Receipt, keywords: 'nfse nota fiscal auditoria reforma tributaria' },
      { id: 'reports', label: 'Relatórios Gerenciais', desc: 'Relatórios analíticos e exportações em PDF e planilhas.', icon: PieChart, keywords: 'imprimir pdf planilha' },
      { id: 'patrimonio', label: 'Patrimônio Municipal', desc: 'Controle de bens móveis, imóveis, tombamento e inventários.', icon: Package, keywords: 'bens tombamento inventario' },
      { id: 'templates', label: 'Modelos de Documentos', desc: 'Repositório de minutas e documentos com timbre oficial.', icon: BookOpen, keywords: 'modelo timbre minuta' }
    ]
  },
  {
    id: 'secretarias',
    title: 'Secretarias Municipais & Atendimento',
    shortTitle: 'Secretarias',
    desc: 'Módulos operacionais de cada secretaria e atendimento direto ao cidadão.',
    icon: Building2,
    items: [
      { id: 'saude', label: 'Saúde: Regulação & Farmácia', desc: 'Fila SUS, agendamentos, controle de exames e farmácia básica FEFO.', icon: HeartPulse, badge: 'Regulação SUS', highlight: true, keywords: 'sus paciente farmacia medicamento exame' },
      { id: 'consultorio_medico', label: 'Saúde: Consultório Médico & Triagem (PEP)', desc: 'Prontuário eletrônico SOAP, triagem de enfermagem e prescrição.', icon: Stethoscope, badge: 'Área Clínica', highlight: true, keywords: 'medico prontuario soap triagem consulta receita' },
      { id: 'education', label: 'Educação Municipal', desc: 'Matrículas, portais do aluno/pais, diários, creche, transporte e SAEB.', icon: GraduationCap, badge: 'Educação', highlight: true, keywords: 'aluno escola turma matricula boletim creche eleicao votacao professor diario' },
      { id: 'obras', label: 'Viação e Obras', desc: 'Acompanhamento físico e financeiro de obras públicas e estradas.', icon: HardHat, keywords: 'infraestrutura engenharia obra' },
      { id: 'administracao', label: 'Administração', desc: 'Gestão administrativa interna, servidores e RH.', icon: Building2, keywords: 'rh servidor cargo salario pessoal' },
      { id: 'financas', label: 'Finanças', desc: 'Execução orçamentária, empenhos, receitas, despesas e saldos.', icon: Landmark, keywords: 'orcamento empenho receita despesa saldo remanejamento' },
      { id: 'servicos_publicos', label: 'Serviços Públicos', desc: 'Iluminação pública, limpeza urbana e manutenção de vias.', icon: Wrench, keywords: 'iluminacao limpeza buraco manutencao' },
      { id: 'meio_ambiente', label: 'Meio Ambiente', desc: 'Licenciamento ambiental, denúncias e fiscalização.', icon: Leaf, keywords: 'denuncia licenca arvore ambiental' },
      { id: 'tributos', label: 'Tributos', desc: 'Acompanhamento fiscal, arrecadação e tributos municipais.', icon: Calculator, keywords: 'imposto iptu iss arrecadacao' },
      { id: 'agricultura', label: 'Agricultura', desc: 'Apoio ao produtor rural, patrulha mecanizada e frotas agrícolas.', icon: Tractor, keywords: 'rural produtor trator' },
      { id: 'assistencia_social', label: 'Assistência Social', desc: 'CRAS, CREAS, Cadastro Único e benefícios socioassistenciais.', icon: HeartHandshake, keywords: 'cras creas familia beneficio cadunico' },
      { id: 'esporte', label: 'Esporte', desc: 'Eventos esportivos, campeonatos e praças de esportes.', icon: Trophy, keywords: 'lazer campeonato evento' },
      { id: 'planejamento', label: 'Planejamento', desc: 'Plano diretor, zoneamento, PPA, LDO e LOA.', icon: Map, keywords: 'urbano ppa ldo loa plano diretor' },
      { id: 'ouvidoria', label: 'Ouvidoria Municipal', desc: 'Triagem e resposta de manifestações, denúncias e e-SIC.', icon: Headphones, keywords: 'reclamacao manifestacao elogio esic' }
    ]
  },
  {
    id: 'comunicacao',
    title: 'Comunicação & População',
    shortTitle: 'Comunicação',
    desc: 'Site institucional, e-mail oficial, notícias, consultas públicas e WhatsApp.',
    icon: Globe,
    items: [
      { id: 'institutional_site', label: 'Site Institucional Oficial', desc: 'Gestão do portal oficial do município, banners, links e identidade visual.', icon: Globe, badge: 'Portal Público', highlight: true, keywords: 'portal pagina banner site gov' },
      { id: 'institutional_email', label: 'E-mail Institucional (.gov.br)', desc: 'Caixas de e-mail oficiais, webmail integrado e configurações DNS.', icon: Mail, badge: 'Correio Oficial', keywords: 'webmail mensagem correio email' },
      { id: 'noticias', label: 'Notícias & Projetos', desc: 'Redação, edição e publicação de notícias e comunicados oficiais.', icon: Newspaper, keywords: 'materia publicacao imprensa' },
      { id: 'forms', label: 'Formulários & Consultas', desc: 'Criação de pesquisas, enquetes e consultas populares.', icon: ClipboardList, keywords: 'pesquisa enquete questionario' },
      { id: 'communication', label: 'Central WhatsApp', desc: 'Comunicação interna, circulares e disparos via WhatsApp.', icon: MessageSquare, keywords: 'whatsapp mensagem disparo aviso' }
    ]
  },
  {
    id: 'legislativo',
    title: 'Poder Legislativo',
    shortTitle: 'Legislativo',
    desc: 'Integração legislativa, sessões, projetos de lei e indicações da Câmara.',
    icon: Landmark,
    items: [
      { id: 'camara', label: 'Câmara 360', desc: 'Atividades legislativas, vereadores, sessões e matérias legislativas.', icon: Landmark, keywords: 'vereador sessao materia legislativa projeto lei' }
    ]
  },
  {
    id: 'sistema',
    title: 'Sistema, Suporte & Configurações',
    shortTitle: 'Sistema',
    desc: 'Tela inicial, suporte técnico e gerenciamento de usuários e permissões.',
    icon: Settings,
    items: [
      { id: 'home', label: 'Início (Dashboard)', desc: 'Painel principal, avisos rápidos e atalhos dos módulos liberados.', icon: Home, keywords: 'inicio dashboard home' },
      { id: 'support', label: 'Suporte & Ajuda', desc: 'Abertura e acompanhamento de chamados com a equipe Gestão 360.', icon: LifeBuoy, keywords: 'ajuda chamado atendimento suporte' },
      { id: 'settings', label: 'Configurações e Usuários', desc: 'Gerenciamento de usuários, secretarias, instituições e permissões.', icon: Settings, keywords: 'usuario permissao secretaria departamento' }
    ]
  }
];

export const ALL_PERMISSIONS_LIST: PermissionDef[] = PERMISSION_GROUPS.flatMap((g) => g.items);

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'medico',
    name: 'Médico / Clínico',
    category: 'Saúde',
    description: 'Acesso direto ao Consultório Médico & Triagem (PEP)',
    icon: Stethoscope,
    color: 'from-cyan-500 to-blue-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'consultorio_medico', level: 'edit' },
      { id: 'saude', level: 'none' }
    ]
  },
  {
    id: 'enfermeiro',
    name: 'Enfermeiro(a) / Triagem',
    category: 'Saúde',
    description: 'Acolhimento com sinais vitais, fila clínica e triagem',
    icon: HeartPulse,
    color: 'from-emerald-500 to-teal-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'consultorio_medico', level: 'edit' },
      { id: 'saude', level: 'none' }
    ]
  },
  {
    id: 'farmaceutico',
    name: 'Farmacêutico(a) SUS',
    category: 'Saúde',
    description: 'Dispensação de receitas, estoque FEFO e farmácia básica',
    icon: Pill,
    color: 'from-teal-500 to-emerald-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'saude', level: 'edit' },
      { id: 'consultorio_medico', level: 'none' }
    ]
  },
  {
    id: 'secretario_saude',
    name: 'Secretário(a) de Saúde',
    category: 'Saúde',
    description: 'Acesso total à Regulação, Farmácia e Consultório',
    icon: Layers,
    color: 'from-teal-600 to-cyan-700',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'saude', level: 'admin' },
      { id: 'consultorio_medico', level: 'admin' },
      { id: 'drive_files', level: 'edit' }
    ]
  },
  {
    id: 'secretario_educacao',
    name: 'Secretário(a) de Educação',
    category: 'Educação',
    description: 'Gestão completa da Educação, Certificados e Arquivos',
    icon: GraduationCap,
    color: 'from-sky-500 to-indigo-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'education', level: 'admin' },
      { id: 'course_certificates', level: 'admin' },
      { id: 'drive_files', level: 'edit' },
      { id: 'protocol', level: 'edit' }
    ]
  },
  {
    id: 'frotas',
    name: 'Gestor de Frotas',
    category: 'Operacional',
    description: 'Abastecimento, auditoria de frota e patrimônio',
    icon: Fuel,
    color: 'from-amber-500 to-orange-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'fleet_fuel', level: 'admin' },
      { id: 'patrimonio', level: 'edit' },
      { id: 'orders', level: 'edit' }
    ]
  },
  {
    id: 'protocolo_drive',
    name: 'Protocolo & Arquivos (Drive)',
    category: 'Operacional',
    description: 'Protocolo digital, numeração, modelos e Arquivo Municipal',
    icon: HardDrive,
    color: 'from-blue-500 to-cyan-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'drive_files', level: 'admin' },
      { id: 'protocol', level: 'edit' },
      { id: 'doc_numbers', level: 'edit' },
      { id: 'templates', level: 'edit' }
    ]
  },
  {
    id: 'auditor',
    name: 'Controle Interno / Auditor',
    category: 'Governança',
    description: 'Controles, riscos, contabilidade, PNTP e leis',
    icon: Scale,
    color: 'from-violet-500 to-purple-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'controls', level: 'admin' },
      { id: 'risk', level: 'admin' },
      { id: 'pntp', level: 'admin' },
      { id: 'accounting_changes', level: 'admin' },
      { id: 'calendar', level: 'edit' },
      { id: 'reports', level: 'view' },
      { id: 'laws', level: 'view' }
    ]
  },
  {
    id: 'imprensa',
    name: 'Comunicação & Diário Oficial',
    category: 'Comunicação',
    description: 'Diário Oficial, Site Institucional, Notícias e Formulários',
    icon: Newspaper,
    color: 'from-rose-500 to-pink-600',
    permissions: [
      { id: 'home', level: 'view' },
      { id: 'diario_oficial', level: 'admin' },
      { id: 'institutional_site', level: 'admin' },
      { id: 'noticias', level: 'admin' },
      { id: 'forms', level: 'edit' },
      { id: 'laws', level: 'edit' }
    ]
  }
];

export const normalizeSearchText = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const getPermissionLevel = (
  permissions: readonly string[],
  moduleId: View,
  userRole?: string
): PermissionLevel => {
  if (permissions.includes(`${moduleId}:admin`)) return 'admin';
  if (permissions.includes(`${moduleId}:edit`)) return 'edit';
  if (permissions.includes(`${moduleId}:view`)) return 'view';

  if (permissions.includes(moduleId)) {
    if (userRole === 'Admin' || userRole === 'Super Admin') return 'admin';
    if (userRole === 'Editor') return 'edit';
    return 'view';
  }
  return 'none';
};

export const countActivePermissions = (
  permissions: readonly string[] | undefined,
  userRole?: string
): number => {
  if (userRole === 'Super Admin') return ALL_PERMISSIONS_LIST.length;
  const list = permissions ?? [];
  return ALL_PERMISSIONS_LIST.reduce(
    (acc, perm) => acc + (getPermissionLevel(list, perm.id, userRole) !== 'none' ? 1 : 0),
    0
  );
};
