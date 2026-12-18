/**
 * Desenho do cenário do "Prefeitura Rush": teto, paredes com portas de setores,
 * quadros de aviso, janelas, plantas e bebedouros passando em perspectiva,
 * piso em 3 pistas, luminárias, vinheta e efeitos de velocidade.
 */
import { CANVAS_H, CANVAS_W, HORIZON_Y, PLAYER_Y, ZONES, perspectiveOf, type GameState, type ZoneTheme } from './types';

const CX = CANVAS_W / 2;
const BACK_WALL_TOP = 88;
const PROP_SPACING = 0.2;
const SECTOR_NAMES = ['PROTOCOLO', 'RH', 'TESOURARIA', 'OUVIDORIA', 'JURÍDICO', 'COMPRAS', 'CONTROLE INTERNO', 'TI', 'LICITAÇÕES', 'GABINETE'];

type PropKind = 'door' | 'window' | 'board' | 'plant' | 'cooler' | 'none';
const PROP_SEQUENCE: PropKind[] = ['door', 'board', 'plant', 'window', 'door', 'cooler', 'none', 'window', 'board', 'door', 'plant', 'none'];

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Geometria de uma seção do corredor na perspectiva `p` (0 horizonte .. 1 jogador). */
function section(p: number) {
  const floorY = HORIZON_Y + (PLAYER_Y - HORIZON_Y) * p;
  const half = 54 + 258 * p;
  const wallH = 60 + 420 * p;
  return { floorY, half, wallH, left: CX - half, right: CX + half, ceilY: floorY - wallH };
}

/** Ponto sobre a parede (lado -1 esquerda / 1 direita) em profundidade z e altura relativa h (0 piso .. 1 teto). */
function wallPoint(side: -1 | 1, z: number, h: number): [number, number] {
  const s = section(perspectiveOf(z));
  return [side < 0 ? s.left : s.right, s.floorY - s.wallH * h];
}

function quadOnWall(ctx: CanvasRenderingContext2D, side: -1 | 1, z1: number, z2: number, h1: number, h2: number): void {
  const a = wallPoint(side, z1, h1);
  const b = wallPoint(side, z2, h1);
  const c = wallPoint(side, z2, h2);
  const d = wallPoint(side, z1, h2);
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.lineTo(c[0], c[1]);
  ctx.lineTo(d[0], d[1]);
  ctx.closePath();
}

function drawShell(ctx: CanvasRenderingContext2D, zone: ZoneTheme): void {
  ctx.fillStyle = zone.ceiling;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const near = section(1.4);
  const far = section(0);

  // Paredes laterais
  for (const side of [-1, 1] as const) {
    const xf = side < 0 ? far.left : far.right;
    const xn = side < 0 ? near.left : near.right;
    const grad = ctx.createLinearGradient(xf, 0, xn, 0);
    grad.addColorStop(0, zone.wallTrim);
    grad.addColorStop(1, zone.wall);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(xf, BACK_WALL_TOP);
    ctx.lineTo(xf, HORIZON_Y);
    ctx.lineTo(xn, near.floorY);
    ctx.lineTo(xn, near.ceilY);
    ctx.closePath();
    ctx.fill();

    // Rodapé
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.moveTo(xf, HORIZON_Y - 4);
    ctx.lineTo(xf, HORIZON_Y);
    ctx.lineTo(xn, near.floorY);
    ctx.lineTo(xn, near.floorY - 26);
    ctx.closePath();
    ctx.fill();
  }

  // Piso
  const floorGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, CANVAS_H);
  floorGrad.addColorStop(0, zone.floorB);
  floorGrad.addColorStop(1, zone.floorA);
  ctx.fillStyle = floorGrad;
  ctx.beginPath();
  ctx.moveTo(far.left, HORIZON_Y);
  ctx.lineTo(far.right, HORIZON_Y);
  ctx.lineTo(near.right, near.floorY);
  ctx.lineTo(near.left, near.floorY);
  ctx.closePath();
  ctx.fill();

  // Parede do fundo com placa do setor
  ctx.fillStyle = zone.wallTrim;
  ctx.fillRect(far.left, BACK_WALL_TOP, far.half * 2, HORIZON_Y - BACK_WALL_TOP);
  const glow = ctx.createRadialGradient(CX, HORIZON_Y - 18, 4, CX, HORIZON_Y - 18, 70);
  glow.addColorStop(0, 'rgba(255,255,255,0.22)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(far.left, BACK_WALL_TOP, far.half * 2, HORIZON_Y - BACK_WALL_TOP);
}

