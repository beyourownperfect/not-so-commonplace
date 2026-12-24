import type { SoundPack } from '../db/schema';

export type SfxEvent = 'chink' | 'plop' | 'oink' | 'flip' | 'keep' | 'trash' | 'favorite' | 'celebrate';

/**
 * Dual-layer zero-dependency Web Audio API engine:
 * 1. Ambient layer: gentle warm breeze + slow, expressive randomized birdsong.
 * 2. Tactile SFX layer: Cozy Game (chink, plop, playful oink, chimes) or Wooden Desk.
 *
 * Routed through a soft DynamicsCompressorNode so sounds are clearly audible on laptop
 * speakers while staying warm, rounded, and never harsh or clipping.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private birdsGain: GainNode | null = null;
  private breezeSource: AudioBufferSourceNode | null = null;
  private birdTimer: number | null = null;
  private birdsRunning = false;
  private birdsGen = 0;
  private soundPack: SoundPack = 'cozy';
  private sfxVolume = 0.7;
  private birdsVolume = 0.5;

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

  /** Warm up AudioContext on first user gesture so SFX never miss the first click. */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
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

    if (this.birdsGain && this.ctx && this.ctx.state === 'running') {
      try {
        this.birdsGain.gain.setTargetAtTime(
          opts.birdsEnabled ? Math.max(0.02, this.birdsVolume * 0.95) : 0.0001,
          this.ctx.currentTime,
          0.18,
        );
      } catch {
        // ignore
      }
    }

    if (opts.birdsEnabled) {
      this.startBirds();
    } else {
      this.stopBirds();
    }
  }

  public startBirds(): void {
    if (this.birdsRunning) return;
    this.birdsRunning = true;
    const gen = ++this.birdsGen;

    this.withReadyContext((ctx, bus) => {
      if (!this.birdsRunning || gen !== this.birdsGen) return;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.linearRampToValueAtTime(
        Math.max(0.05, this.birdsVolume * 0.95),
        ctx.currentTime + 0.7,
      );
      master.connect(bus);
      this.birdsGain = master;

      // Warm filtered pink-noise breeze
      const bufLen = ctx.sampleRate * 4;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 0.5;
      }

      const breeze = ctx.createBufferSource();
      breeze.buffer = noiseBuf;
      breeze.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 540;
      filter.Q.value = 0.45;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.22;

      breeze.connect(filter);
      filter.connect(breezeGain);
      breezeGain.connect(master);
      breeze.start();
      this.breezeSource = breeze;

      // Gentle slow birdsong phrases — first call plays right away so user knows it's working!
      const scheduleNext = (delayMs: number) => {
        this.birdTimer = window.setTimeout(() => {
          if (!this.birdsRunning || gen !== this.birdsGen || !this.ctx || !this.birdsGain) return;
          if (this.ctx.state === 'running') {
            this.playBirdPhrase(this.ctx, this.birdsGain);
          }
          scheduleNext(2400 + Math.random() * 3800);
        }, delayMs);
      };
      scheduleNext(140);
    });
  }

  public stopBirds(): void {
    this.birdsRunning = false;
    this.birdsGen += 1;
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }

    const oldGain = this.birdsGain;
    const oldBreeze = this.breezeSource;
    this.birdsGain = null;
    this.breezeSource = null;

    if (oldGain && this.ctx) {
      try {
        oldGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
      } catch {
        // ignore
      }
    }

    if (oldBreeze) {
      window.setTimeout(() => {
        try {
          oldBreeze.stop();
          oldBreeze.disconnect();
          oldGain?.disconnect();
        } catch {
          // ignore
        }
      }, 450);
    }
  }

  private playBirdPhrase(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() * 2 - 1) * 0.6;
    pan.connect(dest);

    const style = Math.floor(Math.random() * 3);
    if (style === 0) {
      // Clear two-note songbird call
      this.chirp(ctx, pan, now, 2150 + Math.random() * 300, 3050 + Math.random() * 300, 0.16, 0.28);
      this.chirp(ctx, pan, now + 0.24, 2480 + Math.random() * 260, 1920 + Math.random() * 220, 0.2, 0.24);
    } else if (style === 1) {
      // Gentle rising warbler trill
      const base = 1780 + Math.random() * 340;
      for (let i = 0; i < 3; i++) {
        this.chirp(ctx, pan, now + i * 0.14, base + i * 210, base + i * 260 + 280, 0.12, 0.22);
      }
    } else {
      // Distant warm mourning-dove coo
      this.chirp(ctx, pan, now, 620 + Math.random() * 40, 560 + Math.random() * 30, 0.44, 0.28);
      this.chirp(ctx, pan, now + 0.56, 595, 515, 0.58, 0.24);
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
    g.gain.linearRampToValueAtTime(peak, start + duration * 0.24);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + duration + 0.04);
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
      case 'favorite': {
        // Crisp joyful coin/bell chink!
        this.tone(ctx, bus, now, 1174.66, 1174.66, 0.16, vol * 0.42, 'sine');
        this.tone(ctx, bus, now + 0.055, 1760, 1760, 0.3, vol * 0.38, 'triangle');
        break;
      }
      case 'keep': {
        // Satisfying tactile thump + sparkling chink!
        this.tone(ctx, bus, now, 210, 110, 0.095, vol * 0.55, 'sine');
        this.tone(ctx, bus, now + 0.04, 880, 1318.5, 0.2, vol * 0.38, 'triangle');
        break;
      }
      case 'plop': {
        // Playful cozy water-drop plop
        this.tone(ctx, bus, now, 310, 660, 0.09, vol * 0.38, 'sine');
        break;
      }
      case 'oink': {
        // Unmistakable cute playful double-oink!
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
      case 'flip': {
        this.paperRustle(ctx, bus, now, 0.14, vol * 0.42);
        break;
      }
      case 'trash': {
        this.tone(ctx, bus, now, 340, 165, 0.16, vol * 0.38, 'sine');
        break;
      }
      case 'celebrate': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((n, idx) => {
          this.tone(ctx, bus, now + idx * 0.075, n, n, 0.46, vol * 0.36, 'triangle');
        });
        break;
      }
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
