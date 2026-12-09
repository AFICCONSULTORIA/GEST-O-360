import JSZip from 'jszip';
import { TimbreData } from '../types';

const EMU_PER_CM = 360000;
// Largura útil A4 (21 cm - 2 cm esq - 2 cm dir = 17 cm)
const MAX_HEADER_WIDTH_EMU = Math.round(17 * EMU_PER_CM);
const MAX_HEADER_HEIGHT_EMU = Math.round(3.6 * EMU_PER_CM);
const MAX_FOOTER_HEIGHT_EMU = Math.round(2.8 * EMU_PER_CM);

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface DecodedImage {
  bytes: Uint8Array;
  ext: 'png' | 'jpeg';
  contentType: 'image/png' | 'image/jpeg';
  widthEmu: number;
  heightEmu: number;
}

/** Mede as dimensões naturais de uma imagem dataURL e calcula o tamanho em EMU dentro da largura A4. */
async function decodeDataUrlImage(
  dataUrl: string,
  maxWidthEmu: number,
  maxHeightEmu: number
): Promise<DecodedImage | null> {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) return null;

  let mime = match[1].toLowerCase();
  let base64 = match[2];

  // Carrega no elemento Image para obter largura/altura reais (e converter WebP -> PNG se necessário)
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = dataUrl;
  });
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;

  if (mime === 'image/webp') {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      const pngUrl = canvas.toDataURL('image/png');
      const pngMatch = /^data:image\/png;base64,(.+)$/i.exec(pngUrl);
      if (pngMatch) {
        mime = 'image/png';
        base64 = pngMatch[1];
      }
    }
  }

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const aspect = img.naturalHeight / img.naturalWidth;
  let widthEmu = maxWidthEmu;
  let heightEmu = Math.round(widthEmu * aspect);
  if (heightEmu > maxHeightEmu) {
    heightEmu = maxHeightEmu;
    widthEmu = Math.round(heightEmu / aspect);
  }

  const isPng = mime === 'image/png';
  return {
    bytes,
    ext: isPng ? 'png' : 'jpeg',
    contentType: isPng ? 'image/png' : 'image/jpeg',
    widthEmu: Math.max(100000, widthEmu),
    heightEmu: Math.max(100000, heightEmu),
  };
}

function buildImageDrawingXml(relId: string, docPrId: number, name: string, cx: number, cy: number): string {
  return `<w:p>
    <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>
    <w:r>
      <w:drawing>
        <wp:inline distT="0" distB="0" distL="0" distR="0">
          <wp:extent cx="${cx}" cy="${cy}"/>
          <wp:effectExtent l="0" t="0" r="0" b="0"/>
          <wp:docPr id="${docPrId}" name="${xmlEscape(name)}"/>
          <wp:cNvGraphicFramePr>
            <a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/>
          </wp:cNvGraphicFramePr>
          <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
            <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:nvPicPr>
                  <pic:cNvPr id="${docPrId}" name="${xmlEscape(name)}"/>
                  <pic:cNvPicPr/>
                </pic:nvPicPr>
                <pic:blipFill>
                  <a:blip r:embed="${relId}"/>
                  <a:stretch><a:fillRect/></a:stretch>
                </pic:blipFill>
                <pic:spPr>
                  <a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
                  <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
                </pic:spPr>
              </pic:pic>
            </a:graphicData>
          </a:graphic>
        </wp:inline>
      </w:drawing>
    </w:r>
  </w:p>`;
}

function buildTextHeaderXml(timbre: TimbreData): string {
  const pref = xmlEscape((timbre.prefeitura || 'PREFEITURA MUNICIPAL').toUpperCase());
  const uf = timbre.estado ? xmlEscape(`ESTADO DE ${timbre.estado.toUpperCase()}`) : '';
  const sec = timbre.secretaria ? xmlEscape(timbre.secretaria.toUpperCase()) : '';

  return [
    `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="26"/></w:rPr><w:t>${pref}</w:t></w:r></w:p>`,
    uf
      ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="30"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="20"/></w:rPr><w:t>${uf}</w:t></w:r></w:p>`
      : '',
    sec
      ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="1E3A8A"/></w:pBdr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:b/><w:sz w:val="20"/></w:rPr><w:t>${sec}</w:t></w:r></w:p>`
      : `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="1E3A8A"/></w:pBdr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>`,
  ].join('');
}

