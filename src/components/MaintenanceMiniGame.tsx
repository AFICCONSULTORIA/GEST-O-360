import React, { useEffect, useRef, useState } from 'react';
import './MaintenanceFunnyScene.css';
import {
  fetchTop3MiniGameScores,
  getSavedPlayerName,
  submitMiniGameScore,
  type MiniGameScoreEntry,
} from '../services/maintenanceMiniGameService';

interface MaintenanceMiniGameProps {
  onExit?: () => void;
  exitTitle?: string;
  playerName?: string;
  institutionId?: string | null;
}

type ObstacleKind = 'cone' | 'maleta' | 'servidor' | 'bug' | 'voador';
type ItemKind = 'porca' | 'cafe';

interface RunnerPlayer {
  y: number;
  vy: number;
  ar: number;
  fase: number;
  chao: boolean;
  saltos: number;
  coiote: number;
  buf: number;
  vidas: number;
  inv: number;
  turbo: number;
  caiu: number;
  sq: number;
}

interface Obstacle {
  k: ObstacleKind;
  x: number;
  y: number;
  f: number;
  vx: number;
  vy?: number;
  r?: number;
  vr?: number;
  solto?: number;
  morto?: number;
  base?: number;
}

interface Collectible {
  k: ItemKind;
  x: number;
  y: number;
}

interface EffectItem {
  k: 'p' | 't' | 'cap';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  d: number;
  r?: number;
  cor?: string;
  s?: string;
}

interface GameState {
  t: number;
  v: number;
  pontos: number;
  nivel: number;
  nivelBanner: number;
  x: number;
  ob: Obstacle[];
  it: Collectible[];
  fx: EffectItem[];
  prox: number;
  cafe: number;
  tremor: number;
  pausa: boolean;
  acabou: number;
  dica: number;
  J: RunnerPlayer;
}

const FRASES_FIM = [
  'O bug venceu esta rodada',
  'Faltou café',
  'O técnico tropeçou em produção',
  'Funcionava na minha máquina…',
];
const FRASE_RECORDE = 'Novo recorde!';
const RECORD_KEY = 'g360m-recorde';

