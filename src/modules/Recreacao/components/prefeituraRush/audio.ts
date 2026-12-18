/**
 * Efeitos sonoros sintetizados via Web Audio (sem arquivos de áudio).
 * O AudioContext só é criado após um gesto do usuário (política de autoplay).
 */
import { bestEffort } from '../../../../lib/logger';
import type { SfxName } from './types';

interface Tone {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

const SFX: Record<SfxName, Tone[]> = {
  coin: [{ freq: 1320, to: 1760, dur: 0.07, type: 'square', gain: 0.05 }],
  jump: [{ freq: 330, to: 660, dur: 0.14, type: 'triangle', gain: 0.09 }],
  slide: [{ freq: 300, to: 140, dur: 0.16, type: 'sawtooth', gain: 0.04 }],
  lane: [{ freq: 520, to: 600, dur: 0.04, type: 'sine', gain: 0.04 }],
  power: [
    { freq: 523, dur: 0.08, type: 'square', gain: 0.06 },
    { freq: 659, dur: 0.08, type: 'square', gain: 0.06, delay: 0.08 },
    { freq: 784, dur: 0.14, type: 'square', gain: 0.06, delay: 0.16 },
  ],
  shield: [{ freq: 880, to: 220, dur: 0.3, type: 'triangle', gain: 0.1 }],
  smash: [{ freq: 180, to: 60, dur: 0.18, type: 'sawtooth', gain: 0.08 }],
  stumble: [{ freq: 220, to: 110, dur: 0.2, type: 'square', gain: 0.07 }],
  crash: [
    { freq: 200, to: 40, dur: 0.45, type: 'sawtooth', gain: 0.12 },
    { freq: 90, to: 30, dur: 0.5, type: 'square', gain: 0.06, delay: 0.05 },
  ],
  mission: [
    { freq: 659, dur: 0.1, type: 'triangle', gain: 0.09 },
    { freq: 880, dur: 0.1, type: 'triangle', gain: 0.09, delay: 0.1 },
    { freq: 1175, dur: 0.22, type: 'triangle', gain: 0.09, delay: 0.2 },
  ],
  zone: [
    { freq: 392, dur: 0.12, type: 'sine', gain: 0.08 },
    { freq: 587, dur: 0.2, type: 'sine', gain: 0.08, delay: 0.12 },
  ],
  countdown: [{ freq: 440, dur: 0.12, type: 'square', gain: 0.06 }],
  go: [{ freq: 880, dur: 0.25, type: 'square', gain: 0.07 }],
  revive: [{ freq: 300, to: 1200, dur: 0.4, type: 'triangle', gain: 0.09 }],
  combo: [
    { freq: 988, dur: 0.06, type: 'square', gain: 0.05 },
    { freq: 1318, dur: 0.1, type: 'square', gain: 0.05, delay: 0.06 },
  ],
};

type AudioCtor = typeof AudioContext;

export class RushAudio {
  private ctx: AudioContext | null = null;
  private lastCoin = 0;
  muted: boolean;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  /** Deve ser chamado dentro de um gesto (clique/tecla) para liberar o áudio. */
  unlock(): void {
    if (this.muted) return;
    try {
      if (!this.ctx) {
        const w = window as Window & { webkitAudioContext?: AudioCtor };
        const Ctor: AudioCtor | undefined = window.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch((err: unknown) => bestEffort('audio resume bloqueado', err));
      }
    } catch (err) {
      bestEffort('Web Audio indisponível', err);
    }
  }

  play(name: SfxName): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    if (name === 'coin') {
      // Evita "metralhadora" de sons em trilhas densas de carimbos
      if (ctx.currentTime - this.lastCoin < 0.045) return;
      this.lastCoin = ctx.currentTime;
    }
    for (const tone of SFX[name]) {
      const t0 = ctx.currentTime + (tone.delay ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type ?? 'sine';
      osc.frequency.setValueAtTime(tone.freq, t0);
      if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, t0 + tone.dur);
      gain.gain.setValueAtTime(tone.gain ?? 0.07, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + tone.dur + 0.02);
    }
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch((err: unknown) => bestEffort('audio close', err));
      this.ctx = null;
    }
  }
}
