import React, { useEffect, useId, useRef } from 'react';
import './MaintenanceFunnyScene.css';

interface MaintenanceFunnySceneProps {
  compact?: boolean;
  onPlayGame?: () => void;
}

type FraseKey = 'trabalho' | 'pancada' | 'suspense' | 'queda' | 'cafe' | 'turbo';
type FaseKey = 'trabalho' | 'pancada' | 'suspense' | 'queda' | 'busca' | 'bebe' | 'devolve' | 'turbo';

const FRASES: Record<FraseKey, string[]> = {
  trabalho: [
    'Apertando os parafusos que estavam sobrando no chão…',
    'Girando até parar de fazer barulho estranho…',
    'Este parafuso é importante. A gente acha.',
  ],
  pancada: ['Aplicando técnica avançada de manutenção…', 'Agora vai no jeitinho…'],
  suspense: ['99%… ninguém respira!', '99%… não encosta em nada!'],
  queda: ['A barra chegou em 99% e voltou pro 12%… calma que vai!'],
  cafe: ['Pausa técnica: abastecendo o técnico…'],
  turbo: ['Modo turbo ativado com 100% de cafeína ⚡'],
};

interface Spring {
  x: number;
  v: number;
  alvo: number;
  hz: number;
  z: number;
  h0: number;
}

interface Particle {
  g: SVGGElement;
  c: SVGCircleElement;
  l: SVGPathElement;
  vivo: number;
  t: number;
  tipo: 'fumo' | 'faisca' | 'estrela';
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  tam: number;
  rot: number;
  vr: number;
}

interface CanecaState {
  modo: 'chao' | 'voa' | 'mao';
  x: number;
  y: number;
  r: number;
  dr?: number;
  vy?: number;
  alvo?: number;
  de?: [number, number];
}

