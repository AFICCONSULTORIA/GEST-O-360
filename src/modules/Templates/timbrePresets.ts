import React from 'react';
import { TimbreData, TimbreStyle, WatermarkConfig, MarginPreset, MarginConfig } from './types';
import { Institution } from '../../types';
import { escapeHtmlText } from '../../utils/sanitizeHtml';

function safeCssColor(color?: string, fallback: string = '#1e3a8a'): string {
  const clean = (color || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(clean) ? clean : fallback;
}

function safeImageSrc(url?: string): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  if (/^(?:https?:\/\/|\/|data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);)/i.test(clean)) {
    return escapeHtmlText(clean);
  }
  return '';
}

export const DEFAULT_BRASAO_SVG =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIiB3aWR0aD0iNzAiIGhlaWdodD0iNzAiPjxwYXRoIGQ9Ik01MCA1IEw4NSAyMCBMODUgNjAgQzg1IDgwIDUwIDk1IDUwIDk1IEM1MCA5NSAxNSA4MCAxNSA2MCBMMTUgMjAgWiIgZmlsbD0iIzFlM2E4YSIgc3Ryb2tlPSIjZmJiZjI0IiBzdHJva2Utd2lkdGg9IjIuNSIvPjxwYXRoIGQ9Ik01MCAxNSBMNzUgMjcgTDc1IDU3IEM3NSA3MiA1MCA4MyA1MCA4MyBDNTAgODMgMjUgNzIgMjUgNTcgTDI1IDI3IFoiIGZpbGw9IiNmZmZmZmYiIHN0cm9rZT0iIzFlM2E4YSIgc3Ryb2tlLXdpZHRoPSIxLjUiLz48Y2lyY2xlIGN4PSI1MCIgY3k9IjQ1IiByPSIxNCIgZmlsbD0iI2ZiYmYyNCIvPjxwYXRoIGQ9Ik01MCAzNSBMNTMgNDIgTDYwIDQzIEw1NSA0OCBMNTYgNTUgTDUwIDUxIEw0NCA1NSBMNDUgNDggTDQwIDQzIEw0NyA0MiBaIiBmaWxsPSIjMWUzYThhIi8+PHJlY3QgeD0iMzUiIHk9IjY1IiB3aWR0aD0iMzAiIGhlaWdodD0iNiIgcng9IjIiIGZpbGw9IiMxZTNhOGEiLz48L3N2Zz4=';

export const MARGIN_PRESETS: Record<MarginPreset, MarginConfig> = {
  abnt: { label: 'Oficial ABNT (3cm sup / 3cm esq / 2cm dir / 2cm inf)', top: '3cm', bottom: '2cm', left: '3cm', right: '2cm' },
  normal: { label: 'Normal (~2cm)', top: '2cm', bottom: '2cm', left: '2.5cm', right: '2.5cm' },
  narrow: { label: 'Estreita (~1.2cm)', top: '1.2cm', bottom: '1.2cm', left: '1.5cm', right: '1.5cm' },
  wide: { label: 'Larga (~2.8cm)', top: '2.5cm', bottom: '2.5cm', left: '3.2cm', right: '3.2cm' },
};

export const createDefaultTimbreData = (institution?: Institution | null): TimbreData => {
  const rawName = (institution?.name || 'MUNICÍPIO').trim();
  const cityClean = rawName
    .replace(/^prefeitura\s+municipal\s+de\s+/i, '')
    .replace(/^munic[ií]pio\s+de\s+/i, '')
    .trim() || rawName;
  const prefTitle = /^(prefeitura|c[aâ]mara|munic[ií]pio)/i.test(rawName)
    ? rawName.toUpperCase()
    : `PREFEITURA MUNICIPAL DE ${cityClean.toUpperCase()}`;
  const slug = cityClean
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const logo = institution?.logo_url || DEFAULT_BRASAO_SVG;

  return {
    id: 'timbre-default',
    name: 'Timbre Geral da Prefeitura',
    scope: 'prefeitura',
    isDefault: true,
    style: 'classico',
    municipio: cityClean,
    estado: institution?.uf ? institution.uf.toUpperCase() : 'MATO GROSSO',
    prefeitura: prefTitle,
    secretaria: 'GABINETE DO PREFEITO',
    departamento: '',
    endereco: 'Endereço da Prefeitura',
    cep: '',
    cnpj: '',
    telefone: '',
    email: slug ? `prefeitura@${slug}.mt.gov.br` : '',
    site: '',
    logoUrl: logo,
    accentColor: '#1e3a8a',
    backgroundOpacity: 0.08,
  };
};