function buildTextFooterXml(timbre: TimbreData): string {
  const parts: string[] = [];
  if (timbre.endereco) parts.push(timbre.endereco);
  if (timbre.cep) parts.push(`CEP: ${timbre.cep}`);
  if (timbre.telefone) parts.push(`Tel: ${timbre.telefone}`);
  if (timbre.email) parts.push(timbre.email);
  if (timbre.site) parts.push(timbre.site);
  const line = xmlEscape(parts.join('  •  ') || timbre.prefeitura || 'Documento Oficial');

  return `<w:p>
    <w:pPr>
      <w:jc w:val="center"/>
      <w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/></w:pBdr>
      <w:spacing w:before="60" w:after="0"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="16"/><w:color w:val="475569"/></w:rPr>
      <w:t>${line}</w:t>
    </w:r>
  </w:p>`;
}

interface RunStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  sizeHalfPt?: number;
}

function renderRunXml(text: string, style: RunStyle): string {
  if (!text) return '';
  const rPrParts = [
    '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>',
    `<w:sz w:val="${style.sizeHalfPt || 24}"/>`,
  ];
  if (style.bold) rPrParts.push('<w:b/>');
  if (style.italic) rPrParts.push('<w:i/>');
  if (style.underline) rPrParts.push('<w:u w:val="single"/>');
  return `<w:r><w:rPr>${rPrParts.join('')}</w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`;
}

function collectInlineRuns(node: Node, style: RunStyle): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = (node.textContent || '').replace(/\s+/g, ' ');
    return raw ? renderRunXml(raw, style) : '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return '<w:r><w:br/></w:r>';

  const nextStyle: RunStyle = { ...style };
  if (tag === 'b' || tag === 'strong' || el.style?.fontWeight === 'bold' || Number(el.style?.fontWeight) >= 600) {
    nextStyle.bold = true;
  }
  if (tag === 'i' || tag === 'em' || el.style?.fontStyle === 'italic') {
    nextStyle.italic = true;
  }
  if (tag === 'u') {
    nextStyle.underline = true;
  }

  let out = '';
  for (const child of Array.from(el.childNodes)) {
    out += collectInlineRuns(child, nextStyle);
  }
  return out;
}

function resolveAlignment(el: HTMLElement): string | null {
  const align = (el.style?.textAlign || el.getAttribute('align') || '').toLowerCase();
  if (align === 'center') return 'center';
  if (align === 'right') return 'right';
  if (align === 'justify') return 'both';
  if (align === 'left') return 'left';
  return null;
}

