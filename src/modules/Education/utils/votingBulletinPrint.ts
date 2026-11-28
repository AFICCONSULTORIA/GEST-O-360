import { Election, SchoolElectionStats, SchoolUnit, VoteTally } from '../types/voting';

export interface BulletinTallySection {
  title: string;
  roleLabel: string;
  items: VoteTally[];
}

export interface BulletinStatusMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  printBg: string;
  printColor: string;
  printBorder: string;
}

export const escapeHtml = (value: string | number | undefined | null): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const buildVerificationCode = (schoolCode: string, stats: SchoolElectionStats): string => {
  const raw = `${schoolCode}|${stats.schoolId}|${stats.totalVotes}|${stats.validVotes}|${stats.blankVotes}|${stats.nullVotes}|${stats.tallies
    .map(t => `${t.candidateNumber}:${t.yesVotes ?? t.votes}:${t.noVotes ?? 0}`)
    .join(',')}`;
  let hash = 5381;
  for (let i = 0; i < raw.length; i += 1) {
    hash = ((hash << 5) + hash + raw.charCodeAt(i)) >>> 0;
  }
  const hex = hash.toString(16).toUpperCase().padStart(8, '0');
  const cleanCode = (schoolCode || 'ESC').replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 8);
  return `BU-${cleanCode}-${hex}`;
};

export const getElectionStatusMeta = (status?: Election['status']): BulletinStatusMeta => {
  if (status === 'closed') {
    return {
      label: 'URNA ENCERRADA • BOLETIM OFICIAL',
      shortLabel: 'Encerrada (Oficial)',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      printBg: '#dcfce7',
      printColor: '#166534',
      printBorder: '#86efac'
    };
  }
  if (status === 'upcoming') {
    return {
      label: 'URNA EM PREPARAÇÃO • ZERÉSIMA',
      shortLabel: 'Em Preparação',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
      printBg: '#fef3c7',
      printColor: '#92400e',
      printBorder: '#fcd34d'
    };
  }
  return {
    label: 'URNA EM ANDAMENTO • APURAÇÃO PARCIAL',
    shortLabel: 'Aberta (Parcial)',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    printBg: '#e0f2fe',
    printColor: '#075985',
    printBorder: '#7dd3fc'
  };
};

export const buildBulletinSections = (stats: SchoolElectionStats): BulletinTallySection[] => {
  const directorList =
    stats.directorTallies && stats.directorTallies.length > 0
      ? stats.directorTallies
      : stats.tallies.filter(t => (t.role || 'diretor') === 'diretor');

  const coordinatorList =
    stats.coordinatorTallies && stats.coordinatorTallies.length > 0
      ? stats.coordinatorTallies
      : stats.tallies.filter(t => t.role === 'coordenador');

  const result: BulletinTallySection[] = [];
  if (directorList.length > 0) {
    result.push({
      title: 'Apuração para Diretor(a) Escolar',
      roleLabel: 'Diretor(a)',
      items: directorList
    });
  }
  if (coordinatorList.length > 0) {
    result.push({
      title: 'Apuração para Coordenador(a) Pedagógico(a)',
      roleLabel: 'Coordenador(a)',
      items: coordinatorList
    });
  }
  return result;
};

interface PrintBulletinParams {
  school: SchoolUnit | null;
  election: Election | null;
  stats: SchoolElectionStats;
  sections: BulletinTallySection[];
  statusMeta: BulletinStatusMeta;
  schoolName: string;
  schoolCode: string;
  municipalityTitle: string;
  absoluteLogoUrl: string;
  verificationCode: string;
  formattedDate: string;
  formattedTime: string;
  validPct: number;
  blankPct: number;
  nullPct: number;
  isClosed: boolean;
}

