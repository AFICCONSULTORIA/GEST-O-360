export type PremiacaoEsfera = 'nacional' | 'estadual_mt' | 'municipal' | 'internacional';
export type PremiacaoClassificacao =
  | 'premiacao'
  | 'selo'
  | 'mencao_honrosa'
  | 'programa_politica'
  | 'financiamento';
export type PremiacaoPrioridade = 'maxima' | 'alta' | 'media' | 'normal';
export type PremiacaoStatus = 'planejada' | 'em_andamento' | 'conquistada' | 'pendente' | 'encerrada';

export type RequisitoStatus = 'pendente' | 'em_andamento' | 'concluido' | 'nao_aplicavel';
export type IndicadorArea = 'alfabetizacao' | 'educacao_infantil' | 'ensino_fundamental' | 'gestao_educacional';
export type IndicadorTipoValor = 'percentual' | 'numerico' | 'quantitativo' | 'qualitativo';

export type TarefaPrioridade = 'critica' | 'alta' | 'media' | 'baixa';
export type TarefaSituacao =
  | 'nao_iniciada'
  | 'em_andamento'
  | 'aguardando_documentacao'
  | 'aguardando_validacao'
  | 'concluida'
  | 'atrasada'
  | 'nao_aplicavel';

export type DocumentoValidacao = 'pendente' | 'validado' | 'rejeitado';

export type PrazoTipoEvento =
  | 'abertura_inscricoes'
  | 'encerramento_inscricoes'
  | 'prazo_avaliacao'
  | 'aplicacao_prova'
  | 'entrega_documentos'
  | 'atualizacao_dados'
  | 'reuniao_acompanhamento'
  | 'divulgacao_resultados'
  | 'cerimonia_premiacao';

export type PremiacoesSectionId =
  | 'dashboard'
  | 'notas_comparativo'
  | 'catalogo'
  | 'pasta'
  | 'indicadores'
  | 'plano_acao'
  | 'escolas'
  | 'documentacao'
  | 'calendario'
  | 'conquistas'
  | 'relatorios'
  | 'configuracoes';

export type EsferaReferenciaNota = 'municipio' | 'meta' | 'estado_mt' | 'brasil';