function htmlBlockToOoxml(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent || '').trim();
    if (!text) return '';
    return `<w:p><w:pPr><w:spacing w:after="140" w:line="320" w:lineRule="auto"/></w:pPr>${renderRunXml(text, {})}</w:p>`;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'ul' || tag === 'ol') {
    let idx = 1;
    return Array.from(el.children)
      .filter((c) => c.tagName.toLowerCase() === 'li')
      .map((li) => {
        const prefix = tag === 'ol' ? `${idx++}. ` : '• ';
        const runs = renderRunXml(prefix, { bold: tag === 'ol' }) + collectInlineRuns(li, {});
        return `<w:p><w:pPr><w:ind w:left="560"/><w:spacing w:after="100" w:line="300" w:lineRule="auto"/></w:pPr>${runs}</w:p>`;
      })
      .join('');
  }

  if (tag === 'table') {
    const rows = Array.from(el.querySelectorAll('tr'));
    if (rows.length === 0) return '';
    const rowsXml = rows
      .map((tr) => {
        const cells = Array.from(tr.children).filter((c) => {
          const ct = c.tagName.toLowerCase();
          return ct === 'td' || ct === 'th';
        });
        const cellsXml = cells
          .map((cell) => {
            const isTh = cell.tagName.toLowerCase() === 'th';
            const runs = collectInlineRuns(cell, { bold: isTh, sizeHalfPt: 22 });
            return `<w:tc><w:tcPr><w:tcBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/></w:tcBorders></w:tcPr><w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr>${runs}</w:p></w:tc>`;
          })
          .join('');
        return `<w:tr>${cellsXml}</w:tr>`;
      })
      .join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr>${rowsXml}</w:tbl>`;
  }

  if (tag === 'div' || tag === 'section' || tag === 'article') {
    const hasBlockChildren = Array.from(el.children).some((c) =>
      ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'table'].includes(c.tagName.toLowerCase())
    );
    if (hasBlockChildren) {
      return Array.from(el.childNodes).map(htmlBlockToOoxml).join('');
    }
  }

  const isHeading = tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4';
  const sizeHalfPt = tag === 'h1' ? 32 : tag === 'h2' ? 28 : tag === 'h3' ? 26 : 24;
  const jc = resolveAlignment(el);
  const indent = el.style?.textIndent ? '<w:ind w:firstLine="1134"/>' : '';
  const pPr = `<w:pPr>${jc ? `<w:jc w:val="${jc}"/>` : ''}${indent}<w:spacing w:after="160" w:line="320" w:lineRule="auto"/></w:pPr>`;
  const runs = collectInlineRuns(el, { bold: isHeading, sizeHalfPt });
  return `<w:p>${pPr}${runs}</w:p>`;
}

function convertHtmlBodyToOoxml(bodyHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${bodyHtml || '<p></p>'}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '<w:p/>';
  const xml = Array.from(root.childNodes).map(htmlBlockToOoxml).join('');
  return xml || '<w:p/>';
}

/**
 * Gera um arquivo `.docx` (em Base64) com Cabeçalho nativo (`word/header1.xml`)
 * e Rodapé nativo (`word/footer1.xml`) contendo o Papel Timbrado da Prefeitura/Secretaria,
 * para que o Google Docs importe o timbre diretamente no cabeçalho/rodapé de todas as páginas.
 */
export async function buildLetterheadDocxBase64(params: {
  timbre: TimbreData;
  bodyHtml: string;
  includeTimbre?: boolean;
}): Promise<string> {
  const useTimbre = params.includeTimbre !== false && params.timbre.style !== 'nenhum';
  const zip = new JSZip();

  const headerImg =
    useTimbre && params.timbre.headerImageUrl
      ? await decodeDataUrlImage(
          params.timbre.headerImageUrl,
          MAX_HEADER_WIDTH_EMU,
          MAX_HEADER_HEIGHT_EMU
        )
      : null;

  const footerImg =
    useTimbre && params.timbre.footerImageUrl
      ? await decodeDataUrlImage(
          params.timbre.footerImageUrl,
          MAX_HEADER_WIDTH_EMU,
          MAX_FOOTER_HEIGHT_EMU
        )
      : null;

  const hasPng = headerImg?.ext === 'png' || footerImg?.ext === 'png';
  const hasJpeg = headerImg?.ext === 'jpeg' || footerImg?.ext === 'jpeg';

  // [Content_Types].xml
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  ${hasJpeg ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : ''}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  ${useTimbre ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ''}
  ${useTimbre ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ''}
</Types>`
  );

  // _rels/.rels
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  // word/_rels/document.xml.rels
  const docRels: string[] = [];
  if (useTimbre) {
    docRels.push(
      '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
    );
    docRels.push(
      '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
    );
  }
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${docRels.join('\n  ')}
</Relationships>`
  );

  // word/header1.xml + media
  if (useTimbre) {
    let headerInner = '';
    if (headerImg) {
      const mediaName = `header.${headerImg.ext}`;
      zip.file(`word/media/${mediaName}`, headerImg.bytes);
      zip.file(
        'word/_rels/header1.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImgH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>
</Relationships>`
      );
      headerInner = buildImageDrawingXml(
        'rIdImgH',
        1,
        'CabecalhoTimbre',
        headerImg.widthEmu,
        headerImg.heightEmu
      );
    } else {
      headerInner = buildTextHeaderXml(params.timbre);
    }

    zip.file(
      'word/header1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  ${headerInner}
</w:hdr>`
    );

    // word/footer1.xml + media
    let footerInner = '';
    if (footerImg) {
      const mediaName = `footer.${footerImg.ext}`;
      zip.file(`word/media/${mediaName}`, footerImg.bytes);
      zip.file(
        'word/_rels/footer1.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImgF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>
</Relationships>`
      );
      footerInner = buildImageDrawingXml(
        'rIdImgF',
        2,
        'RodapeTimbre',
        footerImg.widthEmu,
        footerImg.heightEmu
      );
    } else if (params.timbre.style !== 'imagem_cabecalho') {
      footerInner = buildTextFooterXml(params.timbre);
    } else {
      footerInner = '<w:p/>';
    }

    zip.file(
      'word/footer1.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  ${footerInner}
</w:ftr>`
    );
  }

  // word/document.xml
  const bodyOoxml = convertHtmlBodyToOoxml(params.bodyHtml);
  const sectRefs = useTimbre
    ? '<w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/>'
    : '';

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyOoxml}
    <w:sectPr>
      ${sectRefs}
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1700" w:right="1134" w:bottom="1417" w:left="1134" w:header="454" w:footer="454" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
}

/**
 * Injeta o Cabeçalho e o Rodapé do Papel Timbrado diretamente dentro de um arquivo `.docx`
 * original anexado pelo usuário, preservando 100% das cores, fontes, estilos, tabelas e
 * formatação original do documento Word ao converter para Google Docs.
 */
export async function injectLetterheadIntoDocxBase64(params: {
  sourceDocxBase64: string;
  timbre: TimbreData;
  includeTimbre?: boolean;
  variables?: Record<string, string>;
}): Promise<string> {
  const zip = await JSZip.loadAsync(params.sourceDocxBase64, { base64: true });
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Arquivo .docx inválido (word/document.xml ausente).');
  }

  let docXml = await docFile.async('string');

  // Substitui placeholders {{VAR}} se existirem no documento Word original
  if (params.variables) {
    for (const [token, value] of Object.entries(params.variables)) {
      if (docXml.includes(token)) {
        docXml = docXml.split(token).join(xmlEscape(value));
      }
    }
  }

  const useTimbre = params.includeTimbre !== false && params.timbre.style !== 'nenhum';
  if (!useTimbre) {
    zip.file('word/document.xml', docXml);
    return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
  }

  const headerImg = params.timbre.headerImageUrl
    ? await decodeDataUrlImage(
        params.timbre.headerImageUrl,
        MAX_HEADER_WIDTH_EMU,
        MAX_HEADER_HEIGHT_EMU
      )
    : null;
  const footerImg = params.timbre.footerImageUrl
    ? await decodeDataUrlImage(
        params.timbre.footerImageUrl,
        MAX_HEADER_WIDTH_EMU,
        MAX_FOOTER_HEIGHT_EMU
      )
    : null;

  // 1. Cria word/g360_header.xml + mídia
  let headerInner = '';
  if (headerImg) {
    const mediaName = `g360_header.${headerImg.ext}`;
    zip.file(`word/media/${mediaName}`, headerImg.bytes);
    zip.file(
      'word/_rels/g360_header.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdG360ImgH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>
</Relationships>`
    );
    headerInner = buildImageDrawingXml(
      'rIdG360ImgH',
      9001,
      'CabecalhoTimbre',
      headerImg.widthEmu,
      headerImg.heightEmu
    );
  } else {
    headerInner = buildTextHeaderXml(params.timbre);
  }

  zip.file(
    'word/g360_header.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  ${headerInner}
</w:hdr>`
  );

  // 2. Cria word/g360_footer.xml + mídia
  let footerInner = '';
  if (footerImg) {
    const mediaName = `g360_footer.${footerImg.ext}`;
    zip.file(`word/media/${mediaName}`, footerImg.bytes);
    zip.file(
      'word/_rels/g360_footer.xml.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdG360ImgF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>
</Relationships>`
    );
    footerInner = buildImageDrawingXml(
      'rIdG360ImgF',
      9002,
      'RodapeTimbre',
      footerImg.widthEmu,
      footerImg.heightEmu
    );
  } else if (params.timbre.style !== 'imagem_cabecalho') {
    footerInner = buildTextFooterXml(params.timbre);
  } else {
    footerInner = '<w:p/>';
  }

  zip.file(
    'word/g360_footer.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  ${footerInner}
</w:ftr>`
  );

  // 3. Atualiza [Content_Types].xml
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    let ctXml = await ctFile.async('string');
    const additions: string[] = [];
    if ((headerImg?.ext === 'png' || footerImg?.ext === 'png') && !/Extension="png"/i.test(ctXml)) {
      additions.push('<Default Extension="png" ContentType="image/png"/>');
    }
    if ((headerImg?.ext === 'jpeg' || footerImg?.ext === 'jpeg') && !/Extension="jpeg"/i.test(ctXml)) {
      additions.push('<Default Extension="jpeg" ContentType="image/jpeg"/>');
    }
    if (!ctXml.includes('/word/g360_header.xml')) {
      additions.push(
        '<Override PartName="/word/g360_header.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
      );
    }
    if (!ctXml.includes('/word/g360_footer.xml')) {
      additions.push(
        '<Override PartName="/word/g360_footer.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
      );
    }
    if (additions.length > 0) {
      ctXml = ctXml.replace('</Types>', `  ${additions.join('\n  ')}\n</Types>`);
      zip.file('[Content_Types].xml', ctXml);
    }
  }

  // 4. Atualiza word/_rels/document.xml.rels
  const relsPath = 'word/_rels/document.xml.rels';
  const relsFile = zip.file(relsPath);
  let relsXml = relsFile
    ? await relsFile.async('string')
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

  relsXml = relsXml
    .replace(/<Relationship[^>]*Id="rIdG360Header"[^>]*\/>/g, '')
    .replace(/<Relationship[^>]*Id="rIdG360Footer"[^>]*\/>/g, '');
  const newRels = [
    '<Relationship Id="rIdG360Header" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="g360_header.xml"/>',
    '<Relationship Id="rIdG360Footer" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="g360_footer.xml"/>',
  ].join('\n  ');
  relsXml = relsXml.replace('</Relationships>', `  ${newRels}\n</Relationships>`);
  zip.file(relsPath, relsXml);

  // 5. Injeta headerReference e footerReference no <w:sectPr> de word/document.xml
  if (!/xmlns:r="/.test(docXml)) {
    docXml = docXml.replace(
      '<w:document',
      '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
    );
  }

  const sectRefXml =
    '<w:headerReference w:type="default" r:id="rIdG360Header"/><w:footerReference w:type="default" r:id="rIdG360Footer"/>';

  const lastSectIdx = docXml.lastIndexOf('<w:sectPr');
  if (lastSectIdx >= 0) {
    const endSectIdx = docXml.indexOf('</w:sectPr>', lastSectIdx);
    if (endSectIdx >= 0) {
      const before = docXml.slice(0, lastSectIdx);
      let sectChunk = docXml.slice(lastSectIdx, endSectIdx + '</w:sectPr>'.length);
      const after = docXml.slice(endSectIdx + '</w:sectPr>'.length);

      // Remove cabeçalhos/rodapés antigos e titlePg para que o timbre da prefeitura apareça em todas as páginas
      sectChunk = sectChunk
        .replace(/<w:headerReference[^>]*\/>/g, '')
        .replace(/<w:footerReference[^>]*\/>/g, '')
        .replace(/<w:titlePg[^>]*\/>/g, '');

      // Garante margem superior confortável para o cabeçalho timbrado
      if (/<w:pgMar[^>]*\/>/.test(sectChunk)) {
        sectChunk = sectChunk.replace(/<w:pgMar([^>]*)\/>/, (_full, attrs: string) => {
          let nextAttrs = attrs;
          if (/w:header="\d+"/.test(nextAttrs)) {
            nextAttrs = nextAttrs.replace(/w:header="\d+"/, 'w:header="454"');
          } else {
            nextAttrs += ' w:header="454"';
          }
          if (/w:footer="\d+"/.test(nextAttrs)) {
            nextAttrs = nextAttrs.replace(/w:footer="\d+"/, 'w:footer="454"');
          } else {
            nextAttrs += ' w:footer="454"';
          }
          const topMatch = /w:top="(\d+)"/.exec(nextAttrs);
          if (topMatch && Number(topMatch[1]) < 1550) {
            nextAttrs = nextAttrs.replace(/w:top="\d+"/, 'w:top="1650"');
          }
          return `<w:pgMar${nextAttrs}/>`;
        });
      }

      sectChunk = sectChunk.replace(/<w:sectPr([^>]*)>/, `<w:sectPr$1>${sectRefXml}`);
      docXml = before + sectChunk + after;
    }
  } else {
    docXml = docXml.replace(
      '</w:body>',
      `<w:sectPr>${sectRefXml}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1650" w:right="1134" w:bottom="1417" w:left="1134" w:header="454" w:footer="454" w:gutter="0"/></w:sectPr></w:body>`
    );
  }

  zip.file('word/document.xml', docXml);
  return zip.generateAsync({ type: 'base64', compression: 'DEFLATE' });
}
