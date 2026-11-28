import { Election, SchoolUnit, VoteRecord } from '../types/voting';
import {
  BulletinStatusMeta,
  escapeHtml,
  getElectionStatusMeta
} from './votingBulletinPrint';

export interface AuditSummary {
  totalRecords: number;
  uniqueCpfs: number;
  duplicates: number;
  firstVoteAt: string;
  lastVoteAt: string;
}

export const buildAuditSummary = (votes: VoteRecord[]): AuditSummary => {
  const cpfCounts = new Map<string, number>();
  let minTs = Infinity;
  let maxTs = -Infinity;

  votes.forEach(v => {
    const key = v.voterCpfClean || v.voterCpfMasked || v.id;
    cpfCounts.set(key, (cpfCounts.get(key) || 0) + 1);
    const ts = new Date(v.timestamp).getTime();
    if (Number.isFinite(ts)) {
      if (ts < minTs) minTs = ts;
      if (ts > maxTs) maxTs = ts;
    }
  });

  let duplicates = 0;
  cpfCounts.forEach(count => {
    if (count > 1) duplicates += count - 1;
  });

  const formatShort = (ts: number) =>
    Number.isFinite(ts)
      ? new Date(ts).toLocaleString('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '—';

  return {
    totalRecords: votes.length,
    uniqueCpfs: cpfCounts.size,
    duplicates,
    firstVoteAt: formatShort(minTs),
    lastVoteAt: formatShort(maxTs)
  };
};

export const buildAuditVerificationCode = (
  schoolCode: string,
  schoolId: string,
  votes: VoteRecord[]
): string => {
  const raw = `${schoolCode}|${schoolId}|${votes.length}|${votes
    .map(v => `${v.receiptCode}:${v.voterCpfMasked}`)
    .join(',')}`;
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) {
    hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
  }
  const hex = hash.toString(16).toUpperCase().padStart(8, '0');
  const cleanCode = (schoolCode || 'ESC').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8);
  return `BA-${cleanCode}-${hex}`;
};

export const resolveVoteChoiceLabel = (choice?: string): {
  label: string;
  badgeClass: string;
  printClass: string;
} => {
  if (!choice) {
    return { label: '—', badgeClass: 'text-neutral-400', printClass: 'choice-empty' };
  }
  if (choice === 'sim') {
    return {
      label: 'SIM',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      printClass: 'choice-yes'
    };
  }
  if (choice === 'nao') {
    return {
      label: 'NÃO',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
      printClass: 'choice-no'
    };
  }
  return {
    label: 'BRANCO',
    badgeClass: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    printClass: 'choice-blank'
  };
};

interface PrintAuditBulletinParams {
  school: SchoolUnit | null;
  election: Election | null;
  votes: VoteRecord[];
  summary: AuditSummary;
  statusMeta: BulletinStatusMeta;
  schoolName: string;
  schoolCode: string;
  municipalityTitle: string;
  absoluteLogoUrl: string;
  verificationCode: string;
  formattedDate: string;
  formattedTime: string;
  filterQuery?: string;
}

