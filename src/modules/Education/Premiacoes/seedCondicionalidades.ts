import type { SeedPremiacao } from './seedCatalog';

/**
 * Condicionalidades e obrigações legais da rede municipal (além do VAAR),
 * carregadas junto com o catálogo oficial. Cada requisito é um passo do guia
 * (o conteúdo orientativo fica em `guia/guiaCondicionalidades.ts`).
 */
export const CONDICIONALIDADES_CATALOG: SeedPremiacao[] = [
  {
    codigo: 'FUNDEB-GESTAO',
    nome: 'Fundeb — Aplicação, Controle Social e Prestação de Contas',
    sigla: 'Fundeb (gestão)',
    descricao: 'Obrigações permanentes do Fundeb: CACS, conta específica, mínimo de 70% em remuneração, MDE, SIOPE e prestação de contas.',
    esfera: 'nacional',
    classificacao: 'financiamento',
    prioridade: 'maxima',
    rumo_ao_ouro: false,
    orgao_responsavel: 'FNDE / Tribunal de Contas',
    link_regulamento: 'https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/financiamento/fundeb',
    edicao: { nome_edicao: 'Exercício 2026', ano_inicio: 2026, meta_descricao: 'Cumprir todas as obrigações legais do Fundeb no exercício.' },
    requisitos: [
      { codigo: 'FUN-01', titulo: 'CACS-Fundeb instituído, nomeado, cadastrado no FNDE e atuante', eixo: 'Controle Social', peso: 1.5 },
      { codigo: 'FUN-02', titulo: 'Recursos em conta única e específica do Fundeb', eixo: 'Gestão Financeira' },
      { codigo: 'FUN-03', titulo: 'Mínimo de 70% do Fundeb na remuneração dos profissionais da educação', eixo: 'Aplicação', peso: 2 },
      { codigo: 'FUN-04', titulo: 'Aplicação mínima de 25% em MDE (e regras do VAAT, se houver)', eixo: 'Aplicação', peso: 1.5 },
      { codigo: 'FUN-05', titulo: 'SIOPE transmitido em todos os bimestres', eixo: 'Prestação de Contas', peso: 1.5 },
      { codigo: 'FUN-06', titulo: 'Prestação de contas anual com parecer do CACS-Fundeb', eixo: 'Prestação de Contas', peso: 1.5 }
    ]
  },
  {
    codigo: 'BNCC-CURRICULO',
    nome: 'BNCC — Currículo Municipal Alinhado',
    sigla: 'BNCC / Currículo',
    descricao: 'Referencial curricular da rede alinhado à BNCC, aprovado pelo sistema de ensino e implementado nas escolas.',
    esfera: 'nacional',
    classificacao: 'programa_politica',
    prioridade: 'maxima',
    rumo_ao_ouro: false,
    orgao_responsavel: 'MEC / Conselho de Educação',
    link_regulamento: 'https://basenacionalcomum.mec.gov.br/',
    edicao: { nome_edicao: 'Ciclo Vigente', ano_inicio: 2026, meta_descricao: 'Currículo aprovado, publicado e em uso em todas as escolas.' },
    requisitos: [
      { codigo: 'BNCC-01', titulo: 'Documento curricular próprio ou adesão ao referencial estadual', eixo: 'Elaboração', peso: 1.5 },
      { codigo: 'BNCC-02', titulo: 'Aprovação pelo Conselho de Educação e publicação oficial', eixo: 'Aprovação', peso: 2 },
      { codigo: 'BNCC-03', titulo: 'PPPs das escolas revisados com base no currículo', eixo: 'Implementação' },
      { codigo: 'BNCC-04', titulo: 'Formação continuada sobre o currículo', eixo: 'Formação' },
      { codigo: 'BNCC-05', titulo: 'Planos de aula e material didático alinhados', eixo: 'Prática Pedagógica' }
    ]
  },
  {
    codigo: 'PME-MONITORAMENTO',
    nome: 'Plano Municipal de Educação — Monitoramento e Avaliação',
    sigla: 'PME',
    descricao: 'Monitoramento e avaliação periódica das metas do PME e adequação ao Plano Nacional de Educação vigente.',
    esfera: 'municipal',
    classificacao: 'programa_politica',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'Secretaria Municipal de Educação / Fórum Municipal',
    link_regulamento: 'https://pne.mec.gov.br/',
    edicao: { nome_edicao: 'Ciclo de Monitoramento 2026', ano_inicio: 2026, meta_descricao: 'Relatório de monitoramento publicado e PME adequado ao PNE vigente.' },
    requisitos: [
      { codigo: 'PME-01', titulo: 'Lei do PME vigente e quadro de metas organizado', eixo: 'Base Legal' },
      { codigo: 'PME-02', titulo: 'Comissão de monitoramento e Fórum Municipal de Educação instituídos', eixo: 'Governança', peso: 1.5 },
      { codigo: 'PME-03', titulo: 'Indicadores de cada meta levantados e atualizados', eixo: 'Monitoramento', peso: 1.5 },
      { codigo: 'PME-04', titulo: 'Relatório de monitoramento publicado com audiência pública', eixo: 'Transparência', peso: 1.5 },
      { codigo: 'PME-05', titulo: 'PPA, LDO e LOA compatíveis com as metas do PME', eixo: 'Orçamento' },
      { codigo: 'PME-06', titulo: 'Adequação do PME ao novo Plano Nacional de Educação', eixo: 'Revisão' }
    ]
  },
  {
    codigo: 'CENSO-ESCOLAR',
    nome: 'Censo Escolar (Educacenso)',
    sigla: 'Censo Escolar',
    descricao: 'Declaração correta das matrículas, base para a distribuição do Fundeb, PNAE, PNLD e transporte escolar.',
    esfera: 'nacional',
    classificacao: 'financiamento',
    prioridade: 'maxima',
    rumo_ao_ouro: false,
    orgao_responsavel: 'INEP',
    link_regulamento: 'https://www.gov.br/inep/pt-br/areas-de-atuacao/pesquisas-estatisticas-e-indicadores/censo-escolar',
    edicao: { nome_edicao: 'Censo 2026', ano_inicio: 2026, meta_descricao: 'Todas as matrículas declaradas corretamente nas duas etapas.' },
    requisitos: [
      { codigo: 'CEN-01', titulo: 'Responsáveis designados e cadastros atualizados', eixo: 'Preparação' },
      { codigo: 'CEN-02', titulo: '1ª etapa — matrícula inicial declarada até a data de referência', eixo: 'Matrícula Inicial', peso: 2 },
      { codigo: 'CEN-03', titulo: 'Conferência e retificação dos dados preliminares', eixo: 'Conferência', peso: 1.5 },
      { codigo: 'CEN-04', titulo: '2ª etapa — situação do aluno (rendimento e movimento)', eixo: 'Situação do Aluno', peso: 1.5 }
    ]
  },
  {
    codigo: 'PNAE-CAE',
    nome: 'PNAE — Alimentação Escolar',
    sigla: 'PNAE / CAE',
    descricao: 'Exigências para manter o repasse da alimentação escolar: CAE, nutricionista, agricultura familiar e prestação de contas.',
    esfera: 'nacional',
    classificacao: 'financiamento',
    prioridade: 'alta',
    rumo_ao_ouro: false,
    orgao_responsavel: 'FNDE',
    link_regulamento: 'https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/programas/pnae',
    edicao: { nome_edicao: 'Exercício 2026', ano_inicio: 2026, meta_descricao: 'Repasse regular do PNAE e contas aprovadas.' },
    requisitos: [
      { codigo: 'PNAE-01', titulo: 'CAE constituído, com mandato vigente e cadastrado no FNDE', eixo: 'Controle Social', peso: 1.5 },
      { codigo: 'PNAE-02', titulo: 'Nutricionista RT cadastrado e cardápios elaborados', eixo: 'Responsabilidade Técnica' },
      { codigo: 'PNAE-03', titulo: 'Mínimo de 30% em compras da agricultura familiar', eixo: 'Agricultura Familiar', peso: 1.5 },
      { codigo: 'PNAE-04', titulo: 'Prestação de contas com parecer conclusivo do CAE', eixo: 'Prestação de Contas', peso: 1.5 }
    ]
  }
];
