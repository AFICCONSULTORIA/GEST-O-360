/**
 * Desenho das entidades do "Prefeitura Rush": obstáculos, carimbos, power-ups,
 * o servidor corredor, partículas e textos flutuantes.
 */
import { CANVAS_H, PLAYER_Z, POWER_UP_INFO, projectPoint, type GameState, type RunnerCoin, type RunnerObstacle, type RunnerPowerUp } from './types';

const FONT = 'ui-sans-serif, system-ui, sans-serif';

function shadow(ctx: CanvasRenderingContext2D, w: number, s: number, alpha = 0.38): void {
  ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 3 * s, w * 0.56, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function label(ctx: CanvasRenderingContext2D, text: string, color: string, size: number, x: number, y: number): void {
  ctx.fillStyle = color;
  ctx.font = `900 ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawBoxes(ctx: CanvasRenderingContext2D, s: number): void {
  const w = 80 * s;
  const h = 44 * s;
  shadow(ctx, w, s);
  // Duas caixas lado a lado + uma por cima
  const boxes: Array<[number, number, number, number]> = [
    [-w / 2, -h, w * 0.52, h],
    [w * 0.02, -h * 0.9, w * 0.48, h * 0.9],
  ];
  for (const [bx, by, bw, bh] of boxes) {
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.2, 2.2 * s);
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4 * s);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bx - 1 * s, by - 5 * s, bw + 2 * s, 7 * s);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(bx + bw * 0.2, by + bh * 0.35, bw * 0.6, bh * 0.28);
  }
  if (s > 0.42) label(ctx, 'PULE ↑', '#fef3c7', 10 * s, 0, -h - 14 * s);
}

function drawBanner(ctx: CanvasRenderingContext2D, s: number, now: number): void {
  const w = 96 * s;
  const postH = 104 * s;
  const bannerH = 40 * s;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-w / 2, -postH, 7 * s, postH);
  ctx.fillRect(w / 2 - 7 * s, -postH, 7 * s, postH);
  // Base das hastes
  ctx.fillStyle = '#475569';
  ctx.fillRect(-w / 2 - 4 * s, -4 * s, 15 * s, 4 * s);
  ctx.fillRect(w / 2 - 11 * s, -4 * s, 15 * s, 4 * s);
  const wave = Math.sin(now / 200) * 2 * s;
  ctx.fillStyle = '#e11d48';
  ctx.strokeStyle = '#881337';
  ctx.lineWidth = Math.max(1.2, 2.2 * s);
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 4 * s, -postH + wave, w + 8 * s, bannerH, 5 * s);
  ctx.fill();
  ctx.stroke();
  if (s > 0.42) {
    label(ctx, 'REUNIÃO', '#ffffff', 10.5 * s, 0, -postH + wave + bannerH * 0.36);
    label(ctx, 'ABAIXE ↓', '#fde047', 9 * s, 0, -postH + wave + bannerH * 0.72);
  }
}

function drawCabinet(ctx: CanvasRenderingContext2D, s: number): void {
  const w = 82 * s;
  const h = 116 * s;
  shadow(ctx, w, s, 0.42);
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = Math.max(1.2, 2.2 * s);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h, w, h, 6 * s);
  ctx.fill();
  ctx.stroke();
  // Lateral com profundidade
  ctx.fillStyle = '#334155';
  ctx.fillRect(w / 2 - 6 * s, -h + 4 * s, 6 * s, h - 8 * s);
  for (let g = 0; g < 3; g++) {
    const gy = -h + 10 * s + g * 34 * s;
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-w * 0.4, gy, w * 0.76, 27 * s);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-w * 0.14, gy + 11 * s, w * 0.28, 5 * s);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-w * 0.32, gy + 4 * s, w * 0.16, 5 * s);
  }
  if (s > 0.45) label(ctx, 'DESVIE ⇄', '#fca5a5', 9.5 * s, 0, -h - 9 * s);
}

function drawCart(ctx: CanvasRenderingContext2D, s: number, now: number): void {
  const w = 76 * s;
  const h = 62 * s;
  shadow(ctx, w, s, 0.45);
  // Rodas
  ctx.fillStyle = '#0f172a';
  for (const wx of [-w * 0.34, w * 0.34]) {
    ctx.beginPath();
    ctx.arc(wx, -5 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cesto metálico
  ctx.fillStyle = '#0e7490';
  ctx.strokeStyle = '#083344';
  ctx.lineWidth = Math.max(1.2, 2.2 * s);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h, w, h - 10 * s, 6 * s);
  ctx.fill();
  ctx.stroke();
  // Envelopes saindo do cesto
  const env = ['#fef3c7', '#ffffff', '#fde68a'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = env[i];
    ctx.fillRect(-w * 0.36 + i * w * 0.25, -h - 12 * s + (i % 2) * 5 * s, w * 0.22, 16 * s);
  }
  label(ctx, s > 0.45 ? 'CORREIO' : '', '#cffafe', 9 * s, 0, -h * 0.5);
  // Giroflex piscando
  const on = Math.floor(now / 160) % 2 === 0;
  ctx.fillStyle = on ? '#ef4444' : '#7f1d1d';
  ctx.beginPath();
  ctx.arc(0, -h - 16 * s, 5 * s, 0, Math.PI * 2);
  ctx.fill();
  if (on) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.3)';
    ctx.beginPath();
    ctx.arc(0, -h - 16 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s > 0.45) label(ctx, 'VEM AÍ! ⇄', '#fca5a5', 9.5 * s, 0, -h - 30 * s);
}

export function drawObstacle(ctx: CanvasRenderingContext2D, ob: RunnerObstacle, now: number): void {
  const p = projectPoint(ob.lane, ob.z);
  ctx.save();
  ctx.translate(p.x, p.y);
  if (ob.smashed) {
    ctx.globalAlpha = 0.3;
    ctx.rotate(0.25);
  }
  if (ob.kind === 'low_boxes') drawBoxes(ctx, p.scale);
  else if (ob.kind === 'high_banner') drawBanner(ctx, p.scale, now);
  else if (ob.kind === 'tall_cabinet') drawCabinet(ctx, p.scale);
  else drawCart(ctx, p.scale, now);
  ctx.restore();
}

export function drawCoin(ctx: CanvasRenderingContext2D, coin: RunnerCoin, now: number, doubled: boolean): void {
  const p = projectPoint(coin.lane, coin.z);
  const s = p.scale;
  const bob = Math.sin(now / 150 + coin.id) * 3 * s;
  const r = 12 * s;
  const spin = Math.cos(now / 180 + coin.id * 0.7);
  ctx.save();
  ctx.translate(p.x, p.y - 26 * s - coin.height * s + bob);
  ctx.fillStyle = doubled ? 'rgba(167, 139, 250, 0.32)' : 'rgba(250, 204, 21, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(Math.max(0.18, Math.abs(spin)), 1);
  ctx.fillStyle = spin > 0 ? '#facc15' : '#eab308';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = Math.max(1, 2 * s);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (s > 0.4 && Math.abs(spin) > 0.45) label(ctx, '★', '#78350f', 10 * s, 0, 0.5);
  ctx.restore();
}

export function drawPowerUp(ctx: CanvasRenderingContext2D, pw: RunnerPowerUp, now: number): void {
  const p = projectPoint(pw.lane, pw.z);
  const s = p.scale;
  const bob = Math.sin(now / 130 + pw.id) * 6 * s;
  const r = 19 * s;
  const info = POWER_UP_INFO[pw.kind];
  ctx.save();
  ctx.translate(p.x, p.y - 38 * s + bob);
  // Raios girando
  ctx.save();
  ctx.rotate(now / 600);
  ctx.fillStyle = info.glow;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 2.1, -r * 0.35);
    ctx.lineTo(r * 2.1, r * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = info.color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, 2.5 * s);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (s > 0.36) {
    ctx.font = `${Math.round(17 * s)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.symbol, 0, 1);
  }
  ctx.restore();
}