export const BUILTIN_TIMBRE_PRESETS: { id: string; name: string; description: string; style: TimbreStyle; thumbnail: string }[] = [
  {
    id: 'classico',
    name: 'Clássico Executivo',
    description: 'Brasão centralizado no topo, identificação formal e linhas pretas duplas oficiais.',
    style: 'classico',
    thumbnail: '🏛️',
  },
  {
    id: 'gabinete',
    name: 'Gabinete do Prefeito',
    description: 'Brasão executivo no topo com selo nobre e tipografia de alto padrão.',
    style: 'gabinete',
    thumbnail: '📜',
  },
  {
    id: 'secretaria',
    name: 'Secretaria com Brasão Lateral',
    description: 'Brasão à esquerda, dados do órgão alinhados e barra vertical divisória.',
    style: 'secretaria',
    thumbnail: '🏢',
  },
  {
    id: 'moderno',
    name: 'Moderno Institucional',
    description: 'Tipografia limpa, logotipo moderno e barra inferior colorida.',
    style: 'moderno',
    thumbnail: '✨',
  },
  {
    id: 'imagem_cabecalho',
    name: 'Timbre por Imagem de Cabeçalho',
    description: 'Use a imagem oficial do cabeçalho da sua prefeitura na largura exata da folha.',
    style: 'imagem_cabecalho',
    thumbnail: '🖼️',
  },
  {
    id: 'fundo_completo',
    name: 'Papel Timbrado Completo (Fundo A4)',
    description: 'Upload de arte A4 pronta (cabeçalho + rodapé na própria imagem de fundo).',
    style: 'fundo_completo',
    thumbnail: '📄',
  },
];

