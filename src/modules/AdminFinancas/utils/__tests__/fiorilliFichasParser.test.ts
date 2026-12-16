import { describe, it, expect } from 'vitest';
import {
  isInconsistenciaFolhaFormat,
  parseInconsistenciaFolhaLines,
} from '../fiorilliFichasParser';

describe('parseInconsistenciaFolhaLines (Fiorilli - Folha de Pagamento)', () => {
  const sampleLines = [
    'PREFEITURA MUNICIPAL DE TORIXOREU',
    'RUA XV DE NOVEMBRO, 16',
    '03503646/0001-80 Exercício: 2026',
    'Inconsistência de Saldo das Fichas Pag 01 de 01',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 70 em 41.504,90 .',
    'ERRO...:SALDO DA FICHA NO EXERCÍCIO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 70 em 41.504,90 .',
    'FICHA: 70',
    'CÓDIGO LOCAL: 040402 EDUCACAO BASICA',
    'FUNCIONAL: 12.365.5020.2026.0000 Manut.e Encargos com Educacao Infantil',
    'NATUREZA: 3.1.90.00.00 APLICAÇÕES DIRETAS',
    'FONTE GRUPO: 1 Recursos do Exercício Corrente',
    'FONTE CÓDIGO: 500 Recursos não Vinculados de Impostos',
    'VÍNCULO GRUPO: 200 EDUCAÇÃO',
    'VÍNCULO CÓDIGO: 000 EDUCAÇÃO',
    'FONTE STN: 1.500 Recursos não Vinculados de Impostos (Exerc.Corrente)',
    'COMPL. FONTE STN: 1001 1001-Identificação das despesas com manutenção e desenvolvimento do ensino',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 71 em 42.228,37 .',
    'FICHA: 71',
    'CÓDIGO LOCAL: 040402 EDUCACAO BASICA',
    'FUNCIONAL: 12.365.5020.2026.0000 Manut.e Encargos com Educacao Infantil',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA DECORRENTE DE OPERAÇÃO ENTRE ORGÃOS, FUNDOS',
    'FONTE STN: 1.500 Recursos não Vinculados de Impostos (Exerc.Corrente)',
    'COMPL. FONTE STN: 1001 1001-Identificação',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 82 em 23.566,66 .',
    'FICHA: 82',
    'CÓDIGO LOCAL: 040404 FUNDEB',
    'FUNCIONAL: 12.361.5070.2061.0000 Rem. dos Profissionais da Educação Básica Ensino Fundamental FUNDEB 70%',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA DECORRENTE DE OPERAÇÃO ENTRE ORGÃOS, FUNDOS',
    'FONTE STN: 1.540 Transferências do FUNDEB',
    'COMPL. FONTE STN: 1070 1070-Identificação',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 84 em 66.904,71 .',
    'FICHA: 84',
    'CÓDIGO LOCAL: 040404 FUNDEB',
    'FUNCIONAL: 12.365.5070.2062.0000 Rem. dos Profissionais da Educação Básica Ensino Infantil FUNDEB 70%',
    'NATUREZA: 3.1.90.00.00 APLICAÇÕES DIRETAS',
    'FONTE STN: 1.540 Transferências do FUNDEB',
    'COMPL. FONTE STN: 1070 1070-Identificação',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 85 em 53.674,84 .',
    'FICHA: 85',
    'CÓDIGO LOCAL: 040404 FUNDEB',
    'FUNCIONAL: 12.365.5070.2062.0000 Rem. dos Profissionais da Educação Básica Ensino Infantil FUNDEB 70%',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA DECORRENTE DE OPERAÇÃO ENTRE ORGÃOS, FUNDOS',
    'FONTE GRUPO: 1 Recursos do Exercício Corrente',
    'FONTE CÓDIGO: 540 Transferências do FUNDEB',
    'VÍNCULO GRUPO: 200 EDUCAÇÃO',
    // Quebra de página 1 -> 2 no meio da Ficha 85
    'PREFEITURA MUNICIPAL DE TORIXOREU',
    'RUA XV DE NOVEMBRO, 16',
    '03503646/0001-80 Exercício: 2026',
    'Inconsistência de Saldo das Fichas Pag 02 de 02',
    'VÍNCULO CÓDIGO: 000 EDUCAÇÃO',
    'FONTE STN: 1.540 Transferências do FUNDEB',
    'COMPL. FONTE STN: 1070 1070-Identificação',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 86 em 16.160,53 .',
    'FICHA: 86',
    'CÓDIGO LOCAL: 040404 FUNDEB',
    'FUNCIONAL: 12.365.5070.2063.0000 Manutencao e Encargos do FUNDEB - Infantil 30%',
    'NATUREZA: 3.1.90.00.00 APLICAÇÕES DIRETAS',
    'FONTE STN: 1.540 Transferências do FUNDEB',
    'COMPL. FONTE STN: 0 0000-Não se Aplica',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 105 em 11.323,62 .',
    'FICHA: 105',
    'CÓDIGO LOCAL: 050502 DEPARTAMENTO DE VIACAO',
    'FUNCIONAL: 26.782.4020.2011.0000 Manutençao das Atividades das Secretarias de Viação e Obras',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA',
    'FONTE STN: 1.500 Recursos não Vinculados',
    'COMPL. FONTE STN: 0 0000-Não se Aplica',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 127 em 26.361,41 .',
    'FICHA: 127',
    'CÓDIGO LOCAL: 060601 FUNDO MUNICIPAL DE SAUDE',
    'FUNCIONAL: 10.301.6010.2035.0000 Manutencao do Posto de Saude',
    'NATUREZA: 3.1.90.00.00 APLICAÇÕES DIRETAS',
    'FONTE STN: 1.500 Recursos não Vinculados',
    'COMPL. FONTE STN: 1002 1002-Identificação',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 129 em 20.784,44 .',
    'FICHA: 129',
    'CÓDIGO LOCAL: 060601 FUNDO MUNICIPAL DE SAUDE',
    'FUNCIONAL: 10.301.6010.2035.0000 Manutencao do Posto de Saude',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA',
    'FONTE STN: 1.500 Recursos não Vinculados',
    'COMPL. FONTE STN: 1002 1002-Identificação',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 138 em 21.140,38 .',
    'FICHA: 138',
    'CÓDIGO LOCAL: 060601 FUNDO MUNICIPAL DE SAUDE',
    'FUNCIONAL: 10.301.6010.2036.0000 Programa Agente Comunitario de Saude - PACS',
    // Quebra de página 2 -> 3 no meio da Ficha 138
    'PREFEITURA MUNICIPAL DE TORIXOREU',
    'RUA XV DE NOVEMBRO, 16',
    '03503646/0001-80 Exercício: 2026',
    'Inconsistência de Saldo das Fichas Pag 03 de 03',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA',
    'FONTE GRUPO: 1 Recursos do Exercício Corrente',
    'FONTE CÓDIGO: 605 Assistência financeira',
    'FONTE STN: 1.605 Assistência financeira',
    'COMPL. FONTE STN: 0 0000-Não se Aplica',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 328 em 3.887,92 .',
    'FICHA: 328',
    'CÓDIGO LOCAL: 151501 GABINETE DO SECRETARIO',
    'FUNCIONAL: 04.122.3010.2080.0000 Manutenção das Atividades da Secretaria de Tributos e Arrecadação',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA',
    'FONTE STN: 1.500 Recursos não Vinculados',
    'COMPL. FONTE STN: 0 0000-Não se Aplica',
    'ERRO...:SALDO DA FICHA ATÉ A DATA DA INCORPORAÇÃO É INSUFICIENTE.',
    'SOLUÇÃO:Suplemente a Ficha 338 em 9.491,45 .',
    'FICHA: 338',
    'CÓDIGO LOCAL: 171701 GABINETE DO SECRETARIO',
    'FUNCIONAL: 15.451.4030.2008.0000 Manutenção dos Serviços de Limpeza',
    'NATUREZA: 3.1.91.00.00 APLICAÇÃO DIRETA',
    'FONTE STN: 1.500 Recursos não Vinculados',
    'COMPL. FONTE STN: 0 0000-Não se Aplica',
  ];

  it('detecta corretamente o formato Inconsistência de Saldo das Fichas', () => {
    expect(isInconsistenciaFolhaFormat(sampleLines)).toBe(true);
  });

  it('extrai todas as 12 fichas, valores exatos e fontes mesmo com quebras de página', () => {
    const doc = parseInconsistenciaFolhaLines(sampleLines, 3);
    expect(doc.municipio).toBe('PREFEITURA MUNICIPAL DE TORIXOREU');
    expect(doc.exercicio).toBe(2026);
    expect(doc.itens).toHaveLength(12);
    expect(doc.totalSuplementar).toBeCloseTo(337029.23, 2);

    const byFicha = new Map(doc.itens.map((i) => [i.ficha, i]));
    expect(byFicha.get('070')?.valorSuplementar).toBe(41504.9);
    expect(byFicha.get('070')?.fonteResumo).toBe('1.500.1001');

    // Ficha 85 quebrada entre pág 1 e pág 2
    expect(byFicha.get('085')?.valorSuplementar).toBe(53674.84);
    expect(byFicha.get('085')?.fonteResumo).toBe('1.540.1070');

    // Ficha 138 quebrada entre pág 2 e pág 3
    expect(byFicha.get('138')?.valorSuplementar).toBe(21140.38);
    expect(byFicha.get('138')?.natureza).toBe('3.1.91.00.00');
    expect(byFicha.get('138')?.fonteResumo).toBe('1.605');

    expect(byFicha.get('338')?.valorSuplementar).toBe(9491.45);
    expect(byFicha.get('338')?.fonteResumo).toBe('1.500');
  });
});
