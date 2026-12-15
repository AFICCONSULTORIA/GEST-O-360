import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { jsPDF } from 'jspdf';
import {
  AREA_INDICADOR_LABELS,
  CLASSIFICACAO_LABELS,
  ESFERA_LABELS,
  PRAZO_TIPOS_LABELS,
  PremiacoesBundle,
  STATUS_PREMIACAO_LABELS,
  TAREFA_SITUACAO_LABELS
} from './types';
import { calculatePremiacaoProgress } from './premiacoesService';

export type ReportKey =
  | 'geral_premiacoes'
  | 'metas_alcancadas'
  | 'metas_pendentes'
  | 'documentacao_faltante'
  | 'desempenho_escolas'
  | 'evolucao_alfabetizacao'
  | 'evolucao_indicadores'
  | 'rumo_ao_ouro'
  | 'acoes_realizadas'
  | 'prazos_responsabilidades';

export interface ReportTableData {
  title: string;
  subtitle: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}

export function buildReportData(
  reportKey: ReportKey,
  bundle: PremiacoesBundle
): ReportTableData {
  const { premiacoes, edicoes, requisitos, indicadores, historicoIndicadores, tarefas, documentos, escolasResultados, prazos } = bundle;

  switch (reportKey) {
    case 'geral_premiacoes':
      return {
        title: 'Relatório Geral de Premiações e Reconhecimentos',
        subtitle: `Total de ${premiacoes.length} registros monitorados`,
        columns: ['Código', 'Nome', 'Esfera', 'Classificação', 'Situação', 'Preparação (%)', 'Pontuação Oficial', 'Responsável'],
        rows: premiacoes.map(p => {
          const prog = calculatePremiacaoProgress(p.id, requisitos, documentos);
          const ed = edicoes.find(e => e.premiacao_id === p.id && e.ativa) || edicoes.find(e => e.premiacao_id === p.id);
          return [
            p.codigo,
            p.nome,
            ESFERA_LABELS[p.esfera],
            CLASSIFICACAO_LABELS[p.classificacao],
            STATUS_PREMIACAO_LABELS[p.status],
            `${prog.percentualPreparacao}%`,
            ed?.pontuacao_atual != null ? `${ed.pontuacao_atual}` : 'Não lançada',
            p.responsavel_nome || 'A definir'
          ];
        })
      };

    case 'metas_alcancadas':
      return {
        title: 'Relatório de Metas e Requisitos Alcançados',
        subtitle: 'Requisitos concluídos com sucesso no município',
        columns: ['Premiação', 'Código', 'Requisito', 'Eixo', 'Peso', 'Responsável'],
        rows: requisitos
          .filter(r => r.status === 'concluido')
          .map(r => {
            const p = premiacoes.find(pr => pr.id === r.premiacao_id);
            return [p?.sigla || p?.nome || '—', r.codigo || '—', r.titulo, r.eixo || '—', r.peso, r.responsavel_nome || '—'];
          })
      };

    case 'metas_pendentes':
      return {
        title: 'Relatório de Metas e Requisitos Pendentes',
        subtitle: 'Requisitos aplicáveis ainda não concluídos',
        columns: ['Premiação', 'Código', 'Requisito', 'Status', 'Prazo', 'Responsável'],
        rows: requisitos
          .filter(r => r.status === 'pendente' || r.status === 'em_andamento')
          .map(r => {
            const p = premiacoes.find(pr => pr.id === r.premiacao_id);
            return [p?.sigla || p?.nome || '—', r.codigo || '—', r.titulo, r.status, r.prazo || '—', r.responsavel_nome || 'A definir'];
          })
      };

    case 'documentacao_faltante':
      return {
        title: 'Relatório de Documentação Comprobatória Faltante',
        subtitle: 'Requisitos aplicáveis que exigem evidência e ainda não possuem documento válido',
        columns: ['Premiação', 'Código', 'Requisito', 'Eixo', 'Prazo', 'Responsável'],
        rows: requisitos
          .filter(r => r.status !== 'nao_aplicavel' && r.exige_documento)
          .filter(r => !documentos.some(d => d.requisito_id === r.id && d.situacao_validacao !== 'rejeitado'))
          .map(r => {
            const p = premiacoes.find(pr => pr.id === r.premiacao_id);
            return [p?.sigla || p?.nome || '—', r.codigo || '—', r.titulo, r.eixo || '—', r.prazo || '—', r.responsavel_nome || 'A definir'];
          })
      };

    case 'desempenho_escolas':
      return {
        title: 'Relatório de Desempenho das Escolas',
        subtitle: 'Resultados individuais por unidade escolar, ano, etapa e turma',
        columns: ['Escola', 'Diretor', 'Ano', 'Etapa', 'Alunos', 'Alfab. %', 'Port.', 'Mat.', 'IDEB', 'Freq. %'],
        rows: escolasResultados.map(sc => [
          sc.school_name,
          sc.diretor_nome || '—',
          sc.ano,
          `${sc.etapa} (${sc.turma})`,
          sc.qtd_estudantes ?? '—',
          sc.alfabetizacao_pct != null ? `${sc.alfabetizacao_pct}%` : '—',
          sc.portugues_nota ?? '—',
          sc.matematica_nota ?? '—',
          sc.ideb ?? '—',
          sc.frequencia_pct != null ? `${sc.frequencia_pct}%` : '—'
        ])
      };

    case 'evolucao_alfabetizacao': {
      const alfaInds = indicadores.filter(i => i.area === 'alfabetizacao');
      return {
        title: 'Relatório de Evolução da Alfabetização',
        subtitle: 'Indicadores de alfabetização, ICA e proficiência',
        columns: ['Código', 'Indicador', 'Valor Atual', 'Meta Desejada', 'Fonte', 'Última Atualização'],
        rows: alfaInds.map(i => [
          i.codigo,
          i.nome,
          i.valor_atual != null ? `${i.valor_atual} ${i.unidade || ''}` : (i.valor_qualitativo || 'Não lançado'),
          i.meta_desejada != null ? `${i.meta_desejada} ${i.unidade || ''}` : (i.meta_qualitativa || 'A definir'),
          i.fonte_dados || '—',
          i.ultima_atualizacao || '—'
        ])
      };
    }

    case 'evolucao_indicadores':
      return {
        title: 'Relatório de Evolução dos Indicadores Educacionais',
        subtitle: `Histórico de medições registradas (${historicoIndicadores.length} registros)`,
        columns: ['Data', 'Ano / Período', 'Indicador', 'Área', 'Valor Apurado', 'Registrado Por'],
        rows: historicoIndicadores.map(h => {
          const ind = indicadores.find(i => i.id === h.indicador_id);
          return [
            h.data_referencia,
            `${h.ano} ${h.periodo || ''}`.trim(),
            ind?.nome || 'Indicador',
            ind ? AREA_INDICADOR_LABELS[ind.area] : '—',
            h.valor_numerico != null ? `${h.valor_numerico} ${ind?.unidade || ''}` : (h.valor_qualitativo || '—'),
            h.registrado_por || '—'
          ];
        })
      };

    case 'rumo_ao_ouro':
      return {
        title: 'Relatório Estratégico — PROJETO RUMO AO OURO',
        subtitle: 'Monitoramento prioritário: Selo Alfabetização MEC, Selo EducAção MT, Alfabetiza MT e Selo UNICEF',
        columns: ['Premiação', 'Situação', 'Preparação', 'Pontuação Oficial', 'Meta Exigida', 'Concluídos', 'Pendentes', 'Docs Faltantes'],
        rows: premiacoes
          .filter(p => p.rumo_ao_ouro)
          .map(p => {
            const prog = calculatePremiacaoProgress(p.id, requisitos, documentos);
            const ed = edicoes.find(e => e.premiacao_id === p.id && e.ativa) || edicoes.find(e => e.premiacao_id === p.id);
            return [
              p.nome,
              STATUS_PREMIACAO_LABELS[p.status],
              `${prog.percentualPreparacao}%`,
              ed?.pontuacao_atual != null ? `${ed.pontuacao_atual}` : 'Não lançada',
              ed?.meta_numerica != null ? `${ed.meta_numerica} ${ed.meta_unidade || ''}` : 'Categoria OURO',
              prog.requisitosConcluidos,
              prog.requisitosPendentes,
              prog.documentosFaltantes
            ];
          })
      };

    case 'acoes_realizadas':
      return {
        title: 'Relatório de Ações Realizadas e Em Execução',
        subtitle: `Total de ${tarefas.length} tarefa(s) no Plano de Ação`,
        columns: ['Ação', 'Premiação', 'Escola / Setor', 'Responsável', 'Prazo', 'Situação', '%'],
        rows: tarefas.map(t => {
          const p = premiacoes.find(pr => pr.id === t.premiacao_id);
          return [
            t.nome,
            p?.sigla || 'Geral',
            t.escola_ou_setor || 'Secretaria',
            t.responsavel_nome || 'A definir',
            t.prazo_final || '—',
            TAREFA_SITUACAO_LABELS[t.situacao],
            `${t.percentual_conclusao}%`
          ];
        })
      };

    case 'prazos_responsabilidades':
      return {
        title: 'Relatório de Prazos e Responsabilidades',
        subtitle: `Calendário consolidado (${prazos.length} evento(s))`,
        columns: ['Data', 'Tipo', 'Evento / Prazo', 'Premiação', 'Responsável', 'Alertas', 'Status'],
        rows: prazos.map(pr => {
          const p = premiacoes.find(item => item.id === pr.premiacao_id);
          return [
            pr.data_evento,
            PRAZO_TIPOS_LABELS[pr.tipo_evento],
            pr.titulo,
            p?.sigla || 'Geral',
            pr.responsavel_nome || 'A definir',
            `${pr.alertas_dias.join('/')}d`,
            pr.concluido ? 'Concluído' : 'Pendente'
          ];
        })
      };
  }
}

