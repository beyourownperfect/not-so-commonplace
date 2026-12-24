import type { SoundPack } from '../db/schema';

export type SfxEvent = 'chink' | 'plop' | 'oink' | 'flip' | 'keep' | 'trash' | 'favorite' | 'celebrate';

/**
 * Dual-layer zero-dependency Web Audio API engine:
 * 1. Ambient layer: gentle forest breeze + slow, serene randomized birdsong.
 * 2. Tactile SFX layer: Cozy Game (chink, plop, playful oink, chimes) or Wooden Desk.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private birdsGain: GainNode | null = null;
  private breezeSource: AudioBufferSourceNode | null = null;
  private birdTimer: number | null = null;
  private birdsRunning = false;
  private soundPack: SoundPack = 'cozy';
  private sfxVolume = 0.55;
  private birdsVolume = 0.28;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public configure(opts: {
    soundPack: SoundPack;
    sfxVolume: number;
    birdsVolume: number;
    birdsEnabled: boolean;
  }): void {
    this.soundPack = opts.soundPack;
    this.sfxVolume = opts.sfxVolume;
    this.birdsVolume = opts.birdsVolume;

    if (this.birdsGain && this.ctx) {
      this.birdsGain.gain.setTargetAtTime(opts.birdsEnabled ? this.birdsVolume : 0, this.ctx.currentTime, 0.25);
    }

    if (opts.birdsEnabled) {
      this.startBirds();
    } else {
      this.stopBirds();
    }
  }

  public startBirds(): void {
    if (this.birdsRunning) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.birdsRunning = true;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.001, this.birdsVolume), ctx.currentTime + 1.8);
    master.connect(ctx.destination);
    this.birdsGain = master;

    // Gentle filtered pink-noise breeze
    const bufLen = ctx.sampleRate * 4;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.35;
    }

    const breeze = ctx.createBufferSource();
    breeze.buffer = noiseBuf;
    breeze.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.45;

    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.14;

    breeze.connect(filter);
    filter.connect(breezeGain);
    breezeGain.connect(master);
    breeze.start();
    this.breezeSource = breeze;

    // Slow, spaced-out birdsong phrases
    const scheduleNext = () => {
      if (!this.birdsRunning || !this.ctx || !this.birdsGain) return;
      this.playBirdPhrase(this.ctx, this.birdsGain);
      const delay = 2600 + Math.random() * 4800;
      this.birdTimer = window.setTimeout(scheduleNext, delay);
    };
    this.birdTimer = window.setTimeout(scheduleNext, 600);
  }

  public stopBirds(): void {
    this.birdsRunning = false;
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.birdsGain && this.ctx) {
      try {
        this.birdsGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      } catch {
        // ignore closed context
      }
    }
    if (this.breezeSource) {
      const old = this.breezeSource;
      this.breezeSource = null;
      window.setTimeout(() => {
        try {
          old.stop();
          old.disconnect();
        } catch {
          // ignore
        }
      }, 650);
    }
  }

  private playBirdPhrase(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() * 2 - 1) * 0.65;
    pan.connect(dest);

    const style = Math.floor(Math.random() * 3);
    if (style === 0) {
      // Soft two-note sparrow call
      this.chirp(ctx, pan, now, 2250 + Math.random() * 350, 2950 + Math.random() * 350, 0.14, 0.08);
      this.chirp(ctx, pan, now + 0.22, 2400 + Math.random() * 300, 1950 + Math.random() * 250, 0.18, 0.07);
    } else if (style === 1) {
      // Gentle warbler trill (3 soft notes)
      const base = 1800 + Math.random() * 400;
      for (let i = 0; i < 3; i++) {
        this.chirp(ctx, pan, now + i * 0.13, base + i * 190, base + i * 240 + 260, 0.11, 0.055);
      }
    } else {
      // Distant mourning-dove coo
      this.chirp(ctx, pan, now, 620 + Math.random() * 50, 560 + Math.random() * 40, 0.42, 0.065);
      this.chirp(ctx, pan, now + 0.52, 590, 520, 0.55, 0.055);
    }
  }

  private chirp(
    ctx: AudioContext,
    dest: AudioNode,
    start: number,
    fStart: number,
    fEnd: number,
    duration: number,
    peak: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, fEnd), start + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + duration * 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + duration + 0.04);
  }

  public play(event: SfxEvent): void {
    if (this.soundPack === 'silent' || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = this.sfxVolume * 0.35;

    if (this.soundPack === 'wood') {
      this.playWood(ctx, event, now, vol);
    } else {
      this.playCozy(ctx, event, now, vol);
    }
  }

  private playCozy(ctx: AudioContext, event: SfxEvent, now: number, vol: number): void {
    switch (event) {
      case 'chink':
      case 'favorite': {
        // Sparkling dopamine coin / bell chink
        this.tone(ctx, now, 1174.66, 1174.66, 0.16, vol * 0.55, 'sine');
        this.tone(ctx, now + 0.055, 1760, 1760, 0.28, vol * 0.5, 'triangle');
        break;
      }
      case 'keep': {
        // Satisfying soft thump + bright chink!
        this.tone(ctx, now, 220, 120, 0.09, vol * 0.65, 'sine');
        this.tone(ctx, now + 0.04, 880, 1318.5, 0.18, vol * 0.45, 'triangle');
        break;
      }
      case 'plop': {
        // Bubbly playful pop
        this.tone(ctx, now, 320, 610, 0.085, vol * 0.5, 'sine');
        break;
      }
      case 'oink': {
        // Playful cozy double-oink (warm pitch-bent nasal pulse)
        const playSnort = (t: number, f1: number, f2: number, d: number) => {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f1, t);
          osc.frequency.exponentialRampToValueAtTime(f2, t + d * 0.6);
          osc.frequency.exponentialRampToValueAtTime(f1 * 0.9, t + d);

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(580, t);
          bp.frequency.linearRampToValueAtTime(920, t + d * 0.5);
          bp.Q.value = 3.2;

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(vol * 0.72, t + 0.022);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d);

          osc.connect(bp);
          bp.connect(g);
          g.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + d + 0.02);
        };
        playSnort(now, 195, 290, 0.11);
        playSnort(now + 0.135, 215, 315, 0.13);
        break;
      }
      case 'flip': {
        this.paperRustle(ctx, now, 0.12, vol * 0.45);
        break;
      }
      case 'trash': {
        this.tone(ctx, now, 340, 175, 0.14, vol * 0.42, 'sine');
        break;
      }
      case 'celebrate': {
        // Warm joyful pentatonic arpeggio
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((n, idx) => {
          this.tone(ctx, now + idx * 0.075, n, n, 0.45, vol * 0.48, 'triangle');
        });
        break;
      }
    }
  }

  private playWood(ctx: AudioContext, event: SfxEvent, now: number, vol: number): void {
    switch (event) {
      case 'chink':
      case 'favorite':
        this.tone(ctx, now, 660, 660, 0.18, vol * 0.42, 'sine');
        this.tone(ctx, now + 0.06, 990, 990, 0.24, vol * 0.28, 'sine');
        break;
      case 'keep':
        // Soft wooden card-box thunk
        this.tone(ctx, now, 160, 88, 0.09, vol * 0.65, 'triangle');
        this.paperRustle(ctx, now, 0.08, vol * 0.28);
        break;
      case 'plop':
        this.tone(ctx, now, 420, 320, 0.06, vol * 0.3, 'triangle');
        break;
      case 'oink':
        // Gentle hollow double wood knock
        this.tone(ctx, now, 280, 190, 0.06, vol * 0.45, 'triangle');
        this.tone(ctx, now + 0.11, 320, 210, 0.07, vol * 0.4, 'triangle');
        break;
      case 'flip':
        this.paperRustle(ctx, now, 0.15, vol * 0.55);
        break;
      case 'trash':
        this.paperRustle(ctx, now, 0.18, vol * 0.38);
        break;
      case 'celebrate':
        [392, 493.88, 587.33, 783.99].forEach((n, idx) => {
          this.tone(ctx, now + idx * 0.09, n, n, 0.55, vol * 0.38, 'sine');
        });
        break;
    }
  }

  private tone(
    ctx: AudioContext,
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
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private paperRustle(ctx: AudioContext, start: number, duration: number, peak: number): void {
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
    filter.frequency.value = 1800;

    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(start);
  }
}

export const audioEngine = new AudioEngine();