function drawSign(ctx: CanvasRenderingContext2D, zone: ZoneTheme, turbo: boolean): void {
  ctx.fillStyle = turbo ? '#f59e0b' : zone.accent;
  ctx.beginPath();
  ctx.roundRect(CX - 52, HORIZON_Y - 52, 104, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 10px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(turbo ? 'MODO TURBO!' : zone.name.toUpperCase(), CX, HORIZON_Y - 42);
}

function drawLanes(ctx: CanvasRenderingContext2D, st: GameState, zone: ZoneTheme): void {
  // Ladrilhos alternados descendo (sensação de velocidade)
  const tile = 0.1;
  const offset = st.travel % (tile * 2);
  for (let i = -1; i < 12; i++) {
    const z1 = i * tile - offset;
    const z2 = z1 + tile;
    if (z2 < -0.25 || z1 > 1) continue;
    if (((i % 2) + 2) % 2 !== 0) continue;
    const a = section(perspectiveOf(Math.min(1, z1)));
    const b = section(perspectiveOf(Math.min(1, z2)));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.beginPath();
    ctx.moveTo(a.left, a.floorY);
    ctx.lineTo(a.right, a.floorY);
    ctx.lineTo(b.right, b.floorY);
    ctx.lineTo(b.left, b.floorY);
    ctx.closePath();
    ctx.fill();
  }

  // Tapete central da pista do meio
  const far = section(0);
  const near = section(1.4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.beginPath();
  ctx.moveTo(CX - far.half * 0.3, HORIZON_Y);
  ctx.lineTo(CX + far.half * 0.3, HORIZON_Y);
  ctx.lineTo(CX + near.half * 0.3, near.floorY);
  ctx.lineTo(CX - near.half * 0.3, near.floorY);
  ctx.closePath();
  ctx.fill();

  // Divisórias das pistas
  const turbo = st.coffeeTimer > 0;
  ctx.strokeStyle = turbo ? 'rgba(251, 191, 36, 0.7)' : `${zone.accent}88`;
  ctx.lineWidth = 2.5;
  for (const k of [-0.32, 0.32]) {
    ctx.beginPath();
    ctx.moveTo(CX + far.half * k, HORIZON_Y);
    ctx.lineTo(CX + near.half * k, near.floorY);
    ctx.stroke();
  }
}

function drawCeilingLights(ctx: CanvasRenderingContext2D, st: GameState, zone: ZoneTheme): void {
  const turbo = st.coffeeTimer > 0;
  const spacing = 0.16;
  const offset = st.travel % spacing;
  for (let i = 0; i < 8; i++) {
    const z = i * spacing - offset;
    if (z < -0.1 || z > 1) continue;
    const p = perspectiveOf(z);
    const s = section(p);
    const w = s.half * 0.42;
    const h = Math.max(2, 9 * p);
    const y = s.ceilY + 6 * p;
    if (y < -20) continue;
    const alpha = 0.25 + p * 0.6;
    ctx.fillStyle = turbo ? `rgba(251, 191, 36, ${alpha})` : `rgba(${zone.lamp}, ${alpha})`;
    ctx.fillRect(CX - w / 2, y, w, h);
    // Halo de luz
    ctx.fillStyle = turbo ? `rgba(251, 191, 36, ${alpha * 0.12})` : `rgba(${zone.lamp}, ${alpha * 0.1})`;
    ctx.fillRect(CX - w * 0.8, y + h, w * 1.6, h * 2.5);
  }
}

function drawProp(ctx: CanvasRenderingContext2D, kind: PropKind, side: -1 | 1, z: number, seed: number, zone: ZoneTheme): void {
  const z2 = z + 0.07;
  if (kind === 'door') {
    quadOnWall(ctx, side, z, z2, 0, 0.58);
    ctx.fillStyle = '#5b4636';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Visor de vidro
    quadOnWall(ctx, side, z + 0.022, z2 - 0.022, 0.38, 0.52);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.fill();
    // Placa com nome do setor
    const p = perspectiveOf(z + 0.035);
    if (p > 0.32) {
      const [x, y] = wallPoint(side, z + 0.035, 0.66);
      const name = SECTOR_NAMES[Math.floor(seed * SECTOR_NAMES.length)] ?? 'SETOR';
      ctx.font = `800 ${Math.round(5 + 9 * p)}px ui-sans-serif, system-ui, sans-serif`;
      const tw = ctx.measureText(name).width + 8 * p;
      ctx.fillStyle = zone.accent;
      ctx.fillRect(x - (side < 0 ? 0 : tw), y - 7 * p - 2, tw, 14 * p + 4);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = side < 0 ? 'left' : 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, x + side * -4 * p, y);
    }
  } else if (kind === 'window') {
    quadOnWall(ctx, side, z, z2 + 0.03, 0.3, 0.75);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();
    quadOnWall(ctx, side, z + 0.045, z + 0.05, 0.3, 0.75);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  } else if (kind === 'board') {
    quadOnWall(ctx, side, z, z2, 0.28, 0.55);
    ctx.fillStyle = '#b45309';
    ctx.fill();
    const colors = ['#fef9c3', '#fecaca', '#bfdbfe', '#ffffff'];
    for (let i = 0; i < 3; i++) {
      const zz = z + 0.01 + i * 0.02;
      quadOnWall(ctx, side, zz, zz + 0.014, 0.33 + (i % 2) * 0.05, 0.48 + (i % 2) * 0.03);
      ctx.fillStyle = colors[(i + Math.floor(seed * 4)) % colors.length];
      ctx.fill();
    }
  } else if (kind === 'plant' || kind === 'cooler') {
    const p = perspectiveOf(z + 0.03);
    const [wx, wy] = wallPoint(side, z + 0.03, 0);
    const x = wx - side * 16 * p;
    const s = 0.2 + p;
    ctx.save();
    ctx.translate(x, wy);
    if (kind === 'plant') {
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.roundRect(-12 * s, -22 * s, 24 * s, 22 * s, 4 * s);
      ctx.fill();
      ctx.fillStyle = '#16a34a';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse((i - 2) * 7 * s, -38 * s - Math.abs(i - 2) * -4 * s, 6 * s, 18 * s, (i - 2) * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(-11 * s, -46 * s, 22 * s, 46 * s, 3 * s);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(-9 * s, -72 * s, 18 * s, 26 * s, 6 * s);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawWallProps(ctx: CanvasRenderingContext2D, st: GameState, zone: ZoneTheme): void {
  const base = Math.floor(st.travel / PROP_SPACING);
  const offset = st.travel - base * PROP_SPACING;
  // Do fundo para a frente
  for (let i = 6; i >= -1; i--) {
    const z = i * PROP_SPACING - offset;
    if (z > 0.98 || z < -0.3) continue;
    const slot = base + i;
    for (const side of [-1, 1] as const) {
      const seed = hash(slot * 2 + (side > 0 ? 1 : 0));
      const kind = PROP_SEQUENCE[Math.floor(seed * PROP_SEQUENCE.length)] ?? 'none';
      if (kind !== 'none') drawProp(ctx, kind, side, z, hash(slot + 17), zone);
    }
  }
}

function drawSpeedLines(ctx: CanvasRenderingContext2D, st: GameState, now: number): void {
  const intensity = st.coffeeTimer > 0 ? 1 : Math.max(0, (st.speed - 0.95) / 0.5);
  if (intensity <= 0.05) return;
  ctx.save();
  ctx.strokeStyle = st.coffeeTimer > 0 ? 'rgba(253, 224, 71, 0.5)' : 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  const count = Math.round(14 * intensity);
  for (let i = 0; i < count; i++) {
    const ang = hash(i + Math.floor(now / 60)) * Math.PI * 2;
    const r1 = 210 + hash(i * 3 + Math.floor(now / 60)) * 90;
    const r2 = r1 + 60 + 80 * intensity;
    ctx.globalAlpha = 0.5 * intensity;
    ctx.beginPath();
    ctx.moveTo(CX + Math.cos(ang) * r1, HORIZON_Y + 60 + Math.sin(ang) * r1 * 0.7);
    ctx.lineTo(CX + Math.cos(ang) * r2, HORIZON_Y + 60 + Math.sin(ang) * r2 * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

/** Desenha todo o fundo (atrás das entidades). */
export function drawScene(ctx: CanvasRenderingContext2D, st: GameState): void {
  const zone = ZONES[st.zoneIndex] ?? ZONES[0];
  drawShell(ctx, zone);
  drawSign(ctx, zone, st.coffeeTimer > 0);
  drawCeilingLights(ctx, st, zone);
  drawLanes(ctx, st, zone);
  drawWallProps(ctx, st, zone);
}

/** Camada final por cima de tudo: vinheta, linhas de velocidade e flashes. */
export function drawOverlayFx(ctx: CanvasRenderingContext2D, st: GameState, now: number): void {
  drawSpeedLines(ctx, st, now);

  const vignette = ctx.createRadialGradient(CX, CANVAS_H * 0.55, CANVAS_H * 0.35, CX, CANVAS_H * 0.55, CANVAS_W * 0.75);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, st.coffeeTimer > 0 ? 'rgba(120, 53, 15, 0.45)' : 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (st.zoneFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${st.zoneFlash * 0.22})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
  if (st.flash > 0) {
    ctx.fillStyle = `rgba(239, 68, 68, ${st.flash * 0.35})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
  if (st.stumbleTimer > 0 && st.mode === 'running') {
    const pulse = 0.12 + Math.sin(now / 120) * 0.06;
    ctx.strokeStyle = `rgba(248, 113, 113, ${pulse * Math.min(1, st.stumbleTimer)})`;
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, CANVAS_W, CANVAS_H);
  }
}
