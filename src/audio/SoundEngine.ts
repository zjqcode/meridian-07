import type { StyleId } from '../styles/themes';

interface AmbientPalette {
  drone: [number, number];
  chords: number[][];
  bells: number[];
}

const AMBIENT_PALETTES: Record<StyleId, AmbientPalette> = {
  cobalt: {
    // D Lydian — open, weightless orbital serenity
    drone: [73.42, 110.0],
    chords: [
      [146.83, 220.0, 277.18, 329.63], // Dmaj9
      [123.47, 185.0, 220.0, 293.66], // Bm9
      [98.0, 146.83, 220.0, 277.18], // Gmaj7#11
      [110.0, 164.81, 220.0, 293.66], // A6sus4
    ],
    bells: [587.33, 659.25, 739.99, 880.0, 987.77, 1108.73, 1174.66, 1318.51],
  },
  eclipse: {
    // C Dorian / Minor 9 — deep warm solar horizon
    drone: [65.41, 98.0],
    chords: [
      [130.81, 196.0, 233.08, 293.66], // Cm9
      [103.83, 155.56, 196.0, 261.63], // Abmaj7
      [87.31, 130.81, 174.61, 233.08], // Fm7sus4
      [98.0, 146.83, 196.0, 233.08], // Gm7
    ],
    bells: [523.25, 587.33, 622.25, 783.99, 880.0, 932.33, 1046.5, 1174.66],
  },
  acid: {
    // E Aeolian / Sus9 — crystalline minimal telemetry
    drone: [82.41, 123.47],
    chords: [
      [164.81, 246.94, 293.66, 369.99], // Em9
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
      [110.0, 164.81, 246.94, 293.66], // Am9sus4
      [123.47, 185.0, 246.94, 293.66], // Bm7
    ],
    bells: [659.25, 739.99, 783.99, 987.77, 1174.66, 1318.51, 1479.98],
  },
  nebula: {
    // F# Major 9 — vast luminous cosmic mist
    drone: [92.5, 138.59],
    chords: [
      [185.0, 277.18, 311.13, 415.3], // F#maj9
      [155.56, 233.08, 277.18, 369.99], // D#m9
      [123.47, 185.0, 233.08, 277.18], // Bmaj9
      [138.59, 207.65, 277.18, 369.99], // C#6sus4
    ],
    bells: [554.37, 622.25, 739.99, 830.61, 932.33, 1108.73, 1244.51],
  },
};