function readRecord(): number {
  try {
    return Number(localStorage.getItem(RECORD_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveRecord(val: number): void {
  try {
    localStorage.setItem(RECORD_KEY, String(val));
  } catch {
    // ignore storage errors
  }
}

export const MaintenanceMiniGame: React.FC<MaintenanceMiniGameProps> = ({
  onExit,
  exitTitle = 'Voltar para a animação',
  playerName,
  institutionId,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const restartBtnRef = useRef<HTMLButtonElement | null>(null);
  const restartActionRef = useRef<(() => void) | null>(null);

  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const isExpandedRef = useRef<boolean>(false);

  useEffect(() => {
    isExpandedRef.current = isExpanded;
  }, [isExpanded]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setIsExpanded((prev) => !prev);
      }
    } catch {
      setIsExpanded((prev) => !prev);
    }
  };

  const [gameOverInfo, setGameOverInfo] = useState<{
    title: string;
    score: number;
    subtitle: string;
  } | null>(null);

  const [top3, setTop3] = useState<MiniGameScoreEntry[]>([]);
  const top3Ref = useRef<MiniGameScoreEntry[]>([]);
  const [nameInput, setNameInput] = useState<string>(() => (playerName || getSavedPlayerName()).trim());
  const [scoreSubmitted, setScoreSubmitted] = useState<boolean>(false);
  const [isSubmittingScore, setIsSubmittingScore] = useState<boolean>(false);
  const resolvedNameRef = useRef<string>((playerName || getSavedPlayerName()).trim());

  useEffect(() => {
    const next = (playerName || getSavedPlayerName()).trim();
    if (next) {
      resolvedNameRef.current = next;
      setNameInput(next);
    }
  }, [playerName]);

  useEffect(() => {
    let active = true;
    fetchTop3MiniGameScores(institutionId).then((list) => {
      if (!active) return;
      setTop3(list);
      top3Ref.current = list;
    });
    return () => {
      active = false;
    };
  }, [institutionId]);

  const handleSaveManualNameScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gameOverInfo || gameOverInfo.score <= 0) return;
    const clean = nameInput.trim();
    if (clean.length < 2) return;
    resolvedNameRef.current = clean;
    setIsSubmittingScore(true);
    try {
      const updated = await submitMiniGameScore({
        playerName: clean,
        score: gameOverInfo.score,
        institutionId,
      });
      setTop3(updated);
      top3Ref.current = updated;
      setScoreSubmitted(true);
    } finally {
      setIsSubmittingScore(false);
    }
  };

  useEffect(() => {
    const raiz = containerRef.current;
    const cv = canvasRef.current;
    if (!raiz || !cv) return;
    const c = cv.getContext('2d');
    if (!c) return;

    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)');
    let toque = window.matchMedia('(pointer: coarse)').matches;
    let W = 800;
    let H = 560;
    let CHAO = 450;
    let E = 1;
    let G: GameState | null = null;
    let ativo = true;
    let rafId = 0;
    let ult = 0;
    let sobra = 0;
    let fonte = 'sans-serif';
    let recorde = readRecord();
    let fimMostrado = false;

    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const lim = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;

    const PP: Record<string, Path2D> = {};
    const pt = (d: string) => PP[d] || (PP[d] = new Path2D(d));
    const F = (d: string, cor: string) => {
      c.fillStyle = cor;
      c.fill(pt(d));
    };
    const S = (d: string, cor: string, l: number) => {
      c.strokeStyle = cor;
      c.lineWidth = l;
      c.lineCap = c.lineJoin = 'round';
      c.stroke(pt(d));
    };
    const bola = (x: number, y: number, r: number, cor: string) => {
      c.fillStyle = cor;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    const oval = (x: number, y: number, a: number, b: number, cor: string) => {
      c.fillStyle = cor;
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
      c.fill();
    };
    const caixa = (x: number, y: number, w: number, h: number, r: number, cor: string) => {
      c.fillStyle = cor;
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.fill();
    };
    const linha = (p: [number, number][], cor: string, l: number) => {
      c.strokeStyle = cor;
      c.lineWidth = l;
      c.lineCap = c.lineJoin = 'round';
      c.beginPath();
      p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
      c.stroke();
    };
    const em = (x: number, y: number, r: number, s: number, fn: () => void) => {
      c.save();
      c.translate(x, y);
      if (r) c.rotate(r);
      if (s !== 1) c.scale(s, s);
      fn();
      c.restore();
    };
    const texto = (
      s: string,
      x: number,
      y: number,
      t: number,
      cor: string,
      al: CanvasTextAlign = 'left',
      p = 800
    ) => {
      c.font = `${p} ${t}px ${fonte}`;
      c.textAlign = al;
      c.fillStyle = cor;
      c.fillText(s, x, y);
    };
    const junta = (
      a: [number, number],
      b: [number, number],
      l1: number,
      l2: number,
      s: number
    ): [number, number] => {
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

    const capacete = () => {
      F('M-46 -10 Q-46 -54 -2 -56 Q40 -54 43 -10 Z', '#ffb820');
      F('M-12 -59 Q0 -64 13 -58 L16 -12 H-11 Z', '#ffdd75');
      caixa(-49, -16, 113, 12, 6, '#f39c08');
    };

    const tecnico = (J: RunnerPlayer) => {
      const f = J.fase;
      const ar = J.ar;
      const queda = J.caiu > 0;
      const turboBoost = J.turbo > 0 ? 1 : 0;
      const q: [number, number] = [0, -112 + Math.abs(Math.sin(f)) * -7 * (1 - ar)];
      const inc = mix(0.13 + turboBoost * 0.06, J.vy < 0 ? -0.02 : 0.16, ar);

      const loc = (x: number, y: number): [number, number] => [
        q[0] + x * Math.cos(inc) - y * Math.sin(inc),
        q[1] + x * Math.sin(inc) + y * Math.cos(inc),
      ];

      const pe = (k: number, ax: number, ay: number) => {
        const s = Math.sin(k);
        const co = Math.cos(k);
        return {
          x: mix(co * 44, ax, ar),
          y: mix(-26 - Math.max(0, -s) * 40, ay, ar),
          r: mix(s < 0 ? 0.5 * -s + (co < 0 ? 0.35 : -0.2) : 0, 0.25, ar),
        };
      };

      const p1 = pe(f, 36, -58);
      const p2 = pe(f + Math.PI, -34, -34);

      const perna = (
        h: [number, number],
        p: { x: number; y: number; r: number },
        cor: string,
        bota: string,
        sola: string
      ) => {
        const j = junta(h, [p.x, p.y], 46, 46, -1);
        linha([h, j, [p.x, p.y]], cor, 27);
        em(p.x, p.y + 14, p.r, 1, () => {
          F('M-15 -12 H9 Q27 -10 28 8 H-15 Z', bota);
          caixa(-16, 5, 46, 7, 3.5, sola);
        });
      };

      // Braço com IK anatomicamente natural (s = +1: cotovelo dobra para trás/baixo) e curva suave
      const drawBraco = (
        ombro: [number, number],
        alvo: [number, number],
        corManga: string,
        corPunho: string,
        corPele: string
      ): [number, number] => {
        // Limite suave de alcance para não esticar como borracha
        const dx = alvo[0] - ombro[0];
        const dy = alvo[1] - ombro[1];
        const dist = Math.hypot(dx, dy) || 1;
        const maxReach = 88;
        const dClamped = dist > maxReach ? maxReach + (dist - maxReach) * 0.2 : dist;
        const mao: [number, number] = [ombro[0] + (dx / dist) * dClamped, ombro[1] + (dy / dist) * dClamped];

        const j = junta(ombro, mao, 46, 44, 1);
        const preJ: [number, number] = [mix(ombro[0], j[0], 0.72), mix(ombro[1], j[1], 0.72)];
        const cuff: [number, number] = [mix(j[0], mao[0], 0.3), mix(j[1], mao[1], 0.3)];
        const antMid: [number, number] = [mix(j[0], mao[0], 0.65), mix(j[1], mao[1], 0.65)];

        // Manga (ombro -> curva suave no cotovelo -> punho da camisa)
        c.strokeStyle = corManga;
        c.lineWidth = 24;
        c.lineCap = c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(ombro[0], ombro[1]);
        c.lineTo(preJ[0], preJ[1]);
        c.quadraticCurveTo(j[0], j[1], cuff[0], cuff[1]);
        c.stroke();

        // Detalhe sutil da barra da manga
        bola(cuff[0], cuff[1], 11.5, corPunho);

        // Antebraço suave até a mão
        c.strokeStyle = corPele;
        c.lineWidth = 16.5;
        c.lineCap = c.lineJoin = 'round';
        c.beginPath();
        c.moveTo(cuff[0], cuff[1]);
        c.quadraticCurveTo(antMid[0], antMid[1], mao[0], mao[1]);
        c.stroke();

        return j;
      };

      // Balanço atlético dos braços em oposição natural às pernas
      const amp = 1 + turboBoost * 0.16;
      const swing1 = -Math.cos(f) * (1 - ar) * amp; // braço da chave (oposto à perna de fundo p1)
      const swing2 = Math.cos(f) * (1 - ar) * amp; // braço da frente (oposto à perna da frente p2)
      const dropSq = Math.max(0, J.sq) * 38;
      const subindo = J.vy < 0 ? 1 : 0;

      const o1 = loc(16, -88);
      const o2 = loc(-16, -86);

      // Posição natural da mão no pêndulo da corrida vs pulo vs queda
      const runHand = (o: [number, number], sw: number): [number, number] => [
        o[0] + 10 + sw * 35,
        o[1] + 54 - Math.max(0, sw) * 24 - Math.abs(sw) * 8 + dropSq,
      ];

      const r1 = runHand(o1, swing1);
      const r2 = runHand(o2, swing2);

      const jump1: [number, number] = subindo
        ? [o1[0] + 44, o1[1] - 26]
        : [o1[0] + 42, o1[1] + 10];
      const jump2: [number, number] = subindo
        ? [o2[0] - 28, o2[1] + 24]
        : [o2[0] - 32, o2[1] + 4];

      const m1: [number, number] = queda
        ? [o1[0] - 22, o1[1] - 34]
        : [mix(r1[0], jump1[0], ar), mix(r1[1], jump1[1], ar)];
      const m2: [number, number] = queda
        ? [o2[0] - 34, o2[1] - 22]
        : [mix(r2[0], jump2[0], ar), mix(r2[1], jump2[1], ar)];

      // Braço de trás + chave inglesa acompanhando o ângulo real do antebraço
      const j1 = drawBraco(o1, m1, '#109469', '#0d7e59', '#f0a06c');
      const forearmAngle1 = Math.atan2(m1[1] - j1[1], m1[0] - j1[0]);
      const wrenchRot = forearmAngle1 - 0.68 + swing1 * 0.14 - ar * (subindo ? 0.2 : -0.12);
      em(m1[0], m1[1], wrenchRot, 1, () => {
        F('M-14 -7 H76 V7 H-14 Q-22 0 -14 -7 Z', '#c9d3e2');
        c.translate(92, 0);
        c.scale(-1, 1);
        F(
          'M24 -13 L6 -27 L-13 -26 L-8 -13.5 H7.5 L14.5 0 L7.5 13.5 H-8 L-13 26 L6 27 L24 13 Z',
          '#e3e9f2'
        );
      });
      bola(m1[0], m1[1], 12.2, '#ffb583');

      // Pernas e tronco
      perna(loc(13, 6), p1, '#222d50', '#cf7408', '#7d3f0c');
      perna(loc(-13, 6), p2, '#2f3c68', '#f08f10', '#94490c');
      em(q[0], q[1], inc, 1, () => {
        caixa(-2, -124, 22, 30, 9, '#e8955f');
        F('M-36 4 Q-42 -60 -32 -92 Q-26 -108 2 -108 Q30 -108 34 -88 Q40 -50 34 4 Z', '#1cc08b');
        S('M-18 -106 L-12 -66 M22 -106 L22 -66', '#2f3c68', 10);
        F(
          'M-37 14 V-22 Q-26 -30 -22 -42 V-64 Q-22 -70 -15 -70 H25 Q31 -70 31 -64 V-42 Q32 -30 37 -22 V14 Q0 24 -37 14 Z',
          '#2f3c68'
        );
        bola(-13, -62, 4.5, '#ffc53a');
        bola(23, -62, 4.5, '#ffc53a');
        caixa(-8, -50, 27, 20, 5, '#3e4d80');
        caixa(-39, -12, 78, 14, 5, '#9a4f16');
        caixa(2, -14, 20, 18, 4, '#ffc53a');
      });

      // Cabeça
      const h = loc(12, -160);
      em(h[0], h[1], inc * 0.4 + (queda ? -0.25 : 0), 1, () => {
        F('M-38 -6 Q-40 36 -4 41 Q34 43 39 14 Q41 -4 38 -14 Z', '#ffb583');
        F('M-38 -10 Q-39 12 -31 21 Q-22 12 -23 -10 Z', '#6a3517');
        if (J.vidas <= 0) {
          F('M-38 -6 Q-44 -46 0 -45 Q38 -44 38 -12 Q10 -22 -38 -6 Z', '#6a3517');
        }
        oval(-17, 8, 9, 11, '#f0a06c');
        oval(9, 20, 9, 6, '#ff9c78');
        if (queda) {
          S('M6 -3 L18 9 M18 -3 L6 9 M26 -3 L37 9 M37 -3 L26 9', '#16203c', 4);
        } else {
          if (J.turbo > 0) {
            bola(12, 3, 10, '#fff');
            bola(31, 3, 9, '#fff');
          }
          bola(14, 3, 4.8, '#16203c');
          bola(33, 3, 4.5, '#16203c');
        }
        F('M38 6 Q50 11 39 19 Z', '#ffb583');
        S('M38 6 Q50 11 39 19', '#e8955f', 3);
        S(
          queda
            ? 'M12 30 Q23 20 33 30'
            : ar > 0.5 || J.turbo > 0
            ? 'M12 24 Q24 40 34 22'
            : 'M12 25 Q23 33 33 24',
          '#7a2f14',
          4
        );
        if (J.vidas > 0) capacete();
      });

      // Braço da frente
      drawBraco(o2, m2, '#1cc08b', '#149e72', '#ffb583');
      bola(m2[0], m2[1], 12.2, '#ffc193');
    };

    const caneca = () => {
      S('M30 -14 Q56 -18 55 4 Q54 24 28 20', '#dbe2ec', 10);
      F('M-34 -32 V22 Q-34 35 -20 35 H20 Q34 35 34 22 V-32 Z', '#f4f7fb');
      oval(0, -32, 34, 9, '#e3e9f1');
      oval(0, -31, 28, 6, '#5a2a10');
      caixa(-28, -10, 56, 25, 6, '#16203c');
      texto('CAFÉ', 0, 9, 17, '#ffb90a', 'center', 900);
    };

    const porca = () => {
      F('M0 -15 L13 -7.5 V7.5 L0 15 L-13 7.5 V-7.5 Z', '#ffc53a');
      S('M0 -15 L13 -7.5 V7.5 L0 15 L-13 7.5 V-7.5 Z', '#e09408', 2);
      bola(0, 0, 5.5, '#b87405');
    };

    const cone = () => {
      F('M-4 -78 Q0 -86 4 -78 L22 -10 H-22 Z', '#f9772b');
      F('M-9 -60 H9 L13.5 -43 H-13.5 Z M-16.5 -30 H16.5 L20 -17 H-20 Z', '#fff');
      caixa(-34, -12, 68, 12, 6, '#d95710');
    };

    const maleta = () => {
      S('M-24 -61 V-70 Q-24 -80 -14 -80 H14 Q24 -80 24 -70 V-61', '#c3cddc', 7);
      caixa(-52, -62, 104, 62, 9, '#c01f43');
      F('M-52 -39 V-53 Q-52 -62 -43 -62 H43 Q52 -62 52 -53 V-39 Z', '#ea3a5e');
      caixa(-10, -47, 20, 17, 4, '#ffc53a');
    };

    const servidor = (t: number) => {
      caixa(-36, -112, 72, 112, 10, '#4a5a8c');
      caixa(-29, -104, 58, 44, 7, '#eef3f8');
      texto('404', 0, -84, 20, '#16203c', 'center', 900);
      S('M-9 -67 Q0 -75 9 -67', '#16203c', 3.5);
      for (let i = 0; i < 2; i++) {
        caixa(-29, -52 + i * 23, 58, 17, 5, '#1a2340');
        bola(-19, -43.5 + i * 23, 3.5, Math.sin(t * 9 + i * 2) > 0 ? '#ff5a6e' : '#6b2336');
        bola(-8, -43.5 + i * 23, 3.5, '#ffb90a');
      }
    };

    const bug = (t: number, voa: boolean, morto?: number) => {
      if (voa) {
        c.save();
        c.globalAlpha *= 0.85;
        const a = Math.sin(t * 38) * 0.5;
        em(4, -40, -0.7 + a, 1, () => oval(0, -19, 11, 23, '#d5f1ff'));
        em(10, -40, 0.1 + a, 1, () => oval(0, -19, 10, 21, '#b5e4fb'));
        c.restore();
      } else {
        for (let i = 0; i < 3; i++) {
          const p = Math.sin(t * 16 + i * 2) * 6;
          linha(
            [
              [-14 + i * 14, -12],
              [-18 + i * 14 + p, 0],
            ],
            '#3b1030',
            5
          );
        }
      }
      const yScale = morto ? 0.3 : 1;
      c.save();
      c.scale(morto ? 1.3 : 1, yScale);
      F(
        'M-30 -12 Q-30 -46 2 -46 Q32 -46 32 -14 Q32 -6 22 -6 H-22 Q-30 -6 -30 -12 Z',
        voa ? '#8c5cf0' : '#f0476a'
      );
      S('M4 -45 Q12 -28 8 -8', voa ? '#6a3bd0' : '#c01f43', 3.5);
      bola(18, -32, 4.5, voa ? '#6a3bd0' : '#c01f43');
      bola(20, -18, 3.5, voa ? '#6a3bd0' : '#c01f43');
      bola(-22, -22, 15, '#3b1030');
      S('M-28 -34 Q-32 -48 -42 -48 M-19 -36 Q-18 -50 -26 -56', '#3b1030', 4);
      bola(-29, -24, 6, '#fff');
      bola(-16, -24, 6, '#fff');
      bola(-31, -23, 2.8, '#16203c');
      bola(-18, -23, 2.8, '#16203c');
      c.restore();
    };

    const TIPOS: Record<
      ObstacleKind,
      { f?: (t: number) => void; e: number; w: number; h: number }
    > = {
      cone: { f: cone, e: 0.82, w: 36, h: 62 },
      maleta: { f: maleta, e: 0.72, w: 66, h: 46 },
      servidor: { f: servidor, e: 0.8, w: 50, h: 86 },
      bug: { w: 50, h: 38, e: 1 },
      voador: { w: 48, h: 36, e: 1 },
    };

    const GRAV = 2500;
    const PULO = -920;
    const PULO2 = -760;
    const ESC = 0.5;
    const px = () => W * 0.17 + 20;

    const fx = (o: EffectItem) => {
      if (G && G.fx.length < 90) G.fx.push(o);
    };
    const estilhaco = (x: number, y: number, n: number, cores: string[]) => {
      for (let i = 0; i < n; i++) {
        fx({
          k: 'p',
          x,
          y,
          vx: rnd(-230, 230),
          vy: rnd(-380, -60),
          t: 0,
          d: rnd(0.35, 0.7),
          r: rnd(3, 7),
          cor: cores[i % cores.length],
        });
      }
    };
    const aviso = (s: string, x: number, y: number, cor = '#ffd75a') => {
      fx({ k: 't', s, x, y, vx: 0, vy: -70, t: 0, d: 0.8, cor });
    };
    const ponto = (n: number, x: number, y: number) => {
      if (!G) return;
      G.pontos += n;
      aviso(`+${n}`, x, y);
    };

    const cria = () => {
      if (!G) return;
      const s = G.t;
      const lv = G.nivel; // 1 = 0..999 pts, 2 = 1000..1999, 3 = 2000..2999...
      const r = Math.random();
      const x = W + 80;
      const op: ObstacleKind[] = ['cone', 'cone', 'bug', 'maleta'];
      if (s > 14 || lv >= 2) op.push('voador', 'bug');
      if (s > 24 || lv >= 2) op.push('servidor', 'servidor');
      if (lv >= 3) op.push('voador', 'servidor', 'bug');
      if (lv >= 4) op.push('voador', 'servidor');

      const k = op[Math.floor(r * op.length)];
      const lista: ObstacleKind[] = [k];
      const doubleConeChance = Math.min(0.75, 0.45 + (lv - 1) * 0.12);
      if (k === 'cone' && (s > 18 || lv >= 2) && Math.random() < doubleConeChance) {
        lista.push('cone');
        if (lv >= 3 && Math.random() < 0.35) lista.push('cone');
      }

      const bugExtraVx = (lv - 1) * 18;
      const voadorExtraVx = (lv - 1) * 22;

      lista.forEach((kind, i) => {
        G!.ob.push({
          k: kind,
          x: x + i * 40,
          y: kind === 'voador' ? rnd(88, 120) : 0,
          f: rnd(0, 6),
          vx: kind === 'bug' ? -(55 + bugExtraVx) : kind === 'voador' ? -(75 + voadorExtraVx) : 0,
        });
      });

      if (Math.random() < 0.6 && k !== 'voador') {
        const sp = G.v * 0.115;
        for (let i = -2; i <= 2; i++) {
          G.it.push({
            k: 'porca',
            x: x + (lista.length - 1) * 20 + i * sp,
            y: (k === 'servidor' ? 172 : 150) - i * i * 18,
          });
        }
      } else if (Math.random() < 0.6) {
        for (let j = 0; j < 3; j++) {
          G.it.push({ k: 'porca', x: x + G.v * 0.55 + j * 42, y: 40 });
        }
      }
      if (G.cafe <= 0) {
        G.cafe = rnd(18, 25);
        G.it.push({ k: 'cafe', x: x + G.v * 0.6, y: 115 });
      }

      // Espaçamento encurta progressivamente a cada 1.000 pontos (mantendo sempre pulável)
      const minGap = Math.max(0.76, 1.0 - (lv - 1) * 0.055);
      const maxGap = Math.max(minGap + 0.18, 1.8 - s * 0.008 - (lv - 1) * 0.12);
      G.prox = G.v * rnd(minGap, maxGap) + lista.length * 20;
    };

    const mostraFim = () => {
      if (!G || fimMostrado) return;
      fimMostrado = true;
      const p = Math.floor(G.pontos);
      const rec = p > recorde;
      if (rec) {
        recorde = p;
        saveRecord(p);
      }
      setGameOverInfo({
        title: rec ? FRASE_RECORDE : FRASES_FIM[Math.floor(Math.random() * FRASES_FIM.length)],
        score: p,
        subtitle: rec ? 'pontos' : `pontos. Seu recorde é ${recorde}.`,
      });

      const knownName = resolvedNameRef.current.trim();
      if (knownName.length >= 2 && p > 0) {
        setScoreSubmitted(true);
        setIsSubmittingScore(true);
        submitMiniGameScore({ playerName: knownName, score: p, institutionId })
          .then((updated) => {
            setTop3(updated);
            top3Ref.current = updated;
          })
          .finally(() => setIsSubmittingScore(false));
      } else {
        setScoreSubmitted(false);
      }

      window.setTimeout(() => restartBtnRef.current?.focus({ preventScroll: true }), 40);
    };

    const novo = () => {
      fimMostrado = false;
      setGameOverInfo(null);
      setScoreSubmitted(false);
      G = {
        t: 0,
        v: W * 0.43,
        pontos: 0,
        nivel: 1,
        nivelBanner: 0,
        x: 0,
        ob: [],
        it: [],
        fx: [],
        prox: W * 1.15,
        cafe: rnd(13, 17),
        tremor: 0,
        pausa: false,
        acabou: 0,
        dica: 1,
        J: {
          y: 0,
          vy: 0,
          ar: 0,
          fase: 0,
          chao: true,
          saltos: 0,
          coiote: 0,
          buf: 0,
          vidas: 3,
          inv: 0,
          turbo: 0,
          caiu: 0,
          sq: 0,
        },
      };
      for (let i = 0; i < 4; i++) {
        G.it.push({ k: 'porca', x: W * 0.62 + i * 46, y: 44 });
      }
    };

    const pula = () => {
      if (!G || G.acabou || G.pausa) return;
      G.J.buf = 0.13;
    };

    const solta = () => {
      if (G && G.J.vy < -380 && !G.acabou) {
        G.J.vy = -380;
      }
    };

    const pausa = (v: boolean) => {
      if (ativo && G && !G.acabou) G.pausa = v;
    };

    const passo = (dt: number) => {
      if (!G) return;
      const J = G.J;
      const X = px();
      G.t += dt;

      if (G.acabou) {
        G.acabou += dt;
        G.v *= 1 - dt * 4;
        if (G.acabou > 1.15 && !fimMostrado) mostraFim();
      } else {
        const nextNivel = Math.floor(G.pontos / 1000) + 1;
        if (nextNivel > G.nivel) {
          G.nivel = nextNivel;
          G.nivelBanner = 2.4;
          G.tremor = Math.max(G.tremor, 4.5);
          // Aceleração imediata ao cruzar cada marco de 1.000 pontos
          const mult = Math.min(2.1, 1 + (G.nivel - 1) * 0.14);
          G.v = Math.max(G.v * 1.08, W * 0.43 * mult);
          estilhaco(X + 20, CHAO + J.y - 70, 14, ['#ffd75a', '#3be0ac', '#fff']);
          aviso(`NÍVEL ${G.nivel}! +VELOCIDADE ⚡`, X + 40, CHAO + J.y - 138, '#ffd75a');
        }
        const levelMult = Math.min(2.1, 1 + (G.nivel - 1) * 0.14);
        const maxSpeed = W * 0.85 * levelMult;
        const accel = W * (0.0075 + (G.nivel - 1) * 0.0022);
        G.v = Math.min(maxSpeed, G.v + dt * accel);
        G.pontos += dt * 10 * (J.turbo > 0 ? 2 : 1);
      }

      if (G.nivelBanner > 0) G.nivelBanner = Math.max(0, G.nivelBanner - dt);

      const v = G.v * (J.turbo > 0 ? 1.35 : 1);
      G.x += v * dt;
      G.cafe -= dt;
      G.tremor *= 1 - dt * 9;

      // Técnico
      J.buf -= dt;
      J.coiote = J.chao ? 0.09 : J.coiote - dt;
      J.inv -= dt;
      J.turbo -= dt;
      J.caiu -= dt;

      if (J.buf > 0 && !G.acabou) {
        let ok = false;
        if (J.coiote > 0) {
          J.vy = PULO;
          ok = true;
          J.saltos = 1;
          G.dica = Math.min(G.dica, 0.99);
        } else if (J.saltos < 2) {
          J.vy = PULO2;
          J.saltos = 2;
          ok = true;
          estilhaco(X, CHAO + J.y, 5, ['#cfe9e0']);
        }
        if (ok) {
          J.buf = 0;
          J.coiote = 0;
          J.chao = false;
          J.sq = -0.1;
        }
      }

      J.vy += GRAV * dt;
      J.y += J.vy * dt;
      if (J.y >= 0) {
        if (!J.chao) {
          J.sq = 0.13;
          if (J.vy > 500) estilhaco(X, CHAO, 4, ['#8fc2b4']);
        }
        J.y = 0;
        J.vy = 0;
        J.chao = true;
        J.saltos = 0;
      }

      J.sq *= 1 - dt * 11;
      J.ar += ((J.chao ? 0 : 1) - J.ar) * Math.min(1, dt * 16);
      J.fase += dt * lim(v / 40, 0, 19);
      if (G.dica < 1) G.dica -= dt * 1.5;

      // Obstáculos
      if (!G.acabou) {
        G.prox -= v * dt;
        if (G.prox <= 0) cria();
      }

      const a = { l: X - 20, r: X + 22, t: CHAO + J.y - 118, b: CHAO + J.y };
      G.ob = G.ob.filter((o) => {
        const T = TIPOS[o.k];
        o.f += dt;
        if (o.solto) {
          o.x += (o.vx - v) * dt;
          o.y -= (o.vy || 0) * dt;
          o.vy = (o.vy || 0) + 1800 * dt;
          o.r = (o.r || 0) + (o.vr || 0) * dt;
          return o.y > -300;
        }
        if (o.morto) {
          o.x -= v * dt;
          o.morto += dt;
          return o.morto < 0.5;
        }
        o.x += (G!.acabou ? o.vx * 0.4 : o.vx) * dt - v * dt;
        if (G!.acabou) return o.x > -120;

        const bobFreq = 4 + (G!.nivel - 1) * 0.9;
        const bobAmp = 8 + Math.min(12, (G!.nivel - 1) * 2.5);
        const base = CHAO - o.y - (o.k === 'voador' ? Math.sin(o.f * bobFreq) * bobAmp : 0);
        const l = o.x - T.w / 2;
        const r = o.x + T.w / 2;
        const tp = base - T.h;
        o.base = base;

        if (a.r > l && a.l < r && a.b > tp + 3 && a.t < base) {
          if (J.turbo > 0) {
            o.solto = 1;
            o.y = CHAO - base;
            o.vx = rnd(500, 800) + v;
            o.vy = -rnd(500, 800);
            o.vr = rnd(6, 13);
            o.r = 0;
            ponto(10, o.x, tp);
            estilhaco(o.x, tp + 20, 8, ['#ffd75a', '#ff9a2e', '#fff']);
            G!.tremor = 5;
          } else if ((o.k === 'bug' || o.k === 'voador') && J.vy > 0 && a.b < tp + T.h * 0.75) {
            o.morto = 0.001;
            J.vy = -690;
            J.saltos = 1;
            J.sq = 0.12;
            ponto(20, o.x, tp - 6);
            estilhaco(o.x, tp + 10, 8, o.k === 'bug' ? ['#f0476a', '#ffd75a'] : ['#8c5cf0', '#ffd75a']);
          } else if (J.inv <= 0) {
            J.vidas--;
            J.inv = 1.7;
            J.caiu = 0.55;
            G!.tremor = 11;
            estilhaco(X + 20, CHAO + J.y - 60, 12, ['#ffd75a', '#fff', '#ff9a2e']);
            fx({ k: 'cap', x: X, y: CHAO + J.y - 165, vx: -130, vy: -560, t: 0, d: 1.5, r: 0 });
            if (J.vidas <= 0) {
              G!.acabou = 0.001;
              J.caiu = 9;
              J.vy = -420;
              J.chao = false;
            }
          }
        }
        return o.x > -120;
      });

      // Itens
      G.it = G.it.filter((o) => {
        const y = CHAO - o.y;
        if (J.turbo > 0 && o.k === 'porca' && Math.hypot(o.x - X, y - (a.t + 60)) < 190) {
          o.x += (X - o.x) * dt * 10;
          o.y += (CHAO - a.t - 60 - o.y) * dt * 10;
        }
        o.x -= v * dt;
        if (G!.acabou) return o.x > -60;
        const margin = o.k === 'cafe' ? 24 : 17;
        if (o.x + margin > a.l - 6 && o.x - margin < a.r + 6 && y + margin > a.t - 12 && y - margin < a.b) {
          if (o.k === 'cafe') {
            J.turbo = 5;
            aviso('MODO TURBO!', X + 50, a.t - 34, '#fff');
            estilhaco(o.x, y, 14, ['#ffd75a', '#fff', '#3be0ac']);
          } else {
            ponto(5, o.x, y - 12);
            estilhaco(o.x, y, 3, ['#ffd75a']);
          }
          return false;
        }
        return o.x > -60;
      });

      if (J.turbo > 0 && J.turbo < dt * 1.5) J.inv = 0.8;

      G.fx = G.fx.filter((p) => {
        p.t += dt;
        p.x += (p.vx - (p.k === 'cap' ? v * 0.5 : 0)) * dt;
        p.y += p.vy * dt;
        if (p.k !== 't') p.vy += 1100 * dt;
        if (p.k === 'cap') p.r = (p.r || 0) - dt * 8;
        return p.t < p.d;
      });
    };

    const fundo = () => {
      if (!G) return;
      const L = 150;
      let d = (G.x * 0.22) % L;
      const n0 = Math.floor((G.x * 0.22) / L);
      for (let i = -1; i < W / L + 1; i++) {
        const x = i * L - d;
        const n = n0 + i;
        const h = H * (0.4 + (((n * 37) % 5) + 5) % 5 * 0.035);
        caixa(x, CHAO - h, 118, h + 20, 10, '#114a4c');
        for (let j = 0; j < Math.floor((h - 24) / 34); j++) {
          caixa(x + 11, CHAO - h + 14 + j * 34, 96, 24, 5, '#0d3f44');
          const q = (((n * 7 + j * 13) % 11) + 11) % 11;
          bola(x + 23, CHAO - h + 26 + j * 34, 3.2, q < 4 ? '#1f9f7c' : q < 6 ? '#b98b1d' : '#1b5c5c');
          bola(
            x + 34,
            CHAO - h + 26 + j * 34,
            3.2,
            Math.sin(G.t * (2 + q * 0.4) + q) > 0 ? '#2a7f9f' : '#1b5c5c'
          );
        }
      }
      c.fillStyle = '#08282f';
      c.fillRect(0, CHAO - 4, W, H - CHAO + 4);
      c.fillStyle = '#1b5a58';
      c.fillRect(0, CHAO - 4, W, 4);
      const P = 130;
      d = G.x % P;
      c.fillStyle = '#0e3a41';
      for (let i = -1; i < W / P + 2; i++) {
        const x = i * P - d;
        c.beginPath();
        c.moveTo(x, CHAO);
        c.lineTo(x + 4, CHAO);
        c.lineTo(x - 38, H);
        c.lineTo(x - 46, H);
        c.fill();
      }
      c.fillRect(0, CHAO + (H - CHAO) * 0.42, W, 3);
    };

    const desenha = () => {
      if (!G) return;
      const J = G.J;
      const X = px();
      const t = G.t;
      c.setTransform(E, 0, 0, E, 0, 0);
      c.clearRect(0, 0, W, H);
      c.save();
      if (G.tremor > 0.3 && !calmo.matches) {
        c.translate(Math.sin(t * 90) * G.tremor * 0.6, Math.cos(t * 77) * G.tremor * 0.5);
      }
      fundo();

      if (J.turbo > 0) {
        for (let i = 0; i < 9; i++) {
          const lx = W - ((t * 1500 + i * 217) % (W + 300));
          const ly = CHAO - 30 - i * H * 0.07;
          c.globalAlpha = 0.3;
          caixa(lx, ly, 120, 4, 2, '#ffe08a');
          c.globalAlpha = 1;
        }
      }

      const sombra = (x: number, w: number, alt: number) => {
        c.globalAlpha = 0.5 * lim(1 - alt / 330, 0.25, 1);
        oval(x, CHAO + 7, w * lim(1 - alt / 500, 0.5, 1), 6, '#03151b');
        c.globalAlpha = 1;
      };

      G.it.forEach((o) => {
        const y = CHAO - o.y + Math.sin(t * 5 + o.x * 0.01) * 4;
        if (o.k === 'cafe') {
          sombra(o.x, 24, o.y);
          c.globalAlpha = 0.25;
          bola(o.x, y, 40 + Math.sin(t * 7) * 4, '#ffe08a');
          c.globalAlpha = 1;
          em(o.x, y, Math.sin(t * 4) * 0.12, 0.72, caneca);
        } else {
          c.save();
          c.translate(o.x, y);
          c.scale(Math.cos(t * 3.5 + o.y) * 0.25 + 0.75, 1);
          porca();
          c.restore();
        }
      });

      G.ob.forEach((o) => {
        const T = TIPOS[o.k];
        const b = o.solto ? CHAO - o.y : o.base || CHAO - o.y;
        if (!o.solto) sombra(o.x, T.w * 0.6, o.y);
        if (o.morto) c.globalAlpha = 1 - o.morto * 2;
        em(o.x, b + (o.k === 'bug' || o.k === 'voador' ? 0 : 3), o.r || 0, T.e, () => {
          if (o.k === 'bug') bug(o.f, false, o.morto);
          else if (o.k === 'voador') bug(o.f, true, o.morto);
          else T.f?.(t);
        });
        c.globalAlpha = 1;
      });

      sombra(X, 34, -J.y);
      c.save();
      if (J.inv > 0 && !G.acabou && J.turbo <= 0) {
        c.globalAlpha = Math.sin(t * 34) > 0 ? 0.35 : 1;
      }
      c.translate(X, CHAO + J.y);
      if (G.acabou) {
        const g = lim(G.acabou * 2.2, 0, 1);
        c.translate(-14 * g, -16 * g);
        c.rotate(1.45 * g);
      }
      c.scale(ESC * (1 + J.sq * 0.7), ESC * (1 - J.sq));
      tecnico(J);
      c.restore();

      G.fx.forEach((p) => {
        const k = p.t / p.d;
        if (p.k === 'p') {
          c.globalAlpha = 1 - k * k;
          bola(p.x, p.y, (p.r || 4) * (1 - k * 0.6), p.cor || '#ffd75a');
        } else if (p.k === 't') {
          c.globalAlpha = Math.min(1, (1 - k) * 3);
          const str = p.s || '';
          texto(str, p.x, p.y, str.length > 4 ? 28 : 22, p.cor || '#ffd75a', str.length > 4 ? 'left' : 'center', 900);
        } else {
          c.globalAlpha = Math.min(1, (1 - k) * 4);
          em(p.x, p.y, p.r || 0, ESC, capacete);
        }
        c.globalAlpha = 1;
      });
      c.restore();

      // Placar + Nível
      texto(String(Math.floor(G.pontos)), 22, 54, 40, '#fff', 'left', 800);
      const speedMult = Math.min(2.1, 1 + (G.nivel - 1) * 0.14);
      const nivelTag = G.nivel > 1 ? `Nível ${G.nivel} • ${speedMult.toFixed(2)}x` : 'Nível 1';
      texto(nivelTag, 23, 76, 13, G.nivel > 1 ? '#3be0ac' : '#9bc4b9', 'left', 800);
      const leader = top3Ref.current[0];
      if (leader && leader.score >= recorde) {
        const shortLeader = leader.player_name.split(' ').slice(0, 2).join(' ');
        texto(`Top 1: ${shortLeader} (${leader.score})`, 23, 96, 14, '#ffd75a', 'left', 700);
      } else if (recorde) {
        texto(`Recorde ${recorde}`, 23, 96, 14, '#b9d8cf', 'left', 600);
      }

      // Banner central ao subir de nível (a cada 1.000 pts)
      if (G.nivelBanner > 0 && !G.acabou) {
        const alpha = lim(G.nivelBanner > 2 ? (2.4 - G.nivelBanner) / 0.4 : G.nivelBanner / 0.7, 0, 1);
        c.save();
        c.globalAlpha = alpha;
        const bw = Math.min(340, W * 0.6);
        caixa(W / 2 - bw / 2, 20, bw, 40, 14, 'rgba(8, 42, 47, 0.88)');
        texto(`⚡ NÍVEL ${G.nivel} — VELOCIDADE ${speedMult.toFixed(2)}x`, W / 2, 45, 16, '#ffd75a', 'center', 900);
        c.restore();
      }

      const clientW = raiz.clientWidth || W;
      const rightButtonsPx = onExit ? 168 : 118;
      for (let i = 0; i < 3; i++) {
        c.globalAlpha = i < J.vidas ? 1 : 0.22;
        em(W - (rightButtonsPx * W) / clientW - 22 - (2 - i) * 42, 48, 0, 0.33, capacete);
      }
      c.globalAlpha = 1;

      if (J.turbo > 0) {
        const bw = Math.min(240, W * 0.4);
        caixa(W / 2 - bw / 2, H - 34, bw, 12, 6, '#1a4a50');
        caixa(W / 2 - bw / 2, H - 34, Math.max(12, (bw * J.turbo) / 5), 12, 6, '#ffb90a');
      }

      if (G.dica > 0 && !G.acabou) {
        c.globalAlpha = lim(G.dica * 1.5, 0, 1);
        texto(
          toque ? 'Toque para pular' : 'Espaço ou clique para pular',
          W / 2,
          H * 0.23,
          W < 600 ? 25 : 28,
          '#fff',
          'center',
          800
        );
        texto(
          `${toque ? 'Toque' : 'Aperte'} de novo no ar para pular mais alto`,
          W / 2,
          H * 0.23 + 28,
          W < 600 ? 17 : 18,
          '#cfe9e0',
          'center',
          600
        );
        c.globalAlpha = 1;
      }

      if (G.pausa) {
        c.fillStyle = '#05222ab0';
        c.fillRect(0, 0, W, H);
        texto('Pausado', W / 2, H / 2 - 4, 36, '#fff', 'center', 800);
        texto(
          toque ? 'Toque para continuar' : 'Clique ou aperte espaço para continuar',
          W / 2,
          H / 2 + 28,
          18,
          '#cfe9e0',
          'center',
          600
        );
      }
    };

    const mede = () => {
      const r = raiz.getBoundingClientRect();
      const d = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width || !r.height) return;
      W = lim(r.width, 520, 860);
      E = r.width / W;
      H = r.height / E;
      CHAO = H - Math.min(96, H * 0.17);
      cv.width = Math.round(r.width * d);
      cv.height = Math.round(r.height * d);
      E *= d;
      fonte = getComputedStyle(raiz).fontFamily;
      if (G && ativo) desenha();
    };

    const quadro = (t: number) => {
      if (!ativo) return;
      rafId = requestAnimationFrame(quadro);
      const dt = Math.min(0.05, (t - ult) / 1000 || 0);
      ult = t;
      if (G && !G.pausa) {
        sobra += dt;
        while (sobra >= 1 / 120) {
          passo(1 / 120);
          sobra -= 1 / 120;
        }
      }
      desenha();
    };

    const comeca = () => {
      cancelAnimationFrame(rafId);
      mede();
      novo();
      cv.focus({ preventScroll: true });
      sobra = 0;
      ult = performance.now();
      rafId = requestAnimationFrame(quadro);
    };

    restartActionRef.current = comeca;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button) return;
      e.preventDefault();
      cv.focus({ preventScroll: true });
      toque = e.pointerType === 'touch';
      if (G?.pausa) pausa(false);
      else pula();
    };
    const handlePointerUp = () => {
      if (ativo) solta();
    };
    const PULAR: Record<string, number> = { Space: 1, ArrowUp: 1, KeyW: 1 };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!ativo) return;
      if (e.code === 'Escape') {
        if (isExpandedRef.current) {
          setIsExpanded(false);
          return;
        }
        onExit?.();
        return;
      }
      const target = e.target as HTMLElement | null;
      if ((target?.closest && target.closest('button,input,textarea,select')) || G?.acabou) {
        if (PULAR[e.code] && e.repeat) e.preventDefault();
        return;
      }
      if (e.code === 'KeyP') {
        pausa(!G?.pausa);
        return;
      }
      if (PULAR[e.code]) {
        e.preventDefault();
        if (e.repeat) return;
        if (G?.pausa) pausa(false);
        else pula();
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (ativo && PULAR[e.code]) {
        solta();
        if (fimMostrado && G && G.acabou < 1.8) e.preventDefault();
      }
    };
    const handleBlur = () => pausa(true);
    const handleVisibility = () => {
      if (document.hidden) pausa(true);
    };

    cv.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);

    let ro: ResizeObserver | null = null;
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(() => {
        if (ativo) mede();
      });
      ro.observe(raiz);
    }

    comeca();

    return () => {
      ativo = false;
      cancelAnimationFrame(rafId);
      restartActionRef.current = null;
      cv.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
      ro?.disconnect();
    };
  }, [onExit, institutionId]);

  const medals = ['🥇', '🥈', '🥉'];
  const currentNormName = (resolvedNameRef.current || nameInput).trim().toLowerCase();

  return (
    <>
      {isExpanded && !isFullscreen && (
        <div
          className="g360m-runner-backdrop"
          onClick={() => setIsExpanded(false)}
          aria-hidden="true"
        />
      )}
      <div
        ref={wrapperRef}
        className={`g360m-runner-wrap${isExpanded && !isFullscreen ? ' is-expanded' : ''}`}
      >
        <div ref={containerRef} className="g360m-runner">
          <canvas ref={canvasRef} tabIndex={-1} aria-label="Mini game: pule com espaço, clique ou toque." />

          <div className="g360m-top-actions">
            {!isFullscreen && (
              <button
                type="button"
                className="g360m-x"
                aria-label={isExpanded ? 'Reduzir tela do jogo' : 'Aumentar tela do jogo'}
                title={isExpanded ? 'Reduzir tela' : 'Aumentar tela'}
                onClick={() => setIsExpanded((prev) => !prev)}
              >
                {isExpanded ? (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                  </svg>
                )}
              </button>
            )}

            <button
              type="button"
              className="g360m-x"
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Deixar em tela cheia'}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                </svg>
              )}
            </button>

            {onExit && (
              <button
                type="button"
                className="g360m-x"
                aria-label="Sair do jogo"
                title={exitTitle}
                onClick={() => {
                  if (document.fullscreenElement) {
                    void document.exitFullscreen().catch(() => {});
                  }
                  setIsExpanded(false);
                  onExit();
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M5 5l14 14M19 5L5 19" />
                </svg>
              </button>
            )}
          </div>

        <div className="g360m-fim" role="dialog" aria-label="Fim de jogo" hidden={!gameOverInfo}>
          <div>
            <h2>{gameOverInfo?.title || ''}</h2>
            <strong>{gameOverInfo?.score ?? 0}</strong>
            <p>{gameOverInfo?.subtitle || ''}</p>

            {/* Campo rápido de nome caso o visitante ainda não esteja identificado */}
            {gameOverInfo && gameOverInfo.score > 0 && !scoreSubmitted && (
              <form onSubmit={handleSaveManualNameScore} className="g360m-name-form">
                <input
                  type="text"
                  maxLength={40}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Digite seu nome para o Top 3..."
                  aria-label="Seu nome para o ranking"
                />
                <button type="submit" disabled={isSubmittingScore || nameInput.trim().length < 2}>
                  {isSubmittingScore ? '...' : 'Salvar'}
                </button>
              </form>
            )}

            <div className="g360m-botoes">
              <button
                ref={restartBtnRef}
                type="button"
                className="g360m-cafe"
                onClick={() => restartActionRef.current?.()}
              >
                Jogar de novo
              </button>
              {onExit && (
                <button type="button" className="g360m-sec" onClick={onExit}>
                  Voltar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ranking Top 3 sempre visível abaixo do jogo */}
      <div className="g360m-rank-bar">
        <div className="g360m-rank" style={{ margin: 0 }}>
          <div className="g360m-rank-title">
            <span>🏆 Ranking Top 3</span>
            {isSubmittingScore && <span style={{ opacity: 0.7 }}>Atualizando...</span>}
          </div>
          <ol className="g360m-rank-list">
            <li className="g360m-rank-item is-toaa">
              <span className="g360m-rank-name">
                <span>👑</span>
                <span style={{ minWidth: 0 }}>
                  <span
                    style={{
                      display: 'block',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: '#ffe394',
                    }}
                  >
                    The One Above All
                  </span>
                  <span className="g360m-rank-sub">Administrador do Gestão 360</span>
                </span>
              </span>
              <span className="g360m-rank-score" style={{ fontSize: 16 }}>
                ∞ pts
              </span>
            </li>
            {top3.length === 0 ? (
              <li style={{ fontSize: 12, color: '#9bc4b9', padding: '4px 2px', textAlign: 'center' }}>
                Seja o primeiro mortal a entrar no Top 3!
              </li>
            ) : (
              top3.slice(0, 3).map((entry, idx) => {
                const isMe =
                  currentNormName !== '' &&
                  entry.player_name.trim().toLowerCase() === currentNormName &&
                  (gameOverInfo ? entry.score === gameOverInfo.score : true);
                return (
                  <li
                    key={entry.id || `${entry.player_name}-${idx}`}
                    className={`g360m-rank-item${isMe ? ' is-me' : ''}`}
                  >
                    <span className="g360m-rank-name">
                      <span>{medals[idx] || `${idx + 1}º`}</span>
                      <span>{entry.player_name}</span>
                    </span>
                    <span className="g360m-rank-score">{entry.score.toLocaleString('pt-BR')} pts</span>
                  </li>
                );
              })
            )}
          </ol>
        </div>
      </div>
      </div>
    </>
  );
};

export default MaintenanceMiniGame;
