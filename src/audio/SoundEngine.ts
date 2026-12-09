import type { StyleId } from '../styles/themes';

interface DeepSpacePalette {
  drone: [number, number, number];
  chords: number[][];
  motifs: number[][];
}

const DEEP_SPACE_PALETTES: Record<StyleId, DeepSpacePalette> = {
  cobalt: {
    // Dm — Interstellar / vast orbital gravitas
    drone: [36.71, 55.0, 73.42], // D1, A1, D2
    chords: [
      [73.42, 146.83, 174.61, 220.0, 329.63], // Dm(add9)
      [58.27, 116.54, 174.61, 220.0, 293.66], // Bbmaj7#11
      [49.0, 146.83, 174.61, 233.08, 293.66], // Gm9
      [55.0, 110.0, 164.81, 220.0, 293.66], // Asus4
    ],
    motifs: [
      [293.66, 329.63, 349.23, 220.0],
      [440.0, 349.23, 329.63, 293.66],
      [349.23, 329.63, 261.63, 293.66],
      [220.0, 293.66, 440.0],
    ],
  },
  eclipse: {
    // Cm — solar event horizon
    drone: [32.7, 49.0, 65.41], // C1, G1, C2
    chords: [
      [65.41, 130.81, 155.56, 196.0, 293.66], // Cm9
      [51.91, 103.83, 155.56, 196.0, 261.63], // Abmaj7
      [43.65, 130.81, 155.56, 196.0, 261.63], // Fm9
      [49.0, 146.83, 196.0, 261.63, 293.66], // Gsus4
    ],
    motifs: [
      [261.63, 293.66, 311.13, 196.0],
      [392.0, 311.13, 293.66, 261.63],
      [311.13, 293.66, 233.08, 261.63],
    ],
  },
  acid: {
    // Em — dark cybernetic void
    drone: [41.2, 61.74, 82.41], // E1, B1, E2
    chords: [
      [82.41, 164.81, 196.0, 246.94, 369.99], // Em9
      [65.41, 130.81, 196.0, 246.94, 369.99], // Cmaj7#11
      [55.0, 164.81, 196.0, 246.94, 329.63], // Am9
      [61.74, 123.47, 185.0, 246.94, 329.63], // Bsus4
    ],
    motifs: [
      [329.63, 369.99, 392.0, 246.94],
      [493.88, 392.0, 369.99, 329.63],
      [392.0, 369.99, 293.66, 329.63],
    ],
  },
  nebula: {
    // F#m — vast luminous starlight
    drone: [46.25, 69.3, 92.5], // F#1, C#2, F#2
    chords: [
      [46.25, 138.59, 185.0, 220.0, 329.63], // F#m9
      [73.42, 146.83, 185.0, 220.0, 277.18], // Dmaj7
      [61.74, 123.47, 185.0, 220.0, 277.18], // Bm9
      [69.3, 138.59, 207.65, 277.18, 329.63], // C#sus4
    ],
    motifs: [
      [369.99, 415.3, 440.0, 277.18],
      [554.37, 440.0, 415.3, 369.99],
      [440.0, 415.3, 329.63, 369.99],
    ],
  },
};

const MASTER_LEVEL = 0.68;