/**
 * Procedural Web Audio Synthesizer + Minimal Ambient Deep-Space BGM.
 * Zero external audio files — algorithmic stereo reverb, breathing pad chords,
 * sparse crystalline glass harmonics, and subtle theme/scroll-reactive drone.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  private bgmBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private delayInL: DelayNode | null = null;
  private delayInR: DelayNode | null = null;

  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private enabled = false;
  private currentStyle: StyleId = 'cobalt';
  private scrollProgress = 0;
  private chordIndex = 0;
  private padTimer = 0;
  private bellTimer = 0;
  private visibilityBound = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.015;
      this.compressor.release.value = 0.25;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.82;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.bgmBus = ctx.createGain();
      this.bgmBus.gain.value = 0.88;
      this.bgmBus.connect(this.masterGain);

      this.initSpaceFx(ctx);
      this.initDrone(ctx);
      this.bindVisibilityHandler();
    }
    return this.ctx;
  }

  private initSpaceFx(ctx: AudioContext): void {
    if (!this.bgmBus) return;

    // 1. Warm dark 3.6s algorithmic stereo reverb impulse
    const irLen = Math.floor(ctx.sampleRate * 3.6);
    const irBuffer = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        const env = Math.pow(1 - t, 2.6);
        const fadeIn = Math.min(1, i / (ctx.sampleRate * 0.03));
        const white = (Math.random() * 2 - 1) * env * fadeIn;
        lp = lp * 0.78 + white * 0.22;
        data[i] = lp * 0.85;
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = irBuffer;

    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.48;

    this.reverbBus = ctx.createGain();
    this.reverbBus.gain.value = 1.0;
    this.reverbBus.connect(convolver);
    convolver.connect(reverbOut);
    reverbOut.connect(this.bgmBus);

    // 2. Soft stereo echo for crystalline bells
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.42;
    delayR.delayTime.value = 0.58;

    const fbFilterL = ctx.createBiquadFilter();
    const fbFilterR = ctx.createBiquadFilter();
    fbFilterL.type = 'lowpass';
    fbFilterR.type = 'lowpass';
    fbFilterL.frequency.value = 1500;
    fbFilterR.frequency.value = 1350;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.26;
    fbR.gain.value = 0.26;

    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.45;
    panR.pan.value = 0.45;

    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.24;

    delayL.connect(fbFilterL);
    delayR.connect(fbFilterR);
    fbFilterL.connect(fbL);
    fbFilterR.connect(fbR);
    fbL.connect(delayR);
    fbR.connect(delayL);

    fbFilterL.connect(panL);
    fbFilterR.connect(panR);
    panL.connect(delayWet);
    panR.connect(delayWet);
    delayWet.connect(this.bgmBus);
    if (this.reverbBus) {
      delayWet.connect(this.reverbBus);
    }

    this.delayInL = delayL;
    this.delayInR = delayR;
  }

  private initDrone(ctx: AudioContext): void {
    if (!this.bgmBus) return;

    const pal = AMBIENT_PALETTES[this.currentStyle];

    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 165;
    this.droneFilter.Q.value = 1.8;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.065;

    // Ultra-slow breathing LFO modulating drone warmth
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.065;
    lfoDepth.gain.value = 42;
    lfo.connect(lfoDepth);
    lfoDepth.connect(this.droneFilter.frequency);
    lfo.start();

    this.droneOscA = ctx.createOscillator();
    this.droneOscA.type = 'sine';
    this.droneOscA.frequency.value = pal.drone[0];

    this.droneOscB = ctx.createOscillator();
    this.droneOscB.type = 'triangle';
    this.droneOscB.frequency.value = pal.drone[1];

    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.24;

    // Soft filtered air bed
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.09;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 340;
    noiseFilter.Q.value = 1.4;

    this.droneOscA.connect(this.droneFilter);
    this.droneOscB.connect(oscBGain);
    oscBGain.connect(this.droneFilter);
    noise.connect(noiseFilter);
    noiseFilter.connect(this.droneFilter);

    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.bgmBus);

    this.droneOscA.start();
    this.droneOscB.start();
    noise.start();
  }

  private bindVisibilityHandler(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.enabled || !this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      if (document.hidden) {
        this.stopAmbientLoop();
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      } else {
        void this.ctx.resume();
        this.masterGain.gain.exponentialRampToValueAtTime(0.58, now + 0.65);
        this.startAmbientLoop(false);
      }
    });
  }

  public setStyle(styleId: StyleId): void {
    this.currentStyle = styleId;
    if (!this.ctx || !this.droneOscA || !this.droneOscB) return;

    const pal = AMBIENT_PALETTES[styleId];
    const now = this.ctx.currentTime;
    this.droneOscA.frequency.cancelScheduledValues(now);
    this.droneOscB.frequency.cancelScheduledValues(now);
    this.droneOscA.frequency.setValueAtTime(Math.max(20, this.droneOscA.frequency.value), now);
    this.droneOscB.frequency.setValueAtTime(Math.max(20, this.droneOscB.frequency.value), now);
    this.droneOscA.frequency.exponentialRampToValueAtTime(pal.drone[0], now + 1.4);
    this.droneOscB.frequency.exponentialRampToValueAtTime(pal.drone[1], now + 1.4);
  }

  private startAmbientLoop(playImmediate = true): void {
    this.stopAmbientLoop();
    if (!this.enabled || !this.ctx) return;

    const schedulePad = (immediate: boolean) => {
      if (!this.enabled || !this.ctx) return;
      if (immediate) {
        this.triggerAmbientPadChord();
      }
      const nextDelay = 7200 + Math.random() * 1600;
      this.padTimer = window.setTimeout(() => {
        this.triggerAmbientPadChord();
        schedulePad(false);
      }, nextDelay);
    };

    const scheduleBell = () => {
      if (!this.enabled || !this.ctx) return;
      const nextDelay = 2400 + Math.random() * 2400;
      this.bellTimer = window.setTimeout(() => {
        if (Math.random() > 0.35) {
          this.triggerAmbientBell();
        }
        scheduleBell();
      }, nextDelay);
    };

    schedulePad(playImmediate);
    scheduleBell();
  }

  private stopAmbientLoop(): void {
    if (this.padTimer) {
      window.clearTimeout(this.padTimer);
      this.padTimer = 0;
    }
    if (this.bellTimer) {
      window.clearTimeout(this.bellTimer);
      this.bellTimer = 0;
    }
  }

  private triggerAmbientPadChord(): void {
    if (!this.enabled || !this.ctx || !this.bgmBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pal = AMBIENT_PALETTES[this.currentStyle];
    const chord = pal.chords[this.chordIndex % pal.chords.length];
    this.chordIndex = (this.chordIndex + 1) % pal.chords.length;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520 + this.scrollProgress * 520;
    filter.Q.value = 0.85;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.55;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.72;

    filter.connect(dryGain);
    dryGain.connect(this.bgmBus);
    if (this.reverbBus) {
      filter.connect(wetGain);
      wetGain.connect(this.reverbBus);
    }

    const totalDur = 10.4; // 2.6s attack + 3.4s sustain + 4.4s release
    chord.forEach((freq, idx) => {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 1.0018, now);
      o1.detune.value = -3;
      o2.detune.value = 3;

      const osc2Mix = ctx.createGain();
      osc2Mix.gain.value = 0.25;

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.032, now + 2.6);
      voiceGain.gain.setValueAtTime(0.032, now + 6.0);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

      const panner = ctx.createStereoPanner();
      panner.pan.value = ((idx / Math.max(1, chord.length - 1)) * 2 - 1) * 0.42;

      o1.connect(voiceGain);
      o2.connect(osc2Mix);
      osc2Mix.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(filter);

      o1.start(now);
      o2.start(now);
      o1.stop(now + totalDur + 0.1);
      o2.stop(now + totalDur + 0.1);
    });
  }

  private triggerAmbientBell(offsetSec = 0, gainScale = 1, forcedFreq?: number): void {
    if (!this.enabled || !this.ctx || !this.bgmBus) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + offsetSec;
    const pal = AMBIENT_PALETTES[this.currentStyle];
    const freq = forcedFreq ?? pal.bells[Math.floor(Math.random() * pal.bells.length)];

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();
    const panner = ctx.createStereoPanner();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, t);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.0, t);
    modGain.gain.setValueAtTime(48, t);
    modGain.gain.exponentialRampToValueAtTime(0.5, t + 0.45);

    const release = 2.2 + Math.random() * 1.2;
    const peak = (0.042 + Math.random() * 0.024) * gainScale;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + release);

    const pan = (Math.random() * 2 - 1) * 0.65;
    panner.pan.value = pan;

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(panner);

    panner.connect(this.bgmBus);
    if (this.reverbBus) panner.connect(this.reverbBus);
    if (pan < 0 && this.delayInL) panner.connect(this.delayInL);
    else if (this.delayInR) panner.connect(this.delayInR);

    mod.start(t);
    carrier.start(t);
    mod.stop(t + release + 0.1);
    carrier.stop(t + release + 0.1);

    // 25% chance of soft upper fifth harmonic shimmer
    if (offsetSec === 0 && Math.random() < 0.25) {
      this.triggerAmbientBell(0.18, 0.55, freq * 1.5);
    }
  }

  public async toggle(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    this.enabled = !this.enabled;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);

    if (this.enabled) {
      this.masterGain.gain.exponentialRampToValueAtTime(0.58, now + 1.1);
      this.startAmbientLoop(true);
    } else {
      this.stopAmbientLoop();
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    }

    return this.enabled;
  }

  public updateScroll(progress: number, velocity: number): void {
    this.scrollProgress = Math.min(1, Math.max(0, progress));
    if (!this.enabled || !this.ctx || !this.droneFilter) return;
    const targetFreq = 150 + this.scrollProgress * 190 + Math.min(Math.abs(velocity) * 180, 260);
    this.droneFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
  }

  public playClick(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.018);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 600;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.026);
  }

  public playPulse(intensity = 1): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98 * (0.9 + intensity * 0.2), now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.55);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.28 * intensity, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.62);

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const bellGain = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(523.25 * (0.95 + intensity * 0.15), now);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(784.0, now);
    modGain.gain.setValueAtTime(220 * intensity, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + 0.9);

    bellGain.gain.setValueAtTime(0.13 * intensity, now);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(bellGain);
    bellGain.connect(this.masterGain);
    if (this.reverbBus) bellGain.connect(this.reverbBus);

    mod.start(now);
    carrier.start(now);
    mod.stop(now + 1.2);
    carrier.stop(now + 1.2);
  }

  public playMorph(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.62);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.15, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbBus) gain.connect(this.reverbBus);

    osc.start(now);
    osc.stop(now + 0.68);
  }

  public async ensureEnabled(): Promise<void> {
    if (!this.enabled) {
      await this.toggle();
    } else if (this.ctx?.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public getSpectrumData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.enabled || !this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  public playSynthPad(padIdx: number): void {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    if (padIdx === 0) {
      const sub = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.9);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      sub.connect(g);
      g.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 1.0);
    } else if (padIdx === 1) {
      this.playPulse(1.15);
    } else if (padIdx === 2) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.68);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.3);
      filter.Q.value = 3.2;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.2, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    } else if (padIdx === 3) {
      const freqs = [587.33, 880.0, 1174.66];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + idx * 0.055;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.13, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
        o.connect(g);
        g.connect(this.masterGain);
        if (this.reverbBus) g.connect(this.reverbBus);
        o.start(t);
        o.stop(t + 0.9);
      });
    } else {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1760, now);
      o.frequency.exponentialRampToValueAtTime(1320, now + 0.35);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      o.connect(g);
      g.connect(this.masterGain);
      if (this.reverbBus) g.connect(this.reverbBus);
      o.start(now);
      o.stop(now + 0.48);
    }
  }

  public playShutter(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(1850, now);
    o1.frequency.exponentialRampToValueAtTime(240, now + 0.032);
    g1.gain.setValueAtTime(0.22, now);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    o1.connect(g1);
    g1.connect(this.masterGain);
    o1.start(now);
    o1.stop(now + 0.045);

    const o2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(1046.5, now + 0.045);
    g2.gain.setValueAtTime(0.11, now + 0.045);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    o2.connect(g2);
    g2.connect(this.masterGain);
    o2.start(now + 0.045);
    o2.stop(now + 0.38);
  }

  public playOverdriveChord(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(640, now + 1.45);
    filter.Q.value = 1.8;
    filter.connect(this.masterGain);
    if (this.reverbBus) filter.connect(this.reverbBus);

    const chord = [110, 164.81, 246.94, 277.18, 329.63];
    chord.forEach((f, i) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = i === 0 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
      o.connect(g);
      g.connect(filter);
      o.start(now);
      o.stop(now + 1.6);
    });
  }
}
