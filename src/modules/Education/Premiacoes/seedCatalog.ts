import {
  IndicadorArea,
  IndicadorTipoValor,
  PremiacaoClassificacao,
  PremiacaoEsfera,
  PremiacaoPrioridade
} from './types';

export interface SeedCategoria {
  nome: string;
  pontuacao_minima?: number;
  pontuacao_maxima?: number;
  cor: string;
  ordem: number;
  meta_alvo?: boolean;
}

export interface SeedRequisito {
  codigo: string;
  titulo: string;
  eixo: string;
  peso?: number;
  exige_documento?: boolean;
}

export interface SeedPremiacao {
  codigo: string;
  nome: string;
  sigla: string;
  descricao: string;
  esfera: PremiacaoEsfera;
  classificacao: PremiacaoClassificacao;
  prioridade: PremiacaoPrioridade;
  rumo_ao_ouro: boolean;
  orgao_responsavel: string;
  link_regulamento: string;
  edicao: {
    nome_edicao: string;
    ano_inicio: number;
    ano_fim?: number;
    meta_descricao: string;
    pontuacao_maxima?: number;
    meta_numerica?: number;
    meta_unidade?: string;
  };
  categorias?: SeedCategoria[];
  requisitos: SeedRequisito[];
}

export interface SeedIndicador {
  codigo: string;
  nome: string;
  descricao: string;
  area: IndicadorArea;
  tipo_valor: IndicadorTipoValor;
  unidade: string;
  fonte_dados: string;
  periodicidade: string;
  premiacoes_codigos: string[];
}

/**
 * Catálogo estrutural inicial oficial (sem resultados fictícios).
 * Todas as pontuações, metas e prazos são totalmente editáveis por edição.
 */