function drawRunnerBody(ctx: CanvasRenderingContext2D, st: GameState, shirt: string, sleeve: string): void {
  const sliding = st.slideTimer > 0 && st.jumpY < 10;
  const airborne = st.jumpY > 6;
  const squash = st.landSquash * 0.12;

  if (sliding) {
    // Deslizando de lado, apoiado em um braço
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-30, -16, 34, 12, 6);
    ctx.fill();
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.roundRect(-8, -36, 40, 26, 10);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, -34, 5, 18);
    ctx.fillStyle = '#fcd9b6';
    ctx.beginPath();
    ctx.arc(26, -44, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f2a1d';
    ctx.beginPath();
    ctx.arc(26, -48, 13.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    // Rastro de poeira
    ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-36 - i * 10, -6 - (i % 2) * 4, 5 - i, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  ctx.scale(1 + squash, 1 - squash);
  const phase = st.runPhase * 12;
  const legSwing = airborne ? 0 : Math.sin(phase) * 12;
  const armSwing = airborne ? -14 : Math.cos(phase) * 9;
  const tuck = airborne ? 8 : 0;

  // Pernas (calça social)
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -32);
  ctx.lineTo(-10, -4 + legSwing * 0.6 - tuck);
  ctx.moveTo(8, -32);
  ctx.lineTo(10, -4 - legSwing * 0.6 - tuck);
  ctx.stroke();
  // Sapatos
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-16, -7 + legSwing * 0.6 - tuck, 13, 8, 4);
  ctx.roundRect(3, -7 - legSwing * 0.6 - tuck, 13, 8, 4);
  ctx.fill();

  // Tronco
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(-20, -70, 40, 42, 12);
  ctx.fill();
  // Pasta de documentos nas costas
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.roundRect(-14, -64, 28, 26, 5);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-3, -60, 6, 4);
  // Cordão do crachá
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -70);
  ctx.lineTo(0, -60);
  ctx.lineTo(10, -70);
  ctx.stroke();

  // Braços
  ctx.strokeStyle = sleeve;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-20, -62);
  ctx.lineTo(-28, -40 - armSwing);
  ctx.moveTo(20, -62);
  ctx.lineTo(28, -40 + armSwing);
  ctx.stroke();
  ctx.fillStyle = '#fcd9b6';
  ctx.beginPath();
  ctx.arc(-28, -40 - armSwing, 4.5, 0, Math.PI * 2);
  ctx.arc(28, -40 + armSwing, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Cabeça (vista de costas) + cabelo
  ctx.fillStyle = '#fcd9b6';
  ctx.beginPath();
  ctx.arc(0, -84, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f2a1d';
  ctx.beginPath();
  ctx.arc(0, -86, 15.5, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();
  ctx.fillRect(-15, -87, 30, 8);
}

export function drawPlayer(ctx: CanvasRenderingContext2D, st: GameState, now: number): void {
  const p = projectPoint(st.visualLane, PLAYER_Z);
  const turbo = st.coffeeTimer > 0;
  const shirt = turbo ? '#f59e0b' : '#f8fafc';
  const sleeve = turbo ? '#fbbf24' : '#e2e8f0';
  const tilt = (st.lane - st.visualLane) * -0.25;

  // Sombra no chão
  const shadowScale = Math.max(0.4, 1 - st.jumpY / 190);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 6, 30 * shadowScale, 9 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rastro de imagens no Turbo Café
  if (turbo) {
    for (let i = 3; i >= 1; i--) {
      ctx.save();
      ctx.globalAlpha = 0.12 * (4 - i);
      ctx.translate(p.x, p.y - st.jumpY + i * 14);
      drawRunnerBody(ctx, st, '#fbbf24', '#fde68a');
      ctx.restore();
    }
  }

  ctx.save();
  if (st.invulnTimer > 0 && st.coffeeTimer <= 0 && Math.floor(now / 80) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.translate(p.x, p.y - st.jumpY);
  ctx.rotate(tilt);

  if (st.hasShield || turbo) {
    const pulse = 1 + Math.sin(now / 140) * 0.05;
    ctx.strokeStyle = turbo ? 'rgba(251, 191, 36, 0.85)' : 'rgba(34, 211, 238, 0.85)';
    ctx.fillStyle = turbo ? 'rgba(251, 191, 36, 0.1)' : 'rgba(34, 211, 238, 0.1)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const sliding = st.slideTimer > 0 && st.jumpY < 10;
    ctx.ellipse(0, sliding ? -26 : -50, 44 * pulse, (sliding ? 32 : 60) * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  drawRunnerBody(ctx, st, shirt, sleeve);
  ctx.restore();

  // Ímã: arco rosa acima da cabeça
  if (st.magnetTimer > 0) {
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.6)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const r = 50 + ((now / 8 + i * 30) % 60);
      ctx.globalAlpha = 1 - (r - 50) / 60;
      ctx.beginPath();
      ctx.arc(p.x, p.y - st.jumpY - 50, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

export function drawParticlesAndTexts(ctx: CanvasRenderingContext2D, st: GameState): void {
  for (const pt of st.particles) {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const t of st.texts) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, t.alpha));
    ctx.font = `900 ${Math.round(t.size)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }
}

export function drawCountdown(ctx: CanvasRenderingContext2D, st: GameState): void {
  if (st.mode !== 'countdown') return;
  const n = Math.ceil(st.countdown);
  const frac = st.countdown - Math.floor(st.countdown);
  ctx.save();
  ctx.globalAlpha = Math.min(1, frac * 2 + 0.2);
  ctx.font = `900 ${Math.round(70 + (1 - frac) * 30)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  const txt = n > 0 ? String(n) : 'JÁ!';
  ctx.strokeText(txt, 360, CANVAS_H * 0.42);
  ctx.fillStyle = '#fde047';
  ctx.fillText(txt, 360, CANVAS_H * 0.42);
  ctx.restore();
}

/** HUD desenhado no canvas (pontos, multiplicador e combo), visível também em tela cheia. */
export function drawCanvasHud(ctx: CanvasRenderingContext2D, st: GameState, multiplier: number): void {
  if (st.mode === 'idle') return;
  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = `900 26px ${FONT}`;
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
  const score = Math.floor(st.score).toLocaleString('pt-BR');
  ctx.strokeText(score, 704, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(score, 704, 12);

  ctx.font = `800 15px ${FONT}`;
  const coinTxt = `★ ${st.coins}`;
  ctx.strokeText(coinTxt, 704, 44);
  ctx.fillStyle = '#facc15';
  ctx.fillText(coinTxt, 704, 44);

  const multTxt = `x${multiplier}`;
  ctx.font = `900 18px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.beginPath();
  ctx.roundRect(12, 446, 54, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.fillText(multTxt, 22, 454);

  if (st.combo >= 3) {
    ctx.font = `900 16px ${FONT}`;
    ctx.fillStyle = '#fef08a';
    ctx.strokeText(`Combo ${st.combo}`, 76, 455);
    ctx.fillText(`Combo ${st.combo}`, 76, 455);
    // Barra do tempo do combo
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(76, 474, 80, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(76, 474, 80 * Math.max(0, st.comboTimer / 1.6), 4);
  }
  ctx.restore();
}