export const buildVotingBulletinPrintHtml = (params: PrintBulletinParams): string => {
  const {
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
  } = params;

  const sectionsHtml =
    sections.length === 0
      ? `<div class="empty-box">Nenhuma chapa ou candidato registrado para esta unidade escolar.</div>`
      : sections
          .map(section => {
            const rowsHtml = section.items
              .map((cand, idx) => {
                const isLeader = idx === 0 && cand.votes > 0;
                const yesVotes = cand.yesVotes ?? cand.votes;
                const noVotes = cand.noVotes ?? 0;
                const blankVotes = cand.blankVotes ?? 0;
                const pct = Number.isFinite(cand.percentage) ? cand.percentage : 0;
                const barWidth = Math.max(0, Math.min(100, pct));

                return `
                  <tr class="${isLeader ? 'leader-row' : ''}">
                    <td class="col-rank">
                      <span class="rank-pill ${isLeader ? 'rank-leader' : ''}">${idx + 1}º</span>
                    </td>
                    <td class="col-cand">
                      <div class="cand-name-line">
                        <span class="cand-number">Nº ${escapeHtml(cand.candidateNumber)}</span>
                        <span class="cand-name">${escapeHtml(cand.candidateName)}</span>
                        ${
                          isLeader
                            ? `<span class="winner-tag">${isClosed ? 'ELEITO(A)' : 'LIDERANDO'}</span>`
                            : ''
                        }
                      </div>
                      ${
                        cand.viceName
                          ? `<div class="cand-vice">Vice: ${escapeHtml(cand.viceName)}</div>`
                          : ''
                      }
                      <div class="bar-track">
                        <div class="bar-fill ${isLeader ? 'bar-leader' : ''}" style="width: ${barWidth}%;"></div>
                      </div>
                    </td>
                    <td class="col-num num-yes">${yesVotes}</td>
                    <td class="col-num num-no">${noVotes}</td>
                    <td class="col-num num-blank">${blankVotes}</td>
                    <td class="col-pct">
                      <span class="pct-value">${pct.toFixed(1).replace('.', ',')}%</span>
                    </td>
                  </tr>
                `;
              })
              .join('');

            return `
              <section class="tally-section">
                <div class="section-header">
                  <span class="section-accent"></span>
                  <h2>${escapeHtml(section.title)}</h2>
                </div>
                <table class="tally-table">
                  <thead>
                    <tr>
                      <th style="width: 48px; text-align: center;">Pos.</th>
                      <th>Chapa / Candidato(a)</th>
                      <th style="width: 68px; text-align: center;">SIM</th>
                      <th style="width: 68px; text-align: center;">NÃO</th>
                      <th style="width: 74px; text-align: center;">Brancos</th>
                      <th style="width: 92px; text-align: right;">Aprovação</th>
                    </tr>
                  </thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
              </section>
            `;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Boletim da Urna - ${escapeHtml(schoolName)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; color: #0f172a; font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; font-size: 11px; line-height: 1.45; }
    .sheet { width: 100%; max-width: 190mm; margin: 0 auto; }
    .top-bar { height: 5px; background: linear-gradient(90deg, #065f46 0%, #059669 55%, #0d9488 100%); border-radius: 3px; margin-bottom: 12px; }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-bottom: 12px; border-bottom: 1.5px solid #cbd5e1; }
    .header-left { display: flex; align-items: center; gap: 12px; }
    .logo { width: 54px; height: 54px; object-fit: contain; }
    .org-title { font-size: 11px; font-weight: 800; letter-spacing: 0.06em; color: #334155; margin: 0; }
    .dept-title { font-size: 13px; font-weight: 900; color: #065f46; margin: 1px 0 0 0; }
    .doc-subtitle { font-size: 10px; color: #64748b; margin: 2px 0 0 0; font-weight: 600; }
    .header-right { text-align: right; }
    .doc-badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 9px; font-weight: 800; letter-spacing: 0.05em; background: ${statusMeta.printBg}; color: ${statusMeta.printColor}; border: 1px solid ${statusMeta.printBorder}; }
    .doc-code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 9.5px; font-weight: 700; color: #475569; margin-top: 5px; }
    .title-banner { text-align: center; margin: 14px 0 12px 0; }
    .title-banner h1 { margin: 0; font-size: 17px; font-weight: 900; letter-spacing: 0.08em; color: #0f172a; text-transform: uppercase; }
    .title-banner p { margin: 3px 0 0 0; font-size: 11px; color: #475569; font-weight: 600; }
    .info-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 8px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; margin-bottom: 14px; }
    .info-item-label { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; }
    .info-item-value { font-size: 11.5px; font-weight: 700; color: #0f172a; margin-top: 1px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .kpi-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #ffffff; }
    .kpi-card.primary { background: #ecfdf5; border-color: #a7f3d0; }
    .kpi-label { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .kpi-card.primary .kpi-label { color: #065f46; }
    .kpi-value { font-size: 20px; font-weight: 900; color: #0f172a; margin-top: 2px; line-height: 1.1; }
    .kpi-card.primary .kpi-value { color: #047857; }
    .kpi-sub { font-size: 9px; color: #64748b; margin-top: 3px; font-weight: 600; }
    .tally-section { margin-bottom: 16px; break-inside: avoid; page-break-inside: avoid; }
    .section-header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .section-accent { width: 4px; height: 16px; border-radius: 2px; background: #059669; display: inline-block; }
    .section-header h2 { margin: 0; font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; color: #0f172a; }
    .tally-table { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
    .tally-table thead th { background: #0f172a; color: #ffffff; font-size: 9px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; padding: 7px 9px; text-align: left; }
    .tally-table tbody td { padding: 9px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
    .tally-table tbody tr:last-child td { border-bottom: none; }
    .leader-row td { background: #f0fdf4; }
    .col-rank { text-align: center; }
    .rank-pill { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 999px; background: #e2e8f0; color: #334155; font-weight: 900; font-size: 10px; }
    .rank-leader { background: #059669; color: #ffffff; }
    .cand-name-line { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
    .cand-number { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 9.5px; font-weight: 800; padding: 1px 6px; border-radius: 4px; background: #e2e8f0; color: #1e293b; }
    .cand-name { font-size: 11.5px; font-weight: 800; color: #0f172a; }
    .winner-tag { font-size: 8px; font-weight: 900; letter-spacing: 0.05em; padding: 2px 6px; border-radius: 999px; background: #059669; color: #ffffff; }
    .cand-vice { font-size: 9.5px; color: #64748b; margin-top: 2px; }
    .bar-track { width: 100%; height: 6px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-top: 6px; }
    .bar-fill { height: 100%; background: #64748b; border-radius: 999px; }
    .bar-leader { background: #059669; }
    .col-num { text-align: center; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; font-weight: 800; }
    .num-yes { color: #047857; }
    .num-no { color: #be123c; }
    .num-blank { color: #64748b; }
    .col-pct { text-align: right; }
    .pct-value { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; font-weight: 900; color: #0f172a; }
    .empty-box { border: 1px dashed #cbd5e1; border-radius: 10px; padding: 20px; text-align: center; color: #64748b; margin-bottom: 16px; }
    .declaration-box { margin-top: 18px; padding: 12px 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #f8fafc; break-inside: avoid; page-break-inside: avoid; }
    .declaration-title { font-size: 9.5px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; margin: 0 0 4px 0; }
    .declaration-text { font-size: 10px; color: #475569; margin: 0; text-align: justify; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 38px; break-inside: avoid; page-break-inside: avoid; }
    .sig-col { text-align: center; }
    .sig-line { border-top: 1px solid #334155; margin-bottom: 5px; }
    .sig-role { font-size: 9.5px; font-weight: 800; color: #0f172a; }
    .sig-sub { font-size: 8.5px; color: #64748b; margin-top: 1px; }
    .footer { margin-top: 22px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; font-size: 8.5px; color: #64748b; }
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
          <p class="doc-subtitle">Processo Democrático de Escolha de Gestores Escolares</p>
        </div>
      </div>
      <div class="header-right">
        <div class="doc-badge">${escapeHtml(statusMeta.label)}</div>
        <div class="doc-code">Código: ${escapeHtml(verificationCode)}</div>
      </div>
    </header>
    <div class="title-banner">
      <h1>Boletim Oficial da Urna</h1>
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
        <div class="info-item-label">Endereço da Unidade</div>
        <div class="info-item-value">${escapeHtml(school?.address || 'Rede Municipal de Ensino')}${school?.neighborhood ? ` • ${escapeHtml(school.neighborhood)}` : ''}</div>
      </div>
      <div>
        <div class="info-item-label">Data e Hora da Emissão</div>
        <div class="info-item-value">${escapeHtml(formattedDate)} às ${escapeHtml(formattedTime)}</div>
      </div>
    </section>
    <section class="kpi-grid">
      <div class="kpi-card primary">
        <div class="kpi-label">Total de Votos</div>
        <div class="kpi-value">${stats.totalVotes}</div>
        <div class="kpi-sub">Computados na urna</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Votos Válidos</div>
        <div class="kpi-value">${stats.validVotes}</div>
        <div class="kpi-sub">${validPct.toFixed(1).replace('.', ',')}% do total</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Votos em Branco</div>
        <div class="kpi-value">${stats.blankVotes}</div>
        <div class="kpi-sub">${blankPct.toFixed(1).replace('.', ',')}% do total</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Votos Nulos</div>
        <div class="kpi-value">${stats.nullVotes}</div>
        <div class="kpi-sub">${nullPct.toFixed(1).replace('.', ',')}% do total</div>
      </div>
    </section>
    ${sectionsHtml}
    <section class="declaration-box">
      <p class="declaration-title">Termo de Conferência e Autenticidade</p>
      <p class="declaration-text">
        Certificamos que os quantitativos apresentados neste Boletim Oficial da Urna correspondem integralmente à apuração registrada no sistema eletrônico de votação escolar da unidade acima identificada, com proteção contra duplicidade de voto por CPF.
      </p>
      <div class="signatures">
        <div class="sig-col"><div class="sig-line"></div><div class="sig-role">Presidente da Comissão Eleitoral</div><div class="sig-sub">Assinatura e Matrícula / CPF</div></div>
        <div class="sig-col"><div class="sig-line"></div><div class="sig-role">Mesário(a) / Secretário(a)</div><div class="sig-sub">Assinatura e Matrícula / CPF</div></div>
        <div class="sig-col"><div class="sig-line"></div><div class="sig-role">Fiscal / Representante Escolar</div><div class="sig-sub">Assinatura e Matrícula / CPF</div></div>
      </div>
    </section>
    <footer class="footer">
      <span>Gestão 360 • Sistema Oficial de Eleição Escolar</span>
      <span class="footer-code">Autenticidade: ${escapeHtml(verificationCode)} • Emitido em ${escapeHtml(formattedDate)} ${escapeHtml(formattedTime)}</span>
    </footer>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.focus(); window.print(); }, 280); };</script>
</body>
</html>`;
};
