import { jsPDF } from 'jspdf';
import type { Premiacao, PremiacoesBundle } from '../types';
import { calculatePremiacaoProgress } from '../premiacoesService';
import { getGuiaPrograma } from './index';

const STATUS_TXT: Record<string, string> = {
  pendente: 'A FAZER',
  em_andamento: 'EM ANDAMENTO',
  concluido: 'CONCLUÍDO',
  nao_aplicavel: 'NÃO SE APLICA'
};

/**
 * Gera o "Dossiê de Comprovação" de uma premiação/condicionalidade:
 * índice passo a passo com situação e links clicáveis para cada arquivo juntado.
 */
export function exportDossiePdf(premiacao: Premiacao, bundle: PremiacoesBundle, institutionName: string): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  const maxW = pageW - margin * 2;
  let y = margin;

  const ensureSpace = (h: number) => {
    if (y + h > pageH - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const writeLines = (text: string, size: number, style: 'normal' | 'bold' = 'normal', indent = 0) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(text, maxW - indent) as string[];
    lines.forEach(line => {
      ensureSpace(size * 0.5);
      doc.text(line, margin + indent, y);
      y += size * 0.45;
    });
  };

  const guia = getGuiaPrograma(premiacao.codigo);
  const progress = calculatePremiacaoProgress(premiacao.id, bundle.requisitos, bundle.documentos);
  const passos = bundle.requisitos.filter(r => r.premiacao_id === premiacao.id);

  writeLines(institutionName.toUpperCase(), 9, 'bold');
  writeLines('Dossiê de Comprovação', 16, 'bold');
  writeLines(premiacao.nome, 12, 'bold');
  y += 1;
  writeLines(
    `Emitido em ${new Date().toLocaleString('pt-BR')} • ${progress.requisitosConcluidos} de ${progress.requisitosAplicaveis} passos concluídos (${progress.percentualPreparacao}%)`,
    9
  );
  if (guia) {
    writeLines(`Base legal: ${guia.baseLegal}`, 9);
    writeLines(`Onde comprovar: ${guia.ondeComprovar}`, 9);
  }
  y += 3;

  passos.forEach((passo, idx) => {
    ensureSpace(14);
    doc.setDrawColor(220);
    doc.line(margin, y, pageW - margin, y);
    y += 5;
    writeLines(`${idx + 1}. ${passo.titulo}`, 10, 'bold');
    writeLines(
      `Situação: ${STATUS_TXT[passo.status] || passo.status}${passo.responsavel_nome ? ` • Responsável: ${passo.responsavel_nome}` : ''}${passo.prazo ? ` • Prazo: ${new Date(`${passo.prazo}T00:00:00`).toLocaleDateString('pt-BR')}` : ''}`,
      8.5,
      'normal',
      4
    );
    if (passo.status === 'nao_aplicavel' && passo.justificativa_nao_aplicavel) {
      writeLines(`Justificativa: ${passo.justificativa_nao_aplicavel}`, 8.5, 'normal', 4);
    }

    const arquivos = bundle.documentos.filter(d => d.requisito_id === passo.id && d.situacao_validacao !== 'rejeitado');
    if (arquivos.length === 0) {
      writeLines(passo.exige_documento && passo.status !== 'nao_aplicavel' ? 'PENDENTE: nenhum arquivo juntado' : 'Sem arquivos', 8.5, 'normal', 4);
    }
    arquivos.forEach(arq => {
      ensureSpace(5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const label = `• ${arq.nome}`.slice(0, 110);
      if (arq.arquivo_url) {
        doc.setTextColor(37, 99, 235);
        doc.textWithLink(label, margin + 4, y, { url: arq.arquivo_url });
        doc.setTextColor(0, 0, 0);
      } else {
        doc.text(label, margin + 4, y);
      }
      y += 4;
    });
    y += 2;
  });

  const safeName = (premiacao.sigla || premiacao.codigo).replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Dossie_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`);
}
