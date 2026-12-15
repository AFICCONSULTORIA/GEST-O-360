import React, { useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { FileText, FileSpreadsheet, Trophy, Target, AlertCircle, School, Calendar, ClipboardCheck, TrendingUp, BookOpen } from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import { PremiacoesBundle } from '../types';
import { exportReportToExcel, exportReportToPdf, ReportKey } from '../exportReports';

interface RelatoriosGerenciaisProps {
  bundle: PremiacoesBundle;
  institutionName: string;
}

const REPORTS_LIST: Array<{
  key: ReportKey;
  title: string;
  desc: string;
  icon: React.FC<{ size?: number; className?: string }>;
  highlight?: boolean;
}> = [
  { key: 'rumo_ao_ouro', title: '8. Relatório do Projeto Rumo ao Ouro', desc: 'Situação consolidada dos 4 selos prioritários (MEC Alfabetização, EducAção MT, Alfabetiza MT e UNICEF).', icon: Trophy, highlight: true },
  { key: 'geral_premiacoes', title: '1. Relatório Geral de Premiações', desc: 'Panorama completo de todas as premiações, selos, menções honrosas e programas monitorados.', icon: BookOpen },
  { key: 'metas_alcancadas', title: '2. Relatório de Metas Alcançadas', desc: 'Lista de requisitos e critérios já concluídos pela Secretaria de Educação.', icon: Target },
  { key: 'metas_pendentes', title: '3. Relatório de Metas Pendentes', desc: 'Requisitos em aberto ou em andamento com prazos e responsáveis.', icon: AlertCircle },
  { key: 'documentacao_faltante', title: '4. Relatório de Documentação Faltante', desc: 'Mapeamento dos requisitos que exigem documento comprobatório ainda não anexado.', icon: FileText },
  { key: 'desempenho_escolas', title: '5. Relatório de Desempenho das Escolas', desc: 'Comparativo de alfabetização, Português, Matemática, IDEB e frequência por unidade escolar.', icon: School },
  { key: 'evolucao_alfabetizacao', title: '6. Relatório de Evolução da Alfabetização', desc: 'Indicadores de alfabetização, ICA, 2º ano e proficiência.', icon: TrendingUp },
  { key: 'evolucao_indicadores', title: '7. Relatório de Evolução dos Indicadores', desc: 'Série histórica completa de todas as medições registradas nos indicadores.', icon: TrendingUp },
  { key: 'acoes_realizadas', title: '9. Relatório de Ações Realizadas', desc: 'Status, progresso e responsáveis pelas tarefas do Plano de Ação.', icon: ClipboardCheck },
  { key: 'prazos_responsabilidades', title: '10. Relatório de Prazos e Responsabilidades', desc: 'Agenda cronológica de inscrições, provas, entregas e reuniões.', icon: Calendar }
];

export const RelatoriosGerenciais: React.FC<RelatoriosGerenciaisProps> = ({
  bundle,
  institutionName
}) => {
  const [exporting, setExporting] = useState<string | null>(null);

  const handleExport = async (key: ReportKey, format: 'pdf' | 'excel') => {
    setExporting(`${key}_${format}`);
    try {
      if (format === 'pdf') {
        exportReportToPdf(key, bundle, institutionName);
      } else {
        await exportReportToExcel(key, bundle, institutionName);
      }
      showToast(`Relatório exportado em ${format.toUpperCase()} com sucesso.`, 'success');
    } catch (err) {
      showToast(`Erro ao exportar relatório: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {REPORTS_LIST.map(rep => {
        const Icon = rep.icon;
        return (
          <div
            key={rep.key}
            className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 shadow-xs ${
              rep.highlight
                ? 'bg-gradient-to-br from-amber-50 to-white dark:from-amber-950/30 dark:to-slate-900 border-amber-300 dark:border-amber-800'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl shrink-0 ${
                rep.highlight
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
              }`}>
                <Icon size={18} />
              </div>
              <div>
                <h4 className="font-black text-sm text-slate-900 dark:text-white font-['Montserrat']">{rep.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{rep.desc}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exporting === `${rep.key}_pdf`}
                onClick={() => handleExport(rep.key, 'pdf')}
                className="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
              >
                <FileText size={14} /> Exportar PDF
              </button>
              <button
                type="button"
                disabled={exporting === `${rep.key}_excel`}
                onClick={() => handleExport(rep.key, 'excel')}
                className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
              >
                <FileSpreadsheet size={14} /> Exportar Excel
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