export const INITIAL_PREMIACOES_CATALOG: SeedPremiacao[] = [
  // 3.1 NACIONAIS
  {
    codigo: 'MEC-SELO-ALFA',
    nome: 'Selo Nacional Compromisso com a Alfabetização',
    sigla: 'Selo Alfabetização MEC',
    descricao: 'Reconhece municípios com políticas públicas eficientes de alfabetização das crianças na idade certa. Meta principal: categoria OURO.',
    esfera: 'nacional',
    classificacao: 'selo',
    prioridade: 'maxima',
    rumo_ao_ouro: true,
    orgao_responsavel: 'MEC — Ministério da Educação',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: {
      nome_edicao: 'Edição Vigente 2026',
      ano_inicio: 2026,
      meta_descricao: 'Conquistar categoria OURO conforme critérios do edital vigente do MEC (configurável por edição).'
    },
    categorias: [
      { nome: 'Bronze', cor: '#b45309', ordem: 1 },
      { nome: 'Prata', cor: '#64748b', ordem: 2 },
      { nome: 'Ouro', cor: '#eab308', ordem: 3, meta_alvo: true }
    ],
    requisitos: [
      { codigo: 'ALF-01', titulo: 'Indicador Criança Alfabetizada (ICA) e percentual de alfabetização ao final do 2º ano', eixo: 'Resultados de Alfabetização', peso: 2 },
      { codigo: 'ALF-02', titulo: 'Política Municipal de Alfabetização instituída e regulamentada', eixo: 'Governança e Política Pública', peso: 1.5 },
      { codigo: 'ALF-03', titulo: 'Regime de colaboração e governança institucional com Estado e MEC', eixo: 'Governança e Colaboração', peso: 1 },
      { codigo: 'ALF-04', titulo: 'Formação continuada dos professores alfabetizadores', eixo: 'Formação Docente', peso: 1.5 },
      { codigo: 'ALF-05', titulo: 'Formação continuada de gestores escolares', eixo: 'Gestão Escolar', peso: 1 },
      { codigo: 'ALF-06', titulo: 'Disponibilização de materiais didáticos complementares de alfabetização', eixo: 'Materiais Didáticos', peso: 1 },
      { codigo: 'ALF-07', titulo: 'Avaliação contínua da aprendizagem e monitoramento dos resultados', eixo: 'Avaliação e Monitoramento', peso: 1.5 },
      { codigo: 'ALF-08', titulo: 'Estratégias estruturadas de recomposição da aprendizagem', eixo: 'Recomposição', peso: 1.5 },
      { codigo: 'ALF-09', titulo: 'Ações de equidade educacional e redução das desigualdades', eixo: 'Equidade', peso: 1 },
      { codigo: 'ALF-10', titulo: 'Dossiê de documentos e evidências comprobatórias no sistema do MEC', eixo: 'Evidências Oficiais', peso: 2 }
    ]
  },
  {
    codigo: 'MEC-PREMIO-EDU',
    nome: 'Prêmio MEC da Educação Brasileira',
    sigla: 'Prêmio MEC',
    descricao: 'Reconhecimento nacional por desempenho e evolução nas etapas da Educação Básica, tempo integral e equidade.',
    esfera: 'nacional',
    classificacao: 'premiacao',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'MEC / INEP',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: {
      nome_edicao: 'Edição Vigente',
      ano_inicio: 2026,
      meta_descricao: 'Cumprir critérios do edital vigente nas categorias aplicáveis ao município.'
    },
    requisitos: [
      { codigo: 'PMEC-01', titulo: 'Indicadores de Educação Infantil e expansão do atendimento', eixo: 'Educação Infantil' },
      { codigo: 'PMEC-02', titulo: 'Resultados de Alfabetização e Anos Iniciais do Ensino Fundamental', eixo: 'Anos Iniciais' },
      { codigo: 'PMEC-03', titulo: 'Resultados dos Anos Finais do Ensino Fundamental', eixo: 'Anos Finais' },
      { codigo: 'PMEC-04', titulo: 'Expansão da Educação em Tempo Integral', eixo: 'Tempo Integral' },
      { codigo: 'PMEC-05', titulo: 'Equidade educacional e resultados institucionais', eixo: 'Equidade' }
    ]
  },
  {
    codigo: 'UNICEF-2025-2028',
    nome: 'Selo UNICEF — Município Aprovado',
    sigla: 'Selo UNICEF',
    descricao: 'Edição 2025–2028: garantia de direitos de crianças e adolescentes, Busca Ativa Escolar, permanência, inclusão e ações intersetoriais.',
    esfera: 'internacional',
    classificacao: 'selo',
    prioridade: 'maxima',
    rumo_ao_ouro: true,
    orgao_responsavel: 'UNICEF Brasil',
    link_regulamento: 'https://selounicef.org.br/',
    edicao: {
      nome_edicao: 'Edição 2025–2028',
      ano_inicio: 2025,
      ano_fim: 2028,
      meta_descricao: 'Cumprir integralmente os resultados sistêmicos e entregas de Educação e Intersetorialidade do ciclo 2025–2028.'
    },
    categorias: [
      { nome: 'Município Aprovado', cor: '#0284c7', ordem: 1, meta_alvo: true }
    ],
    requisitos: [
      { codigo: 'UNI-01', titulo: 'Busca Ativa Escolar implantada e em operação contínua', eixo: 'Acesso e Permanência', peso: 2 },
      { codigo: 'UNI-02', titulo: 'Redução do abandono e da evasão escolar', eixo: 'Permanência', peso: 1.5 },
      { codigo: 'UNI-03', titulo: 'Alfabetização e recuperação das aprendizagens', eixo: 'Aprendizagem', peso: 1.5 },
      { codigo: 'UNI-04', titulo: 'Educação inclusiva e redução das desigualdades', eixo: 'Inclusão e Equidade', peso: 1 },
      { codigo: 'UNI-05', titulo: 'Ações intersetoriais integradas com Saúde e Assistência Social', eixo: 'Intersetorialidade', peso: 1.5 },
      { codigo: 'UNI-06', titulo: 'Participação e proteção de crianças e adolescentes (NUCA/CMDCA)', eixo: 'Participação e Proteção', peso: 1 }
    ]
  },
  {
    codigo: 'PREMIO-PAULO-FREIRE',
    nome: 'Prêmio Paulo Freire',
    sigla: 'Paulo Freire',
    descricao: 'Oportunidade de reconhecimento de práticas pedagógicas inovadoras, participação da comunidade e experiências exitosas das escolas.',
    esfera: 'nacional',
    classificacao: 'premiacao',
    prioridade: 'media',
    rumo_ao_ouro: false,
    orgao_responsavel: 'Editais Nacionais / Estaduais Vigentes',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: {
      nome_edicao: 'Acompanhamento de Editais',
      ano_inicio: 2026,
      meta_descricao: 'Mapear e inscrever projetos pedagógicos inovadores das unidades escolares conforme editais vigentes.'
    },
    requisitos: [
      { codigo: 'PF-01', titulo: 'Mapeamento de projetos pedagógicos inovadores nas escolas', eixo: 'Inovação Pedagógica' },
      { codigo: 'PF-02', titulo: 'Documentação de práticas de ensino exitosas e participação comunitária', eixo: 'Experiências Exitosas' },
      { codigo: 'PF-03', titulo: 'Evidências de desenvolvimento da aprendizagem nos projetos inscritos', eixo: 'Impacto na Aprendizagem' }
    ]
  },

  // 3.2 ESTADUAIS — MATO GROSSO
  {
    codigo: 'MT-SELO-EDUCACAO',
    nome: 'Selo EducAção — Excelência em Aprendizagem (MT)',
    sigla: 'Selo EducAção MT',
    descricao: 'Reconhecimento estadual de Mato Grosso (SEDUC-MT) pela excelência em Língua Portuguesa e Matemática. Meta principal: categoria OURO (465+ pontos conforme referência 2026).',
    esfera: 'estadual_mt',
    classificacao: 'selo',
    prioridade: 'maxima',
    rumo_ao_ouro: true,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: {
      nome_edicao: 'Edição 2026',
      ano_inicio: 2026,
      pontuacao_maxima: 500,
      meta_numerica: 465,
      meta_unidade: 'pontos',
      meta_descricao: 'Alcançar pelo menos 465 pontos para categoria OURO (faixas editáveis conforme portarias SEDUC-MT).'
    },
    categorias: [
      { nome: 'Bronze', pontuacao_minima: 426, pontuacao_maxima: 445, cor: '#b45309', ordem: 1 },
      { nome: 'Prata', pontuacao_minima: 446, pontuacao_maxima: 464, cor: '#64748b', ordem: 2 },
      { nome: 'Ouro', pontuacao_minima: 465, pontuacao_maxima: 489, cor: '#eab308', ordem: 3, meta_alvo: true },
      { nome: 'Diamante', pontuacao_minima: 490, cor: '#06b6d4', ordem: 4 }
    ],
    requisitos: [
      { codigo: 'EDMT-01', titulo: 'Proficiência em Língua Portuguesa (5º ano e avaliações oficiais)', eixo: 'Língua Portuguesa', peso: 2 },
      { codigo: 'EDMT-02', titulo: 'Proficiência em Matemática (5º ano e avaliações oficiais)', eixo: 'Matemática', peso: 2 },
      { codigo: 'EDMT-03', titulo: 'Monitoramento da evolução de resultados por escola e por turma', eixo: 'Gestão de Resultados', peso: 1.5 },
      { codigo: 'EDMT-04', titulo: 'Participação mínima exigida nas avaliações estaduais oficiais', eixo: 'Participação', peso: 1.5 },
      { codigo: 'EDMT-05', titulo: 'Planos de intervenção pedagógica para turmas abaixo do básico', eixo: 'Intervenção Pedagógica', peso: 1 }
    ]
  },
  {
    codigo: 'MT-ALFABETIZA',
    nome: 'Prêmio Alfabetiza MT',
    sigla: 'Alfabetiza MT',
    descricao: 'Programa e premiação estadual de Mato Grosso voltados à alfabetização do 2º ano, desempenho, avanço, equidade e apoio às escolas.',
    esfera: 'estadual_mt',
    classificacao: 'premiacao',
    prioridade: 'maxima',
    rumo_ao_ouro: true,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: {
      nome_edicao: 'Edição 2026',
      ano_inicio: 2026,
      meta_descricao: 'Conquistar reconhecimento nas modalidades de Desempenho, Avanço e Equidade conforme regulamento SEDUC-MT.'
    },
    categorias: [
      { nome: 'Reconhecimento por Desempenho', cor: '#eab308', ordem: 1, meta_alvo: true },
      { nome: 'Reconhecimento por Avanço', cor: '#10b981', ordem: 2 },
      { nome: 'Reconhecimento por Equidade', cor: '#6366f1', ordem: 3 },
      { nome: 'Apoio às Escolas Prioritárias', cor: '#f97316', ordem: 4 }
    ],
    requisitos: [
      { codigo: 'AMT-01', titulo: 'Resultados de alfabetização do 2º ano e proficiência dos estudantes', eixo: 'Alfabetização 2º Ano', peso: 2 },
      { codigo: 'AMT-02', titulo: 'Participação nas avaliações oficiais do Alfabetiza MT', eixo: 'Participação', peso: 1.5 },
      { codigo: 'AMT-03', titulo: 'Acompanhamento de evolução por unidade escolar e por turma', eixo: 'Monitoramento', peso: 1.5 },
      { codigo: 'AMT-04', titulo: 'Ações de equidade educacional e suporte às escolas prioritárias', eixo: 'Equidade', peso: 1.5 },
      { codigo: 'AMT-05', titulo: 'Formação de professores alfabetizadores e intervenções registradas', eixo: 'Práticas e Formação', peso: 1.5 }
    ]
  },
  // 5 MENÇÕES HONROSAS MT
  {
    codigo: 'MT-MH-PREF-ALFA',
    nome: 'Menção Honrosa MT — Prefeito pela Alfabetização na Idade Certa',
    sigla: 'MH Prefeito Alfabetização',
    descricao: 'Reconhecimento estadual SEDUC-MT à gestão municipal comprometida com a alfabetização na idade certa.',
    esfera: 'estadual_mt',
    classificacao: 'mencao_honrosa',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: { nome_edicao: 'Edição Vigente', ano_inicio: 2026, meta_descricao: 'Atender aos critérios e comprovações definidas pela SEDUC-MT.' },
    requisitos: [
      { codigo: 'MHPA-01', titulo: 'Critérios de gestão e resultados de alfabetização exigidos pela SEDUC-MT', eixo: 'Gestão Municipal' }
    ]
  },
  {
    codigo: 'MT-MH-EXCELENCIA',
    nome: 'Menção Honrosa MT — Excelência em Aprendizagem',
    sigla: 'MH Excelência',
    descricao: 'Menção honrosa estadual SEDUC-MT por destaque em resultados de aprendizagem.',
    esfera: 'estadual_mt',
    classificacao: 'mencao_honrosa',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: { nome_edicao: 'Edição Vigente', ano_inicio: 2026, meta_descricao: 'Cumprir critérios de excelência em aprendizagem da portaria vigente.' },
    requisitos: [
      { codigo: 'MHEX-01', titulo: 'Comprovação de resultados de aprendizagem conforme regulamento SEDUC-MT', eixo: 'Aprendizagem' }
    ]
  },
  {
    codigo: 'MT-MH-SUPERACAO',
    nome: 'Menção Honrosa MT — Prefeito pela Superação do Analfabetismo',
    sigla: 'MH Superação Analfabetismo',
    descricao: 'Reconhecimento estadual SEDUC-MT pelas políticas de superação do analfabetismo e EJA.',
    esfera: 'estadual_mt',
    classificacao: 'mencao_honrosa',
    prioridade: 'media',
    rumo_ao_ouro: false,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: { nome_edicao: 'Edição Vigente', ano_inicio: 2026, meta_descricao: 'Documentar ações de superação do analfabetismo no município.' },
    requisitos: [
      { codigo: 'MHSA-01', titulo: 'Ações e indicadores municipais de superação do analfabetismo', eixo: 'Superação do Analfabetismo' }
    ]
  },
  {
    codigo: 'MT-MH-PROF-ALFA',
    nome: 'Menção Honrosa MT — Professor Alfabetizador',
    sigla: 'MH Professor Alfabetizador',
    descricao: 'Reconhecimento estadual SEDUC-MT destinado a professores alfabetizadores com resultados de destaque.',
    esfera: 'estadual_mt',
    classificacao: 'mencao_honrosa',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: { nome_edicao: 'Edição Vigente', ano_inicio: 2026, meta_descricao: 'Identificar e documentar docentes alfabetizadores elegíveis.' },
    requisitos: [
      { codigo: 'MHPR-01', titulo: 'Indicação e documentação comprobatória dos professores alfabetizadores', eixo: 'Valorização Docente' }
    ]
  },
  {
    codigo: 'MT-MH-ESTUDANTE',
    nome: 'Menção Honrosa MT — Estudante Destaque',
    sigla: 'MH Estudante Destaque',
    descricao: 'Reconhecimento estadual SEDUC-MT a estudantes com desempenho de destaque na rede.',
    esfera: 'estadual_mt',
    classificacao: 'mencao_honrosa',
    prioridade: 'media',
    rumo_ao_ouro: false,
    orgao_responsavel: 'SEDUC-MT',
    link_regulamento: 'https://www3.seduc.mt.gov.br/',
    edicao: { nome_edicao: 'Edição Vigente', ano_inicio: 2026, meta_descricao: 'Acompanhar critérios e documentação de indicação de estudantes.' },
    requisitos: [
      { codigo: 'MHES-01', titulo: 'Seleção e documentação de estudantes destaque conforme critérios SEDUC-MT', eixo: 'Protagonismo Estudantil' }
    ]
  },

  // 3.3 PROGRAMAS, POLÍTICAS PÚBLICAS E FINANCIAMENTO
  {
    codigo: 'PROG-CNCA',
    nome: 'Compromisso Nacional Criança Alfabetizada',
    sigla: 'CNCA',
    descricao: 'Política nacional de cooperação entre União, Estados e Municípios para alfabetização e recomposição das aprendizagens.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'maxima',
    rumo_ao_ouro: false,
    orgao_responsavel: 'MEC',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: { nome_edicao: 'Ciclo Vigente', ano_inicio: 2026, meta_descricao: 'Adesão ativa, execução do plano e prestação de contas no PAR/MEC.' },
    requisitos: [
      { codigo: 'CNCA-01', titulo: 'Termo de adesão e plano de trabalho vigentes no CNCA', eixo: 'Adesão e Governança' },
      { codigo: 'CNCA-02', titulo: 'Execução das formações e uso de materiais do CNCA', eixo: 'Execução Pedagógica' }
    ]
  },
  {
    codigo: 'PROG-TEMPO-INTEGRAL',
    nome: 'Programa Escola em Tempo Integral',
    sigla: 'Tempo Integral',
    descricao: 'Política pública federal de fomento à criação de matrículas em tempo integral na Educação Básica.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'MEC / FNDE',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: { nome_edicao: 'Ciclo Vigente', ano_inicio: 2026, meta_descricao: 'Pactuação e comprovação das matrículas em tempo integral no Censo Escolar.' },
    requisitos: [
      { codigo: 'ETI-01', titulo: 'Pactuação de matrículas e proposta pedagógica de Tempo Integral', eixo: 'Tempo Integral' }
    ]
  },
  {
    codigo: 'PROG-PSE',
    nome: 'Programa Saúde na Escola (PSE)',
    sigla: 'PSE',
    descricao: 'Política intersetorial entre Educação e Saúde para prevenção e promoção da saúde dos estudantes.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'media',
    rumo_ao_ouro: false,
    orgao_responsavel: 'MEC / Ministério da Saúde',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: { nome_edicao: 'Ciclo Vigente', ano_inicio: 2026, meta_descricao: 'Execução e registro das ações intersetoriais pactuadas com a Saúde.' },
    requisitos: [
      { codigo: 'PSE-01', titulo: 'Registro das ações intersetoriais de Saúde nas escolas pactuadas', eixo: 'Intersetorialidade' }
    ]
  },
  {
    codigo: 'PROG-BUSCA-ATIVA',
    nome: 'Busca Ativa Escolar',
    sigla: 'Busca Ativa',
    descricao: 'Estratégia intersetorial UNICEF/Undime para identificar, registrar e acompanhar crianças fora da escola ou em risco de evasão.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'UNICEF / Undime',
    link_regulamento: 'https://www.unicef.org/brazil/',
    edicao: { nome_edicao: 'Operação Contínua', ano_inicio: 2026, meta_descricao: 'Manter casos acompanhados, rematrículas efetivadas e integração com Conselho Tutelar.' },
    requisitos: [
      { codigo: 'BAE-01', titulo: 'Comitê gestor intersetorial ativo e plataforma atualizada', eixo: 'Permanência Escolar' }
    ]
  },
  {
    codigo: 'PROG-PNLD',
    nome: 'Programa Nacional do Livro e do Material Didático (PNLD)',
    sigla: 'PNLD',
    descricao: 'Política de escolha, recebimento, controle e distribuição de livros e materiais didáticos nas escolas.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'media',
    rumo_ao_ouro: false,
    orgao_responsavel: 'FNDE / MEC',
    link_regulamento: 'https://www.gov.br/fnde/pt-br',
    edicao: { nome_edicao: 'Ciclo Vigente', ano_inicio: 2026, meta_descricao: 'Garantir registro de escolha, remanejamento e cobertura de livros didáticos.' },
    requisitos: [
      { codigo: 'PNLD-01', titulo: 'Registro de escolha e distribuição de materiais PNLD às escolas', eixo: 'Materiais Didáticos' }
    ]
  },
  {
    codigo: 'PROG-ERER',
    nome: 'Educação para as Relações Étnico-Raciais (ERER)',
    sigla: 'ERER',
    descricao: 'Política pública de equidade racial e implementação das Leis 10.639/2003 e 11.645/2008 na rede municipal.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'media',
    rumo_ao_ouro: false,
    orgao_responsavel: 'MEC / SECADI',
    link_regulamento: 'https://www.gov.br/mec/pt-br',
    edicao: { nome_edicao: 'Ciclo Vigente', ano_inicio: 2026, meta_descricao: 'Implementar ações curriculares, formação e diagnóstico ERER na rede.' },
    requisitos: [
      { codigo: 'ERER-01', titulo: 'Diagnóstico e ações pedagógicas de equidade étnico-racial registradas', eixo: 'Equidade' }
    ]
  },
  {
    codigo: 'FIN-VAAR-FUNDEB',
    nome: 'VAAR / Fundeb — Complementação por Condicionalidades',
    sigla: 'VAAR / Fundeb',
    descricao: 'Complementação federal VAAR/Fundeb (Lei 14.113/2020): exige cumprimento e comprovação documental das 5 condicionalidades legais no Simec/MEC.',
    esfera: 'nacional',
    classificacao: 'financiamento',
    prioridade: 'maxima',
    rumo_ao_ouro: true,
    orgao_responsavel: 'MEC / FNDE / Simec',
    link_regulamento: 'https://www.gov.br/fnde/pt-br',
    edicao: {
      nome_edicao: 'Condicionalidades 2026',
      ano_inicio: 2026,
      meta_numerica: 80,
      meta_unidade: '% part. SAEB',
      meta_descricao: 'Cumprir integralmente as 5 condicionalidades do VAAR/Fundeb no prazo do Simec e atingir no mínimo 80% de participação no SAEB.'
    },
    categorias: [
      { nome: 'Habilitado VAAR/Fundeb', cor: '#10b981', ordem: 1, meta_alvo: true }
    ],
    requisitos: [
      { codigo: 'VAAR-01', titulo: 'Condicionalidade I — Provimento de gestores escolares por critérios técnicos de mérito e desempenho + consulta pública', eixo: 'Condicionalidade I', peso: 2 },
      { codigo: 'VAAR-02', titulo: 'Condicionalidade II — Participação mínima de 80% dos estudantes nas avaliações nacionais (SAEB)', eixo: 'Condicionalidade II', peso: 2 },
      { codigo: 'VAAR-03', titulo: 'Condicionalidade III — Redução das desigualdades educacionais socioeconômicas e raciais', eixo: 'Condicionalidade III', peso: 1.5 },
      { codigo: 'VAAR-04', titulo: 'Condicionalidade IV — Regime de colaboração Estado-Município (ICMS Educacional)', eixo: 'Condicionalidade IV', peso: 1.5 },
      { codigo: 'VAAR-05', titulo: 'Condicionalidade V — Referenciais curriculares alinhados à BNCC aprovados no sistema de ensino', eixo: 'Condicionalidade V', peso: 1.5 },
      { codigo: 'VAAR-06', titulo: 'Envio das comprovações no Simec dentro do prazo', eixo: 'Envio', peso: 2 },
      { codigo: 'VAAR-07', titulo: 'Acompanhamento do resultado da habilitação e recurso (se necessário)', eixo: 'Resultado', peso: 1, exige_documento: false }
    ]
  }
];