export const MaintenanceFunnyScene: React.FC<MaintenanceFunnySceneProps> = ({
  compact = false,
  onPlayGame,
}) => {
  const rootRef = useRef<HTMLElement | null>(null);
  const uid = useId().replace(/:/g, '');

  const idCasco = `g3-casco-${uid}`;
  const idCaixa = `g3-caixa-${uid}`;
  const idTela = `g3-tela-${uid}`;
  const idAco = `g3-aco-${uid}`;
  const idCamisa = `g3-camisa-${uid}`;
  const idBarra = `g3-barra-${uid}`;
  const idCaneca = `g3-caneca-${uid}`;
  const idClipBarra = `g3-cb-${uid}`;
  const idClipTela = `g3-ct-${uid}`;

  useEffect(() => {
    const raiz = rootRef.current;
    if (!raiz) return;

    const R: Record<string, SVGElement> = {};
    raiz.querySelectorAll<SVGElement>('[data-r]').forEach((e) => {
      const key = e.getAttribute('data-r');
      if (key) R[key] = e;
    });

    const msgEl = raiz.querySelector<HTMLParagraphElement>('.g360m-msg p');
    const botao = raiz.querySelector<HTMLButtonElement>('.g360m-cafe');
    const cena = raiz.querySelector<SVGSVGElement>('.g360m-cena');
    if (!cena) return;

    const NS = 'http://www.w3.org/2000/svg';
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)');
    const RAD = Math.PI / 180;

    const at = (e: Element, o: Record<string, string | number>) => {
      for (const k in o) e.setAttribute(k, String(o[k]));
    };
    const el = <K extends keyof SVGElementTagNameMap>(
      t: K,
      o: Record<string, string | number>,
      p: Element
    ): SVGElementTagNameMap[K] => {
      const node = document.createElementNS(NS, t);
      at(node, o);
      p.appendChild(node);
      return node;
    };
    const f = (n: number) => n.toFixed(2);
    const lim = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
    const suave = (t: number) => {
      const k = lim(t, 0, 1);
      return k * k * (3 - 2 * k);
    };
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const tr = (e: Element, x: number, y: number, r?: number, sx?: number, sy?: number) => {
      e.setAttribute(
        'transform',
        `translate(${f(x)} ${f(y)}) rotate(${f(r || 0)})${
          sx === undefined ? '' : ` scale(${sx.toFixed(3)} ${(sy === undefined ? sx : sy).toFixed(3)})`
        }`
      );
    };

    // Limpa containers gerados dinamicamente (proteção para StrictMode)
    R.gearA.innerHTML = '';
    R.gearB.innerHTML = '';
    R.parafuso.innerHTML = '';
    R.listras.innerHTML = '';
    R.part.innerHTML = '';

    // Peças geradas
    const dentes = (n: number, r: number) => {
      let d = '';
      const p = (2 * Math.PI) / n;
      for (let i = 0; i < n; i++) {
        const pts: [number, number][] = [
          [-0.27, r - 8],
          [-0.15, r + 8],
          [0.15, r + 8],
          [0.27, r - 8],
        ];
        pts.forEach((q, j) => {
          const a = (i + q[0]) * p;
          d += `${i || j ? 'L' : 'M'}${f(Math.cos(a) * q[1])} ${f(Math.sin(a) * q[1])}`;
        });
      }
      return `${d}Z`;
    };

    const engrenagem = (g: Element, n: number, r: number, c1: string, c2: string, c3: string) => {
      el('path', { d: dentes(n, r), fill: c1, stroke: c1, 'stroke-width': 4, 'stroke-linejoin': 'round' }, g);
      el('circle', { r: r * 0.72, fill: c2 }, g);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        el('circle', { cx: f(Math.cos(a) * r * 0.5), cy: f(Math.sin(a) * r * 0.5), r: f(r * 0.12), fill: c3 }, g);
      }
      el('circle', { r: r * 0.26, fill: c1 }, g);
      el('circle', { r: r * 0.13, fill: '#111a31' }, g);
    };

    engrenagem(R.gearA, 12, 62, '#ffb31a', '#f09409', '#b56405');
    engrenagem(R.gearB, 8, 41.33, '#cfd8e6', '#a3b0c6', '#66748f');

    let boltPath = '';
    for (let i = 0; i < 6; i++) {
      const a = (i * 60 + 30) * RAD;
      boltPath += `${i ? 'L' : 'M'}${f(Math.cos(a) * 15.2)} ${f(Math.sin(a) * 15.2)}`;
    }
    el('path', { d: `${boltPath}Z`, fill: '#ffc53a', stroke: '#e09408', 'stroke-width': 2, 'stroke-linejoin': 'round' }, R.parafuso);
    el('circle', { r: 5.5, fill: '#c97f05' }, R.parafuso);

    for (let i = 0; i < 12; i++) {
      el('path', { d: `M${430 + i * 24} 372 l14 -24 h10 l-14 24z` }, R.listras);
    }

    // Partículas
    const P: Particle[] = [];
    for (let i = 0; i < 56; i++) {
      const g = el('g', { display: 'none' }, R.part);
      P.push({
        g,
        c: el('circle', {}, g),
        l: el('path', { 'stroke-linecap': 'round', fill: 'none' }, g),
        vivo: 0,
        t: 0,
        tipo: 'fumo',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        vida: 1,
        tam: 10,
        rot: 0,
        vr: 0,
      });
    }

    const solta = (
      tipo: Particle['tipo'],
      x: number,
      y: number,
      vx: number,
      vy: number,
      vida: number,
      tam: number,
      cor?: string
    ) => {
      for (let i = 0; i < P.length; i++) {
        if (!P[i].vivo) {
          const p = P[i];
          p.vivo = 1;
          p.t = 0;
          p.tipo = tipo;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.vida = vida;
          p.tam = tam;
          p.rot = rnd(0, 360);
          p.vr = rnd(-300, 300);
          p.g.setAttribute('display', '');
          const isFumo = tipo === 'fumo';
          p.c.setAttribute('display', isFumo ? '' : 'none');
          p.l.setAttribute('display', isFumo ? 'none' : '');
          if (isFumo) {
            at(p.c, { fill: cor || '#a9cfc3' });
          } else if (tipo === 'faisca') {
            at(p.l, { stroke: cor || '#ffd75a', 'stroke-width': 5, fill: 'none' });
          } else {
            at(p.l, {
              d: 'M0 -1 Q.15 -.15 1 0 Q.15 .15 0 1 Q-.15 .15 -1 0 Q-.15 -.15 0 -1Z',
              fill: cor || '#ffd75a',
              stroke: 'none',
            });
          }
          return;
        }
      }
    };

    const fumaca = (n: number, forca: number) => {
      for (let i = 0; i < n; i++) {
        solta('fumo', rnd(500, 650), 165, rnd(-30, 30) * forca, rnd(-50, -85) * forca, rnd(1.3, 2.1), rnd(11, 17) * (0.7 + forca * 0.4));
      }
    };
    const faiscas = (x: number, y: number, n: number, v: number) => {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, 360) * RAD;
        const s = rnd(0.5, 1) * v;
        solta('faisca', x, y, Math.cos(a) * s, Math.sin(a) * s - 60, rnd(0.25, 0.5), rnd(10, 22), i % 2 ? '#ffd75a' : '#ff9a2e');
      }
    };
    const estrelas = (x: number, y: number, n: number) => {
      const cores = ['#ffd75a', '#ffffff', '#3be0ac'];
      for (let i = 0; i < n; i++) {
        solta('estrela', x + rnd(-20, 20), y + rnd(-20, 20), rnd(-130, 130), rnd(-230, -70), rnd(0.7, 1.2), rnd(8, 15), cores[i % 3]);
      }
    };

    const passoPart = (dt: number) => {
      P.forEach((p) => {
        if (!p.vivo) return;
        p.t += dt;
        const k = p.t / p.vida;
        if (k >= 1) {
          p.vivo = 0;
          p.g.setAttribute('display', 'none');
          return;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.tipo === 'fumo') {
          p.vx *= 1 - dt * 0.9;
          p.vy *= 1 - dt * 0.5;
        } else {
          p.vy += (p.tipo === 'faisca' ? 500 : 330) * dt;
          p.rot += p.vr * dt;
        }
      });
    };

    const desenhaPart = () => {
      P.forEach((p) => {
        if (!p.vivo) return;
        const k = p.t / p.vida;
        if (p.tipo === 'fumo') {
          at(p.c, { cx: f(p.x), cy: f(p.y), r: f(p.tam * (0.45 + 1.3 * Math.sqrt(k))) });
          p.g.setAttribute('opacity', f(0.5 * Math.min(1, k * 6) * (1 - k)));
        } else if (p.tipo === 'faisca') {
          const v = Math.hypot(p.vx, p.vy) || 1;
          const Lseg = p.tam * (1 - k);
          p.l.removeAttribute('transform');
          p.l.setAttribute('d', `M${f(p.x)} ${f(p.y)}l${f((-p.vx / v) * Lseg)} ${f((-p.vy / v) * Lseg)}`);
          p.g.setAttribute('opacity', f(1 - k * k));
        } else {
          p.l.setAttribute('transform', `translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot)}) scale(${f(p.tam * (1 - k * k))})`);
          p.g.setAttribute('opacity', '1');
        }
      });
    };

    // Molas
    const M: Record<string, Spring> = {};
    const mola = (n: string, x: number, hz: number, z = 0.8) => {
      M[n] = { x, v: 0, alvo: x, hz, z, h0: hz };
    };
    const vai = (n: string, x: number, hz?: number) => {
      const sp = M[n];
      sp.alvo = x;
      sp.hz = hz || sp.h0;
    };
    const passoMolas = (dt: number) => {
      for (const n in M) {
        const sp = M[n];
        const w = 6.283 * sp.hz;
        sp.v += (w * w * (sp.alvo - sp.x) - 2 * sp.z * w * sp.v) * dt;
        sp.x += sp.v * dt;
      }
    };
    const m = (n: string) => M[n].x;

    const springDefs: [string, number, number, number?][] = [
      ['qx', 248, 2.2], ['qy', 407, 3, 0.6], ['inc', 3, 2.2, 0.7], ['cab', 0, 2.6, 0.6], ['pes', 0, 4, 0.7],
      ['fx', 304, 3.5], ['fy', 382, 3.5], ['phi', 150, 3.2, 0.75], ['px', 268, 2.6], ['py', 398, 2.6],
      ['mrot', 0, 2.6, 0.2], ['msq', 0, 3.4, 0.24], ['mx', 0, 5, 0.5],
      ['olhar', 0, 4, 0.9], ['olhary', 0, 4, 0.9], ['sobA', 0, 3, 0.7], ['sobY', 0, 4, 0.6],
      ['bcurva', -5, 4, 0.6], ['bonda', 1, 4, 0.8], ['blarg', 22, 4, 0.7], ['baber', 0, 5, 0.6], ['boche', 0, 3, 0.8], ['brilho', 0, 2, 1],
      ['barra', 12, 2.2, 0.8], ['tboca', 4, 4, 0.7], ['tarreg', 0, 4, 0.55], ['tolx', 0, 4, 0.9], ['toly', 0, 4, 0.9],
      ['cone', 0, 3, 0.16], ['coner', 0, 2.6, 0.16], ['placa', 0, 1.7, 0.13], ['caixa', 0, 3.2, 0.25],
      ['cam', 0, 9, 0.16], ['grot', 0, 3, 1], ['csq', 0, 3.5, 0.25],
    ];
    springDefs.forEach(([n, x, hz, z]) => mola(n, x, hz, z));

    // Estado da animação
    let fase: FaseKey = 'trabalho';
    let tf = 0;
    let T = 0;
    let pren = 1;
    let prenAlvo = 1;
    let recuo = 0;
    let gA = 0;
    let bolt = 0;
    let olhos: 'aberto' | 'feliz' | 'dor' = 'aberto';
    let piscaM = 2;
    let piscaT = 1.2;
    let suor = 0;
    let gotaT = 0;
    let fumT = 0;
    let treme = 0;
    let flags: Record<string, boolean> = {};
    const volta: Partial<Record<FraseKey, number>> = {};
    const caneca: CanecaState = { modo: 'chao', x: 866, y: 481, r: 0 };
    let ponteiro: [number, number] | null = null;
    let ponteiroT = -9;
    let progresso = 12;
    let phiDireto: number | null = null;
    let cafeina = false;
    let velG = 0;
    let fraseTimer = 0;

    const L = 92;
    const PARAF: [number, number] = [386, 335];
    const PIVO: [number, number] = [566, 500];

    const frase = (k: FraseKey) => {
      if (!msgEl) return;
      const a = FRASES[k];
      const nextIdx = volta[k] === undefined ? 0 : (volta[k]! + 1) % a.length;
      volta[k] = nextIdx;
      const t = a[nextIdx];
      if (msgEl.textContent === t) return;
      msgEl.classList.add('troca');
      window.clearTimeout(fraseTimer);
      fraseTimer = window.setTimeout(() => {
        if (!msgEl) return;
        msgEl.textContent = t;
        msgEl.classList.remove('troca');
      }, msgEl.textContent ? 210 : 0);
    };

    const uma = (k: string) => {
      if (flags[k]) return false;
      flags[k] = true;
      return true;
    };

    const noMon = (x: number, y: number): [number, number] => {
      const a = m('mrot') * RAD;
      const sx = 1 + m('msq') * 0.6;
      const sy = 1 - m('msq');
      const dx = (x - PIVO[0]) * sx;
      const dy = (y - PIVO[1]) * sy;
      return [
        PIVO[0] + m('mx') + dx * Math.cos(a) - dy * Math.sin(a),
        PIVO[1] + dx * Math.sin(a) + dy * Math.cos(a),
      ];
    };

    const entra = (n: FaseKey) => {
      fase = n;
      tf = 0;
      flags = {};
      phiDireto = null;
      recuo = 0;
      M.phi.v *= 0.3;
      if (n === 'trabalho') {
        frase('trabalho');
        cafeina = false;
        progresso = 12;
        vai('barra', 12);
      }
      if (n === 'pancada') frase('pancada');
      if (n === 'suspense') frase('suspense');
      if (n === 'queda') frase('queda');
      if (n === 'busca') frase('cafe');
      if (n === 'turbo') {
        frase('turbo');
        cafeina = true;
      }
      if (botao) {
        botao.setAttribute('aria-disabled', /busca|bebe|devolve|turbo/.test(n) ? 'true' : 'false');
      }
    };

    const corpo = (qx: number, qy: number, inc: number, cab: number) => {
      vai('qx', qx);
      vai('qy', qy);
      vai('inc', inc);
      vai('cab', cab);
    };
    const maoP = (x: number, y: number, hz?: number) => {
      vai('px', x, hz);
      vai('py', y, hz);
    };
    const maoF = (x: number, y: number, phi: number, hz?: number) => {
      vai('fx', x, hz);
      vai('fy', y, hz);
      vai('phi', phi, hz);
    };
    const rosto = (o: { sa?: number; sy?: number; c?: number; o?: number; l?: number; a?: number; b?: number }) => {
      vai('sobA', o.sa || 0);
      vai('sobY', o.sy || 0);
      vai('bcurva', o.c || 0);
      vai('bonda', o.o || 0);
      vai('blarg', o.l || 22);
      vai('baber', o.a || 0);
      vai('boche', o.b || 0);
    };
    const noQuadril = () => maoP(M.qx.x + 20, M.qy.x - 8);

    const catraca = (t: number, per: number) => {
      const k = (t % per) / per;
      if (k < 0.46) {
        phiDireto = mix(128, 188, suave(k / 0.46));
        recuo = 0;
        return 1;
      }
      if (k < 0.58) {
        phiDireto = 188;
        recuo = suave((k - 0.46) / 0.12) * 30;
        return 0;
      }
      if (k < 0.86) {
        phiDireto = mix(188, 128, suave((k - 0.58) / 0.28));
        recuo = 30;
        return 0;
      }
      phiDireto = 128;
      recuo = 30 * (1 - suave((k - 0.86) / 0.14));
      return 0;
    };

    const local = (x: number, y: number): [number, number] => {
      const a = m('inc') * RAD;
      return [
        m('qx') + x * Math.cos(a) - y * Math.sin(a),
        m('qy') + x * Math.sin(a) + y * Math.cos(a),
      ];
    };
    const cabeca = () => local(12, -160);

    const olha = (x: number, y: number) => {
      let lx = x;
      let ly = y;
      if (ponteiro && T - ponteiroT < 2.5) {
        const e = noMon(566, 267);
        const dx = ponteiro[0] - e[0];
        const dy = ponteiro[1] - e[1];
        const d = Math.max(90, Math.hypot(dx, dy));
        lx = dx / d;
        ly = dy / d;
      }
      vai('olhar', lx);
      vai('olhary', ly);
    };

    const voo = (k: number, a: [number, number], b: [number, number], alt: number, giro: number) => {
      caneca.modo = 'voa';
      caneca.x = mix(a[0], b[0], k);
      caneca.y = mix(a[1], b[1], k) - alt * 4 * k * (1 - k);
      caneca.r = giro * suave(k);
    };

    const FASES: Record<FaseKey, (t: number) => void> = {
      trabalho: (t) => {
        const per = 1.35;
        const n = Math.floor(t / per);
        let g = 0;
        if (t > 0.35) {
          g = catraca(t - 0.35, per);
        } else {
          phiDireto = null;
          maoF(322, 402, 128);
        }
        prenAlvo = 1;
        olhos = 'aberto';
        suor = 1;
        corpo(g ? 244 : 250, g ? 404 : 411, g ? -3 : 6, g ? -5 : 4);
        noQuadril();
        vai('mrot', g ? 1.2 : 0);
        if (g && (t - 0.35) % per > 0.2 && uma(`g${n}`)) {
          progresso = Math.min(72, progresso + rnd(12, 16));
          vai('barra', progresso);
        }
        rosto(g ? { sa: 13, sy: -5, c: -9, o: 1, l: 20 } : { sa: 11, sy: 0, c: -4, o: 1, l: 23 });
        vai('tboca', g ? 1 : 6);
        vai('tarreg', 0);
        olha(-1, 0.35);
        vai('tolx', 2);
        vai('toly', 2);
        if (t > 0.35 + per * 4) entra('pancada');
      },
      pancada: (t) => {
        prenAlvo = 0;
        phiDireto = null;
        if (t < 0.85) {
          corpo(232, 424, -11, -8);
          maoF(252, 234, 72);
          maoP(216, 388);
          rosto({ sa: 15, sy: -11, c: -3, o: 0, l: 12, a: t > 0.3 ? 8 : 0 });
          olha(-0.8, -0.8);
          olhos = 'aberto';
          vai('tboca', 7);
          vai('tolx', 3);
          vai('toly', -1);
          vai('mrot', t > 0.35 ? 3 : 0);
        } else if (t < 1.02) {
          corpo(268, 376, 12, 5);
          M.qy.hz = 5;
          M.qx.hz = 4;
          vai('pes', -30, 5);
          maoF(320, 214, 166, 6.5);
        } else if (t < 1.5) {
          if (uma('hit')) {
            const c = noMon(412, 170);
            faiscas(c[0], c[1], 16, 420);
            M.mrot.v += 95;
            M.msq.v += 3.4;
            M.cam.v += 260;
            M.cone.v -= 230;
            M.coner.v += 170;
            M.placa.v -= 60;
            M.caixa.v -= 150;
            M.csq.v += 3;
            if (caneca.modo === 'chao') caneca.vy = -190;
            progresso = 99;
            vai('barra', 99, 1.6);
            vai('mrot', 0);
            velG = 420;
            fumaca(4, 1);
          }
          olhos = 'dor';
          rosto({ c: -8, o: 1.6, l: 26, sa: -12, sy: 4 });
          corpo(262, 409, 5, 2);
          vai('pes', 0);
          maoF(318, 262, 170, 4);
        } else {
          olhos = 'aberto';
          rosto({ sa: 9, sy: -9, c: 0, l: 12, a: 7 });
          olha(0.1, 1);
          corpo(250, 407, 4, 2);
          maoF(304, 376, 236);
          noQuadril();
          vai('tboca', 8);
          vai('tolx', 3);
          vai('toly', 2);
        }
        suor = 0;
        if (t > 2.3) entra('suspense');
      },
      suspense: (t) => {
        prenAlvo = 0;
        treme = suave(t / 2.4);
        olhos = 'aberto';
        suor = 2;
        rosto({ sa: 12, sy: -8, c: 2, o: 1.3, l: 13, b: 1 });
        olha(0.15, 1);
        vai('msq', -0.035 * treme);
        corpo(262, 409, 11, 6);
        maoF(312, 384, 240);
        maoP(246, 352);
        vai('tboca', -1);
        vai('tarreg', 0.7);
        vai('tolx', 3);
        vai('toly', 1);
        if (t > 2.7) entra('queda');
      },
      queda: (t) => {
        prenAlvo = 0;
        treme = 0;
        suor = 0;
        if (uma('puf')) {
          fumaca(13, 1.5);
          progresso = 12;
          vai('barra', 12, 1.1);
          M.msq.v += 2.2;
          vai('msq', 0.03);
          velG = -620;
          M.cam.v += 70;
        }
        if (t < 0.7) {
          olhos = 'dor';
          rosto({ c: 0, a: 15, l: 14, sa: -5, sy: -4 });
          corpo(242, 407, -6, -8);
          vai('tarreg', 1);
          vai('tboca', -3);
          maoP(214, 370);
        } else {
          olhos = 'aberto';
          vai('msq', t < 2.9 ? 0.02 : 0);
          vai('tarreg', 0);
          rosto({ sa: 17, sy: 2, c: -10, o: 0.4, l: 24 });
          olha(-0.9, 0.3);
          if (t < 2.9) {
            corpo(244, 413, 4, 13 + Math.sin(t * 9) * (t > 1.2 && t < 2.3 ? 4 : 0));
            const h = cabeca();
            maoP(h[0] + 25, h[1] + 4, 3.5);
            vai('tboca', -5);
          } else {
            corpo(248, 407, 3, 0);
            noQuadril();
            vai('tboca', 5);
          }
        }
        maoF(304, 378, 244);
        if (t > 3.5) entra('trabalho');
      },
      busca: (t) => {
        prenAlvo = 0;
        treme = 0;
        suor = 0;
        olhos = 'aberto';
        vai('msq', 0);
        vai('mrot', 0);
        vai('pes', 0);
        rosto({ sa: 4, sy: -9, c: 4, l: 15, a: 5 });
        vai('tarreg', 0.8);
        vai('tboca', 8);
        vai('tolx', 4);
        vai('toly', -2);
        corpo(246, 407, -2, -9);
        maoF(302, 384, 244);
        maoP(304, 318);
        const k = lim((t - 0.15) / 0.95, 0, 1);
        if (t > 0.15) voo(k, [866, 481], [M.px.x + 18, M.py.x - 2], 262, -360);
        if (k < 1) {
          vai('olhar', lim((caneca.x - 566) / 170, -1, 1));
          vai('olhary', -1);
        }
        if (k >= 1) {
          caneca.modo = 'mao';
          caneca.r = 0;
          caneca.dr = 0;
          M.py.v += 170;
          entra('bebe');
        }
      },
      bebe: (t) => {
        const h = cabeca();
        const b = t > 0.35 && t < 2.05;
        corpo(246, 409, -5, b ? -17 : -4);
        if (b) maoP(h[0] + 62, h[1] + 26 + Math.sin(t * 13) * 2, 3.4);
        else maoP(308, 322);
        caneca.alvo = b ? -58 : 0;
        maoF(302, 384, 244);
        vai('tarreg', b ? 0 : 1);
        flags.fecha = b;
        vai('tboca', b ? 0 : 9);
        olha(-1, -0.1);
        rosto({ sa: 5, sy: -7, c: 3, l: 12 });
        if (t > 2.15 && uma('ah')) {
          estrelas(h[0] + 20, h[1] - 30, 7);
          M.qy.v -= 160;
        }
        if (t > 2.55) entra('devolve');
      },
      devolve: (t) => {
        if (uma('de')) {
          caneca.de = [caneca.x, caneca.y];
        }
        const k = lim((t - 0.12) / 0.85, 0, 1);
        corpo(252, 407, 7, 0);
        maoP(t < 0.3 ? 334 : 268, t < 0.3 ? 282 : 398, 4);
        vai('tarreg', 1);
        maoF(322, 402, 128);
        vai('tboca', 10);
        if (k > 0 && caneca.de) {
          caneca.modo = 'voa';
          voo(k, caneca.de, [866, 481], 235, 360);
          vai('olhar', lim((caneca.x - 566) / 170, -1, 1));
          vai('olhary', -0.9);
        }
        rosto({ sa: 0, sy: -8, c: 8, l: 20 });
        if (k >= 1) {
          caneca.modo = 'chao';
          caneca.x = 866;
          caneca.y = 481;
          caneca.r = 0;
          M.csq.v += 3;
          entra('turbo');
        }
      },
      turbo: (t) => {
        const per = 0.4;
        prenAlvo = 1;
        const g = t > 0.3 ? catraca(t - 0.3, per) : 0;
        const n = Math.floor(t / per);
        suor = 0;
        corpo(g ? 246 : 253, g ? 402 : 413, g ? -2 : 6, g ? -5 : 5);
        M.qy.hz = 5;
        M.inc.hz = 4;
        noQuadril();
        vai('tarreg', 1);
        vai('tboca', 12);
        vai('tolx', 3);
        vai('toly', 1);
        olhos = 'feliz';
        rosto({ sa: -4, sy: -12, c: 15, l: 27, b: 0.9 });
        vai('brilho', 0.4);
        vai('mrot', Math.sin(t * 7.85) * 2.4);
        velG = mix(velG, 400, 0.04);
        vai('barra', 100, 1);
        progresso = 100;
        if (uma(`s${n}`) && t > 0.5) {
          const b = noMon(PARAF[0], PARAF[1]);
          faiscas(b[0], b[1], 3, 260);
          if (n % 3 === 0) estrelas(n % 2 ? 470 : 690, 165, 3);
          M.msq.v += 0.5;
        }
        if (t > 6) {
          vai('brilho', 0);
          vai('mrot', 0);
          entra('trabalho');
        }
      },
    };

    const junta = (a: [number, number], b: [number, number], l1: number, l2: number, s: number): [number, number] => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      const e = Math.max(1, d / (l1 + l2));
      const nl1 = l1 * e;
      const nl2 = l2 * e;
      const p = lim((nl1 * nl1 - nl2 * nl2 + d * d) / (2 * d), -nl1, nl1);
      const h = Math.sqrt(Math.max(0, nl1 * nl1 - p * p)) * s;
      return [a[0] + (dx / d) * p - (dy / d) * h, a[1] + (dy / d) * p + (dx / d) * h];
    };

    const braco = (
      sup: Element,
      ant: Element,
      mao: Element,
      ombro: [number, number],
      alvo: [number, number],
      s = 1
    ) => {
      // Protração sutil do ombro em direção à mão + limite macio de alcance (evita esticar como borracha)
      const dx0 = alvo[0] - ombro[0];
      const dy0 = alvo[1] - ombro[1];
      const dist0 = Math.hypot(dx0, dy0) || 1;
      const pull = lim((dist0 - 70) / 40, 0, 1) * 5;
      const a: [number, number] = [ombro[0] + (dx0 / dist0) * pull, ombro[1] + (dy0 / dist0) * pull];
      const maxReach = 96;
      const dx1 = alvo[0] - a[0];
      const dy1 = alvo[1] - a[1];
      const dist1 = Math.hypot(dx1, dy1) || 1;
      const clampedDist = dist1 > maxReach ? maxReach + (dist1 - maxReach) * 0.22 : dist1;
      const b: [number, number] = [a[0] + (dx1 / dist1) * clampedDist, a[1] + (dy1 / dist1) * clampedDist];

      const c = junta(a, b, 50, 48, s);
      const q: [number, number] = [mix(c[0], b[0], 0.32), mix(c[1], b[1], 0.32)];
      // Curva quadrática suave no cotovelo para movimento orgânico sem dobra seca
      const preC: [number, number] = [mix(a[0], c[0], 0.72), mix(a[1], c[1], 0.72)];
      const antMid: [number, number] = [mix(c[0], b[0], 0.62), mix(c[1], b[1], 0.62)];
      sup.setAttribute(
        'd',
        `M${f(a[0])} ${f(a[1])}L${f(preC[0])} ${f(preC[1])}Q${f(c[0])} ${f(c[1])} ${f(q[0])} ${f(q[1])}`
      );
      ant.setAttribute(
        'd',
        `M${f(q[0])} ${f(q[1])}Q${f(antMid[0])} ${f(antMid[1])} ${f(b[0])} ${f(b[1])}`
      );
      tr(mao, b[0], b[1]);
    };

    const passo = (dt: number) => {
      T += dt;
      tf += dt;
      treme = fase === 'suspense' ? treme : 0;
      const antes = M.phi.x;
      FASES[fase](tf);
      passoMolas(dt);
      if (phiDireto !== null) {
        M.phi.x = mix(M.phi.x, phiDireto, Math.min(1, dt * 40));
        M.phi.v = 0;
        M.phi.alvo = phiDireto;
      }
      pren += (prenAlvo - pren) * Math.min(1, dt * (prenAlvo ? 9 : 16));
      if (phiDireto !== null && recuo < 1 && pren > 0.9) {
        const d = M.phi.x - antes;
        if (d > 0) {
          bolt += d;
          gA += d * 1.2;
        }
      }
      velG *= 1 - dt * 1.5;
      gA += velG * dt;

      piscaM -= dt;
      if (piscaM < -0.16) piscaM = rnd(1.6, 4.2);
      piscaT -= dt;
      if (piscaT < -0.15) piscaT = rnd(1.4, 3.8);

      if (suor || gotaT > 0) {
        gotaT += dt * (suor > 1 ? 1.3 : 0.75);
        if (gotaT > 1) gotaT = suor ? 0.001 : 0;
      }
      fumT -= dt;
      if (fumT < 0 && !cafeina && !/busca|bebe|devolve/.test(fase)) {
        fumT = rnd(0.45, 0.8);
        fumaca(1, 0.75);
      }

      if (caneca.modo === 'mao') {
        caneca.x = M.px.x + 20;
        caneca.y = M.py.x - 3;
        caneca.r += ((caneca.alvo || 0) - caneca.r) * Math.min(1, dt * 8);
      }
      if (caneca.modo === 'chao' && caneca.vy) {
        caneca.vy += 1100 * dt;
        caneca.y += caneca.vy * dt;
        if (caneca.y > 481) {
          caneca.y = 481;
          caneca.vy = 0;
          M.csq.v += 1.5;
        }
      }
      passoPart(dt);
    };

    const desenha = () => {
      const tx = fase === 'suspense' ? Math.sin(T * 71) * 2.6 * treme : 0;
      tr(R.camera, 0, m('cam') * 0.6);

      R.mon.setAttribute(
        'transform',
        `translate(${f(PIVO[0] + m('mx') + tx)} ${PIVO[1]}) rotate(${f(m('mrot'))}) scale(${(1 + m('msq') * 0.6).toFixed(4)} ${(1 - m('msq')).toFixed(4)}) translate(${-PIVO[0]} ${-PIVO[1]})`
      );
      tr(R.parafuso, PARAF[0], PARAF[1], bolt);
      tr(R.gearA, 786, 250, gA + (tx ? tx * 0.8 : 0));
      tr(R.gearB, 786 + 103.33 * Math.cos(40 * RAD), 250 + 103.33 * Math.sin(40 * RAD), 242.5 - (gA - 40) * 1.5 - (tx ? tx * 1.2 : 0));
      tr(R.rosto, m('olhar') * 5, m('olhary') * 3);

      const pis = olhos === 'aberto' && piscaM < 0;
      const ab = olhos === 'aberto' && !pis;
      R.olhosPisca.setAttribute('display', pis ? '' : 'none');

      const eyePairs: [string, string, number][] = [
        ['olhoE', 'pupE', 517],
        ['olhoD', 'pupD', 615],
      ];
      eyePairs.forEach(([oKey, pKey, cx]) => {
        R[oKey].setAttribute('display', ab ? '' : 'none');
        tr(R[oKey], cx, 267);
        tr(R[pKey], m('olhar') * 9, m('olhary') * 9);
      });
      R.olhosFeliz.setAttribute('display', olhos === 'feliz' ? '' : 'none');
      R.olhosDor.setAttribute('display', olhos === 'dor' ? '' : 'none');

      const browPairs: [string, number, number][] = [
        ['sobE', 517, -1],
        ['sobD', 615, 1],
      ];
      browPairs.forEach(([bKey, bx, dir]) => {
        const a = m('sobA') * dir * RAD;
        const y = 229 + m('sobY') * 0.7;
        const c = Math.cos(a) * 17;
        const s = Math.sin(a) * 17;
        R[bKey].setAttribute('d', `M${f(bx - c)} ${f(y - s + 2)}Q${bx} ${f(y - 5)} ${f(bx + c)} ${f(y + s + 2)}`);
      });

      const w = m('blarg');
      const c = m('bcurva');
      const o = m('bonda');
      let d = '';
      for (let i = 0; i <= 16; i++) {
        const u = i / 8 - 1;
        d += `${i ? 'L' : 'M'}${f(566 + u * w)} ${f(317 + c * (1 - u * u) - c * 0.4 + Math.sin(u * 5.2 + T * (fase === 'suspense' ? 22 : 0)) * 4 * o)}`;
      }
      R.boca.setAttribute('d', d);
      const aber = Math.max(0, m('baber'));
      R.boca.setAttribute('display', aber > 2.5 ? 'none' : '');
      R.bocaA.setAttribute('display', aber > 2.5 ? '' : 'none');
      at(R.bocaA, { rx: f(5 + aber * 0.75), ry: f(aber) });

      const bo = lim(m('boche'), 0, 1) * 0.6;
      R.bocheE.setAttribute('opacity', f(bo));
      R.bocheD.setAttribute('opacity', f(bo));
      R.brilho.setAttribute('opacity', f(lim(m('brilho'), 0, 1)));

      const b = lim(m('barra'), 0, 100);
      R.barra.setAttribute('x', f(448 - 184 * (1 - b / 100)));
      R.pct.textContent = cafeina ? 'CAFÉ' : `${Math.round(progresso === 99 ? Math.min(99, b) : b)}%`;
      R.listras.setAttribute('transform', `translate(${f(((T * (cafeina ? 90 : 22)) % 24) - 12)} 0)`);
      R.listras.setAttribute('opacity', cafeina ? '.35' : '0');

      for (let i = 0; i < 3; i++) {
        R[`led${i}`].setAttribute(
          'opacity',
          fase === 'suspense'
            ? Math.sin(T * 18) > 0
              ? '1'
              : '.25'
            : cafeina
            ? Math.floor(T * 9) % 3 === i
              ? '1'
              : '.35'
            : Math.sin(T * (2.1 + i * 0.7) + i * 2) > -0.3
            ? '1'
            : '.3'
        );
      }

      const showGota = gotaT > 0 && gotaT < 1;
      R.gota.setAttribute('display', showGota ? '' : 'none');
      if (showGota) {
        tr(R.gota, 726, 205 + 95 * gotaT * gotaT, 0, Math.min(1, gotaT * 6));
        R.gota.setAttribute('opacity', f(Math.min(1, (1 - gotaT) * 5)));
      }

      const q: [number, number] = [m('qx'), m('qy')];
      const pe = Math.min(0, m('pes'));
      const h1 = local(13, 6);
      const h2 = local(-13, 6);
      const f1: [number, number] = [279, 502 + pe];
      const f2: [number, number] = [230, 502 + pe * 1.25];

      const j1 = junta(h1, [f1[0], f1[1] - 8], 45, 45, -1);
      R.pernaF.setAttribute('d', `M${f(h1[0])} ${f(h1[1])}L${f(j1[0])} ${f(j1[1])}L${f(f1[0])} ${f(f1[1] - 8)}`);
      const j2 = junta(h2, [f2[0], f2[1] - 8], 45, 45, -1);
      R.pernaP.setAttribute('d', `M${f(h2[0])} ${f(h2[1])}L${f(j2[0])} ${f(j2[1])}L${f(f2[0])} ${f(f2[1] - 8)}`);
      tr(R.peF, f1[0], f1[1] + 6, -pe * 0.4);
      tr(R.peP, f2[0], f2[1] + 6, -pe * 0.7);
      at(R.sombraT, { rx: f(62 + pe * 0.5), opacity: f(0.5 + pe * 0.006) });
      tr(R.tronco, q[0], q[1], m('inc'));

      const cb = cabeca();
      tr(R.cabeca, cb[0], cb[1], m('inc') * 0.5 + m('cab'));

      const ar = lim(m('tarreg'), 0, 1.2);
      const fecha = (fase === 'bebe' && Boolean(flags.fecha)) || (fase === 'queda' && tf > 0.95 && tf < 2.8) || piscaT < 0;
      R.tOlhos.setAttribute('transform', `translate(0 3) scale(1 ${fecha ? 0.14 : 1}) translate(0 -3)`);
      const firstChild = R.tOlhos.firstElementChild;
      if (firstChild) {
        firstChild.setAttribute('transform', `translate(21 3) scale(${f(Math.max(0.01, ar))}) translate(-21 -3)`);
      }
      at(R.tPup1, { cx: f(12 + m('tolx') * 0.6), cy: f(3 + m('toly')) });
      at(R.tPup2, { cx: f(31 + m('tolx') * 0.6), cy: f(3 + m('toly')) });

      const tb = m('tboca');
      R.tBoca.setAttribute('d', `M12 ${f(27 - tb * 0.35)}Q23 ${f(27 + tb)} 33 ${f(26 - tb * 0.45)}`);

      const ph = m('phi') * RAD;
      const pb = noMon(PARAF[0], PARAF[1]);
      const ext = L + recuo;
      const pw = suave(pren);
      const mao: [number, number] = [
        mix(m('fx'), pb[0] + tx + Math.cos(ph) * ext, pw),
        mix(m('fy'), pb[1] + Math.sin(ph) * ext, pw),
      ];
      tr(R.chave, mao[0] - Math.cos(ph) * L, mao[1] - Math.sin(ph) * L, m('phi'));
      braco(R.bracoF, R.antF, R.maoF, local(18, -88), mao);
      braco(R.bracoP, R.antP, R.maoP, local(-19, -86), [m('px'), m('py')]);

      const cq = m('csq');
      tr(R.caneca, caneca.x, caneca.y + (caneca.modo === 'chao' ? cq * 35 : 0), caneca.r, 1 + cq * 0.5, 1 - cq);
      const alto = lim((481 - caneca.y) / 300, 0, 1);
      at(R.sombraC, { cx: f(caneca.x), opacity: caneca.modo === 'mao' ? 0 : f(0.5 * (1 - alto)) });
      R.vapor.setAttribute('opacity', caneca.modo === 'chao' ? '.5' : '0');
      if (caneca.modo === 'chao') {
        for (let i = 0; i < 2; i++) {
          let vd = '';
          for (let j = 0; j <= 8; j++) {
            const y = j / 8;
            vd += `${j ? 'L' : 'M'}${f(caneca.x - 11 + i * 22 + Math.sin(y * 5 - T * 3 + i * 2) * 6 * y)} ${f(caneca.y - 46 - y * (32 + i * 8))}`;
          }
          const child = R.vapor.children[i];
          if (child) {
            child.setAttribute('d', vd);
            child.setAttribute('stroke-dasharray', '26 60');
            child.setAttribute('stroke-dashoffset', f(26 - (((T * 0.55 + i * 0.5) % 1) * 72)));
          }
        }
      }
      R.cone.setAttribute('transform', `translate(0 ${f(Math.min(0, m('cone')))}) rotate(${f(m('coner') * 0.6)} 190 516)`);
      R.placa.setAttribute('transform', `rotate(${f(m('placa'))} 117 514)`);
      R.caixa.setAttribute('transform', `translate(0 ${f(Math.min(0, m('caixa')))})`);
      desenhaPart();
    };

    const handleCoffeeClick = () => {
      if (botao?.getAttribute('aria-disabled') === 'true') return;
      if (reduz.matches) {
        frase(volta.turbo === undefined || msgEl?.textContent !== FRASES.turbo[0] ? 'turbo' : 'trabalho');
        return;
      }
      if (caneca.modo === 'chao') {
        caneca.y = 481;
        caneca.vy = 0;
      }
      entra('busca');
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const ctm = cena.getScreenCTM();
      if (!ctm) return;
      ponteiro = [(e.clientX - ctm.e) / ctm.a, (e.clientY - ctm.f) / ctm.d];
      ponteiroT = T;
    };

    botao?.addEventListener('click', handleCoffeeClick);
    raiz.addEventListener('pointermove', handlePointerMove);

    let ult = 0;
    let sobra = 0;
    let visivel = true;
    let rafId = 0;
    const H = 1 / 120;

    const quadro = (t: number) => {
      rafId = window.requestAnimationFrame(quadro);
      const dt = Math.min(0.05, (t - ult) / 1000 || 0);
      ult = t;
      if (!visivel) return;
      sobra += dt;
      while (sobra >= H) {
        passo(H);
        sobra -= H;
      }
      desenha();
    };

    const liga = () => {
      window.cancelAnimationFrame(rafId);
      if (reduz.matches) {
        desenha();
      } else {
        ult = performance.now();
        rafId = window.requestAnimationFrame(quadro);
      }
    };

    let observer: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        visivel = entries[entries.length - 1].isIntersecting;
      });
      observer.observe(raiz);
    }

    entra('trabalho');
    for (let i = 0; i < 60; i++) passo(H);
    desenha();

    reduz.addEventListener('change', liga);
    liga();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fraseTimer);
      observer?.disconnect();
      botao?.removeEventListener('click', handleCoffeeClick);
      raiz.removeEventListener('pointermove', handlePointerMove);
      reduz.removeEventListener('change', liga);
    };
  }, []);

  return (
    <section ref={rootRef} className={`g360m ${compact ? 'is-compact' : ''}`}>
      <svg
        className="g360m-cena"
        viewBox="50 66 900 494"
        role="img"
        aria-label="Um técnico de capacete conserta um monitor com cara de preocupado."
      >
        <defs>
          <linearGradient id={idCasco} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd04a" />
            <stop offset="1" stopColor="#f5a008" />
          </linearGradient>
          <linearGradient id={idCaixa} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#36436a" />
            <stop offset="1" stopColor="#1a2340" />
          </linearGradient>
          <linearGradient id={idTela} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e6edf4" />
          </linearGradient>
          <linearGradient id={idAco} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f3f6fb" />
            <stop offset="1" stopColor="#a5b1c6" />
          </linearGradient>
          <linearGradient id={idCamisa} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#14a878" />
            <stop offset="1" stopColor="#22cf97" />
          </linearGradient>
          <linearGradient id={idBarra} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffbe1a" />
            <stop offset="1" stopColor="#fb7f1c" />
          </linearGradient>
          <linearGradient id={idCaneca} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#cfd8e4" />
          </linearGradient>
          <clipPath id={idClipBarra}>
            <rect x="448" y="351" width="184" height="18" rx="9" />
          </clipPath>
          <clipPath id={idClipTela}>
            <rect x="424" y="188" width="284" height="204" rx="20" />
          </clipPath>
        </defs>

        <g data-r="camera">
          <ellipse cx="500" cy="520" rx="425" ry="32" fill="#05222a" opacity=".5" />

          {/* Placa */}
          <g data-r="placa">
            <rect x="113" y="300" width="9" height="212" rx="4" fill="#8794ab" />
            <rect x="88" y="506" width="60" height="10" rx="5" fill="#5c6a86" />
            <path d="M117.5 222 L165 304 H70 Z" fill="#ffbf1f" stroke="#ffbf1f" strokeWidth="18" strokeLinejoin="round" />
            <path d="M117.5 229 L158 299 H77 Z" fill="none" stroke="#1a2340" strokeWidth="5" strokeLinejoin="round" />
            <path d="M117.5 252 V273" stroke="#1a2340" strokeWidth="9" strokeLinecap="round" />
            <circle cx="117.5" cy="288" r="5" fill="#1a2340" />
          </g>

          {/* Engrenagens */}
          <path d="M735 250 H786 L865 316" fill="none" stroke="#111a31" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
          <g data-r="gearA" />
          <g data-r="gearB" />

          {/* Cabo */}
          <path d="M640 506 C700 540 690 470 742 500 S800 548 905 520" fill="none" stroke="#0d162b" strokeWidth="8" strokeLinecap="round" />

          {/* Monitor */}
          <ellipse cx="572" cy="516" rx="150" ry="14" fill="#04181f" opacity=".5" />
          <ellipse cx="566" cy="507" rx="104" ry="15" fill="#141d36" />
          <ellipse cx="566" cy="502" rx="104" ry="14" fill="#34416a" />
          <g data-r="mon">
            <path d="M532 440 H600 L606 502 Q566 512 526 502 Z" fill="#202b4c" />
            <rect x="420" y="164" width="342" height="294" rx="38" fill="#0c1428" />
            <circle cx="390" cy="335" r="30" fill="#141d36" />
            <rect x="398" y="162" width="338" height="294" rx="38" fill={`url(#${idCaixa})`} />
            <path d="M436 170 H698" stroke="#6a7aa8" strokeWidth="4" strokeLinecap="round" opacity=".7" />
            <rect x="424" y="188" width="284" height="204" rx="20" fill={`url(#${idTela})`} />
            <g clipPath={`url(#${idClipTela})`}>
              <rect data-r="brilho" x="424" y="188" width="284" height="204" fill="#ffd86b" opacity="0" />
              <path d="M424 188 H520 L424 330 Z" fill="#fff" opacity=".6" />
              <g transform="translate(566 211) rotate(-14)">
                <circle r="8.5" fill="#f59a0b" />
                <ellipse rx="17" ry="5" fill="none" stroke="#e07b08" strokeWidth="3" />
                <path d="M-8.5 0 A8.5 8.5 0 0 1 8.5 0 Z" fill="#ffb52a" />
              </g>
              <g data-r="rosto">
                <ellipse data-r="bocheE" cx="484" cy="305" rx="19" ry="13" fill="#ff8f7a" />
                <ellipse data-r="bocheD" cx="648" cy="305" rx="19" ry="13" fill="#ff8f7a" />
                <g data-r="olhoE">
                  <circle r="23" fill="#fff" stroke="#16203c" strokeWidth="5.5" />
                  <g data-r="pupE">
                    <circle r="11" fill="#16203c" />
                    <circle cx="4" cy="-4.5" r="3.8" fill="#fff" />
                  </g>
                </g>
                <g data-r="olhoD">
                  <circle r="23" fill="#fff" stroke="#16203c" strokeWidth="5.5" />
                  <g data-r="pupD">
                    <circle r="11" fill="#16203c" />
                    <circle cx="4" cy="-4.5" r="3.8" fill="#fff" />
                  </g>
                </g>
                <g fill="none" stroke="#16203c" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
                  <path data-r="olhosFeliz" d="M496 276 Q517 246 538 276 M594 276 Q615 246 636 276" />
                  <path data-r="olhosDor" d="M500 252 L530 267 L500 282 M632 252 L602 267 L632 282" />
                  <path data-r="olhosPisca" d="M497 268 Q517 277 537 268 M595 268 Q615 277 635 268" />
                  <path data-r="sobE" />
                  <path data-r="sobD" />
                  <path data-r="boca" />
                </g>
                <ellipse data-r="bocaA" cx="566" cy="318" fill="#16203c" />
              </g>
              <rect x="448" y="351" width="184" height="18" rx="9" fill="#c7d1de" />
              <g clipPath={`url(#${idClipBarra})`}>
                <rect data-r="barra" x="448" y="351" width="184" height="18" rx="9" fill={`url(#${idBarra})`} />
                <g data-r="listras" fill="#fff" opacity=".28" />
              </g>
              <text
                data-r="pct"
                x="690"
                y="366"
                textAnchor="end"
                fontSize="18"
                fontWeight="800"
                fill="#16203c"
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                12%
              </text>
            </g>
            <g data-r="gota">
              <path d="M0 -13 C6 -4 9 1 9 6 A9 9 0 0 1 -9 6 C-9 1 -6 -4 0 -13 Z" fill="#3cb8f5" />
              <path d="M-4 6 A4.5 4.5 0 0 0 0 10" stroke="#d5f1ff" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            </g>
            <circle data-r="led0" cx="440" cy="424" r="7" fill="#1fd39a" />
            <circle data-r="led1" cx="464" cy="424" r="7" fill="#ffb90a" />
            <circle data-r="led2" cx="488" cy="424" r="7" fill="#3cb8f5" />
            <rect x="620" y="410" width="88" height="28" rx="8" fill="#0c1428" />
            <text x="664" y="430" textAnchor="middle" fontSize="17" fontWeight="800" letterSpacing="1" fill="#ffb90a">
              G360
            </text>
            <circle cx="386" cy="335" r="22" fill="#4a5980" />
            <g data-r="parafuso" />
          </g>

          {/* Caixa de ferramentas */}
          <g data-r="caixa">
            <path d="M733 456 V447 Q733 437 743 437 H771 Q781 437 781 447 V456" fill="none" stroke="#c3cddc" strokeWidth="7" />
            <rect x="705" y="455" width="104" height="62" rx="9" fill="#c01f43" />
            <path d="M705 478 V464 Q705 455 714 455 H800 Q809 455 809 464 V478 Z" fill="#ea3a5e" />
            <rect x="747" y="470" width="20" height="17" rx="4" fill="#ffc53a" />
          </g>

          {/* Cone */}
          <g data-r="cone">
            <path d="M186 440 Q190 432 194 440 L212 508 H168 Z" fill="#f9772b" />
            <path d="M181 458 H199 L203.5 475 H176.5 Z M173.5 488 H206.5 L210 501 H170 Z" fill="#fff" />
            <rect x="156" y="506" width="68" height="12" rx="6" fill="#d95710" />
          </g>

          {/* Técnico */}
          <ellipse data-r="sombraT" cx="262" cy="522" rx="62" ry="8" fill="#04181f" opacity=".5" />
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path data-r="pernaF" stroke="#222d50" strokeWidth="27" />
            <path data-r="pernaP" stroke="#2f3c68" strokeWidth="27" />
          </g>
          <g data-r="peF">
            <path d="M-15 -12 H9 Q27 -10 28 8 H-15 Z" fill="#cf7408" />
            <rect x="-16" y="5" width="46" height="7" rx="3.5" fill="#7d3f0c" />
          </g>
          <g data-r="peP">
            <path d="M-15 -12 H9 Q27 -10 28 8 H-15 Z" fill="#f08f10" />
            <rect x="-16" y="5" width="46" height="7" rx="3.5" fill="#94490c" />
          </g>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path data-r="bracoF" stroke="#109469" strokeWidth="24" />
            <path data-r="antF" stroke="#f0a06c" strokeWidth="17" />
          </g>
          <g data-r="chave">
            <path d="M14 -7 H104 Q114 -7 114 0 T104 7 H14 Z" fill={`url(#${idAco})`} />
            <path d="M34 0 H96" stroke="#8290a9" strokeWidth="3.5" strokeLinecap="round" />
            <path
              d="M24 -13 L6 -27 L-13 -26 L-8 -13.5 H7.5 L14.5 0 L7.5 13.5 H-8 L-13 26 L6 27 L24 13 Z"
              fill={`url(#${idAco})`}
              stroke="#8d9bb4"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
          <circle data-r="maoF" r="12.5" fill="#ffb583" />
          <g data-r="tronco">
            <rect x="-2" y="-124" width="22" height="30" rx="9" fill="#e8955f" />
            <path d="M-36 4 Q-42 -60 -32 -92 Q-26 -108 2 -108 Q30 -108 34 -88 Q40 -50 34 4 Z" fill={`url(#${idCamisa})`} />
            <path d="M-18 -106 L-12 -66 M22 -106 L22 -66" stroke="#2f3c68" strokeWidth="10" strokeLinecap="round" />
            <path d="M-37 14 V-22 Q-26 -30 -22 -42 V-64 Q-22 -70 -15 -70 H25 Q31 -70 31 -64 V-42 Q32 -30 37 -22 V14 Q0 24 -37 14 Z" fill="#2f3c68" />
            <circle cx="-13" cy="-62" r="4.5" fill="#ffc53a" />
            <circle cx="23" cy="-62" r="4.5" fill="#ffc53a" />
            <rect x="-8" y="-50" width="27" height="20" rx="5" fill="#3e4d80" />
            <path d="M0 -56 V-40" stroke="#3cb8f5" strokeWidth="4" strokeLinecap="round" />
            <rect x="-39" y="-12" width="78" height="14" rx="5" fill="#9a4f16" />
            <rect x="2" y="-14" width="20" height="18" rx="4" fill="#ffc53a" />
            <rect x="-33" y="-8" width="16" height="24" rx="5" fill="#7d3f0c" />
          </g>
          <g data-r="cabeca">
            <path d="M-38 -6 Q-40 36 -4 41 Q34 43 39 14 Q41 -4 38 -14 Z" fill="#ffb583" />
            <path d="M-38 -10 Q-39 12 -31 21 Q-22 12 -23 -10 Z" fill="#6a3517" />
            <ellipse cx="-17" cy="8" rx="9" ry="11" fill="#f0a06c" />
            <ellipse cx="9" cy="20" rx="9" ry="6" fill="#ff8f6b" opacity=".55" />
            <g data-r="tOlhos">
              <g data-r="tArreg">
                <circle cx="12" cy="3" r="10" fill="#fff" />
                <circle cx="31" cy="3" r="9" fill="#fff" />
              </g>
              <circle data-r="tPup1" cx="13" cy="3" r="4.8" fill="#16203c" />
              <circle data-r="tPup2" cx="32" cy="3" r="4.5" fill="#16203c" />
            </g>
            <path d="M38 6 Q50 11 39 19" fill="#ffb583" stroke="#e8955f" strokeWidth="3" strokeLinecap="round" />
            <path data-r="tBoca" fill="none" stroke="#7a2f14" strokeWidth="4" strokeLinecap="round" />
            <path d="M-46 -10 Q-46 -54 -2 -56 Q40 -54 43 -10 Z" fill={`url(#${idCasco})`} />
            <path d="M-12 -59 Q0 -64 13 -58 L16 -12 H-11 Z" fill="#ffdd75" />
            <rect x="-49" y="-16" width="113" height="12" rx="6" fill="#f39c08" />
          </g>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path data-r="bracoP" stroke="#1cc08b" strokeWidth="25" />
            <path data-r="antP" stroke="#ffb583" strokeWidth="17" />
          </g>

          {/* Caneca */}
          <ellipse data-r="sombraC" cx="866" cy="520" rx="46" ry="7" fill="#04181f" opacity=".5" />
          <g data-r="caneca">
            <path d="M30 -14 Q56 -18 55 4 Q54 24 28 20" fill="none" stroke="#dbe2ec" strokeWidth="10" />
            <path d="M-34 -32 V22 Q-34 35 -20 35 H20 Q34 35 34 22 V-32 Z" fill={`url(#${idCaneca})`} />
            <ellipse cy="-32" rx="34" ry="9" fill="#eef2f7" />
            <ellipse cy="-31" rx="28" ry="6" fill="#5a2a10" />
            <rect x="-28" y="-10" width="56" height="25" rx="6" fill="#16203c" />
            <text y="8.5" textAnchor="middle" fontSize="17" fontWeight="900" fill="#ffb90a">
              CAFÉ
            </text>
          </g>
          <g data-r="vapor" fill="none" stroke="#e8f6f0" strokeWidth="5" strokeLinecap="round">
            <path />
            <path />
          </g>
          <circle data-r="maoP" r="12.5" fill="#ffc193" />
          <g data-r="part" />
        </g>
      </svg>

      {!compact && (
        <div className="g360m-rodape">
          <div className="g360m-msg">
            <p />
          </div>
          <div className="g360m-botoes">
            <button type="button" className="g360m-cafe">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 9h13v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM17 10h1.5a2.5 2.5 0 0 1 0 6H17M8 2.5v3M12.5 2.5v3" />
              </svg>
              Dar Café ao Técnico
            </button>
            {onPlayGame && (
              <button type="button" className="g360m-sec" onClick={onPlayGame}>
                Jogar enquanto espera
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default MaintenanceFunnyScene;
