import mammoth from 'mammoth';
import { AdminUser, DocumentTemplate, Institution } from '../../../types';
import { sanitizeRichHtml } from '../../../utils/sanitizeHtml';
import { TimbreData } from '../types';
import { generateFooterHtml, generateHeaderHtml } from '../timbrePresets';

export interface ExtendedTemplate extends DocumentTemplate {
  content?: string;
  header?: string;
  footer?: string;
  applyTimbre?: boolean;
  defaultTimbreId?: string;
  sourceFileName?: string;
  favorite?: boolean;
}

/**
 * Normaliza a lista de timbres da prefeitura, migrando automaticamente
 * configurações antigas de timbre único (`__timbre_config`) para múltiplos timbres.
 */
export function normalizeTimbresList(
  list: TimbreData[] | undefined,
  legacySingle: TimbreData | undefined,
  fallbackDefault: TimbreData
): TimbreData[] {
  if (Array.isArray(list) && list.length > 0) {
    const hasDefault = list.some((t) => t.isDefault);
    return list.map((t, idx) => ({
      ...t,
      scope: t.scope || (idx === 0 ? 'prefeitura' : 'secretaria'),
      isDefault: hasDefault ? Boolean(t.isDefault) : idx === 0,
    }));
  }
  if (legacySingle && typeof legacySingle === 'object') {
    return [
      {
        ...legacySingle,
        id: legacySingle.id || 'timbre-prefeitura-geral',
        name: legacySingle.name || 'Timbre Geral da Prefeitura',
        scope: legacySingle.scope || 'prefeitura',
        isDefault: true,
      },
    ];
  }
  return [
    {
      ...fallbackDefault,
      id: 'timbre-prefeitura-geral',
      name: 'Timbre Geral da Prefeitura',
      scope: 'prefeitura',
      isDefault: true,
    },
  ];
}

const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

function extractCityName(institution?: Institution | null, timbre?: TimbreData): string {
  if (timbre?.municipio && timbre.municipio.trim()) return timbre.municipio.trim();
  const raw = institution?.name || 'Município';
  return raw
    .replace(/^prefeitura\s+municipal\s+de\s+/i, '')
    .replace(/^c[aâ]mara\s+municipal\s+de\s+/i, '')
    .trim() || raw;
}

function buildSigla(secretaria: string): string {
  const words = secretaria
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['dos', 'das', 'para', 'com', 'por'].includes(w.toLowerCase()));
  if (words.length === 0) return 'GAB';
  return words.slice(0, 4).map((w) => w[0].toUpperCase()).join('');
}

/**
 * Preenche automaticamente os placeholders institucionais (`{{NOME_MUNICIPIO}}`,
 * `{{DATA_EXTENSO}}`, `{{NOME_USUARIO}}`, etc.) ao usar um modelo.
 */
export function fillTemplateVariables(
  html: string,
  params: {
    institution?: Institution | null;
    currentUser?: AdminUser | null;
    timbre: TimbreData;
  }
): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const monthIdx = now.getMonth();
  const monthNum = String(monthIdx + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  const city = extractCityName(params.institution, params.timbre);
  const secretaria = params.timbre.secretaria || 'Gabinete do Prefeito';
  const seq = String(Math.floor(100 + Math.random() * 899));

  const replacements: Record<string, string> = {
    '{{NOME_MUNICIPIO}}': city,
    '{{DATA_EXTENSO}}': `${day} de ${MONTHS_PT[monthIdx]} de ${year}`,
    '{{DATA_CURTA}}': `${day}/${monthNum}/${year}`,
    '{{ANO}}': year,
    '{{NUMERO_DOCUMENTO}}': seq,
    '{{PROTOCOLO}}': `${year}${monthNum}${day}-${seq}`,
    '{{NOME_USUARIO}}': params.currentUser?.name || 'Servidor Público',
    '{{CARGO_USUARIO}}': params.currentUser?.role || 'Servidor Municipal',
    '{{NOME_SECRETARIA}}': secretaria,
    '{{NOME_SECRETARIA_SIGLA}}': buildSigla(secretaria),
    '{{PREFEITURA}}': params.timbre.prefeitura || params.institution?.name || 'Prefeitura Municipal',
    '{{CNPJ}}': params.timbre.cnpj || '00.000.000/0001-00',
  };

  let out = html || '';
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}

/**
 * Monta um documento HTML completo em formato A4/ABNT já com o Papel Timbrado oficial
 * da Prefeitura (cabeçalho + corpo + rodapé), pronto para conversão direta em Google Docs.
 */
export function buildLetterheadDocumentHtml(params: {
  title: string;
  timbre: TimbreData;
  bodyHtml: string;
  headerHtml?: string;
  footerHtml?: string;
  includeTimbre?: boolean;
}): string {
  const useTimbre = params.includeTimbre !== false && params.timbre.style !== 'nenhum';
  const header = useTimbre ? (params.headerHtml || generateHeaderHtml(params.timbre)) : '';
  const footer = useTimbre ? (params.footerHtml || generateFooterHtml(params.timbre)) : '';
  const safeTitle = (params.title || 'Documento Oficial').replace(/[<>&"]/g, '');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <style>
    @page { size: A4; margin: 1.4cm 2cm 1.6cm 2cm; }
    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 12pt;
      color: #111827;
      line-height: 1.5;
      margin: 0;
      padding: 0;
    }
    p { margin: 0 0 10pt 0; }
    table { border-collapse: collapse; width: 100%; }
    img { max-width: 620px; height: auto; }
  </style>
</head>
<body>
  ${header ? `<div style="margin: 0 0 16pt 0;">${header}</div>` : ''}
  <div>${params.bodyHtml || '<p><br></p>'}</div>
  ${footer ? `<div style="margin: 24pt 0 0 0;">${footer}</div>` : ''}
</body>
</html>`;
}

/**
 * Extrai HTML limpo e sanitizado de um arquivo de modelo anexado pelo usuário
 * (suporta `.docx`, `.html`, `.htm` e `.txt`).
 */
export async function extractHtmlFromUploadedTemplate(file: File): Promise<{
  html: string;
  suggestedTitle: string;
}> {
  const lower = file.name.toLowerCase();
  const suggestedTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Modelo Anexado';

  if (lower.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.convertToHtml({ arrayBuffer });
    const cleaned = sanitizeRichHtml(result.value || '');
    return {
      html: cleaned || '<p><br></p>',
      suggestedTitle,
    };
  }

  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const raw = await file.text();
    const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const inner = bodyMatch ? bodyMatch[1] : raw;
    return {
      html: sanitizeRichHtml(inner) || '<p><br></p>',
      suggestedTitle,
    };
  }

  if (lower.endsWith('.txt') || file.type.startsWith('text/')) {
    const raw = await file.text();
    const paragraphs = raw
      .split(/\r?\n\r?\n+/)
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => {
        const escaped = block
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\r?\n/g, '<br/>');
        return `<p style="text-align: justify; line-height: 1.5; margin-bottom: 12px;">${escaped}</p>`;
      });
    return {
      html: paragraphs.join('\n') || '<p><br></p>',
      suggestedTitle,
    };
  }

  throw new Error('Formato não suportado para importação rápida. Envie arquivos .docx (Word), .html ou .txt.');
}