export const INITIAL_INDICADORES_CATALOG: SeedIndicador[] = [
  // 5.1 ALFABETIZAÇÃO
  { codigo: 'IND-ICA', nome: 'Indicador Criança Alfabetizada (ICA)', descricao: 'Percentual oficial de estudantes alfabetizados ao final do 2º ano do Ensino Fundamental.', area: 'alfabetizacao', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'INEP / MEC', periodicidade: 'Anual', premiacoes_codigos: ['MEC-SELO-ALFA', 'MT-ALFABETIZA', 'PROG-CNCA'] },
  { codigo: 'IND-ALFA-2ANO', nome: 'Percentual de Crianças Alfabetizadas (2º Ano)', descricao: 'Resultado consolidado da rede municipal na avaliação de alfabetização do 2º ano.', area: 'alfabetizacao', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Avaliação Rede / Alfabetiza MT', periodicidade: 'Bimestral', premiacoes_codigos: ['MEC-SELO-ALFA', 'MT-ALFABETIZA', 'UNICEF-2025-2028'] },
  { codigo: 'IND-PROF-LP', nome: 'Proficiência em Língua Portuguesa', descricao: 'Pontuação média de proficiência em Língua Portuguesa nas avaliações oficiais.', area: 'alfabetizacao', tipo_valor: 'numerico', unidade: 'pts', fonte_dados: 'SEDUC-MT / SAEB', periodicidade: 'Semestral', premiacoes_codigos: ['MT-SELO-EDUCACAO', 'MT-ALFABETIZA', 'MEC-PREMIO-EDU'] },
  { codigo: 'IND-PROF-MAT', nome: 'Proficiência em Matemática', descricao: 'Pontuação média de proficiência em Matemática nas avaliações oficiais.', area: 'alfabetizacao', tipo_valor: 'numerico', unidade: 'pts', fonte_dados: 'SEDUC-MT / SAEB', periodicidade: 'Semestral', premiacoes_codigos: ['MT-SELO-EDUCACAO', 'MEC-PREMIO-EDU'] },
  { codigo: 'IND-PART-AVAL', nome: 'Participação nas Avaliações Oficiais', descricao: 'Percentual de estudantes presentes nas avaliações diagnósticas, estaduais e SAEB.', area: 'alfabetizacao', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'SEDUC-MT / INEP', periodicidade: 'Semestral', premiacoes_codigos: ['MT-SELO-EDUCACAO', 'MT-ALFABETIZA', 'FIN-VAAR-FUNDEB'] },

  // 5.2 EDUCAÇÃO INFANTIL
  { codigo: 'IND-CRECHE-03', nome: 'Atendimento em Creches (0 a 3 anos)', descricao: 'Cobertura de matrículas de crianças de 0 a 3 anos na rede municipal.', area: 'educacao_infantil', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Censo Escolar / Fila CMEI', periodicidade: 'Semestral', premiacoes_codigos: ['MEC-PREMIO-EDU', 'UNICEF-2025-2028'] },
  { codigo: 'IND-PRE-45', nome: 'Atendimento na Pré-Escola (4 e 5 anos)', descricao: 'Percentual de universalização da pré-escola obrigatória (4 e 5 anos).', area: 'educacao_infantil', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Censo Escolar / INEP', periodicidade: 'Anual', premiacoes_codigos: ['MEC-PREMIO-EDU', 'UNICEF-2025-2028'] },

  // 5.3 ENSINO FUNDAMENTAL
  { codigo: 'IND-IDEB-AI', nome: 'IDEB — Anos Iniciais', descricao: 'Índice de Desenvolvimento da Educação Básica dos Anos Iniciais (1º ao 5º ano).', area: 'ensino_fundamental', tipo_valor: 'numerico', unidade: 'nota', fonte_dados: 'INEP', periodicidade: 'Bienal', premiacoes_codigos: ['MEC-PREMIO-EDU', 'MT-SELO-EDUCACAO', 'FIN-VAAR-FUNDEB'] },
  { codigo: 'IND-IDEB-AF', nome: 'IDEB — Anos Finais', descricao: 'Índice de Desenvolvimento da Educação Básica dos Anos Finais (6º ao 9º ano).', area: 'ensino_fundamental', tipo_valor: 'numerico', unidade: 'nota', fonte_dados: 'INEP', periodicidade: 'Bienal', premiacoes_codigos: ['MEC-PREMIO-EDU', 'FIN-VAAR-FUNDEB'] },
  { codigo: 'IND-FREQ-ESCOLAR', nome: 'Frequência Escolar Média (LDB 75%)', descricao: 'Percentual médio de frequência discente acompanhado pelo Diário de Classe.', area: 'ensino_fundamental', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Diário de Classe / Gestão 360', periodicidade: 'Mensal', premiacoes_codigos: ['UNICEF-2025-2028', 'PROG-BUSCA-ATIVA'] },
  { codigo: 'IND-ABANDONO', nome: 'Taxa de Abandono Escolar', descricao: 'Percentual de estudantes que deixaram de frequentar a escola durante o ano letivo.', area: 'ensino_fundamental', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Censo Escolar / Busca Ativa', periodicidade: 'Semestral', premiacoes_codigos: ['UNICEF-2025-2028', 'PROG-BUSCA-ATIVA', 'MEC-PREMIO-EDU'] },
  { codigo: 'IND-TEMPO-INT', nome: 'Matrículas em Tempo Integral', descricao: 'Percentual ou quantidade de matrículas ofertadas em jornada de tempo integral.', area: 'ensino_fundamental', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Censo Escolar / ETI', periodicidade: 'Anual', premiacoes_codigos: ['MEC-PREMIO-EDU', 'PROG-TEMPO-INTEGRAL'] },

  // 5.4 GESTÃO EDUCACIONAL
  { codigo: 'IND-FORM-DOC', nome: 'Formação Continuada de Professores', descricao: 'Percentual de professores participantes das formações continuadas de alfabetização e BNCC.', area: 'gestao_educacional', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Secretaria de Educação', periodicidade: 'Trimestral', premiacoes_codigos: ['MEC-SELO-ALFA', 'MT-ALFABETIZA', 'PROG-CNCA'] },
  { codigo: 'IND-FORM-GEST', nome: 'Formação de Gestores Escolares', descricao: 'Percentual de diretores e coordenadores com formação continuada em gestão pedagógica.', area: 'gestao_educacional', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Secretaria de Educação', periodicidade: 'Semestral', premiacoes_codigos: ['MEC-SELO-ALFA', 'FIN-VAAR-FUNDEB'] },
  { codigo: 'IND-BUSCA-ATIVA', nome: 'Efetividade da Busca Ativa Escolar', descricao: 'Percentual de casos de infrequência/evasão acompanhados e revertidos em rematrícula.', area: 'gestao_educacional', tipo_valor: 'percentual', unidade: '%', fonte_dados: 'Busca Ativa LDB / UNICEF', periodicidade: 'Mensal', premiacoes_codigos: ['UNICEF-2025-2028', 'PROG-BUSCA-ATIVA'] }
];