/**
 * Procedural Web Audio Deep-Space Synthesizer.
 * Zero external audio files — 5.4s dark cathedral stereo reverb,
 * warm tanh-saturated CS-80/organ swell pads, bowed-cello melodic motifs,
 * abyssal sub-gravity drone, and deep gravitational pulse.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  private bgmBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private padBus: GainNode | null = null;
  private delayInL: DelayNode | null = null;
  private delayInR: DelayNode | null = null;

  private droneOscSub: OscillatorNode | null = null;
  private droneOscFifth: OscillatorNode | null = null;
  private droneOscWarmA: OscillatorNode | null = null;
  private droneOscWarmB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private enabled = false;
  private currentStyle: StyleId = 'cobalt';
  private scrollProgress = 0;
  private chordIndex = 0;
  private motifIndex = 0;
  private padTimer = 0;
  private motifTimer = 0;
  private pulseTimer = 0;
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
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 22;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.02;
      this.compressor.release.value = 0.3;

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.84;

      const masterWarmth = ctx.createBiquadFilter();
      masterWarmth.type = 'highshelf';
      masterWarmth.frequency.value = 3200;
      masterWarmth.gain.value = -3.5;

      this.bgmBus = ctx.createGain();
      this.bgmBus.gain.value = 0.9;

      this.bgmBus.connect(masterWarmth);
      masterWarmth.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.initSpaceFx(ctx);
      this.initDrone(ctx);
      this.bindVisibilityHandler();
    }
    return this.ctx;
  }

  private initSpaceFx(ctx: AudioContext): void {
    if (!this.bgmBus) return;

    // 1. 5.4s Dark Cathedral Stereo Reverb Impulse
    const irLen = Math.floor(ctx.sampleRate * 5.4);
    const irBuffer = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = irBuffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;
      let hp = 0;
      let prevLp2 = 0;
      for (let i = 0; i < irLen; i++) {
        const fadeIn = Math.min(1, i / (ctx.sampleRate * 0.06));
        const env = Math.pow(1 - i / irLen, 2.15);
        const s = (Math.random() * 2 - 1) * env * fadeIn;
        lp1 = lp1 * 0.82 + s * 0.18;
        lp2 = lp2 * 0.78 + lp1 * 0.22;
        hp = lp2 - prevLp2 + hp * 0.995;
        prevLp2 = lp2;
        data[i] = hp * 0.9;
      }
    }

    const reverbHp = ctx.createBiquadFilter();
    reverbHp.type = 'highpass';
    reverbHp.frequency.value = 110;

    const convolver = ctx.createConvolver();
    convolver.buffer = irBuffer;

    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.62;

    this.reverbBus = ctx.createGain();
    this.reverbBus.gain.value = 1.0;
    this.reverbBus.connect(reverbHp);
    reverbHp.connect(convolver);
    convolver.connect(reverbOut);
    reverbOut.connect(this.bgmBus);

    // 2. Warm Analog Tanh-Saturated Pad Bus
    const curveLen = 4096;
    const curve = new Float32Array(new ArrayBuffer(curveLen * 4));
    const norm = Math.tanh(1.45);
    for (let i = 0; i < curveLen; i++) {
      const x = (i * 2) / (curveLen - 1) - 1;
      curve[i] = Math.tanh(x * 1.45) / norm;
    }

    const warmShaper = ctx.createWaveShaper();
    warmShaper.curve = curve;
    warmShaper.oversample = '2x';

    const padDry = ctx.createGain();
    padDry.gain.value = 0.48;

    const padWet = ctx.createGain();
    padWet.gain.value = 0.86;

    this.padBus = ctx.createGain();
    this.padBus.gain.value = 1.0;
    this.padBus.connect(warmShaper);
    warmShaper.connect(padDry);
    padDry.connect(this.bgmBus);
    warmShaper.connect(padWet);
    padWet.connect(this.reverbBus);

    // 3. Dark Stereo Tape Echo
    const delayL = ctx.createDelay(1.2);
    const delayR = ctx.createDelay(1.2);
    delayL.delayTime.value = 0.52;
    delayR.delayTime.value = 0.78;

    const fbFilterL = ctx.createBiquadFilter();
    const fbFilterR = ctx.createBiquadFilter();
    fbFilterL.type = 'lowpass';
    fbFilterR.type = 'lowpass';
    fbFilterL.frequency.value = 980;
    fbFilterR.frequency.value = 860;

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.34;
    fbR.gain.value = 0.34;

    const panL = ctx.createStereoPanner();
    const panR = ctx.createStereoPanner();
    panL.pan.value = -0.55;
    panR.pan.value = 0.55;

    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.3;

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
    delayWet.connect(this.reverbBus);

    this.delayInL = delayL;
    this.delayInR = delayR;
  }

  private initDrone(ctx: AudioContext): void {
    if (!this.bgmBus) return;

    const pal = DEEP_SPACE_PALETTES[this.currentStyle];

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.145;
    this.droneGain.connect(this.bgmBus);

    // Sub-octave fundamental path
    this.droneOscSub = ctx.createOscillator();
    this.droneOscSub.type = 'sine';
    this.droneOscSub.frequency.value = pal.drone[0];

    const subGain = ctx.createGain();
    subGain.gain.value = 0.75;

    const subLp = ctx.createBiquadFilter();
    subLp.type = 'lowpass';
    subLp.frequency.value = 120;

    this.droneOscSub.connect(subGain);
    subGain.connect(subLp);
    subLp.connect(this.droneGain);

    // Warm organ fifth + detuned octave pair + void air bed
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 145;
    this.droneFilter.Q.value = 1.6;

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.045;
    lfoDepth.gain.value = 45;
    lfo.connect(lfoDepth);
    lfoDepth.connect(this.droneFilter.frequency);
    lfo.start();

    this.droneOscFifth = ctx.createOscillator();
    this.droneOscFifth.type = 'triangle';
    this.droneOscFifth.frequency.value = pal.drone[1];
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.45;

    this.droneOscWarmA = ctx.createOscillator();
    this.droneOscWarmA.type = 'sawtooth';
    this.droneOscWarmA.frequency.value = pal.drone[2];
    this.droneOscWarmA.detune.value = -5;
    const warmAGain = ctx.createGain();
    warmAGain.gain.value = 0.34;

    this.droneOscWarmB = ctx.createOscillator();
    this.droneOscWarmB.type = 'sawtooth';
    this.droneOscWarmB.frequency.value = pal.drone[2];
    this.droneOscWarmB.detune.value = 5;
    const warmBGain = ctx.createGain();
    warmBGain.gain.value = 0.34;

    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let pink = 0;
    for (let i = 0; i < bufferSize; i++) {
      pink = pink * 0.94 + (Math.random() * 2 - 1) * 0.06;
      data[i] = pink;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 260;

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.045;

    this.droneOscFifth.connect(fifthGain);
    fifthGain.connect(this.droneFilter);
    this.droneOscWarmA.connect(warmAGain);
    warmAGain.connect(this.droneFilter);
    this.droneOscWarmB.connect(warmBGain);
    warmBGain.connect(this.droneFilter);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.droneFilter);

    this.droneFilter.connect(this.droneGain);
    if (this.reverbBus) {
      const droneRevSend = ctx.createGain();
      droneRevSend.gain.value = 0.18;
      this.droneFilter.connect(droneRevSend);
      droneRevSend.connect(this.reverbBus);
    }

    this.droneOscSub.start();
    this.droneOscFifth.start();
    this.droneOscWarmA.start();
    this.droneOscWarmB.start();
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
        this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      } else {
        void this.ctx.resume();
        this.masterGain.gain.exponentialRampToValueAtTime(MASTER_LEVEL, now + 0.85);
        this.startAmbientLoop(false);
      }
    });
  }

  private activateAudio(fadeSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(MASTER_LEVEL, now + fadeSec);
    this.startAmbientLoop(true);
  }

  public async tryAutoStart(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 180)),
      ]);
    }

    if (ctx.state === 'running') {
      if (!this.enabled) {
        this.activateAudio(1.8);
      }
      return true;
    }

    return false;
  }

  public setStyle(styleId: StyleId): void {
    this.currentStyle = styleId;
    this.chordIndex = 0;
    if (
      !this.ctx ||
      !this.droneOscSub ||
      !this.droneOscFifth ||
      !this.droneOscWarmA ||
      !this.droneOscWarmB
    ) {
      return;
    }

    const pal = DEEP_SPACE_PALETTES[styleId];
    const now = this.ctx.currentTime;
    const glide = (osc: OscillatorNode, target: number) => {
      osc.frequency.cancelScheduledValues(now);
      osc.frequency.setValueAtTime(Math.max(20, osc.frequency.value), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, target), now + 1.8);
    };

    glide(this.droneOscSub, pal.drone[0]);
    glide(this.droneOscFifth, pal.drone[1]);
    glide(this.droneOscWarmA, pal.drone[2]);
    glide(this.droneOscWarmB, pal.drone[2]);
  }

  private startAmbientLoop(playImmediate = true): void {
    this.stopAmbientLoop();
    if (!this.enabled || !this.ctx) return;

    const schedulePad = (immediate: boolean) => {
      if (!this.enabled || !this.ctx) return;
      if (immediate) {
        this.triggerAmbientPadChord();
      }
      const nextDelay = 9400 + Math.random() * 1400;
      this.padTimer = window.setTimeout(() => {
        this.triggerAmbientPadChord();
        schedulePad(false);
      }, nextDelay);
    };

    const scheduleMotif = (initialDelay: number) => {
      if (!this.enabled || !this.ctx) return;
      this.motifTimer = window.setTimeout(() => {
        if (!this.enabled || !this.ctx) return;
        if (Math.random() > 0.22) {
          this.triggerLyricalMotif();
        }
        scheduleMotif(6400 + Math.random() * 2400);
      }, initialDelay);
    };

    const scheduleGravityPulse = () => {
      if (!this.enabled || !this.ctx) return;
      this.pulseTimer = window.setTimeout(() => {
        this.triggerGravityPulse();
        scheduleGravityPulse();
      }, 3400);
    };

    schedulePad(playImmediate);
    scheduleMotif(2400);
    if (playImmediate) {
      this.triggerGravityPulse();
    }
    scheduleGravityPulse();
  }

  private stopAmbientLoop(): void {
    if (this.padTimer) {
      window.clearTimeout(this.padTimer);
      this.padTimer = 0;
    }
    if (this.motifTimer) {
      window.clearTimeout(this.motifTimer);
      this.motifTimer = 0;
    }
    if (this.pulseTimer) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = 0;
    }
  }

  private triggerAmbientPadChord(): void {
    if (!this.enabled || !this.ctx || !this.padBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pal = DEEP_SPACE_PALETTES[this.currentStyle];
    const chord = pal.chords[this.chordIndex % pal.chords.length];
    this.chordIndex = (this.chordIndex + 1) % pal.chords.length;

    const totalDur = 13.4;
    const peakCutoff = 560 + this.scrollProgress * 320;

    // Cascaded 24dB dual lowpass for lush CS-80/cathedral filter sweep
    const lp1 = ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.Q.value = 1.35;
    lp1.frequency.setValueAtTime(170, now);
    lp1.frequency.exponentialRampToValueAtTime(peakCutoff, now + 4.4);
    lp1.frequency.exponentialRampToValueAtTime(190, now + totalDur);

    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.Q.value = 0.7;
    lp2.frequency.setValueAtTime(170, now);
    lp2.frequency.exponentialRampToValueAtTime(peakCutoff, now + 4.4);
    lp2.frequency.exponentialRampToValueAtTime(190, now + totalDur);

    lp1.connect(lp2);
    lp2.connect(this.padBus);

    chord.forEach((freq, idx) => {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const o3 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o3.type = 'sawtooth';

      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq, now);
      o3.frequency.setValueAtTime(freq, now);

      o1.detune.value = -8;
      o2.detune.value = 0;
      o3.detune.value = 8;

      const mix1 = ctx.createGain();
      mix1.gain.value = 0.34;
      const mix2 = ctx.createGain();
      mix2.gain.value = 0.42;
      const mix3 = ctx.createGain();
      mix3.gain.value = 0.34;

      const peakGain = idx === 0 ? 0.029 : idx === chord.length - 1 ? 0.019 : 0.024;
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(peakGain, now + 3.6);
      voiceGain.gain.setValueAtTime(peakGain, now + 7.4);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

      const panner = ctx.createStereoPanner();
      panner.pan.value = ((idx / Math.max(1, chord.length - 1)) * 2 - 1) * 0.62;

      o1.connect(mix1);
      o2.connect(mix2);
      o3.connect(mix3);
      mix1.connect(voiceGain);
      mix2.connect(voiceGain);
      mix3.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(lp1);

      o1.start(now);
      o2.start(now);
      o3.start(now);
      o1.stop(now + totalDur + 0.15);
      o2.stop(now + totalDur + 0.15);
      o3.stop(now + totalDur + 0.15);
    });
  }

  private triggerLyricalMotif(): void {
    if (!this.enabled || !this.ctx || !this.bgmBus) return;
    const ctx = this.ctx;
    const baseTime = ctx.currentTime;
    const pal = DEEP_SPACE_PALETTES[this.currentStyle];
    const phrase = pal.motifs[this.motifIndex % pal.motifs.length];
    this.motifIndex = (this.motifIndex + 1) % pal.motifs.length;

    const stepSec = 1.35;
    const noteDur = 4.2;

    phrase.forEach((freq, i) => {
      const t = baseTime + i * stepSec;
      const pan = ((i % 2 === 0 ? -1 : 1) * (0.24 + Math.random() * 0.21));

      const oscTri = ctx.createOscillator();
      const oscSaw = ctx.createOscillator();
      oscTri.type = 'triangle';
      oscSaw.type = 'sawtooth';
      oscTri.frequency.setValueAtTime(freq, t);
      oscSaw.frequency.setValueAtTime(freq, t);

      const sawMix = ctx.createGain();
      sawMix.gain.value = 0.3;

      // Subtle expressive vibrato blooming in after bow attack
      const vib = ctx.createOscillator();
      const vibDepth = ctx.createGain();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(4.5, t);
      vibDepth.gain.setValueAtTime(0.0001, t);
      vibDepth.gain.linearRampToValueAtTime(6.0, t + 0.6);
      vib.connect(vibDepth);
      vibDepth.connect(oscTri.detune);
      vibDepth.connect(oscSaw.detune);

      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = 'lowpass';
      toneFilter.Q.value = 1.4;
      toneFilter.frequency.setValueAtTime(480, t);
      toneFilter.frequency.exponentialRampToValueAtTime(1080, t + 0.65);
      toneFilter.frequency.exponentialRampToValueAtTime(420, t + 3.9);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.068, t + 0.55);
      env.gain.linearRampToValueAtTime(0.055, t + 1.0);
      env.gain.exponentialRampToValueAtTime(0.0001, t + noteDur);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, t);

      const dry = ctx.createGain();
      dry.gain.value = 0.38;
      const wet = ctx.createGain();
      wet.gain.value = 0.88;

      oscTri.connect(toneFilter);
      oscSaw.connect(sawMix);
      sawMix.connect(toneFilter);
      toneFilter.connect(env);
      env.connect(panner);

      panner.connect(dry);
      dry.connect(this.bgmBus!);
      if (this.reverbBus) {
        panner.connect(wet);
        wet.connect(this.reverbBus);
      }
      if (pan < 0 && this.delayInL) panner.connect(this.delayInL);
      else if (this.delayInR) panner.connect(this.delayInR);

      vib.start(t);
      oscTri.start(t);
      oscSaw.start(t);
      vib.stop(t + noteDur + 0.15);
      oscTri.stop(t + noteDur + 0.15);
      oscSaw.stop(t + noteDur + 0.15);
    });
  }

  private triggerGravityPulse(): void {
    if (!this.enabled || !this.ctx || !this.bgmBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.95);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 110;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.61);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.bgmBus);
    if (this.reverbBus) {
      const revSend = ctx.createGain();
      revSend.gain.value = 0.22;
      gain.connect(revSend);
      revSend.connect(this.reverbBus);
    }

    osc.start(now);
    osc.stop(now + 1.68);
  }

  public async toggle(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (!this.enabled) {
      this.activateAudio(1.1);
    } else {
      this.enabled = false;
      this.stopAmbientLoop();
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    }

    return this.enabled;
  }

  public updateScroll(progress: number, velocity: number): void {
    this.scrollProgress = Math.min(1, Math.max(0, progress));
    if (!this.enabled || !this.ctx || !this.droneFilter) return;
    const targetFreq = 130 + this.scrollProgress * 170 + Math.min(Math.abs(velocity) * 140, 180);
    this.droneFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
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
    carrier.frequency.setValueAtTime(293.66 * (0.95 + intensity * 0.15), now);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(440.0, now);
    modGain.gain.setValueAtTime(140 * intensity, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + 0.9);

    bellGain.gain.setValueAtTime(0.11 * intensity, now);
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
    osc.frequency.setValueAtTime(196, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.26);
    osc.frequency.exponentialRampToValueAtTime(146.83, now + 0.72);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 380;
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbBus) gain.connect(this.reverbBus);

    osc.start(now);
    osc.stop(now + 0.78);
  }

  public async ensureEnabled(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }

    if (ctx.state !== 'running') return false;

    if (!this.enabled) {
      this.activateAudio(1.1);
    }
    return true;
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
      sub.frequency.setValueAtTime(98, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 0.95);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      sub.connect(g);
      g.connect(this.masterGain);
      sub.start(now);
      sub.stop(now + 1.05);
    } else if (padIdx === 1) {
      this.playPulse(1.15);
    } else if (padIdx === 2) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(146.83, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.28);
      osc.frequency.exponentialRampToValueAtTime(196, now + 0.78);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(1450, now + 0.35);
      filter.Q.value = 2.4;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      if (this.reverbBus) g.connect(this.reverbBus);
      osc.start(now);
      osc.stop(now + 0.9);
    } else if (padIdx === 3) {
      const freqs = [293.66, 349.23, 440.0];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + idx * 0.08;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
        o.connect(g);
        g.connect(this.masterGain);
        if (this.reverbBus) g.connect(this.reverbBus);
        o.start(t);
        o.stop(t + 1.2);
      });
    } else {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(587.33, now);
      o.frequency.exponentialRampToValueAtTime(440.0, now + 0.55);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      o.connect(g);
      g.connect(this.masterGain);
      if (this.reverbBus) g.connect(this.reverbBus);
      o.start(now);
      o.stop(now + 0.75);
    }
  }

  public playShutter(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(1650, now);
    o1.frequency.exponentialRampToValueAtTime(220, now + 0.032);
    g1.gain.setValueAtTime(0.2, now);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    o1.connect(g1);
    g1.connect(this.masterGain);
    o1.start(now);
    o1.stop(now + 0.045);

    const o2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(659.25, now + 0.045);
    g2.gain.setValueAtTime(0.09, now + 0.045);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    o2.connect(g2);
    g2.connect(this.masterGain);
    if (this.reverbBus) g2.connect(this.reverbBus);
    o2.start(now + 0.045);
    o2.stop(now + 0.45);
  }

  public playOverdriveChord(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(360, now + 2.1);
    filter.Q.value = 1.6;
    filter.connect(this.masterGain);
    if (this.reverbBus) filter.connect(this.reverbBus);

    const chord = [73.42, 146.83, 174.61, 220.0, 293.66];
    chord.forEach((f, i) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = i <= 1 ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      o.connect(g);
      g.connect(filter);
      o.start(now);
      o.stop(now + 2.25);
    });
  }
}
