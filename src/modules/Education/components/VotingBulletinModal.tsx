import React, { useMemo } from 'react';
import { Printer, X, ShieldCheck, Award, CheckCircle2, FileText } from 'lucide-react';
import { Election, SchoolElectionStats, SchoolUnit } from '../types/voting';
import {
  buildBulletinSections,
  buildVerificationCode,
  buildVotingBulletinPrintHtml,
  getElectionStatusMeta
} from '../utils/votingBulletinPrint';

interface VotingBulletinModalProps {
  isOpen: boolean;
  onClose: () => void;
  school: SchoolUnit | null;
  election: Election | null;
  stats: SchoolElectionStats;
  institutionName?: string;
  institutionLogoUrl?: string;
}

export const VotingBulletinModal: React.FC<VotingBulletinModalProps> = ({
  isOpen,
  onClose,
  school,
  election,
  stats,
  institutionName,
  institutionLogoUrl
}) => {
  const issuedAt = useMemo(() => new Date(), [isOpen, stats.totalVotes]);
  const sections = useMemo(() => buildBulletinSections(stats), [stats]);

  if (!isOpen) return null;

  const statusMeta = getElectionStatusMeta(election?.status);
  const schoolName = school?.name || stats.schoolName || 'Unidade Escolar';
  const schoolCode = school?.code || 'ESC-001';
  const municipalityTitle = (institutionName || 'PREFEITURA MUNICIPAL').toUpperCase();
  const logoSrc = institutionLogoUrl || '/brasao-municipio.png';
  const verificationCode = buildVerificationCode(schoolCode, stats);
  const formattedDate = issuedAt.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const formattedTime = issuedAt.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const validPct =
    stats.totalVotes > 0 ? Math.round((stats.validVotes / stats.totalVotes) * 1000) / 10 : 0;
  const blankPct =
    stats.totalVotes > 0 ? Math.round((stats.blankVotes / stats.totalVotes) * 1000) / 10 : 0;
  const nullPct =
    stats.totalVotes > 0 ? Math.round((stats.nullVotes / stats.totalVotes) * 1000) / 10 : 0;
  const isClosed = election?.status === 'closed';

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=940,height=1120');
    if (!printWindow) {
      window.print();
      return;
    }

    const absoluteLogoUrl =
      logoSrc.startsWith('http') || logoSrc.startsWith('data:')
        ? logoSrc
        : `${window.location.origin}${logoSrc.startsWith('/') ? '' : '/'}${logoSrc}`;

    const html = buildVotingBulletinPrintHtml({
      school,
      election,
      stats,
      sections,
      statusMeta,
      schoolName,
      schoolCode,
      municipalityTitle,
      absoluteLogoUrl,
      verificationCode,
      formattedDate,
      formattedTime,
      validPct,
      blankPct,
      nullPct,
      isClosed
    });

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-[200] bg-neutral-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="bg-white text-neutral-900 w-full max-w-4xl rounded-3xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[94vh] print:max-h-none print:shadow-none print:border-none print:rounded-none">
        {/* Barra Superior de Ações (Oculta na impressão) */}
        <div className="px-5 py-3.5 bg-neutral-900 text-white flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <FileText size={16} />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-black truncate">Boletim Oficial da Urna</h4>
              <p className="text-[11px] text-neutral-400 truncate">
                {schoolName} • Formato A4 pronto para impressão
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              <Printer size={15} />
              Imprimir / Salvar PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              title="Fechar pré-visualização"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Corpo da Folha A4 */}
        <div className="p-5 sm:p-8 md:p-10 overflow-y-auto bg-neutral-100/80 print:p-0 print:bg-white">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 sm:p-8 space-y-6 max-w-[794px] mx-auto print:border-none print:shadow-none print:rounded-none print:p-0">
            <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-800 via-emerald-600 to-teal-500" />

            {/* Cabeçalho Oficial */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-200">
              <div className="flex items-center gap-3.5">
                <img
                  src={logoSrc}
                  alt="Brasão do Município"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-14 h-14 object-contain shrink-0"
                />
                <div>
                  <p className="text-[11px] font-extrabold tracking-widest text-neutral-600 uppercase">
                    {municipalityTitle}
                  </p>
                  <p className="text-sm font-black text-emerald-800 tracking-tight">
                    SECRETARIA MUNICIPAL DE EDUCAÇÃO
                  </p>
                  <p className="text-[11px] font-medium text-neutral-500">
                    Processo Democrático de Escolha de Gestores Escolares
                  </p>
                </div>
              </div>

              <div className="sm:text-right space-y-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${statusMeta.badgeClass}`}
                >
                  <ShieldCheck size={12} />
                  {statusMeta.shortLabel}
                </span>
                <p className="font-mono text-[11px] font-bold text-neutral-500">
                  Cód: {verificationCode}
                </p>
              </div>
            </div>

            {/* Título Central */}
            <div className="text-center space-y-1">
              <h2 className="text-xl font-black tracking-[0.12em] text-neutral-900 uppercase">
                Boletim Oficial da Urna
              </h2>
              <p className="text-xs font-semibold text-neutral-500">
                {election?.title || 'Eleição de Diretores e Coordenadores Escolares'}
              </p>
            </div>

            {/* Dados da Unidade e Emissão */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 block">
                  Unidade Escolar
                </span>
                <span className="text-sm font-bold text-neutral-900">
                  {schoolName} {school?.category ? `(${school.category})` : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 block">
                  Código da Urna / Unidade
                </span>
                <span className="text-sm font-bold font-mono text-neutral-900">{schoolCode}</span>
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 block">
                  Endereço
                </span>
                <span className="text-xs font-semibold text-neutral-700">
                  {school?.address || 'Rede Municipal de Ensino'}
                  {school?.neighborhood ? ` • ${school.neighborhood}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 block">
                  Data e Hora da Emissão
                </span>
                <span className="text-xs font-semibold text-neutral-700">
                  {formattedDate} às {formattedTime}
                </span>
              </div>
            </div>

            {/* Resumo Numérico da Urna (sem distribuição de participação) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 block">
                  Total de Votos
                </span>
                <span className="text-2xl font-black text-emerald-700 block mt-0.5">
                  {stats.totalVotes}
                </span>
                <span className="text-[10px] font-semibold text-emerald-700/80">
                  Computados na urna
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-neutral-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 block">
                  Votos Válidos
                </span>
                <span className="text-2xl font-black text-neutral-900 block mt-0.5">
                  {stats.validVotes}
                </span>
                <span className="text-[10px] font-semibold text-neutral-500">
                  {validPct.toFixed(1).replace('.', ',')}% do total
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-neutral-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 block">
                  Votos em Branco
                </span>
                <span className="text-2xl font-black text-neutral-900 block mt-0.5">
                  {stats.blankVotes}
                </span>
                <span className="text-[10px] font-semibold text-neutral-500">
                  {blankPct.toFixed(1).replace('.', ',')}% do total
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-neutral-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 block">
                  Votos Nulos
                </span>
                <span className="text-2xl font-black text-neutral-900 block mt-0.5">
                  {stats.nullVotes}
                </span>
                <span className="text-[10px] font-semibold text-neutral-500">
                  {nullPct.toFixed(1).replace('.', ',')}% do total
                </span>
              </div>
            </div>

            {/* Tabelas de Apuração por Cargo */}
            {sections.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-neutral-300 rounded-xl text-sm text-neutral-500">
                Nenhuma chapa ou candidato cadastrado para esta unidade escolar.
              </div>
            ) : (
              <div className="space-y-5">
                {sections.map(section => (
                  <div key={section.title} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-1 h-4 rounded-full bg-emerald-600" />
                      <h3 className="text-xs font-black uppercase tracking-wider text-neutral-900">
                        {section.title}
                      </h3>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-neutral-300">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-neutral-900 text-white text-[10px] font-black uppercase tracking-wider">
                            <th className="py-2.5 px-3 text-center w-12">Pos.</th>
                            <th className="py-2.5 px-3">Chapa / Candidato(a)</th>
                            <th className="py-2.5 px-2.5 text-center w-16">SIM</th>
                            <th className="py-2.5 px-2.5 text-center w-16">NÃO</th>
                            <th className="py-2.5 px-2.5 text-center w-20">Brancos</th>
                            <th className="py-2.5 px-3 text-right w-24">Aprovação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 text-xs">
                          {section.items.map((cand, idx) => {
                            const isLeader = idx === 0 && cand.votes > 0;
                            const yesVotes = cand.yesVotes ?? cand.votes;
                            const noVotes = cand.noVotes ?? 0;
                            const blankVotes = cand.blankVotes ?? 0;
                            const pct = Number.isFinite(cand.percentage) ? cand.percentage : 0;

                            return (
                              <tr
                                key={cand.candidateId}
                                className={isLeader ? 'bg-emerald-50/70' : 'bg-white'}
                              >
                                <td className="py-3 px-3 text-center">
                                  <span
                                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-black ${
                                      isLeader
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-neutral-200 text-neutral-700'
                                    }`}
                                  >
                                    {idx + 1}º
                                  </span>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-800 font-mono text-[10px] font-black">
                                      Nº {cand.candidateNumber}
                                    </span>
                                    <span className="font-black text-neutral-900">
                                      {cand.candidateName}
                                    </span>
                                    {isLeader && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider">
                                        <Award size={10} />
                                        {isClosed ? 'Eleito(a)' : 'Liderando'}
                                      </span>
                                    )}
                                  </div>
                                  {cand.viceName && (
                                    <p className="text-[11px] text-neutral-500 mt-0.5">
                                      Vice: {cand.viceName}
                                    </p>
                                  )}
                                  <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden mt-2">
                                    <div
                                      className={`h-full rounded-full ${
                                        isLeader ? 'bg-emerald-600' : 'bg-neutral-500'
                                      }`}
                                      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                                    />
                                  </div>
                                </td>
                                <td className="py-3 px-2.5 text-center font-mono font-black text-emerald-700 text-sm">
                                  {yesVotes}
                                </td>
                                <td className="py-3 px-2.5 text-center font-mono font-black text-rose-700 text-sm">
                                  {noVotes}
                                </td>
                                <td className="py-3 px-2.5 text-center font-mono font-bold text-neutral-600 text-sm">
                                  {blankVotes}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-black text-neutral-900 text-sm">
                                  {pct.toFixed(1).replace('.', ',')}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Termo de Conferência e Assinaturas */}
            <div className="p-4 sm:p-5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-6">
              <div>
                <h4 className="text-[10px] font-black uppercase tracking-wider text-neutral-700 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Termo de Conferência e Autenticidade
                </h4>
                <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed text-justify">
                  Certificamos que os quantitativos apresentados neste Boletim Oficial da Urna
                  correspondem integralmente à apuração registrada no sistema eletrônico de votação
                  escolar da unidade acima identificada, com proteção contra duplicidade de voto por
                  CPF.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6">
                <div className="text-center">
                  <div className="border-t border-neutral-500 mb-1.5" />
                  <p className="text-[11px] font-bold text-neutral-900">
                    Presidente da Comissão Eleitoral
                  </p>
                  <p className="text-[10px] text-neutral-500">Assinatura e Matrícula / CPF</p>
                </div>
                <div className="text-center">
                  <div className="border-t border-neutral-500 mb-1.5" />
                  <p className="text-[11px] font-bold text-neutral-900">
                    Mesário(a) / Secretário(a)
                  </p>
                  <p className="text-[10px] text-neutral-500">Assinatura e Matrícula / CPF</p>
                </div>
                <div className="text-center">
                  <div className="border-t border-neutral-500 mb-1.5" />
                  <p className="text-[11px] font-bold text-neutral-900">
                    Fiscal / Representante Escolar
                  </p>
                  <p className="text-[10px] text-neutral-500">Assinatura e Matrícula / CPF</p>
                </div>
              </div>
            </div>

            {/* Rodapé */}
            <div className="pt-3 border-t border-neutral-200 flex flex-col sm:flex-row justify-between items-center gap-2 text-[10px] text-neutral-500">
              <span>Gestão 360 • Sistema Oficial de Eleição Escolar</span>
              <span className="font-mono font-bold text-neutral-700">
                Autenticidade: {verificationCode} • {formattedDate} {formattedTime}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
