/**
 * Synthesised score and sound design for the opening cinematic.
 * Everything is generated with the Web Audio API: no music or sound files are shipped,
 * so there are no licence obligations for this sequence.
 */
export class CinematicAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private padFilter: BiquadFilterNode | null = null;
  private noise: AudioBuffer | null = null;
  private timers: number[] = [];

  /** Must be called from a user gesture (the "Begin" tap). */
  start(): void {
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(ctx.destination);

      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      // Pad: three detuned saw voices through a slow low-pass; chords change per scene.
      this.padFilter = ctx.createBiquadFilter();
      this.padFilter.type = 'lowpass';
      this.padFilter.frequency.value = 500;
      this.padGain = ctx.createGain();
      this.padGain.gain.value = 0;
      this.padFilter.connect(this.padGain);
      this.padGain.connect(this.master);
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.detune.value = (i - 1) * 9;
        osc.frequency.value = 110;
        osc.connect(this.padFilter);
        osc.start();
        this.padOscs.push(osc);
      }
      void ctx.resume();
      this.schedule(() => this.playPulse(), 0);
    } catch {
      this.ctx = null;
    }
  }

  /** Scene-specific mood: 0 Earth, 1 invasion, 2 Zarnok, 3 hero, 4 title. */
  setScene(index: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.padGain || !this.padFilter) return;
    const t = ctx.currentTime;
    const chords: number[][] = [
      [130.81, 164.81, 196.0], // C major: peaceful
      [110.0, 130.81, 164.81], // A minor: unease
      [87.31, 103.83, 130.81], // F minor low: menace
      [146.83, 185.0, 220.0], // D major: heroic
      [130.81, 196.0, 261.63], // open fifths: title
    ];
    const chord = chords[Math.min(index, chords.length - 1)];
    this.padOscs.forEach((osc, i) => osc.frequency.setTargetAtTime(chord[i], t, 0.6));
    this.padFilter.frequency.setTargetAtTime(index === 1 ? 900 : index === 2 ? 320 : 600, t, 0.8);
    this.padGain.gain.setTargetAtTime(index === 4 ? 0.09 : 0.11, t, 0.8);

    if (index === 1) this.playBoom(0.4, 0.5);
    if (index === 3) this.playHeroArpeggio();
    if (index === 4) this.playBoom(0.5, 0.6);
  }

  /** Low impact with a rising shimmer: alien arrival and title hit. */
  playBoom(delay = 0, volume = 0.6): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 1.5);

    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3000, t);
    bp.frequency.exponentialRampToValueAtTime(400, t + 1.0);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(volume * 0.5, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(t);
    src.stop(t + 1.1);
  }

  /** A short rising sweep used as a scene transition whoosh. */
  playWhoosh(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.5;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(4000, t + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 1);
  }

  /** Heroic arpeggio for the hero reveal. */
  private playHeroArpeggio(): void {
    const notes = [293.66, 369.99, 440, 587.33, 739.99];
    notes.forEach((f, i) => this.note(f, i * 0.16, 0.5, 0.12));
  }

  /** Slow heartbeat-like pulse under the tension scenes. */
  private playPulse(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === 'running') this.note(55, 0, 0.18, 0.08);
    this.schedule(() => this.playPulse(), 1.5);
  }

  private note(freq: number, delay: number, duration: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private schedule(fn: () => void, seconds: number): void {
    this.timers.push(window.setTimeout(fn, seconds * 1000));
  }

  dispose(): void {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
    this.padOscs.forEach((osc) => {
      try {
        osc.stop();
      } catch {
        // Already stopped.
      }
    });
    this.padOscs = [];
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