export const generateHeaderHtml = (timbre: TimbreData): string => {
  if (timbre.style === 'nenhum') return '<p><br></p>';

  if (timbre.style === 'imagem_cabecalho') {
    const safeHeaderImg = safeImageSrc(timbre.headerImageUrl);
    if (safeHeaderImg) {
      return `<div style="text-align: center; margin: 0 0 14px 0;" data-timbre-header="true">
        <img src="${safeHeaderImg}" alt="Cabeçalho Oficial" width="620" style="width: 620px; max-width: 100%; height: auto; display: block; margin: 0 auto;" />
      </div>`;
    }
    // Fallback se ainda não tiver imagem
    return `<div style="text-align: center; border: 2px dashed #94a3b8; padding: 20px; border-radius: 8px; font-family: Inter, sans-serif; color: #64748b;" data-timbre-header="true">
      <p style="margin: 0; font-size: 11pt; font-weight: bold;">🖼️ Imagem do Cabeçalho Oficial</p>
      <p style="margin: 4px 0 0 0; font-size: 9pt;">Clique em "Timbre &amp; Papel Timbrado" para fazer o upload da imagem do cabeçalho da sua prefeitura.</p>
    </div>`;
  }

  if (timbre.style === 'fundo_completo') {
    // Quando usa fundo completo, o cabeçalho fica com espaçador transparente
    return `<div style="height: 60px; min-height: 60px;" data-timbre-header="true">&nbsp;</div>`;
  }

  const safeLogoUrl = safeImageSrc(timbre.logoUrl);
  const logoHtml = safeLogoUrl
    ? `<img src="${safeLogoUrl}" alt="Brasão Oficial" style="height: 65px; max-width: 90px; object-fit: contain; margin-bottom: 6px; display: inline-block;" />`
    : '';

  const accent = safeCssColor(timbre.accentColor, '#1e3a8a');
  const modernAccent = safeCssColor(timbre.accentColor, '#0284c7');
  const muniRaw = timbre.municipio?.toUpperCase() || 'MUNICÍPIO';
  const ufRaw = timbre.estado?.toUpperCase() || 'ESTADO';
  const ufName = escapeHtmlText(ufRaw);
  const ufTitleCase = escapeHtmlText(ufRaw.charAt(0) + ufRaw.slice(1).toLowerCase());
  const prefName = escapeHtmlText(timbre.prefeitura || `PREFEITURA MUNICIPAL DE ${muniRaw}`);
  const secRaw = timbre.secretaria ? escapeHtmlText(timbre.secretaria) : '';
  const secName = timbre.secretaria ? `<p style="margin: 1px 0 0 0; font-size: 11pt; font-weight: bold; color: #1e293b;">${escapeHtmlText(timbre.secretaria.toUpperCase())}</p>` : '';
  const depName = timbre.departamento ? `<p style="margin: 1px 0 0 0; font-size: 9pt; color: #475569;">${escapeHtmlText(timbre.departamento.toUpperCase())}</p>` : '';

  if (timbre.style === 'secretaria') {
    return `<div style="font-family: 'Times New Roman', serif; border-bottom: 2px solid ${accent}; padding-bottom: 10px; margin-bottom: 16px;" data-timbre-header="true">
      <table style="width: 100%; border-collapse: collapse; border: none;">
        <tr>
          ${logoHtml ? `<td style="width: 80px; vertical-align: middle; border: none; padding: 0 16px 0 0;">${logoHtml}</td>` : ''}
          <td style="vertical-align: middle; border: none; padding: 0; border-left: 2px solid #e2e8f0; padding-left: 14px;">
            <h3 style="margin: 0; font-size: 12pt; font-weight: bold; color: #0f172a; text-transform: uppercase;">${prefName}</h3>
            <p style="margin: 2px 0 0 0; font-size: 10pt; color: #334155;">ESTADO DE ${ufName}</p>
            ${secName}
            ${depName}
          </td>
        </tr>
      </table>
    </div>`;
  }

  if (timbre.style === 'gabinete') {
    return `<div style="text-align: center; font-family: 'Times New Roman', serif; margin-bottom: 16px;" data-timbre-header="true">
      ${logoHtml}
      <h3 style="margin: 2px 0 0 0; font-size: 13pt; font-weight: bold; letter-spacing: 1px; color: #0f172a;">${prefName}</h3>
      <p style="margin: 2px 0 0 0; font-size: 11pt; font-weight: bold; color: ${accent}; text-transform: uppercase;">GABINETE DO PREFEITO</p>
      <p style="margin: 1px 0 0 0; font-size: 9.5pt; color: #64748b;">ESTADO DE ${ufName}</p>
      <div style="width: 60%; height: 1.5px; background: ${accent}; margin: 10px auto 3px auto;"></div>
      <div style="width: 30%; height: 1px; background: #94a3b8; margin: 0 auto;"></div>
    </div>`;
  }

  if (timbre.style === 'moderno') {
    return `<div style="font-family: 'Inter', sans-serif; margin-bottom: 18px; border-bottom: 3px solid ${modernAccent}; padding-bottom: 12px;" data-timbre-header="true">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 14px;">
          ${logoHtml}
          <div>
            <h3 style="margin: 0; font-size: 12pt; font-weight: 800; color: #0f172a; letter-spacing: -0.01em;">${prefName}</h3>
            <p style="margin: 2px 0 0 0; font-size: 10pt; font-weight: 600; color: ${modernAccent};">${secRaw || 'Administração Geral'}</p>
            <p style="margin: 1px 0 0 0; font-size: 8.5pt; color: #64748b;">Estado de ${ufTitleCase}</p>
          </div>
        </div>
      </div>
    </div>`;
  }

  // Padrão: 'classico'
  return `<div style="text-align: center; font-family: 'Times New Roman', serif; margin-bottom: 16px;" data-timbre-header="true">
    ${logoHtml}
    <h3 style="margin: 0; font-size: 13pt; font-weight: bold; color: #000; text-transform: uppercase;">${prefName}</h3>
    <p style="margin: 1px 0 0 0; font-size: 11pt; color: #111;">ESTADO DE ${ufName}</p>
    ${secName}
    <div style="width: 100%; border-bottom: 2px solid #000; margin-top: 10px; margin-bottom: 2px;"></div>
    <div style="width: 100%; border-bottom: 0.75px solid #000;"></div>
  </div>`;
};

