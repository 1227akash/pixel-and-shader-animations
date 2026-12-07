import type { SeasonParams } from '../config/types.ts';

/**
 * Procedural Web Audio API soundscape.
 * Muted by default; initializes lazily upon user interaction.
 */
export class EnvironmentalAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private waveFilter: BiquadFilterNode | null = null;
  private waveGain: GainNode | null = null;
  private rustleFilter: BiquadFilterNode | null = null;
  private rustleGain: GainNode | null = null;
  private enabled = false;
  private nextBirdTime = 0;

  private init(): void {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Shared 4-second seamless pink-ish noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }

    const makeLoop = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
      return { filter, gain };
    };

    const wind = makeLoop('bandpass', 420, 1.8);
    this.windFilter = wind.filter;
    this.windGain = wind.gain;

    const wave = makeLoop('lowpass', 320, 0.7);
    this.waveFilter = wave.filter;
    this.waveGain = wave.gain;

    const rustle = makeLoop('highpass', 2400, 1.2);
    this.rustleFilter = rustle.filter;
    this.rustleGain = rustle.gain;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.45, this.ctx.currentTime, 0.35);
      }
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.2);
    }
  }

  private triggerBirdChirp(now: number): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const baseFreq = 2100 + Math.random() * 1400;
    const dur = 0.09 + Math.random() * 0.07;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.22 + Math.random() * 0.22), now + dur * 0.45);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, now + dur);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.04, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  update(simTime: number, windGust: number, season: SeasonParams): void {
    if (!this.enabled || !this.ctx || !this.windFilter || !this.windGain || !this.waveFilter || !this.waveGain || !this.rustleGain) {
      return;
    }

    const t = this.ctx.currentTime;
    const gustNorm = Math.min(1.5, windGust);

    // Wind shifts pitch/timbre: airy canopy in summer, crisp higher whistle in winter
    const windFreq = 280 + gustNorm * 420 + season.winterWeight * 240;
    const windAmt = (0.14 + gustNorm * 0.28) * (1.0 + season.winterWeight * 0.35);
    this.windFilter.frequency.setTargetAtTime(windFreq, t, 0.15);
    this.windGain.gain.setTargetAtTime(windAmt, t, 0.15);

    // Gentle rhythmic lake shoreline waves (quieter when shore ice forms)
    const wavePulse = 0.5 + 0.5 * Math.sin(simTime * 0.95);
    const waveAmt = (0.14 + wavePulse * 0.14) * (1.0 - season.shoreIce * 0.72);
    this.waveFilter.frequency.setTargetAtTime(220 + wavePulse * 240, t, 0.12);
    this.waveGain.gain.setTargetAtTime(waveAmt, t, 0.12);

    // Dry autumn leaf rustle
    const rustleAmt = season.autumnWeight * (0.04 + gustNorm * 0.16);
    this.rustleFilter?.frequency.setTargetAtTime(2200 + gustNorm * 900, t, 0.15);
    this.rustleGain.gain.setTargetAtTime(rustleAmt, t, 0.15);

    // Occasional soft bird chirps in Spring & Summer
    const birdChance = season.springWeight * 0.9 + season.summerWeight * 0.65;
    if (birdChance > 0.25 && t > this.nextBirdTime) {
      this.triggerBirdChirp(t);
      if (Math.random() < 0.45) {
        this.triggerBirdChirp(t + 0.14);
      }
      this.nextBirdTime = t + 2.4 + Math.random() * 5.0 / Math.max(0.3, birdChance);
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
