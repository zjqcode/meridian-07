/**
 * Procedural Web Audio Synthesizer — Zero external sound assets.
 * Delivers tactile Braun/Teenage-Engineering clicks, cryo ambient drone,
 * crystalline harmonic pulses, and morphing air sweeps.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private enabled = false;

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

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.82;

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.initDrone();
    }
    return this.ctx;
  }

  private initDrone(): void {
    if (!this.ctx || !this.masterGain) return;

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 180;
    this.droneFilter.Q.value = 2.4;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.08;

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 55.0; // A1 sub harmonic

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 82.41; // E2 fifth harmonic

    const oscBGain = this.ctx.createGain();
    oscBGain.gain.value = 0.28;

    // Soft cryo noise floor
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.12;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 420;
    noiseFilter.Q.value = 1.6;

    oscA.connect(this.droneFilter);
    oscB.connect(oscBGain);
    oscBGain.connect(this.droneFilter);
    noise.connect(noiseFilter);
    noiseFilter.connect(this.droneFilter);

    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    oscA.start();
    oscB.start();
    noise.start();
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
    this.masterGain.gain.exponentialRampToValueAtTime(this.enabled ? 0.55 : 0.0001, now + 0.25);

    if (this.enabled) {
      this.playClick();
    }
    return this.enabled;
  }

  public updateScroll(progress: number, velocity: number): void {
    if (!this.enabled || !this.ctx || !this.droneFilter) return;
    const targetFreq = 160 + progress * 220 + Math.min(Math.abs(velocity) * 280, 380);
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
    gain.gain.setValueAtTime(0.18, now);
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

    // Deep sub-bass impact
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98 * (0.9 + intensity * 0.2), now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.55);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.32 * intensity, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.62);

    // Crystalline FM bell harmonic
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

    bellGain.gain.setValueAtTime(0.14 * intensity, now);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(bellGain);
    bellGain.connect(this.masterGain);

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
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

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
      // SUB SINGULARITY: Deep gravitational bass drop
      const sub = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.9);
      g.gain.setValueAtTime(0.36, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
      sub.connect(g);
      g.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 1.0);
    } else if (padIdx === 1) {
      // WARP CHIME: Crystalline FM fifth bell
      this.playPulse(1.15);
    } else if (padIdx === 2) {
      // QUASAR BEAM: Filtered sci-fi sawtooth laser sweep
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
      g.gain.linearRampToValueAtTime(0.22, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    } else if (padIdx === 3) {
      // GLASS HARP: Sparkling triad shimmer
      const freqs = [587.33, 880.0, 1174.66];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + idx * 0.055;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
        o.connect(g);
        g.connect(this.masterGain);
        o.start(t);
        o.stop(t + 0.9);
      });
    } else {
      // OPTIC SCAN: High sonar radar ping
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1760, now);
      o.frequency.exponentialRampToValueAtTime(1320, now + 0.35);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      o.connect(g);
      g.connect(this.masterGain);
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
    g1.gain.setValueAtTime(0.24, now);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    o1.connect(g1);
    g1.connect(this.masterGain);
    o1.start(now);
    o1.stop(now + 0.045);

    const o2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(1046.5, now + 0.045);
    g2.gain.setValueAtTime(0.12, now + 0.045);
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
