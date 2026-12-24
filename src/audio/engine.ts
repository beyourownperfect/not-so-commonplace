import type { AmbienceTrack, SoundPack } from '../db/schema';
import { AmbientSoundscapePlayer } from './ambientPlayer';

export type SfxEvent = 'chink' | 'plop' | 'oink' | 'flip' | 'keep' | 'trash' | 'favorite' | 'celebrate';

/**
 * Dual-layer Web Audio API engine:
 * 1. Ambient layer: Morning Garden Birds, Rain on Glass, Quiet Fireplace (crossfade + vol memory).
 * 2. Tactile SFX layer: Cozy Game (chink, plop, playful oink, chimes) or Wooden Desk.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private ambient = new AmbientSoundscapePlayer();
  private soundPack: SoundPack = 'cozy';
  private sfxVolume = 0.7;
  private ambienceTrack: AmbienceTrack = 'off';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;
      compressor.connect(this.ctx.destination);

      const masterBus = this.ctx.createGain();
      masterBus.gain.value = 1.0;
      masterBus.connect(compressor);
      this.bus = masterBus;
    }
    return this.ctx;
  }

  private withReadyContext(fn: (ctx: AudioContext, bus: AudioNode) => void): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus) return;
    const bus = this.bus;

    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (ctx.state === 'running') fn(ctx, bus);
      });
    } else {
      fn(ctx, bus);
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public configure(opts: {
    soundPack: SoundPack;
    sfxVolume: number;
    ambienceTrack: AmbienceTrack;
    ambienceVolume: number;
  }): void {
    const trackChanged = opts.ambienceTrack !== this.ambienceTrack;
    this.soundPack = opts.soundPack;
    this.sfxVolume = opts.sfxVolume;
    this.ambienceTrack = opts.ambienceTrack;

    if (trackChanged) {
      if (opts.ambienceTrack === 'off') {
        if (this.ctx && this.bus) {
          void this.ambient.setTrack(this.ctx, this.bus, 'off', 0);
        }
      } else {
        this.withReadyContext((ctx, bus) => {
          void this.ambient.setTrack(ctx, bus, opts.ambienceTrack, opts.ambienceVolume);
        });
      }
    } else if (this.ctx && opts.ambienceTrack !== 'off') {
      this.ambient.setVolume(this.ctx, opts.ambienceVolume);
    }
  }

  public play(event: SfxEvent): void {
    if (this.soundPack === 'silent' || this.sfxVolume <= 0.01) return;
    this.withReadyContext((ctx, bus) => {
      const now = ctx.currentTime;
      const vol = Math.min(0.95, this.sfxVolume * 0.72);
      if (this.soundPack === 'wood') {
        this.playWood(ctx, bus, event, now, vol);
      } else {
        this.playCozy(ctx, bus, event, now, vol);
      }
    });
  }

  private playCozy(
    ctx: AudioContext,
    bus: AudioNode,
    event: SfxEvent,
    now: number,
    vol: number,
  ): void {
    switch (event) {
      case 'chink':
      case 'favorite':
        this.tone(ctx, bus, now, 1174.66, 1174.66, 0.16, vol * 0.42, 'sine');
        this.tone(ctx, bus, now + 0.055, 1760, 1760, 0.3, vol * 0.38, 'triangle');
        break;
      case 'keep':
        this.tone(ctx, bus, now, 210, 110, 0.095, vol * 0.55, 'sine');
        this.tone(ctx, bus, now + 0.04, 880, 1318.5, 0.2, vol * 0.38, 'triangle');
        break;
      case 'plop':
        this.tone(ctx, bus, now, 310, 660, 0.09, vol * 0.38, 'sine');
        break;
      case 'oink': {
        const playSnort = (t: number, f1: number, f2: number, d: number) => {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f1, t);
          osc.frequency.exponentialRampToValueAtTime(f2, t + d * 0.58);
          osc.frequency.exponentialRampToValueAtTime(f1 * 0.88, t + d);

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(620, t);
          bp.frequency.linearRampToValueAtTime(1020, t + d * 0.5);
          bp.Q.value = 3.0;

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol * 0.72, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d);

          osc.connect(bp);
          bp.connect(g);
          g.connect(bus);
          osc.start(t);
          osc.stop(t + d + 0.03);
        };
        playSnort(now, 185, 305, 0.12);
        playSnort(now + 0.145, 205, 330, 0.14);
        break;
      }
      case 'flip':
        this.paperRustle(ctx, bus, now, 0.14, vol * 0.42);
        break;
      case 'trash':
        this.tone(ctx, bus, now, 340, 165, 0.16, vol * 0.38, 'sine');
        break;
      case 'celebrate':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((n, idx) => {
          this.tone(ctx, bus, now + idx * 0.075, n, n, 0.46, vol * 0.36, 'triangle');
        });
        break;
    }
  }

  private playWood(
    ctx: AudioContext,
    bus: AudioNode,
    event: SfxEvent,
    now: number,
    vol: number,
  ): void {
    switch (event) {
      case 'chink':
      case 'favorite':
        this.tone(ctx, bus, now, 660, 660, 0.2, vol * 0.38, 'sine');
        this.tone(ctx, bus, now + 0.06, 990, 990, 0.26, vol * 0.28, 'sine');
        break;
      case 'keep':
        this.tone(ctx, bus, now, 165, 88, 0.1, vol * 0.58, 'triangle');
        this.paperRustle(ctx, bus, now, 0.09, vol * 0.28);
        break;
      case 'plop':
        this.tone(ctx, bus, now, 420, 310, 0.065, vol * 0.32, 'triangle');
        break;
      case 'oink':
        this.tone(ctx, bus, now, 280, 190, 0.065, vol * 0.46, 'triangle');
        this.tone(ctx, bus, now + 0.11, 320, 210, 0.075, vol * 0.42, 'triangle');
        break;
      case 'flip':
        this.paperRustle(ctx, bus, now, 0.15, vol * 0.52);
        break;
      case 'trash':
        this.paperRustle(ctx, bus, now, 0.18, vol * 0.38);
        break;
      case 'celebrate':
        [392, 493.88, 587.33, 783.99].forEach((n, idx) => {
          this.tone(ctx, bus, now + idx * 0.09, n, n, 0.55, vol * 0.36, 'sine');
        });
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    bus: AudioNode,
    start: number,
    fStart: number,
    fEnd: number,
    duration: number,
    peak: number,
    type: OscillatorType,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(fStart, start);
    if (fEnd !== fStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), start + duration);
    }

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(g);
    g.connect(bus);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private paperRustle(
    ctx: AudioContext,
    bus: AudioNode,
    start: number,
    duration: number,
    peak: number,
  ): void {
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1700;

    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(start);
  }
}

export const audioEngine = new AudioEngine();
