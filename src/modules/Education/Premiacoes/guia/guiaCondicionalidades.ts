import type { GuiaPrograma } from './guiaTypes';

/**
 * Guia passo a passo das condicionalidades e obrigações legais da rede municipal.
 * Conteúdo orientativo: prazos e detalhes operacionais mudam a cada ciclo —
 * sempre confira a resolução/portaria vigente no link oficial da premiação.
 */
export const GUIA_CONDICIONALIDADES: Record<string, GuiaPrograma> = {
  'FIN-VAAR-FUNDEB': {
    grupo: 'condicionalidade',
    porQueImporta:
      'A complementação VAAR é recurso federal extra do Fundeb para redes que cumprem as condicionalidades e evoluem nos indicadores de atendimento e aprendizagem.',
    seNaoCumprir: 'O município fica inabilitado e não recebe a complementação VAAR no exercício seguinte.',
    baseLegal: 'Lei nº 14.113/2020, art. 14, §1º, incisos I a V; resoluções anuais da Comissão Intergovernamental de Financiamento.',
    ondeComprovar: 'Simec — módulo de condicionalidades do VAAR (MEC), dentro da janela anual de envio.',
    prazoTipico: 'Envio no Simec geralmente no 1º semestre; resultado da habilitação publicado pelo MEC/FNDE no 2º semestre.',
    passos: {
      'VAAR-01': {
        comoFazer: [
          'Verificar se existe lei municipal que define o provimento do diretor escolar por critérios técnicos de mérito e desempenho, ou por escolha com participação da comunidade entre candidatos previamente aprovados nessa avaliação.',
          'Se não existir, elaborar minuta de lei/decreto e encaminhar à Câmara/Prefeito.',
          'Realizar o processo seletivo (avaliação de mérito + consulta pública, quando prevista) e nomear os gestores aprovados.',
          'Organizar a comprovação por escola: edital, resultado e ato de nomeação.'
        ],
        evidencias: [
          'Lei ou decreto municipal de provimento do cargo de gestor escolar',
          'Edital do processo seletivo / avaliação de mérito e desempenho',
          'Ata ou resultado da consulta pública à comunidade escolar',
          'Portarias de nomeação dos gestores'
        ],
        baseLegal: 'Lei nº 14.113/2020, art. 14, §1º, I.',
        atencao: 'Nomeação apenas por indicação política, sem avaliação técnica, não atende a condicionalidade.'
      },
      'VAAR-02': {
        comoFazer: [
          'Conferir no Educacenso se todas as turmas de 2º, 5º e 9º ano estão corretamente cadastradas (o SAEB usa o Censo).',
          'Mobilizar famílias e escolas antes da aplicação (comunicado, reunião, busca ativa dos faltosos).',
          'Acompanhar a presença no dia da prova por escola e turma.',
          'Registrar o percentual de participação; meta mínima de 80% dos estudantes de cada ano avaliado.'
        ],
        evidencias: [
          'Relatório de participação no SAEB por escola/ano (INEP)',
          'Comunicados e ações de mobilização das famílias',
          'Listas de presença / relatório de aplicação'
        ],
        baseLegal: 'Lei nº 14.113/2020, art. 14, §1º, II.',
        atencao: 'A participação é medida por ano escolar avaliado — uma única turma muito ausente pode comprometer a rede.'
      },
      'VAAR-03': {
        comoFazer: [
          'Analisar os resultados do SAEB por nível socioeconômico e raça/cor (quando divulgados pelo INEP).',
          'Elaborar plano de ação de equidade: reforço, recomposição e acompanhamento dos grupos com menor desempenho.',
          'Executar as ações e registrar o monitoramento.'
        ],
        evidencias: [
          'Diagnóstico de desigualdades da rede (relatório ou planilha)',
          'Plano de ação de equidade aprovado',
          'Relatórios de execução / monitoramento das ações'
        ],
        baseLegal: 'Lei nº 14.113/2020, art. 14, §1º, III.',
        atencao: 'A aferição é feita pelo INEP com base nos resultados do SAEB; o plano é a forma de a rede atuar sobre o indicador.'
      },
      'VAAR-04': {
        comoFazer: [
          'Confirmar que a lei estadual de distribuição do ICMS com critérios educacionais está vigente e em execução.',
          'Arquivar a lei estadual e a publicação dos índices municipais do ICMS Educacional.',
          'Manter atualizados os dados municipais usados no cálculo do índice estadual.'
        ],
        evidencias: [
          'Lei estadual do ICMS Educacional',
          'Publicação do índice/repasse do município',
          'Termo ou documento do regime de colaboração Estado–Município (se houver)'
        ],
        baseLegal: 'Lei nº 14.113/2020, art. 14, §1º, IV; CF, art. 158, parágrafo único, II; EC nº 108/2020, art. 3º.',
        atencao: 'O cumprimento depende sobretudo da legislação estadual; o município deve guardar a comprovação.'
      },
      'VAAR-05': {
        comoFazer: [
          'Definir o referencial curricular da rede: currículo próprio ou adesão formal ao documento estadual (DRC), alinhado à BNCC.',
          'Submeter ao Conselho Municipal de Educação (ou ao Conselho Estadual, se o município não tiver sistema próprio).',
          'Publicar a resolução/parecer de aprovação e o documento curricular.'
        ],
        evidencias: [
          'Documento curricular municipal ou termo de adesão ao DRC estadual',
          'Resolução / parecer de aprovação do Conselho de Educação',
          'Publicação oficial (Diário Oficial)'
        ],
        baseLegal: 'Lei nº 14.113/2020, art. 14, §1º, V; Resoluções CNE/CP nº 2/2017 (BNCC).'
      },
      'VAAR-06': {
        comoFazer: [
          'Designar o responsável com acesso ao Simec (perfil do município).',
          'Preencher cada condicionalidade e anexar os documentos juntados nos passos anteriores.',
          'Enviar dentro do prazo e salvar o comprovante/protocolo de envio.'
        ],
        evidencias: ['Comprovante de envio no Simec', 'Prints/relatório das telas preenchidas'],
        atencao: 'Fora do prazo não há envio — acompanhe a janela no calendário.'
      },
      'VAAR-07': {
        comoFazer: [
          'Consultar a lista de habilitados publicada pelo MEC/FNDE.',
          'Se inabilitado, apresentar recurso no prazo indicado, com os documentos faltantes.',
          'Registrar o resultado e o valor previsto de complementação.'
        ],
        evidencias: ['Lista oficial de habilitação', 'Recurso protocolado (se houver)', 'Extrato do repasse VAAR'],
        atencao: 'O prazo de recurso costuma ser curto (poucos dias após a publicação).'
      }
    }
  },

  'FUNDEB-GESTAO': {
    grupo: 'condicionalidade',
    porQueImporta: 'É a principal fonte de financiamento da rede. Aplicação e prestação de contas regulares evitam bloqueios e apontamentos do Tribunal de Contas.',
    seNaoCumprir: 'Apontamentos do TCE, rejeição de contas e restrições a transferências voluntárias (ex.: SIOPE não transmitido).',
    baseLegal: 'CF, arts. 212 e 212-A; Lei nº 14.113/2020; Lei nº 11.738/2008 (piso do magistério).',
    ondeComprovar: 'SIOPE (FNDE), sistema do CACS-Fundeb, Tribunal de Contas do Estado e Portal da Transparência.',
    prazoTipico: 'SIOPE bimestral; parecer do CACS na prestação de contas anual.',
    passos: {
      'FUN-01': {
        comoFazer: [
          'Instituir (ou atualizar) por lei o Conselho de Acompanhamento e Controle Social do Fundeb, com a composição legal.',
          'Nomear os conselheiros por ato do Executivo e cadastrar/atualizar no sistema do FNDE.',
          'Garantir reuniões periódicas com atas e acesso às informações financeiras.'
        ],
        evidencias: ['Lei de criação do CACS-Fundeb', 'Decreto/portaria de nomeação', 'Atas das reuniões', 'Comprovante de cadastro no FNDE'],
        baseLegal: 'Lei nº 14.113/2020, arts. 33 e 34.'
      },
      'FUN-02': {
        comoFazer: [
          'Manter os recursos em conta única e específica do Fundeb.',
          'Movimentar apenas por meio eletrônico, com identificação do beneficiário.'
        ],
        evidencias: ['Declaração/extrato da conta específica do Fundeb'],
        baseLegal: 'Lei nº 14.113/2020, arts. 20 e 21.'
      },
      'FUN-03': {
        comoFazer: [
          'Acompanhar mensalmente a folha paga com Fundeb.',
          'Garantir no mínimo 70% dos recursos anuais na remuneração dos profissionais da educação básica em efetivo exercício.',
          'Conferir o pagamento do piso salarial do magistério.'
        ],
        evidencias: ['Demonstrativo de aplicação (RREO/SIOPE)', 'Relatório de folha custeada pelo Fundeb'],
        baseLegal: 'Lei nº 14.113/2020, art. 26; Lei nº 11.738/2008.'
      },
      'FUN-04': {
        comoFazer: [
          'Garantir a aplicação mínima de 25% da receita de impostos em manutenção e desenvolvimento do ensino (MDE).',
          'Se receber complementação VAAT: destinar o percentual mínimo à educação infantil e a despesas de capital, conforme a lei.',
          'Usar o saldo de até 10% do exercício anterior no prazo legal (1º quadrimestre).'
        ],
        evidencias: ['Demonstrativo de MDE (RREO)', 'Relatório de aplicação do VAAT (se houver)'],
        baseLegal: 'CF, art. 212; Lei nº 14.113/2020, arts. 25 a 28.'
      },
      'FUN-05': {
        comoFazer: [
          'Transmitir os dados do SIOPE a cada bimestre.',
          'Conferir as críticas do sistema antes da homologação.',
          'Salvar o recibo de transmissão.'
        ],
        evidencias: ['Recibos de transmissão do SIOPE'],
        baseLegal: 'Lei nº 14.113/2020, art. 38.',
        atencao: 'Atraso no SIOPE pode suspender transferências voluntárias da União.'
      },
      'FUN-06': {
        comoFazer: [
          'Enviar a prestação de contas anual ao CACS-Fundeb.',
          'Obter o parecer do conselho e anexá-lo à prestação de contas do município.',
          'Publicar as informações no Portal da Transparência.'
        ],
        evidencias: ['Parecer do CACS-Fundeb', 'Prestação de contas anual', 'Publicação no portal'],
        baseLegal: 'Lei nº 14.113/2020, art. 31.'
      }
    }
  },

  'BNCC-CURRICULO': {
    grupo: 'condicionalidade',
    porQueImporta: 'Currículo alinhado à BNCC é obrigação legal e também condicionalidade V do VAAR.',
    baseLegal: 'LDB (Lei nº 9.394/1996), art. 26; Resolução CNE/CP nº 2/2017; Lei nº 14.113/2020, art. 14, §1º, V.',
    ondeComprovar: 'Conselho Municipal (ou Estadual) de Educação; Simec (condicionalidade V do VAAR).',
    passos: {
      'BNCC-01': {
        comoFazer: [
          'Decidir entre currículo próprio ou adesão ao documento de referência estadual.',
          'Formar comissão de elaboração/revisão com professores e coordenadores.',
          'Garantir cobertura da Educação Infantil e do Ensino Fundamental.'
        ],
        evidencias: ['Portaria da comissão curricular', 'Documento curricular ou termo de adesão']
      },
      'BNCC-02': {
        comoFazer: [
          'Encaminhar o documento ao Conselho de Educação competente.',
          'Obter resolução/parecer de aprovação e publicar no Diário Oficial.'
        ],
        evidencias: ['Resolução/parecer de aprovação', 'Publicação oficial']
      },
      'BNCC-03': {
        comoFazer: [
          'Orientar as escolas a revisar seus Projetos Político-Pedagógicos (PPP) com base no currículo.',
          'Coletar os PPPs atualizados de cada unidade.'
        ],
        evidencias: ['PPPs atualizados das escolas', 'Ofício/orientação da Secretaria']
      },
      'BNCC-04': {
        comoFazer: [
          'Oferecer formação continuada sobre o currículo para professores e coordenadores.',
          'Registrar carga horária e participantes.'
        ],
        evidencias: ['Plano de formação', 'Listas de presença', 'Certificados']
      },
      'BNCC-05': {
        comoFazer: [
          'Conferir se os planos de aula e o material didático (PNLD/apostilas) seguem o currículo.',
          'Registrar o acompanhamento pedagógico nas escolas.'
        ],
        evidencias: ['Relatórios de acompanhamento pedagógico', 'Registro de escolha do PNLD']
      }
    }
  },

  'PME-MONITORAMENTO': {
    grupo: 'condicionalidade',
    porQueImporta: 'O Plano Municipal de Educação é lei e precisa ser monitorado e avaliado periodicamente; órgãos de controle cobram os relatórios.',
    seNaoCumprir: 'Apontamentos do Tribunal de Contas e do Ministério Público; metas sem acompanhamento.',
    baseLegal: 'Lei nº 13.005/2014 (PNE), arts. 7º e 8º; Lei municipal do PME.',
    ondeComprovar: 'Comissão de monitoramento do PME, Fórum Municipal de Educação, Câmara Municipal e Tribunal de Contas.',
    prazoTipico: 'Relatórios de monitoramento periódicos (usualmente anuais ou bienais, conforme a lei municipal).',
    passos: {
      'PME-01': {
        comoFazer: ['Localizar a lei municipal do PME vigente e o quadro de metas e estratégias.', 'Verificar a vigência e a necessidade de adequação ao PNE em vigor.'],
        evidencias: ['Lei municipal do PME', 'Anexo de metas e estratégias']
      },
      'PME-02': {
        comoFazer: ['Instituir por ato oficial a comissão de monitoramento e avaliação e o Fórum Municipal de Educação.', 'Definir calendário de reuniões.'],
        evidencias: ['Decreto/portaria da comissão', 'Ato do Fórum Municipal de Educação', 'Atas das reuniões']
      },
      'PME-03': {
        comoFazer: ['Levantar os indicadores de cada meta (Censo, IDEB, SAEB, dados da rede).', 'Preencher a ficha de monitoramento: meta, previsto, executado, situação.'],
        evidencias: ['Fichas/planilha de monitoramento das metas']
      },
      'PME-04': {
        comoFazer: ['Elaborar o relatório de monitoramento.', 'Realizar audiência ou conferência pública para apresentar os resultados.', 'Publicar o relatório.'],
        evidencias: ['Relatório de monitoramento', 'Ata e lista de presença da audiência/conferência', 'Publicação oficial']
      },
      'PME-05': {
        comoFazer: ['Conferir se PPA, LDO e LOA têm ações e recursos para as metas do PME.', 'Registrar as compatibilizações feitas.'],
        evidencias: ['Trechos do PPA/LDO/LOA vinculados às metas', 'Nota técnica de compatibilização']
      },
      'PME-06': {
        comoFazer: ['Acompanhar a publicação do novo PNE.', 'Elaborar a revisão do PME com participação social e encaminhar à Câmara.'],
        evidencias: ['Minuta de revisão do PME', 'Atas de participação social', 'Projeto de lei encaminhado'],
        atencao: 'Os municípios devem adequar seus planos ao PNE vigente no prazo que a nova lei definir.'
      }
    }
  },

  'CENSO-ESCOLAR': {
    grupo: 'condicionalidade',
    porQueImporta: 'As matrículas do Censo Escolar definem a distribuição do Fundeb, do PNAE, do PNLD e do transporte escolar. Erro no Censo = perda de recurso.',
    seNaoCumprir: 'Redução de repasses no ano seguinte, proporcional às matrículas não declaradas.',
    baseLegal: 'Decreto nº 6.425/2008; Lei nº 14.113/2020 (matrículas como base de distribuição).',
    ondeComprovar: 'Sistema Educacenso (INEP).',
    prazoTipico: 'Data de referência na última quarta-feira de maio; 2ª etapa (situação do aluno) no início do ano seguinte.',
    passos: {
      'CEN-01': {
        comoFazer: ['Nomear o responsável pelo Censo na Secretaria e em cada escola.', 'Atualizar cadastros de escolas, turmas, profissionais e alunos.'],
        evidencias: ['Portaria de designação dos responsáveis']
      },
      'CEN-02': {
        comoFazer: ['Declarar todas as matrículas até a data de referência.', 'Conferir tempo integral, educação especial e transporte — itens que aumentam o peso no Fundeb.'],
        evidencias: ['Recibo de fechamento da 1ª etapa', 'Relatório de matrículas por escola'],
        atencao: 'Matrícula em tempo integral e AEE não declaradas corretamente reduzem o valor por aluno recebido.'
      },
      'CEN-03': {
        comoFazer: ['Conferir os dados preliminares publicados e corrigir divergências no prazo de retificação.'],
        evidencias: ['Relatório de conferência dos dados preliminares', 'Comprovante de retificação (se houver)']
      },
      'CEN-04': {
        comoFazer: ['Informar o rendimento e a movimentação (aprovado, reprovado, transferido, abandono) de cada aluno.'],
        evidencias: ['Recibo de fechamento da 2ª etapa']
      }
    }
  },

  'PNAE-CAE': {
    grupo: 'condicionalidade',
    porQueImporta: 'Mantém o repasse da alimentação escolar e evita a suspensão do PNAE.',
    seNaoCumprir: 'Suspensão dos repasses do PNAE pelo FNDE.',
    baseLegal: 'Lei nº 11.947/2009; resoluções do FNDE sobre o PNAE.',
    ondeComprovar: 'Sistemas do FNDE (prestação de contas e CAE).',
    passos: {
      'PNAE-01': {
        comoFazer: ['Manter o Conselho de Alimentação Escolar (CAE) constituído e com mandato vigente.', 'Atualizar o cadastro do CAE no FNDE.'],
        evidencias: ['Ato de nomeação do CAE', 'Comprovante de cadastro no FNDE', 'Atas das reuniões']
      },
      'PNAE-02': {
        comoFazer: ['Manter nutricionista responsável técnica cadastrada.', 'Elaborar cardápios conforme as normas do PNAE.'],
        evidencias: ['Comprovante de cadastro do nutricionista RT', 'Cardápios aprovados']
      },
      'PNAE-03': {
        comoFazer: ['Aplicar no mínimo 30% do repasse na compra de produtos da agricultura familiar (chamada pública).'],
        evidencias: ['Chamada pública', 'Contratos com a agricultura familiar', 'Demonstrativo do percentual aplicado'],
        baseLegal: 'Lei nº 11.947/2009, art. 14.'
      },
      'PNAE-04': {
        comoFazer: ['Enviar a prestação de contas anual.', 'Obter o parecer conclusivo do CAE.'],
        evidencias: ['Prestação de contas enviada', 'Parecer conclusivo do CAE']
      }
    }
  }
};