export async function exportReportToExcel(
  reportKey: ReportKey,
  bundle: PremiacoesBundle,
  institutionName: string
): Promise<void> {
  const data = buildReportData(reportKey, bundle);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Relatório');

  sheet.addRow([institutionName || 'Secretaria Municipal de Educação']);
  sheet.addRow([data.title]);
  sheet.addRow([`${data.subtitle} — Gerado em ${new Date().toLocaleString('pt-BR')}`]);
  sheet.addRow([]);

  const headerRow = sheet.addRow(data.columns);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003B6F' } };

  data.rows.forEach(row => {
    sheet.addRow(row);
  });

  sheet.columns.forEach(col => {
    col.width = 22;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${reportKey}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportReportToPdf(
  reportKey: ReportKey,
  bundle: PremiacoesBundle,
  institutionName: string
): void {
  const data = buildReportData(reportKey, bundle);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(institutionName || 'Secretaria Municipal de Educação', 14, 14);

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(data.title, 14, 22);

  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`${data.subtitle} • Emitido em ${new Date().toLocaleString('pt-BR')}`, 14, 28);

  const startY = 35;
  const pageWidth = 270;
  const colWidth = pageWidth / Math.max(1, data.columns.length);
  let y = startY;

  const drawHeader = () => {
    doc.setFillColor(0, 59, 111);
    doc.rect(14, y, pageWidth, 7, 'F');
    doc.setTextColor(255);
    doc.setFontSize(8);
    data.columns.forEach((col, i) => {
      doc.text(String(col).slice(0, 24), 16 + i * colWidth, y + 4.8);
    });
    y += 9;
    doc.setTextColor(30, 41, 59);
  };

  drawHeader();

  if (data.rows.length === 0) {
    doc.setFontSize(9);
    doc.text('Nenhum registro encontrado para este relatório até o momento.', 14, y + 4);
  } else {
    data.rows.forEach((row, rIdx) => {
      if (y > 190) {
        doc.addPage();
        y = 16;
        drawHeader();
      }
      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(14, y - 4, pageWidth, 6.5, 'F');
      }
      doc.setFontSize(7.5);
      row.forEach((cell, cIdx) => {
        const text = String(cell ?? '—');
        doc.text(text.length > 28 ? `${text.slice(0, 27)}…` : text, 16 + cIdx * colWidth, y);
      });
      y += 6.5;
    });
  }

  doc.save(`${reportKey}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