export const generateFooterHtml = (timbre: TimbreData): string => {
  if (timbre.style === 'nenhum') return '<p><br></p>';

  if (timbre.style === 'imagem_cabecalho') {
    const safeFooterImg = safeImageSrc(timbre.footerImageUrl);
    if (safeFooterImg) {
      return `<div style="text-align: center; margin: 16px 0 0 0;" data-timbre-footer="true">
        <img src="${safeFooterImg}" alt="Rodapé Oficial" width="620" style="width: 620px; max-width: 100%; height: auto; display: block; margin: 0 auto;" />
      </div>`;
    }
  }

  if (timbre.style === 'fundo_completo') {
    return `<div style="height: 40px; min-height: 40px;" data-timbre-footer="true">&nbsp;</div>`;
  }

  const parts: string[] = [];
  if (timbre.endereco) parts.push(escapeHtmlText(timbre.endereco));
  if (timbre.cep) parts.push(`CEP: ${escapeHtmlText(timbre.cep)}`);
  if (timbre.cnpj) parts.push(`CNPJ: ${escapeHtmlText(timbre.cnpj)}`);
  if (timbre.telefone) parts.push(`Tel: ${escapeHtmlText(timbre.telefone)}`);
  if (timbre.email) parts.push(`E-mail: ${escapeHtmlText(timbre.email)}`);
  if (timbre.site) parts.push(escapeHtmlText(timbre.site));

  const contactLine = parts.length > 0 ? parts.join(' &nbsp;•&nbsp; ') : 'Documento Oficial Eletrônico';
  const safePrefeitura = escapeHtmlText(timbre.prefeitura || 'Prefeitura Municipal');

  return `<div style="text-align: center; font-family: 'Times New Roman', serif; font-size: 8.5pt; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 8px; margin-top: 16px;" data-timbre-footer="true">
    <p style="margin: 0; font-weight: bold; color: #334155;">${safePrefeitura}</p>
    <p style="margin: 2px 0 0 0; font-size: 8pt; color: #64748b; line-height: 1.4;">${contactLine}</p>
  </div>`;
};

export const getWatermarkStyles = (watermark?: WatermarkConfig, timbre?: TimbreData): React.CSSProperties | null => {
  if (!watermark || watermark.type === 'none') return null;

  return {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%) rotate(-35deg)',
    pointerEvents: 'none',
    userSelect: 'none',
    zIndex: 1,
    opacity: watermark.opacity || 0.1,
    fontWeight: 900,
    fontSize: '5rem',
    color: '#000000',
    letterSpacing: '0.15em',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap',
    textAlign: 'center',
  };
};

export const getWatermarkText = (watermark?: WatermarkConfig): string => {
  if (!watermark || watermark.type === 'none') return '';
  switch (watermark.type) {
    case 'minuta': return 'MINUTA';
    case 'confidencial': return 'CONFIDENCIAL';
    case 'copia': return 'CÓPIA NÃO OFICIAL';
    case 'urgente': return 'URGENTE';
    case 'custom': return watermark.customText || 'DOCUMENTO';
    default: return '';
  }
};
