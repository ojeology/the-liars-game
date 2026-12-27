/**
 * Fully synthesized audio (Web Audio API): engine, drift, nitro, impacts, UI and race cues.
 * No external files, so there is nothing to license and nothing to download.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private driftGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  /** Must be called from a user gesture (button tap) before anything can play. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(ctx.destination);

    const len = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Engine: saw + square through a lowpass, pitch follows speed
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.frequency.value = 500;
    this.oscA = ctx.createOscillator();
    this.oscA.type = "sawtooth";
    this.oscA.frequency.value = 50;
    this.oscB = ctx.createOscillator();
    this.oscB.type = "square";
    this.oscB.frequency.value = 26;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.5;
    this.oscA.connect(this.engineFilter);
    this.oscB.connect(bGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.oscA.start();
    this.oscB.start();

    // Drift: looped noise through a bandpass, gated by gain
    const driftSource = ctx.createBufferSource();
    driftSource.buffer = this.noiseBuffer;
    driftSource.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 900;
    bp.Q.value = 0.8;
    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0;
    driftSource.connect(bp).connect(this.driftGain).connect(this.master);
    driftSource.start();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  update(speedRatio: number, boosting: boolean, drifting: boolean, running: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineFilter || !this.oscA || !this.oscB || !this.driftGain) return;
    const t = this.ctx.currentTime;
    const r = Math.min(1.3, speedRatio);
    const freq = 46 + r * 135 + (boosting ? 35 : 0);
    this.oscA.frequency.setTargetAtTime(freq, t, 0.06);
    this.oscB.frequency.setTargetAtTime(freq * 0.5 + 1, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + r * 1500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + r * 0.05 : 0, t, 0.08);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
  }

  private noiseBurst(filterType: BiquadFilterType, freq: number, gain: number, attack: number, decay: number, freqEnd?: number): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    if (freqEnd !== undefined) f.frequency.exponentialRampToValueAtTime(freqEnd, t + attack + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + attack + decay + 0.05);
  }

  private tone(freq: number, gain: number, duration: number, type: OscillatorType = "sine", freqEnd?: number): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd !== undefined) o.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + duration + 0.05);
  }

  playNitro(): void {
    this.noiseBurst("bandpass", 500, 0.4, 0.05, 0.8, 2600);
    this.tone(180, 0.18, 0.6, "sawtooth", 760);
  }
  playWallHit(intensity: number): void {
    const k = Math.min(1, intensity / 15);
    this.noiseBurst("lowpass", 600, 0.25 + k * 0.3, 0.005, 0.18);
    this.tone(75, 0.2 + k * 0.2, 0.22, "sine", 40);
  }
  playClick(): void {
    this.tone(880, 0.12, 0.06);
  }
  playCountdownTick(): void {
    this.tone(660, 0.2, 0.14, "square");
  }
  playGo(): void {
    this.tone(990, 0.25, 0.42, "square");
  }
  playLap(finalLap: boolean): void {
    this.tone(finalLap ? 784 : 659, 0.18, 0.14);
    window.setTimeout(() => this.tone(finalLap ? 1175 : 988, 0.18, 0.26), 140);
  }
  playFinish(): void {
    const notes = [659, 784, 988, 1319];
    notes.forEach((n, i) => window.setTimeout(() => this.tone(n, 0.2, 0.3), i * 150));
  }

  dispose(): void {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
