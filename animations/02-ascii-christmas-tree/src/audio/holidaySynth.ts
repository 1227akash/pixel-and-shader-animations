/**
 * Optional procedural Web Audio API music-box holiday chimes (muted by default).
 */
export class HolidaySynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled = false;
  private nextNoteTime = 0;
  private stepIdx = 0;

  // Gentle festive bell arpeggio frequencies (C major / G7 / Am / F music-box progression)
  private readonly notes = [
    523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
    493.88, 587.33, 783.99, 587.33, 659.25, 587.33, 523.25, 392.0,
    440.0, 523.25, 659.25, 523.25, 783.99, 659.25, 587.33, 523.25,
    349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 493.88, 523.25,
  ];

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.25;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }
  }

  update(paused: boolean): void {
    if (!this.enabled || paused || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    while (this.nextNoteTime < now + 0.12) {
      this.playChime(this.notes[this.stepIdx % this.notes.length], this.nextNoteTime);
      this.stepIdx++;
      this.nextNoteTime += 0.34;
    }
  }

  private playChime(freq: number, when: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, when);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.18;

    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(0.14, when + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.72);

    osc.connect(env);
    osc2.connect(g2);
    g2.connect(env);
    env.connect(this.master);

    osc.start(when);
    osc2.start(when);
    osc.stop(when + 0.75);
    osc2.stop(when + 0.75);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