export interface NotaEducacaoMunicipio {
  id: string;
  institution_id: string;
  ano: number;
  esfera_referencia: EsferaReferenciaNota;
  label_referencia?: string | null;
  ideb_anos_iniciais?: number | null;
  ideb_anos_finais?: number | null;
  ica_alfabetizacao_pct?: number | null;
  selo_educacao_mt_pts?: number | null;
  saeb_lp_2ano?: number | null;
  saeb_mat_2ano?: number | null;
  saeb_lp_5ano?: number | null;
  saeb_mat_5ano?: number | null;
  saeb_lp_9ano?: number | null;
  saeb_mat_9ano?: number | null;
  participacao_saeb_pct?: number | null;
  aprovacao_pct?: number | null;
  reprovacao_pct?: number | null;
  abandono_pct?: number | null;
  vaar_habilitado?: boolean | null;
  vaar_valor_repassado?: number | null;
  fonte_dados?: string | null;
  observacoes?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export const ESFERA_NOTA_LABELS: Record<EsferaReferenciaNota, string> = {
  municipio: 'Município (Real)',
  meta: 'Meta Oficial / Projetada',
  estado_mt: 'Média Mato Grosso (MT)',
  brasil: 'Média Nacional (Brasil)'
};

export interface Premiacao {
  id: string;
  institution_id: string;
  codigo: string;
  nome: string;
  sigla?: string | null;
  descricao?: string | null;
  esfera: PremiacaoEsfera;
  classificacao: PremiacaoClassificacao;
  prioridade: PremiacaoPrioridade;
  rumo_ao_ouro: boolean;
  orgao_responsavel?: string | null;
  link_regulamento?: string | null;
  responsavel_nome?: string | null;
  status: PremiacaoStatus;
  ativa: boolean;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoEdicao {
  id: string;
  institution_id: string;
  premiacao_id: string;
  nome_edicao: string;
  ano_inicio: number;
  ano_fim?: number | null;
  pontuacao_maxima?: number | null;
  pontuacao_atual?: number | null;
  meta_numerica?: number | null;
  meta_unidade?: string | null;
  meta_descricao?: string | null;
  resultado_alcancado?: string | null;
  link_regulamento?: string | null;
  prazo_final?: string | null;
  ativa: boolean;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoCategoria {
  id: string;
  institution_id: string;
  edicao_id: string;
  nome: string;
  pontuacao_minima?: number | null;
  pontuacao_maxima?: number | null;
  cor?: string | null;
  ordem: number;
  meta_alvo: boolean;
  created_at: string;
}

export interface PremiacaoRequisito {
  id: string;
  institution_id: string;
  premiacao_id: string;
  edicao_id?: string | null;
  codigo?: string | null;
  titulo: string;
  descricao?: string | null;
  eixo?: string | null;
  peso: number;
  obrigatorio: boolean;
  exige_documento: boolean;
  status: RequisitoStatus;
  justificativa_nao_aplicavel?: string | null;
  validado_por?: string | null;
  validado_em?: string | null;
  responsavel_nome?: string | null;
  prazo?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoIndicador {
  id: string;
  institution_id: string;
  codigo: string;
  nome: string;
  descricao?: string | null;
  area: IndicadorArea;
  tipo_valor: IndicadorTipoValor;
  unidade?: string | null;
  valor_atual?: number | null;
  valor_qualitativo?: string | null;
  meta_desejada?: number | null;
  meta_qualitativa?: string | null;
  fonte_dados?: string | null;
  periodicidade?: string | null;
  responsavel_nome?: string | null;
  ultima_atualizacao?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoIndicadorVinculo {
  id: string;
  institution_id: string;
  indicador_id: string;
  premiacao_id: string;
  requisito_id?: string | null;
  created_at: string;
}

export interface PremiacaoIndicadorHistorico {
  id: string;
  institution_id: string;
  indicador_id: string;
  data_referencia: string;
  ano: number;
  periodo?: string | null;
  valor_numerico?: number | null;
  valor_qualitativo?: string | null;
  observacao?: string | null;
  registrado_por?: string | null;
  created_at: string;
}

export interface PremiacaoTarefa {
  id: string;
  institution_id: string;
  nome: string;
  descricao?: string | null;
  premiacao_id?: string | null;
  requisito_id?: string | null;
  indicador_id?: string | null;
  escola_ou_setor?: string | null;
  responsavel_nome?: string | null;
  data_inicio?: string | null;
  prazo_final?: string | null;
  prioridade: TarefaPrioridade;
  situacao: TarefaSituacao;
  percentual_conclusao: number;
  recorrente: boolean;
  periodicidade_recorrencia?: string | null;
  observacoes?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoDocumento {
  id: string;
  institution_id: string;
  nome: string;
  tipo: string;
  premiacao_id?: string | null;
  requisito_id?: string | null;
  tarefa_id?: string | null;
  data_emissao?: string | null;
  data_validade?: string | null;
  responsavel_envio?: string | null;
  arquivo_url?: string | null;
  arquivo_nome?: string | null;
  situacao_validacao: DocumentoValidacao;
  validado_por?: string | null;
  validado_em?: string | null;
  observacoes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoEscolaResultado {
  id: string;
  institution_id: string;
  school_id?: string | null;
  school_name: string;
  diretor_nome?: string | null;
  ano: number;
  etapa: string;
  turma: string;
  qtd_estudantes?: number | null;
  alfabetizacao_pct?: number | null;
  portugues_nota?: number | null;
  matematica_nota?: number | null;
  ideb?: number | null;
  frequencia_pct?: number | null;
  aprovacao_pct?: number | null;
  reprovacao_pct?: number | null;
  abandono_pct?: number | null;
  participacao_avaliacoes_pct?: number | null;
  metas_alcancadas: number;
  metas_pendentes: number;
  premiacoes_ids: string[];
  observacoes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoPrazo {
  id: string;
  institution_id: string;
  titulo: string;
  tipo_evento: PrazoTipoEvento;
  premiacao_id?: string | null;
  edicao_id?: string | null;
  data_evento: string;
  data_fim?: string | null;
  responsavel_nome?: string | null;
  alertas_dias: number[];
  concluido: boolean;
  observacoes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PremiacaoConquista {
  id: string;
  institution_id: string;
  premiacao_id?: string | null;
  premiacao_nome: string;
  edicao_nome?: string | null;
  ano: number;
  categoria_conquistada?: string | null;
  pontuacao_obtida?: number | null;
  orgao_concedente?: string | null;
  data_conquista?: string | null;
  certificado_url?: string | null;
  observacoes?: string | null;
  created_by?: string | null;
  created_at: string;
}

export interface PremiacaoAuditLog {
  id: string;
  institution_id: string;
  entidade: string;
  entidade_id?: string | null;
  acao: string;
  descricao: string;
  usuario_nome?: string | null;
  dados_anteriores?: Record<string, unknown> | null;
  dados_novos?: Record<string, unknown> | null;
  created_at: string;
}

export interface RealEducationStats {
  schools: Array<{ id: string; name: string; principal_name?: string | null; address?: string | null; studentsCount: number }>;
  totalStudents: number;
  buscaAtivaActiveCount: number;
  trainingsCompletedCount: number;
  proficiencyCount: number;
}

export interface PremiacaoProgressSummary {
  totalRequisitos: number;
  requisitosAplicaveis: number;
  requisitosConcluidos: number;
  requisitosPendentes: number;
  requisitosNaoAplicaveis: number;
  percentualPreparacao: number;
  percentualPonderado: number;
  documentosFaltantes: number;
}

export interface PremiacoesBundle {
  premiacoes: Premiacao[];
  edicoes: PremiacaoEdicao[];
  categorias: PremiacaoCategoria[];
  requisitos: PremiacaoRequisito[];
  indicadores: PremiacaoIndicador[];
  vinculos: PremiacaoIndicadorVinculo[];
  historicoIndicadores: PremiacaoIndicadorHistorico[];
  tarefas: PremiacaoTarefa[];
  documentos: PremiacaoDocumento[];
  escolasResultados: PremiacaoEscolaResultado[];
  prazos: PremiacaoPrazo[];
  conquistas: PremiacaoConquista[];
  auditLogs: PremiacaoAuditLog[];
  notasMunicipio: NotaEducacaoMunicipio[];
  realStats: RealEducationStats;
}

export const ESFERA_LABELS: Record<PremiacaoEsfera, string> = {
  nacional: 'Nacional',
  estadual_mt: 'Estadual — Mato Grosso',
  municipal: 'Municipal',
  internacional: 'Internacional / Organismos'
};

export const CLASSIFICACAO_LABELS: Record<PremiacaoClassificacao, string> = {
  selo: 'Selo Oficial',
  premiacao: 'Premiação',
  mencao_honrosa: 'Menção Honrosa',
  programa_politica: 'Programa / Política Pública',
  financiamento: 'Mecanismo de Financiamento'
};

export const PRIORIDADE_LABELS: Record<PremiacaoPrioridade, string> = {
  maxima: 'Prioridade Máxima',
  alta: 'Alta',
  media: 'Média',
  normal: 'Normal'
};

export const STATUS_PREMIACAO_LABELS: Record<PremiacaoStatus, string> = {
  planejada: 'Planejada',
  em_andamento: 'Em Andamento',
  conquistada: 'Conquistada',
  pendente: 'Metas Pendentes',
  encerrada: 'Encerrada'
};

export const AREA_INDICADOR_LABELS: Record<IndicadorArea, string> = {
  alfabetizacao: 'Alfabetização',
  educacao_infantil: 'Educação Infantil',
  ensino_fundamental: 'Ensino Fundamental',
  gestao_educacional: 'Gestão Educacional'
};

export const TAREFA_SITUACAO_LABELS: Record<TarefaSituacao, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  aguardando_documentacao: 'Aguardando documentação',
  aguardando_validacao: 'Aguardando validação',
  concluida: 'Concluída',
  atrasada: 'Atrasada',
  nao_aplicavel: 'Não aplicável'
};

export const DOCUMENTO_TIPOS: Array<{ value: string; label: string }> = [
  { value: 'lei_municipal', label: 'Lei Municipal' },
  { value: 'decreto', label: 'Decreto' },
  { value: 'portaria', label: 'Portaria' },
  { value: 'resolucao', label: 'Resolução' },
  { value: 'ata_reuniao', label: 'Ata de Reunião' },
  { value: 'relatorio_pedagogico', label: 'Relatório Pedagógico' },
  { value: 'lista_presenca', label: 'Lista de Presença' },
  { value: 'certificado_formacao', label: 'Certificado de Formação' },
  { value: 'fotografia', label: 'Fotografia / Registro Visual' },
  { value: 'plano_acao', label: 'Plano de Ação' },
  { value: 'projeto_pedagogico', label: 'Projeto Pedagógico' },
  { value: 'resultado_avaliacao', label: 'Resultado de Avaliação' },
  { value: 'declaracao', label: 'Declaração' },
  { value: 'comprovante_execucao', label: 'Comprovante de Execução' }
];

export const PRAZO_TIPOS_LABELS: Record<PrazoTipoEvento, string> = {
  abertura_inscricoes: 'Abertura de Inscrições',
  encerramento_inscricoes: 'Encerramento de Inscrições',
  prazo_avaliacao: 'Prazo de Avaliações',
  aplicacao_prova: 'Aplicação de Provas',
  entrega_documentos: 'Entrega de Documentos',
  atualizacao_dados: 'Atualização de Dados',
  reuniao_acompanhamento: 'Reunião de Acompanhamento',
  divulgacao_resultados: 'Divulgação de Resultados',
  cerimonia_premiacao: 'Cerimônia de Premiação'
};

export const FONTES_OFICIAIS = [
  { nome: 'MEC — Ministério da Educação', url: 'https://www.gov.br/mec/pt-br', foco: 'Selo Compromisso com a Alfabetização, Prêmio MEC e Programas Federais' },
  { nome: 'INEP — Instituto Nacional de Estudos e Pesquisas Educacionais', url: 'https://www.gov.br/inep/pt-br', foco: 'IDEB, SAEB, Censo Escolar e Indicador Criança Alfabetizada (ICA)' },
  { nome: 'SEDUC-MT — Secretaria de Estado de Educação de Mato Grosso', url: 'https://www3.seduc.mt.gov.br/', foco: 'Selo EducAção, Prêmio Alfabetiza MT e Menções Honrosas' },
  { nome: 'UNICEF Brasil', url: 'https://www.unicef.org/brazil/', foco: 'Busca Ativa Escolar, Direitos da Criança e Proteção' },
  { nome: 'Selo UNICEF (Edição 2025–2028)', url: 'https://selounicef.org.br/', foco: 'Guia Metodológico, Resultados Sistêmicos e Entregas da Edição' },
  { nome: 'FNDE — Fundo Nacional de Desenvolvimento da Educação', url: 'https://www.gov.br/fnde/pt-br', foco: 'PNLD, VAAR/Fundeb, Alimentação e Transporte Escolar' }
];
