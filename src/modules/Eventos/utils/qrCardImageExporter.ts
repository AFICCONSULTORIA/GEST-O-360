import QRCode from 'qrcode';
import type { EventQrCard, EventQrProject } from '../types';
import { getPersonInitials } from '../components/EventBadgeIcon';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#2563eb').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 37, g: 99, b: 235 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function darkenHex(hex: string, factor = 0.28): string {
  const { r, g, b } = hexToRgb(hex);
  const dr = Math.max(0, Math.round(r * (1 - factor)));
  const dg = Math.max(0, Math.round(g * (1 - factor)));
  const db = Math.max(0, Math.round(b * (1 - factor)));
  return `rgb(${dr}, ${dg}, ${db})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Junta o restante na última linha com reticências se exceder
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Desenha uma imagem preenchendo o retângulo com enquadramento no topo (object-cover object-top) */
function drawCoverTopImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    // Mantém foco na parte superior (rosto da ilustração) com leve respiro
    sy = Math.min((img.height - sh) * 0.14, img.height - sh);
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/** Desenha um QR Code moderno com módulos arredondados e alto contraste garantido */
function drawStyledQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  accentColor: string
) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const count = qr.modules.size;
  const data = qr.modules.data;
  const quiet = 2;
  const cell = size / (count + quiet * 2);

  // Fundo branco puro para contraste máximo de leitura
  drawRoundedRect(ctx, x, y, size, size, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const isFinderArea = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= count - 7) || (r >= count - 7 && c < 7);

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!data[r * count + c]) continue;
      const px = x + (c + quiet) * cell;
      const py = y + (r + quiet) * cell;

      if (isFinderArea(r, c)) {
        // Cantos do QR com a cor do tema escurecida (altíssimo contraste + toque moderno)
        ctx.fillStyle = darkenHex(accentColor, 0.35);
        ctx.fillRect(px, py, Math.ceil(cell), Math.ceil(cell));
      } else {
        ctx.fillStyle = '#0f172a';
        const pad = cell * 0.06;
        drawRoundedRect(ctx, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.28);
        ctx.fill();
      }
    }
  }

  // Cantoneiras modernas nos 4 vértices do bloco do QR
  const cornerLen = 28;
  const inset = 6;
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x - inset, y + cornerLen);
  ctx.lineTo(x - inset, y - inset);
  ctx.lineTo(x + cornerLen, y - inset);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + size - cornerLen, y - inset);
  ctx.lineTo(x + size + inset, y - inset);
  ctx.lineTo(x + size + inset, y + cornerLen);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x - inset, y + size - cornerLen);
  ctx.lineTo(x - inset, y + size + inset);
  ctx.lineTo(x + cornerLen, y + size + inset);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + size - cornerLen, y + size + inset);
  ctx.lineTo(x + size + inset, y + size + inset);
  ctx.lineTo(x + size + inset, y + size - cornerLen);
  ctx.stroke();
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string) {
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Exporta o cartão individual moderno em PNG de alta resolução (1080x1440)
 * com foto/ilustração, cores do tema, título criativo, frase, nome, cargo e QR Code estilizado.
 */
export async function downloadIndividualQrCardPng(
  card: EventQrCard,
  project: EventQrProject,
  url: string,
  institutionName?: string | null
): Promise<void> {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = card.theme_color || project.accent_color || '#2563eb';
  const darkAccent = darkenHex(accent, 0.32);

  // 1. Fundo moderno com gradiente suave
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#f8fafc');
  bgGrad.addColorStop(0.55, '#ffffff');
  bgGrad.addColorStop(1, rgba(accent, 0.1));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Faixa superior vibrante curva
  const topGrad = ctx.createLinearGradient(0, 0, W, 520);
  topGrad.addColorStop(0, accent);
  topGrad.addColorStop(1, darkAccent);
  ctx.fillStyle = topGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 430);
  ctx.quadraticCurveTo(W / 2, 510, 0, 430);
  ctx.closePath();
  ctx.fill();

  // Brilhos decorativos sutis no topo
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.arc(130, 110, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W - 90, 260, 140, 0, Math.PI * 2);
  ctx.fill();

  // 2. Pílula do nome do evento no topo
  const eventLabel = (project.title || 'EVENTO ESPECIAL').toUpperCase();
  ctx.font = '800 24px "Segoe UI", system-ui, -apple-system, sans-serif';
  const pillTextW = Math.min(ctx.measureText(eventLabel).width, W - 180);
  const pillW = pillTextW + 64;
  const pillX = (W - pillW) / 2;
  drawRoundedRect(ctx, pillX, 46, pillW, 54, 27);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(eventLabel, W / 2, 74, W - 200);

  // 3. Foto / Ilustração em destaque (moldura elevada com sombra)
  const photoW = 470;
  const photoH = 540;
  const photoX = (W - photoW) / 2;
  const photoY = 126;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, photoX - 10, photoY - 10, photoW + 20, photoH + 20, 46);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const avatarImg = card.avatar_url ? await loadImage(card.avatar_url) : null;
  ctx.save();
  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 38);
  ctx.clip();

  if (avatarImg) {
    drawCoverTopImage(ctx, avatarImg, photoX, photoY, photoW, photoH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
    fallbackGrad.addColorStop(0, accent);
    fallbackGrad.addColorStop(1, darkAccent);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(photoX, photoY, photoW, photoH);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 150px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getPersonInitials(card.person_name), photoX + photoW / 2, photoY + photoH / 2);
  }

  // Degradê bem leve na base da foto para profundidade
  const photoShade = ctx.createLinearGradient(0, photoY + photoH - 110, 0, photoY + photoH);
  photoShade.addColorStop(0, 'rgba(0,0,0,0)');
  photoShade.addColorStop(1, 'rgba(15,23,42,0.22)');
  ctx.fillStyle = photoShade;
  ctx.fillRect(photoX, photoY + photoH - 110, photoW, 110);
  ctx.restore();

  // Selo circular decorativo na quina da foto
  const badgeCx = photoX + photoW - 22;
  const badgeCy = photoY + 26;
  ctx.save();
  ctx.shadowColor = 'rgba(15,23,42,0.25)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, 40, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', badgeCx, badgeCy + 2);

  // 4. Textos de Identidade (Título Criativo, Frase, Nome e Cargo)
  let cursorY = photoY + photoH + 54;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const titleText = card.creative_title || card.person_name;
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 56px "Segoe UI", system-ui, -apple-system, sans-serif';
  const titleLines = wrapTextLines(ctx, titleText, W - 130, 2);
  titleLines.forEach((line) => {
    ctx.fillText(line, W / 2, cursorY);
    cursorY += 64;
  });

  if (card.tagline) {
    cursorY += 4;
    ctx.fillStyle = '#475569';
    ctx.font = 'italic 600 28px "Segoe UI", system-ui, -apple-system, sans-serif';
    const tagLines = wrapTextLines(ctx, `“${card.tagline}”`, W - 160, 2);
    tagLines.forEach((line) => {
      ctx.fillText(line, W / 2, cursorY);
      cursorY += 36;
    });
  }

  // Pílula com Nome + Cargo
  cursorY += 18;
  const nameBlockH = card.role_title ? 94 : 62;
  const nameBlockW = Math.min(760, W - 140);
  const nameBlockX = (W - nameBlockW) / 2;
  drawRoundedRect(ctx, nameBlockX, cursorY, nameBlockW, nameBlockH, 24);
  ctx.fillStyle = rgba(accent, 0.1);
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.25);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = darkAccent;
  ctx.font = '900 36px "Segoe UI", system-ui, -apple-system, sans-serif';
  ctx.fillText(card.person_name, W / 2, cursorY + 14, nameBlockW - 40);

  if (card.role_title) {
    ctx.fillStyle = '#475569';
    ctx.font = '700 23px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.fillText(card.role_title, W / 2, cursorY + 56, nameBlockW - 40);
  }

  // 5. Card Inferior do QR Code (elegante, elevado e super legível)
  const qrCardW = W - 120;
  const qrCardH = 310;
  const qrCardX = 60;
  const qrCardY = H - qrCardH - 86;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 36);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.24);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  const qrSize = 248;
  const qrX = qrCardX + 34;
  const qrY = qrCardY + (qrCardH - qrSize) / 2;
  drawStyledQrCode(ctx, url, qrX, qrY, qrSize, accent);

  // Texto ao lado do QR Code
  const infoX = qrX + qrSize + 44;
  const infoMaxW = qrCardX + qrCardW - infoX - 36;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Badge "RECADO EXCLUSIVO"
  drawRoundedRect(ctx, infoX, qrY + 14, 240, 38, 19);
  ctx.fillStyle = rgba(accent, 0.14);
  ctx.fill();
  ctx.fillStyle = darkAccent;
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('RECADO EXCLUSIVO', infoX + 22, qrY + 23);

  // Chamada principal
  const ctaText = project.qr_call_to_action || 'Aponte a câmera: tem um recado só para você';
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 34px "Segoe UI", system-ui, -apple-system, sans-serif';
  const ctaLines = wrapTextLines(ctx, ctaText, infoMaxW, 3);
  let ctaY = qrY + 72;
  ctaLines.forEach((line) => {
    ctx.fillText(line, infoX, ctaY);
    ctaY += 42;
  });

  // Instrução discreta
  ctx.fillStyle = '#64748b';
  ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Escaneie com a câmera do celular', infoX, qrY + qrSize - 26);

  // 6. Rodapé
  const footerText = [project.sender_name, institutionName].filter(Boolean).join('  •  ') || 'Gestão 360 Eventos';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#64748b';
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(footerText, W / 2, H - 40, W - 120);

  triggerCanvasDownload(canvas, `cartao-qrcode-${card.slug}`);
}

/**
 * Exporta o cartão geral do evento em PNG de alta resolução (1080x1350)
 * pronto para WhatsApp, telão ou impressão.
 */
export async function downloadGeneralQrCardPng(
  project: EventQrProject,
  url: string,
  institutionName?: string | null
): Promise<void> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = project.accent_color || '#2563eb';
  const darkAccent = darkenHex(accent, 0.34);

  // Fundo vibrante moderno
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, accent);
  bgGrad.addColorStop(1, darkAccent);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Círculos decorativos translúcidos
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.arc(140, 160, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W - 110, H - 180, 260, 0, Math.PI * 2);
  ctx.fill();

  // Pílula superior
  const badgeText = 'QR CODE OFICIAL DO EVENTO';
  ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 64;
  drawRoundedRect(ctx, (W - badgeW) / 2, 74, badgeW, 50, 25);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, W / 2, 100);

  // Título do Evento
  ctx.textBaseline = 'top';
  ctx.font = '900 62px "Segoe UI", system-ui, -apple-system, sans-serif';
  const titleLines = wrapTextLines(ctx, project.title, W - 140, 2);
  let y = 158;
  titleLines.forEach((line) => {
    ctx.fillText(line, W / 2, y);
    y += 72;
  });

  if (project.subtitle) {
    y += 6;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
    const subLines = wrapTextLines(ctx, project.subtitle, W - 180, 2);
    subLines.forEach((line) => {
      ctx.fillText(line, W / 2, y);
      y += 38;
    });
  }

  // Card branco central com QR Code grande
  const cardW = 760;
  const cardH = 740;
  const cardX = (W - cardW) / 2;
  const cardY = 415;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const qrSize = 480;
  const qrX = (W - qrSize) / 2;
  const qrY = cardY + 62;
  drawStyledQrCode(ctx, url, qrX, qrY, qrSize, accent);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
  const ctaLines = wrapTextLines(
    ctx,
    project.qr_call_to_action || 'Aponte a câmera: tem um recado especial para você',
    cardW - 100,
    2
  );
  let ctaY = qrY + qrSize + 44;
  ctaLines.forEach((line) => {
    ctx.fillText(line, W / 2, ctaY);
    ctaY += 42;
  });

  // Rodapé
  const meta = [project.event_date, project.event_location, project.sender_name || institutionName]
    .filter(Boolean)
    .join('  •  ');
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta || 'Gestão 360 Eventos', W / 2, H - 86, W - 120);

  triggerCanvasDownload(canvas, `cartao-qrcode-geral-${project.slug}`);
}
