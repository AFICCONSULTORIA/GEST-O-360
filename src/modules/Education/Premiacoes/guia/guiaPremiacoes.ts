import type { GuiaPrograma } from './guiaTypes';

/**
 * Guia passo a passo das principais premiações e selos da educação municipal.
 * Os critérios exatos mudam a cada edição — confira o edital/regulamento vigente.
 */
export const GUIA_PREMIACOES: Record<string, GuiaPrograma> = {
  'MEC-SELO-ALFA': {
    grupo: 'premiacao',
    porQueImporta: 'Reconhecimento nacional da política de alfabetização; fortalece o município nos programas do MEC.',
    baseLegal: 'Compromisso Nacional Criança Alfabetizada (Decreto nº 11.556/2023) e edital vigente do Selo.',
    ondeComprovar: 'Plataforma indicada no edital do MEC (geralmente via Simec).',
    prazoTipico: 'Conforme edital anual do MEC.',
    passos: {
      'ALF-01': {
        comoFazer: ['Acompanhar o resultado do Indicador Criança Alfabetizada (ICA) divulgado pelo INEP.', 'Registrar o percentual de alfabetizados ao final do 2º ano por escola.'],
        evidencias: ['Resultado oficial do ICA', 'Relatório de alfabetização por escola']
      },
      'ALF-02': {
        comoFazer: ['Instituir a política municipal de alfabetização por lei ou decreto.', 'Publicar no Diário Oficial.'],
        evidencias: ['Lei/decreto da política de alfabetização', 'Publicação oficial']
      },
      'ALF-03': {
        comoFazer: ['Formalizar a adesão ao CNCA e a governança com o Estado (comitê, termo de colaboração).'],
        evidencias: ['Termo de adesão ao CNCA', 'Ato do comitê/regime de colaboração']
      },
      'ALF-04': {
        comoFazer: ['Executar formação continuada para professores alfabetizadores com carga horária registrada.'],
        evidencias: ['Plano de formação', 'Listas de presença', 'Certificados']
      },
      'ALF-05': {
        comoFazer: ['Executar formação de diretores e coordenadores em gestão pedagógica da alfabetização.'],
        evidencias: ['Listas de presença', 'Certificados', 'Registro fotográfico']
      },
      'ALF-06': {
        comoFazer: ['Distribuir material complementar de alfabetização e registrar a entrega por escola.'],
        evidencias: ['Termos de recebimento por escola', 'Notas de aquisição ou ofícios de distribuição']
      },
      'ALF-07': {
        comoFazer: ['Aplicar avaliações diagnósticas e formativas.', 'Analisar os resultados por turma e devolver às escolas.'],
        evidencias: ['Calendário de avaliações', 'Relatórios de resultados por turma']
      },
      'ALF-08': {
        comoFazer: ['Montar plano de recomposição para estudantes não alfabetizados.', 'Registrar o atendimento e a evolução.'],
        evidencias: ['Plano de recomposição', 'Relatório de evolução dos estudantes']
      },
      'ALF-09': {
        comoFazer: ['Priorizar escolas e estudantes com maior defasagem (rural, educação especial, vulnerabilidade).'],
        evidencias: ['Diagnóstico de equidade', 'Relatório das ações realizadas']
      },
      'ALF-10': {
        comoFazer: ['Reunir todos os documentos dos passos anteriores.', 'Enviar na plataforma do MEC e salvar o comprovante.'],
        evidencias: ['Comprovante de envio', 'Dossiê consolidado'],
        atencao: 'Use a Pasta de Evidências deste ambiente para conferir se não falta nenhum arquivo antes do envio.'
      }
    }
  },

  'UNICEF-2025-2028': {
    grupo: 'premiacao',
    porQueImporta: 'Certificação internacional que reconhece a garantia de direitos de crianças e adolescentes no município.',
    baseLegal: 'Guia Metodológico do Selo UNICEF — Edição 2025–2028.',
    ondeComprovar: 'Plataforma do Selo UNICEF (selounicef.org.br).',
    prazoTipico: 'Ciclo de 4 anos com entregas e prazos definidos no guia metodológico.',
    passos: {
      'UNI-01': {
        comoFazer: ['Aderir à Busca Ativa Escolar, formar o comitê intersetorial e manter a plataforma atualizada.'],
        evidencias: ['Termo de adesão', 'Ato do comitê', 'Relatório da plataforma Busca Ativa']
      },
      'UNI-02': {
        comoFazer: ['Monitorar infrequência mensalmente e acionar família, escola e Conselho Tutelar.'],
        evidencias: ['Relatório de infrequência', 'Registros de encaminhamentos']
      },
      'UNI-03': {
        comoFazer: ['Executar ações de alfabetização e recomposição das aprendizagens.'],
        evidencias: ['Plano de recomposição', 'Resultados de avaliações']
      },
      'UNI-04': {
        comoFazer: ['Garantir atendimento educacional especializado e ações de inclusão.'],
        evidencias: ['Relatório do AEE', 'Ações de inclusão registradas']
      },
      'UNI-05': {
        comoFazer: ['Integrar Educação, Saúde e Assistência Social em reuniões e fluxos de atendimento.'],
        evidencias: ['Atas de reuniões intersetoriais', 'Fluxos de atendimento']
      },
      'UNI-06': {
        comoFazer: ['Instalar o NUCA e garantir participação de adolescentes; manter o CMDCA ativo.'],
        evidencias: ['Ato do NUCA', 'Atas do CMDCA', 'Registro das atividades']
      }
    }
  },

  'MT-SELO-EDUCACAO': {
    grupo: 'premiacao',
    porQueImporta: 'Reconhecimento estadual pela excelência em Língua Portuguesa e Matemática; meta da rede: categoria Ouro.',
    baseLegal: 'Portaria/regulamento vigente da SEDUC-MT.',
    ondeComprovar: 'Avaliações estaduais e plataforma indicada pela SEDUC-MT.',
    passos: {
      'EDMT-01': {
        comoFazer: ['Acompanhar a proficiência em Língua Portuguesa por escola e turma.', 'Planejar intervenções para quem está abaixo do básico.'],
        evidencias: ['Boletim de resultados LP', 'Plano de intervenção']
      },
      'EDMT-02': {
        comoFazer: ['Acompanhar a proficiência em Matemática por escola e turma.', 'Planejar intervenções para quem está abaixo do básico.'],
        evidencias: ['Boletim de resultados Matemática', 'Plano de intervenção']
      },
      'EDMT-03': {
        comoFazer: ['Montar painel de evolução por escola e turma (use a seção Notas & Comparativo).'],
        evidencias: ['Relatório de evolução por escola']
      },
      'EDMT-04': {
        comoFazer: ['Mobilizar escolas e famílias para garantir a participação mínima nas avaliações.'],
        evidencias: ['Relatório de participação', 'Comunicados de mobilização']
      },
      'EDMT-05': {
        comoFazer: ['Registrar os planos de intervenção das turmas com baixo desempenho e acompanhar a execução.'],
        evidencias: ['Planos de intervenção', 'Relatórios de acompanhamento']
      }
    }
  },

  'MT-ALFABETIZA': {
    grupo: 'premiacao',
    porQueImporta: 'Premiação estadual da alfabetização no 2º ano; reconhece desempenho, avanço e equidade.',
    baseLegal: 'Regulamento vigente do Programa Alfabetiza MT (SEDUC-MT).',
    ondeComprovar: 'Avaliações oficiais do Alfabetiza MT e plataforma da SEDUC-MT.',
    passos: {
      'AMT-01': {
        comoFazer: ['Acompanhar os resultados de alfabetização do 2º ano por escola.'],
        evidencias: ['Resultados oficiais do Alfabetiza MT']
      },
      'AMT-02': {
        comoFazer: ['Garantir a participação de todos os estudantes nas avaliações oficiais.'],
        evidencias: ['Relatório de participação']
      },
      'AMT-03': {
        comoFazer: ['Registrar a evolução por unidade escolar e turma ao longo do ano.'],
        evidencias: ['Relatórios de evolução']
      },
      'AMT-04': {
        comoFazer: ['Apoiar as escolas prioritárias com ações específicas (reforço, visitas técnicas).'],
        evidencias: ['Plano de apoio às escolas prioritárias', 'Relatórios de visita']
      },
      'AMT-05': {
        comoFazer: ['Executar a formação de professores alfabetizadores e registrar as intervenções.'],
        evidencias: ['Listas de presença', 'Certificados', 'Registros de intervenção']
      }
    }
  },

  'MEC-PREMIO-EDU': {
    grupo: 'premiacao',
    porQueImporta: 'Reconhecimento nacional por desempenho e evolução nas etapas da Educação Básica.',
    baseLegal: 'Edital vigente do Prêmio MEC da Educação Brasileira.',
    ondeComprovar: 'Indicadores oficiais do INEP e plataforma do edital.',
    passos: {}
  }
};
