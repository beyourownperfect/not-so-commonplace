import type { AmbienceTrack } from '../db/schema';

export const AMBIENCE_META: Record<
  Exclude<AmbienceTrack, 'off'>,
  { label: string; shortLabel: string; file: string; description: string }
> = {
  birds: {
    label: 'Morning Garden Birds',
    shortLabel: 'Birds',
    file: './audio/morning-birds.mp3',
    description: 'Slow songbirds & soft morning breeze',
  },
  rain: {
    label: 'Rain on Glass',
    shortLabel: 'Rain',
    file: './audio/rain-on-glass.mp3',
    description: 'Gentle window rain & quiet drops',
  },
  fireplace: {
    label: 'Quiet Fireplace',
    shortLabel: 'Fire',
    file: './audio/quiet-fireplace.mp3',
    description: 'Warm hearth glow & soft ember crackles',
  },
};

interface ActiveLayer {
  track: Exclude<AmbienceTrack, 'off'>;
  gain: GainNode;
  cleanup: () => void;
}

/**
 * Calm Ambient Soundscape Player with:
 * - 3 distinct soundscapes (Morning Garden Birds, Rain on Glass, Quiet Fireplace)
 * - Smooth 1.5s equal-power crossfade when switching tracks (zero pops/cuts)
 * - Uses real CC0 MP3 loops in `public/audio/` if present, cached via PWA Service Worker
 * - Gracefully falls back to rich layered Web Audio procedural synthesis when offline/absent
 */
export class AmbientSoundscapePlayer {
  private active: ActiveLayer | null = null;
  private gen = 0;
  private bufferCache = new Map<string, AudioBuffer | null>();