export const buildVotingAuditPrintHtml = (params: PrintAuditBulletinParams): string => {
  const {
    school,
    election,
    votes,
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
  } = params;

  const sortedVotes = [...votes].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const rowsHtml =
    sortedVotes.length === 0
      ? `<tr><td colspan="7" class="empty-row">Nenhum registro de voto encontrado para esta unidade escolar.</td></tr>`
      : sortedVotes
          .map((v, index) => {
            const dirChoice = v.directorVote || (v.candidateId === '__BRANCO__' ? 'branco' : 'sim');
            const dirMeta = resolveVoteChoiceLabel(dirChoice);
            const coordMeta = resolveVoteChoiceLabel(v.coordinatorVote);
            const dt = new Date(v.timestamp).toLocaleString('pt-BR');

            return `
              <tr>
                <td class="col-seq">${index + 1}</td>
                <td class="col-dt">${escapeHtml(dt)}</td>
                <td class="col-cpf">${escapeHtml(v.voterCpfMasked)}</td>
                <td class="col-name">${escapeHtml(v.voterName || 'Eleitor Identificado')}</td>
                <td class="col-choice"><span class="choice-pill ${dirMeta.printClass}">${escapeHtml(dirMeta.label)}</span></td>
                <td class="col-choice"><span class="choice-pill ${coordMeta.printClass}">${escapeHtml(coordMeta.label)}</span></td>
                <td class="col-receipt">${escapeHtml(v.receiptCode)}</td>
              </tr>
            `;
          })
          .join('');

  const integrityLabel =
    summary.duplicates === 0
      ? 'Íntegra (0 duplicidades)'
      : `${summary.duplicates} duplicidade(s)`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Boletim de Auditoria - ${escapeHtml(schoolName)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 11mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; font-size: 10.5px; line-height: 1.4; }
    .sheet { width: 100%; max-width: 190mm; margin: 0 auto; }
    .top-bar { height: 5px; background: linear-gradient(90deg, #0f172a 0%, #065f46 55%, #059669 100%); border-radius: 3px; margin-bottom: 12px; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-bottom: 10px; border-bottom: 1.5px solid #cbd5e1; }
    .header-left { display: flex; align-items: center; gap: 12px; }
    .logo { width: 50px; height: 50px; object-fit: contain; }
    .org-title { font-size: 10.5px; font-weight: 800; letter-spacing: 0.06em; color: #334155; margin: 0; }
    .dept-title { font-size: 12.5px; font-weight: 900; color: #065f46; margin: 1px 0 0 0; }
    .doc-subtitle { font-size: 9.5px; color: #64748b; margin: 2px 0 0 0; font-weight: 600; }
    .header-right { text-align: right; }
    .doc-badge { display: inline-block; padding: 3.5px 10px; border-radius: 999px; font-size: 8.5px; font-weight: 800; letter-spacing: 0.05em; background: ${statusMeta.printBg}; color: ${statusMeta.printColor}; border: 1px solid ${statusMeta.printBorder}; }
    .doc-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 9px; font-weight: 700; color: #475569; margin-top: 4px; }
    .title-banner { text-align: center; margin: 12px 0 10px 0; }
    .title-banner h1 { margin: 0; font-size: 16px; font-weight: 900; letter-spacing: 0.08em; color: #0f172a; text-transform: uppercase; }
    .title-banner p { margin: 2px 0 0 0; font-size: 10.5px; color: #475569; font-weight: 600; }
    .info-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 7px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 12px; margin-bottom: 12px; }
    .info-item-label { font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
    .info-item-value { font-size: 11px; font-weight: 700; color: #0f172a; margin-top: 1px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; background: #ffffff; }
    .kpi-card.primary { background: #ecfdf5; border-color: #a7f3d0; }
    .kpi-label { font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .kpi-card.primary .kpi-label { color: #065f46; }
    .kpi-value { font-size: 16px; font-weight: 900; color: #0f172a; margin-top: 2px; line-height: 1.15; }
    .kpi-card.primary .kpi-value { color: #047857; }
    .kpi-sub { font-size: 8.5px; color: #64748b; margin-top: 2px; font-weight: 600; }
    .section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
    .section-title-wrap { display: flex; align-items: center; gap: 7px; }
    .section-accent { width: 4px; height: 14px; border-radius: 2px; background: #059669; display: inline-block; }
    .section-header h2 { margin: 0; font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; color: #0f172a; }
    .filter-note { font-size: 9px; font-weight: 700; color: #b45309; background: #fef3c7; border: 1px solid #fde68a; padding: 2px 8px; border-radius: 999px; }
    .audit-table { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; }
    .audit-table thead { display: table-header-group; }
    .audit-table thead th { background: #0f172a; color: #ffffff; font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; padding: 6px 7px; text-align: left; }
    .audit-table tbody tr { break-inside: avoid; page-break-inside: avoid; }
    .audit-table tbody tr:nth-child(even) { background: #f8fafc; }
    .audit-table tbody td { padding: 5.5px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; font-size: 9.5px; }
    .col-seq { text-align: center; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 700; color: #64748b; width: 32px; }
    .col-dt { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 9px; color: #334155; white-space: nowrap; }
    .col-cpf { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 800; color: #0f172a; white-space: nowrap; }
    .col-name { font-weight: 700; color: #0f172a; }
    .col-choice { text-align: center; white-space: nowrap; }
    .col-receipt { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 800; color: #047857; white-space: nowrap; }
    .choice-pill { display: inline-block; padding: 1.5px 6px; border-radius: 999px; font-size: 8px; font-weight: 800; }
    .choice-yes { background: #dcfce7; color: #166534; }
    .choice-no { background: #ffe4e6; color: #be123c; }
    .choice-blank { background: #e2e8f0; color: #334155; }
    .choice-empty { color: #94a3b8; }
    .empty-row { text-align: center; padding: 18px; color: #64748b; }
    .declaration-box { margin-top: 16px; padding: 11px 13px; border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; break-inside: avoid; page-break-inside: avoid; }
    .declaration-title { font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; margin: 0 0 4px 0; }
    .declaration-text { font-size: 9.5px; color: #475569; margin: 0; text-align: justify; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-top: 34px; break-inside: avoid; page-break-inside: avoid; }
    .sig-col { text-align: center; }
    .sig-line { border-top: 1px solid #334155; margin-bottom: 4px; }
    .sig-role { font-size: 9px; font-weight: 800; color: #0f172a; }
    .sig-sub { font-size: 8px; color: #64748b; }
    .footer { margin-top: 18px; padding-top: 7px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; font-size: 8.5px; color: #64748b; }
    .footer-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 700; color: #334155; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-bar"></div>
    <header class="header">
      <div class="header-left">
        <img src="${escapeHtml(absoluteLogoUrl)}" alt="Brasão" class="logo" onerror="this.style.display='none'" />
        <div>
          <p class="org-title">${escapeHtml(municipalityTitle)}</p>
          <p class="dept-title">SECRETARIA MUNICIPAL DE EDUCAÇÃO</p>
          <p class="doc-subtitle">Auditoria Eleitoral e Conferência de Comprovantes (LGPD)</p>
        </div>
      </div>
      <div class="header-right">
        <div class="doc-badge">${escapeHtml(statusMeta.label)}</div>
        <div class="doc-code">Código: ${escapeHtml(verificationCode)}</div>
      </div>
    </header>
    <div class="title-banner">
      <h1>Boletim Oficial de Auditoria da Urna</h1>
      <p>${escapeHtml(election?.title || 'Eleição de Diretores e Coordenadores Escolares')}</p>
    </div>
    <section class="info-grid">
      <div>
        <div class="info-item-label">Unidade Escolar</div>
        <div class="info-item-value">${escapeHtml(schoolName)} ${school?.category ? `(${escapeHtml(school.category)})` : ''}</div>
      </div>
      <div>
        <div class="info-item-label">Código da Urna / Unidade</div>
        <div class="info-item-value">${escapeHtml(schoolCode)}</div>
      </div>
      <div>
        <div class="info-item-label">Integridade Anti-Duplicidade</div>
        <div class="info-item-value">${escapeHtml(integrityLabel)}</div>
      </div>
      <div>
        <div class="info-item-label">Data e Hora da Emissão</div>
        <div class="info-item-value">${escapeHtml(formattedDate)} às ${escapeHtml(formattedTime)}</div>
      </div>
    </section>
    <section class="kpi-grid">
      <div class="kpi-card primary">
        <div class="kpi-label">Votos Auditados</div>
        <div class="kpi-value">${summary.totalRecords}</div>
        <div class="kpi-sub">Registros listados</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">CPFs Únicos</div>
        <div class="kpi-value">${summary.uniqueCpfs}</div>
        <div class="kpi-sub">Eleitores distintos</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Duplicidades</div>
        <div class="kpi-value">${summary.duplicates}</div>
        <div class="kpi-sub">${summary.duplicates === 0 ? 'Trava CPF íntegra' : 'Verificar registros'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Janela de Votação</div>
        <div class="kpi-value" style="font-size: 11px;">${escapeHtml(summary.firstVoteAt)}</div>
        <div class="kpi-sub">Último: ${escapeHtml(summary.lastVoteAt)}</div>
      </div>
    </section>
    <div class="section-header">
      <div class="section-title-wrap">
        <span class="section-accent"></span>
        <h2>Registro Cronológico de Votos e Recibos</h2>
      </div>
      ${filterQuery ? `<span class="filter-note">Filtro ativo: "${escapeHtml(filterQuery)}"</span>` : ''}
    </div>
    <table class="audit-table">
      <thead>
        <tr>
          <th style="text-align: center;">#</th>
          <th>Data e Hora</th>
          <th>CPF (Mascarado)</th>
          <th>Nome do Eleitor</th>
          <th style="text-align: center;">Diretor(a)</th>
          <th style="text-align: center;">Coordenador(a)</th>
          <th>Comprovante</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <section class="declaration-box">
      <p class="declaration-title">Termo de Auditoria Eleitoral</p>
      <p class="declaration-text">
        Certificamos que os registros acima listados representam a relação de comprovantes emitidos pela urna eletrônica desta unidade escolar, preservando o mascaramento de CPF conforme a LGPD e a unicidade de voto por eleitor.
      </p>
      <div class="signatures">
        <div class="sig-col"><div class="sig-line"></div><div class="sig-role">Presidente da Comissão Eleitoral</div><div class="sig-sub">Assinatura e Matrícula / CPF</div></div>
        <div class="sig-col"><div class="sig-line"></div><div class="sig-role">Mesário(a) / Secretário(a)</div><div class="sig-sub">Assinatura e Matrícula / CPF</div></div>
        <div class="sig-col"><div class="sig-line"></div><div class="sig-role">Fiscal / Auditor(a) Escolar</div><div class="sig-sub">Assinatura e Matrícula / CPF</div></div>
      </div>
    </section>
    <footer class="footer">
      <span>Gestão 360 • Boletim de Auditoria da Urna Escolar</span>
      <span class="footer-code">Autenticidade: ${escapeHtml(verificationCode)} • ${escapeHtml(formattedDate)} ${escapeHtml(formattedTime)}</span>
    </footer>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.focus(); window.print(); }, 280); };</script>
</body>
</html>`;
};

export { getElectionStatusMeta };
