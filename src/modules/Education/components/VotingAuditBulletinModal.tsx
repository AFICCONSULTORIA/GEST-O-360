import React, { useMemo } from 'react';
import { Printer, X, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Election, SchoolUnit, VoteRecord } from '../types/voting';
import {
  buildAuditSummary,
  buildAuditVerificationCode,
  buildVotingAuditPrintHtml,
  getElectionStatusMeta,
  resolveVoteChoiceLabel
} from '../utils/votingAuditPrint';

interface VotingAuditBulletinModalProps {
  isOpen: boolean;
  onClose: () => void;
  school: SchoolUnit | null;
  election: Election | null;
  votes: VoteRecord[];
  institutionName?: string;
  institutionLogoUrl?: string;
  filterQuery?: string;
}

export const VotingAuditBulletinModal: React.FC<VotingAuditBulletinModalProps> = ({
  isOpen,
  onClose,
  school,
  election,
  votes,
  institutionName,
  institutionLogoUrl,
  filterQuery
}) => {
  const issuedAt = useMemo(() => new Date(), [isOpen, votes.length]);
  const sortedVotes = useMemo(
    () =>
      [...votes].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      ),
    [votes]
  );
  const summary = useMemo(() => buildAuditSummary(sortedVotes), [sortedVotes]);

  if (!isOpen) return null;

  const statusMeta = getElectionStatusMeta(election?.status);
  const schoolName = school?.name || 'Unidade Escolar';
  const schoolCode = school?.code || 'ESC-001';
  const municipalityTitle = (institutionName || 'PREFEITURA MUNICIPAL').toUpperCase();
  const logoSrc = institutionLogoUrl || '/brasao-municipio.png';
  const verificationCode = buildAuditVerificationCode(
    schoolCode,
    school?.id || 'school',
    sortedVotes
  );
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

    const html = buildVotingAuditPrintHtml({
      school,
      election,
      votes: sortedVotes,
      summary,
      statusMeta,
      schoolName,
      schoolCode,
      municipalityTitle,
      absoluteLogoUrl,
      verificationCode,
      formattedDate,
      formattedTime,
      filterQuery
    });

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-[200] bg-neutral-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="bg-white text-neutral-900 w-full max-w-5xl rounded-3xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[94vh] print:max-h-none print:shadow-none print:border-none print:rounded-none">
        {/* Barra Superior de Ações */}
        <div className="px-5 py-3.5 bg-neutral-900 text-white flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck size={16} />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-black truncate">Boletim Oficial de Auditoria</h4>
              <p className="text-[11px] text-neutral-400 truncate">
                {schoolName} • {summary.totalRecords} registro(s) para conferência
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

        {/* Folha A4 */}
        <div className="p-5 sm:p-8 overflow-y-auto bg-neutral-100/80 print:p-0 print:bg-white">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 sm:p-8 space-y-5 max-w-[860px] mx-auto print:border-none print:shadow-none print:rounded-none print:p-0">
            <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-neutral-900 via-emerald-700 to-emerald-500" />

            {/* Cabeçalho */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-neutral-200">
              <div className="flex items-center gap-3.5">
                <img
                  src={logoSrc}
                  alt="Brasão do Município"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-12 h-12 object-contain shrink-0"
                />
                <div>
                  <p className="text-[11px] font-extrabold tracking-widest text-neutral-600 uppercase">
                    {municipalityTitle}
                  </p>
                  <p className="text-sm font-black text-emerald-800 tracking-tight">
                    SECRETARIA MUNICIPAL DE EDUCAÇÃO
                  </p>
                  <p className="text-[11px] font-medium text-neutral-500">
                    Auditoria Eleitoral e Conferência de Comprovantes (LGPD)
                  </p>
                </div>
              </div>

              <div className="sm:text-right space-y-1">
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

            {/* Título */}
            <div className="text-center space-y-1">
              <h2 className="text-lg sm:text-xl font-black tracking-[0.1em] text-neutral-900 uppercase">
                Boletim Oficial de Auditoria da Urna
              </h2>
              <p className="text-xs font-semibold text-neutral-500">
                {election?.title || 'Eleição de Diretores e Coordenadores Escolares'}
              </p>
            </div>

            {/* Metadados */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/80">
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
                  Integridade Anti-Duplicidade
                </span>
                <span className="text-xs font-bold text-emerald-700">
                  {summary.duplicates === 0
                    ? 'Íntegra (0 duplicidades detectadas)'
                    : `${summary.duplicates} duplicidade(s) detectada(s)`}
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

            {/* KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 block">
                  Votos Auditados
                </span>
                <span className="text-2xl font-black text-emerald-700 block mt-0.5">
                  {summary.totalRecords}
                </span>
                <span className="text-[10px] font-semibold text-emerald-700/80">
                  Registros listados
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-neutral-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 block">
                  CPFs Únicos
                </span>
                <span className="text-2xl font-black text-neutral-900 block mt-0.5">
                  {summary.uniqueCpfs}
                </span>
                <span className="text-[10px] font-semibold text-neutral-500">
                  Eleitores distintos
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-neutral-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 block">
                  Duplicidades
                </span>
                <span className="text-2xl font-black text-neutral-900 block mt-0.5">
                  {summary.duplicates}
                </span>
                <span className="text-[10px] font-semibold text-neutral-500">
                  {summary.duplicates === 0 ? 'Trava CPF íntegra' : 'Verificar registros'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-neutral-200">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 block">
                  Janela de Votação
                </span>
                <span className="text-xs font-black text-neutral-900 block mt-1.5">
                  {summary.firstVoteAt}
                </span>
                <span className="text-[10px] font-semibold text-neutral-500 block mt-1">
                  Último: {summary.lastVoteAt}
                </span>
              </div>
            </div>

            {/* Tabela Cronológica */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 rounded-full bg-emerald-600" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-neutral-900">
                    Registro Cronológico de Votos e Recibos
                  </h3>
                </div>
                {filterQuery && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
                    Filtro ativo: &quot;{filterQuery}&quot;
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-neutral-300">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-900 text-white text-[10px] font-black uppercase tracking-wider">
                      <th className="py-2 px-2.5 text-center w-10">#</th>
                      <th className="py-2 px-2.5">Data e Hora</th>
                      <th className="py-2 px-2.5">CPF (Mascarado)</th>
                      <th className="py-2 px-2.5">Nome do Eleitor</th>
                      <th className="py-2 px-2 text-center">Diretor(a)</th>
                      <th className="py-2 px-2 text-center">Coordenador(a)</th>
                      <th className="py-2 px-2.5">Comprovante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {sortedVotes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-neutral-500">
                          Nenhum registro de voto encontrado para esta unidade escolar.
                        </td>
                      </tr>
                    ) : (
                      sortedVotes.map((v, idx) => {
                        const dirChoice =
                          v.directorVote || (v.candidateId === '__BRANCO__' ? 'branco' : 'sim');
                        const dirMeta = resolveVoteChoiceLabel(dirChoice);
                        const coordMeta = resolveVoteChoiceLabel(v.coordinatorVote);

                        return (
                          <tr key={v.id} className={idx % 2 === 1 ? 'bg-neutral-50' : 'bg-white'}>
                            <td className="py-2 px-2.5 text-center font-mono text-[11px] font-bold text-neutral-500">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-2.5 font-mono text-[11px] text-neutral-700 whitespace-nowrap">
                              {new Date(v.timestamp).toLocaleString('pt-BR')}
                            </td>
                            <td className="py-2 px-2.5 font-mono font-bold text-neutral-900 whitespace-nowrap">
                              {v.voterCpfMasked}
                            </td>
                            <td className="py-2 px-2.5 font-semibold text-neutral-800">
                              {v.voterName || 'Eleitor Identificado'}
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border ${dirMeta.badgeClass}`}
                              >
                                {dirMeta.label}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black ${
                                  v.coordinatorVote ? `border ${coordMeta.badgeClass}` : coordMeta.badgeClass
                                }`}
                              >
                                {coordMeta.label}
                              </span>
                            </td>
                            <td className="py-2 px-2.5 font-mono font-bold text-emerald-700 whitespace-nowrap">
                              {v.receiptCode}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Termo e Assinaturas */}
            <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-5">
              <div>
                <h4 className="text-[10px] font-black uppercase tracking-wider text-neutral-700 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Termo de Auditoria Eleitoral
                </h4>
                <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed text-justify">
                  Certificamos que os registros acima listados representam a relação de
                  comprovantes emitidos pela urna eletrônica desta unidade escolar, preservando o
                  mascaramento de CPF conforme a LGPD e a unicidade de voto por eleitor.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5">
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
                    Fiscal / Auditor(a) Escolar
                  </p>
                  <p className="text-[10px] text-neutral-500">Assinatura e Matrícula / CPF</p>
                </div>
              </div>
            </div>

            {/* Rodapé */}
            <div className="pt-3 border-t border-neutral-200 flex flex-col sm:flex-row justify-between items-center gap-2 text-[10px] text-neutral-500">
              <span>Gestão 360 • Boletim de Auditoria da Urna Escolar</span>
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