  public async setTrack(
    ctx: AudioContext,
    bus: AudioNode,
    track: AmbienceTrack,
    volume: number,
  ): Promise<void> {
    const myGen = ++this.gen;

    // Already playing this track -> smoothly update volume only
    if (track !== 'off' && this.active?.track === track) {
      this.setVolume(ctx, volume);
      return;
    }

    // Fade out existing layer cleanly over 1.2s
    if (this.active) {
      const old = this.active;
      this.active = null;
      const now = ctx.currentTime;
      try {
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value), now);
        old.gain.gain.linearRampToValueAtTime(0.0001, now + 1.2);
      } catch {
        // ignore
      }
      window.setTimeout(() => old.cleanup(), 1350);
    }

    if (track === 'off') return;

    // Prefer real CC0 MP3 loop if placed under public/audio/, otherwise rich procedural synth
    const realBuffer = await this.tryLoadAudioBuffer(ctx, AMBIENCE_META[track].file);
    if (myGen !== this.gen) return;

    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    layerGain.gain.linearRampToValueAtTime(
      Math.max(0.02, volume * 0.95),
      ctx.currentTime + 1.4,
    );
    layerGain.connect(bus);

    const cleanup = realBuffer
      ? this.startCrossfadedBufferLoop(ctx, layerGain, realBuffer)
      : this.startProceduralTrack(ctx, layerGain, track);

    this.active = { track, gain: layerGain, cleanup };
  }

  public setVolume(ctx: AudioContext, volume: number): void {
    if (!this.active) return;
    try {
      this.active.gain.gain.setTargetAtTime(Math.max(0.0001, volume * 0.95), ctx.currentTime, 0.16);
    } catch {
      // ignore
    }
  }

  private async tryLoadAudioBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(url)) return this.bufferCache.get(url) ?? null;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        this.bufferCache.set(url, null);
        return null;
      }
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) {
        // Vite SPA fallback returned index.html instead of an audio file
        this.bufferCache.set(url, null);
        return null;
      }
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      this.bufferCache.set(url, decoded);
      return decoded;
    } catch {
      this.bufferCache.set(url, null);
      return null;
    }
  }

  /** Dual-buffer overlapping loop prevents MP3 encoder-padding clicks at loop boundaries. */
  private startCrossfadedBufferLoop(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
  ): () => void {
    let alive = true;
    const sources = new Set<AudioBufferSourceNode>();
    let timer: number | null = null;
    const fadeSec = Math.min(1.5, buffer.duration * 0.18);

    const schedulePass = () => {
      if (!alive || ctx.state !== 'running') return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const g = ctx.createGain();
      const now = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(1, now + fadeSec);
      g.gain.setValueAtTime(1, now + Math.max(fadeSec, buffer.duration - fadeSec));
      g.gain.linearRampToValueAtTime(0.0001, now + buffer.duration);

      src.connect(g);
      g.connect(dest);
      src.start(now);
      sources.add(src);
      src.onended = () => {
        sources.delete(src);
        try {
          src.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };

      const nextMs = Math.max(400, (buffer.duration - fadeSec) * 1000);
      timer = window.setTimeout(schedulePass, nextMs);
    };

    schedulePass();

    return () => {
      alive = false;
      if (timer !== null) window.clearTimeout(timer);
      for (const s of sources) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      }
      sources.clear();
    };
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.5;
    }
    return buf;
  }

  private startProceduralTrack(
    ctx: AudioContext,
    dest: AudioNode,
    track: Exclude<AmbienceTrack, 'off'>,
  ): () => void {
    let alive = true;
    const timers: number[] = [];
    const nodes: AudioNode[] = [];
    const sources: AudioBufferSourceNode[] = [];

    const addLoopNoise = (freq: number, q: number, gainVal: number, filterType: BiquadFilterType) => {
      const src = ctx.createBufferSource();
      src.buffer = this.createPinkNoiseBuffer(ctx, 4);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      filter.Q.value = q;

      const g = ctx.createGain();
      g.gain.value = gainVal;

      src.connect(filter);
      filter.connect(g);
      g.connect(dest);
      src.start();
      sources.push(src);
      nodes.push(filter, g);
    };

    if (track === 'birds') {
      // Soft breeze bed + expressive randomized songbird / warbler / dove phrases
      addLoopNoise(540, 0.45, 0.2, 'bandpass');

      const chirp = (start: number, f1: number, f2: number, dur: number, peak: number, pan: StereoPannerNode) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f1, start);
        osc.frequency.exponentialRampToValueAtTime(Math.max(80, f2), start + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + dur * 0.24);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(g);
        g.connect(pan);
        osc.start(start);
        osc.stop(start + dur + 0.04);
      };

      const scheduleBird = (delayMs: number) => {
        const t = window.setTimeout(() => {
          if (!alive || ctx.state !== 'running') return;
          const now = ctx.currentTime;
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.65;
          pan.connect(dest);

          const style = Math.floor(Math.random() * 3);
          if (style === 0) {
            chirp(now, 2150 + Math.random() * 300, 3050 + Math.random() * 300, 0.16, 0.26, pan);
            chirp(now + 0.24, 2480 + Math.random() * 260, 1920 + Math.random() * 220, 0.2, 0.22, pan);
          } else if (style === 1) {
            const base = 1780 + Math.random() * 340;
            for (let i = 0; i < 3; i++) {
              chirp(now + i * 0.14, base + i * 210, base + i * 260 + 280, 0.12, 0.2, pan);
            }
          } else {
            chirp(now, 620 + Math.random() * 40, 560 + Math.random() * 30, 0.44, 0.26, pan);
            chirp(now + 0.56, 595, 515, 0.58, 0.22, pan);
          }
          scheduleBird(2400 + Math.random() * 3800);
        }, delayMs);
        timers.push(t);
      };
      scheduleBird(160);
    } else if (track === 'rain') {
      // Layered rain on glass: warm low wash + crisp light high shimmer + soft droplets
      addLoopNoise(380, 0.5, 0.36, 'lowpass');
      addLoopNoise(2400, 0.65, 0.24, 'bandpass');

      const scheduleDrop = (delayMs: number) => {
        const t = window.setTimeout(() => {
          if (!alive || ctx.state !== 'running') return;
          const now = ctx.currentTime;
          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.8;
          pan.connect(dest);

          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const base = 900 + Math.random() * 1400;
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.045);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.04 + Math.random() * 0.05, now + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

          osc.connect(g);
          g.connect(pan);
          osc.start(now);
          osc.stop(now + 0.06);

          scheduleDrop(120 + Math.random() * 520);
        }, delayMs);
        timers.push(t);
      };
      scheduleDrop(100);
    } else if (track === 'fireplace') {
      // Warm low hearth rumble + organic crackling ember pops
      addLoopNoise(190, 0.7, 0.52, 'lowpass');
      addLoopNoise(900, 0.9, 0.08, 'bandpass');

      const scheduleCrackle = (delayMs: number) => {
        const t = window.setTimeout(() => {
          if (!alive || ctx.state !== 'running') return;
          const now = ctx.currentTime;
          const len = Math.floor(ctx.sampleRate * (0.012 + Math.random() * 0.025));
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const d = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
          }

          const src = ctx.createBufferSource();
          src.buffer = buf;

          const hp = ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.value = 1800 + Math.random() * 2600;
          hp.Q.value = 1.6;

          const g = ctx.createGain();
          g.gain.value = 0.25 + Math.random() * 0.35;

          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.4;

          src.connect(hp);
          hp.connect(g);
          g.connect(pan);
          pan.connect(dest);
          src.start(now);

          scheduleCrackle(180 + Math.random() * 950);
        }, delayMs);
        timers.push(t);
      };
      scheduleCrackle(140);
    }

    return () => {
      alive = false;
      for (const t of timers) window.clearTimeout(t);
      for (const s of sources) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        dest.disconnect();
      } catch {
        // ignore
      }
    };
  }
}
