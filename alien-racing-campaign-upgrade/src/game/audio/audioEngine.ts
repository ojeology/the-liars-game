/**
 * ALIEN RACING audio.
 *
 * Every sound and musical track is synthesised at runtime with the Web Audio API,
 * so the project ships no audio files and needs no licence documentation for sound sources.
 * Audio is unlocked on the first user interaction.
 */
export interface AudioDriveState {
  speed: number;
  maxSpeed: number;
  drifting: boolean;
  nitroActive: boolean;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  private driftGain: GainNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;

  // Music synthesis sequencer state
  private musicPlaying = false;
  private musicTimer: number | null = null;
  private step = 0;

  /** Unlocks and starts the Web Audio graph. Must be called from a user gesture. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.buildGraph();
        this.startMusic();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.65, this.ctx.currentTime, 0.05);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(muted ? 0 : 0.22, this.ctx.currentTime, 0.08);
    }
  }

  isMusicMuted(): boolean {
    return this.musicMuted;
  }

  private buildGraph(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.65;
    this.master.connect(ctx.destination);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 1.0;
    this.sfxGain.connect(this.master);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.22;
    this.musicGain.connect(this.master);

    // Reusable 1-second white noise buffer for drift, impacts and nitro
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // Engine: two detuned sawtooth/square oscillators + sub-bass through a low-pass filter
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 750;
    this.engineFilter.Q.value = 1.0;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 60;

    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 61.5;

    this.engineSub = ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 30;

    const engineMix = ctx.createGain();
    engineMix.gain.value = 0.55;

    this.engineOsc.connect(engineMix);
    this.engineOsc2.connect(engineMix);
    this.engineSub.connect(engineMix);
    engineMix.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc.start();
    this.engineOsc2.start();
    this.engineSub.start();

    // Nitro turbo: a bright triangle whine that only plays during a boost
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'triangle';
    this.turboOsc.frequency.value = 320;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.sfxGain);
    this.turboOsc.start();

    // Drift: looping band-passed noise whose volume follows the slide
    const driftSrc = ctx.createBufferSource();
    driftSrc.buffer = buf;
    driftSrc.loop = true;
    this.driftFilter = ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1500;
    this.driftFilter.Q.value = 1.4;
    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0;
    driftSrc.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.sfxGain);
    driftSrc.start();
  }

  /** Starts the synthesized energetic arcade racing synth music loop. */
  private startMusic(): void {
    if (this.musicPlaying) return;
    this.musicPlaying = true;
    this.step = 0;

    // Fast 138 BPM 16th-note synth arpeggio progression (A minor -> F -> C -> G)
    const notes = [
      110, 164.81, 220, 329.63, 110, 164.81, 220, 440, // Am
      87.31, 130.81, 174.61, 261.63, 87.31, 130.81, 174.61, 349.23, // F
      130.81, 196.0, 261.63, 392.0, 130.81, 196.0, 261.63, 523.25, // C
      98.0, 146.83, 196.0, 293.66, 98.0, 146.83, 196.0, 392.0, // G
    ];

    const intervalMs = 110; // ~136 BPM sixteenths
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || this.musicMuted || this.muted) return;
      const freq = notes[this.step % notes.length];
      this.playSynthNote(freq, 0.08);

      // Add a punchy kick on every 4th step
      if (this.step % 4 === 0) {
        this.playSynthKick();
      }
      this.step++;
    }, intervalMs);
  }

  private playSynthNote(freq: number, duration: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(300, t + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);

    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private playSynthKick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.09);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    osc.connect(g);
    g.connect(this.musicGain);

    osc.start(t);
    osc.stop(t + 0.11);
  }

  /** Per-frame continuous audio: engine pitch, drift loop and nitro whine. */
  update(state: AudioDriveState): void {
    const ctx = this.ctx;
    if (!ctx || !this.engineOsc || !this.engineOsc2 || !this.engineSub || !this.engineFilter || !this.engineGain) return;
    const t = ctx.currentTime;
    const speed = Math.max(0, state.speed);
    const load = Math.min(1, speed / Math.max(1, state.maxSpeed));

    const freq = 56 + speed * 2.5 + (state.nitroActive ? 42 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.008, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(520 + load * 1450, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.05 + load * 0.1, t, 0.08);

    if (this.driftGain && this.driftFilter) {
      const target = state.drifting ? 0.18 + Math.min(0.09, speed / 750) : 0;
      this.driftGain.gain.setTargetAtTime(target, t, 0.04);
      this.driftFilter.frequency.setTargetAtTime(1250 + load * 950, t, 0.1);
    }

    if (this.turboOsc && this.turboGain) {
      const target = state.nitroActive ? 0.075 : 0;
      this.turboGain.gain.setTargetAtTime(target, t, 0.06);
      this.turboOsc.frequency.setTargetAtTime(580 + load * 720, t, 0.12);
    }
  }

  /** Short countdown beep; the final value is a higher, longer GO-tone. */
  playCountdown(value: number): void {
    this.tone(value > 0 ? 440 : 880, value > 0 ? 0.12 : 0.4, 'square', 0.14);
  }

  playGo(): void {
    this.tone(880, 0.45, 'square', 0.16);
    this.tone(1320, 0.45, 'triangle', 0.12);
  }

  /** Ascending chime when reaching drift boost tiers (1: cyan, 2: magenta, 3: hyper). */
  playDriftTierUp(tier: number): void {
    const freqs = [0, 523.25, 659.25, 880.0]; // C5, E5, A5
    const f = freqs[tier] || 660;
    this.tone(f, 0.12, 'triangle', 0.14);
    this.tone(f * 1.5, 0.12, 'sine', 0.1, undefined, 0.04);
  }

  /** Nitro canister collected: bright two-tone chirp. */
  playNitroCollect(): void {
    this.tone(480, 0.22, 'sawtooth', 0.16, 1200);
    this.tone(880, 0.25, 'triangle', 0.14, 1760, 0.05);
  }

  /** Electronic chime when passing through a neon checkpoint arch. */
  playCheckpoint(): void {
    this.tone(784, 0.08, 'sine', 0.12);
    this.tone(1046, 0.14, 'triangle', 0.14, undefined, 0.07);
  }

  /** Nitro ignition: a sweeping noise whoosh plus a rising tone. */
  playNitro(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(3400, t + 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.38, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.85);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.6);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  /** Barrier impact; louder for harder hits. */
  playCollision(strength: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const vol = Math.min(0.52, 0.12 + strength * 0.025);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.25);
    this.tone(130, 0.18, 'sine', vol * 0.85, 55);
  }

  /** UI button press feedback. */
  playUiClick(): void {
    this.tone(760, 0.06, 'sine', 0.14, 520);
  }

  playLap(isBest: boolean): void {
    this.tone(660, 0.14, 'sine', 0.15);
    this.tone(isBest ? 990 : 880, 0.22, 'sine', 0.15, undefined, 0.12);
  }

  playFinish(): void {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.15, undefined, i * 0.13));
  }

  /** HEAD BOOST: a bright rising "head" chime with a punchy sub hit. */
  playHeadBoost(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.15, undefined, i * 0.06));
    this.tone(90, 0.5, 'sine', 0.3, 45);
    this.tone(300, 0.6, 'sawtooth', 0.1, 1800);
  }

  /** The deployed trap catches the rival: a zap and a descending wobble. */
  playTrapTrigger(): void {
    this.tone(1400, 0.12, 'square', 0.12, 500);
    this.tone(700, 0.4, 'sawtooth', 0.1, 180, 0.08);
  }

  /** Descending minor phrase for losing a race. */
  playDefeat(): void {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((f, i) => this.tone(f, 0.38, 'sawtooth', 0.11, undefined, i * 0.2));
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  /** Green PowerGate pickup: bright crystalline arpeggio. */
  playGateCollect(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.13, undefined, i * 0.055));
  }

  /** Plasma Shield hum: rising glassy chord. */
  playShieldActivate(): void {
    this.tone(330, 0.5, 'sine', 0.14, 660);
    this.tone(495, 0.6, 'triangle', 0.08, 990, 0.06);
  }

  /** Shield absorbs a Pulse Mine: sparkling bubble-pop and ringing chime. */
  playShieldAbsorb(): void {
    this.tone(1400, 0.12, 'sine', 0.18, 520);
    this.tone(880, 0.45, 'triangle', 0.14, 1760, 0.05);
    this.playNoiseBurst(0.3, 0.22, 2600, 'highpass');
  }

  /** Volt Surge: rapid electric crackle plus a bright rising sweep. */
  playVoltSurge(): void {
    for (let i = 0; i < 7; i++) {
      this.tone(180 + (i % 3) * 140, 0.06, 'sawtooth', 0.1, 320 + i * 90, i * 0.045);
    }
    this.tone(260, 0.75, 'sawtooth', 0.12, 1180, 0.04);
    this.playNoiseBurst(0.65, 0.2, 2200, 'bandpass');
  }

  /** Zarnok plants a Pulse Mine: a metallic thunk and an arming beep. */
  playMineDeploy(): void {
    this.tone(260, 0.12, 'sine', 0.2, 90);
    this.tone(1180, 0.07, 'square', 0.08, undefined, 0.12);
    this.tone(1180, 0.07, 'square', 0.08, undefined, 0.24);
  }

  /** Pulse Mine impact: heavy energy boom plus crackling discharge. */
  playMineHit(): void {
    this.tone(150, 0.85, 'sine', 0.42, 28);
    this.tone(420, 0.45, 'sawtooth', 0.16, 60, 0.02);
    this.playNoiseBurst(0.75, 0.42, 700, 'lowpass');
    for (let i = 0; i < 5; i++) {
      this.tone(900 + (i % 2) * 400, 0.06, 'square', 0.08, 220, 0.08 + i * 0.08);
    }
  }

  /** Energy Blast launch: a bright charging zap that sweeps upward. */
  playEnergyBlast(): void {
    this.tone(320, 0.22, 'sawtooth', 0.13, 1400);
    this.tone(1600, 0.14, 'square', 0.07, 2400, 0.03);
    this.playNoiseBurst(0.16, 0.12, 3200, 'highpass');
  }

  /** Energy Blast impact on an unshielded kart: sharp crack plus a low thump. */
  playBlastHit(): void {
    this.tone(240, 0.4, 'sine', 0.34, 60);
    this.tone(980, 0.18, 'square', 0.12, 220, 0.01);
    this.playNoiseBurst(0.3, 0.3, 1400, 'bandpass');
  }

  /** Earth Shockwave: deep sub sweep with a crackling energy ring. */
  playShockwave(): void {
    this.tone(110, 0.9, 'sine', 0.45, 34);
    this.tone(220, 0.7, 'triangle', 0.2, 55, 0.02);
    this.playNoiseBurst(0.7, 0.35, 900, 'lowpass');
    for (let i = 0; i < 6; i++) {
      this.tone(700 + (i % 3) * 260, 0.08, 'sawtooth', 0.09, 240, 0.05 + i * 0.07);
    }
  }

  /** EMP Nova (R0-Z1K): harsh descending zap with a crackling static burst. */
  playEmpNova(): void {
    this.tone(920, 0.32, 'sawtooth', 0.22, 160, 0.01);
    this.tone(1500, 0.18, 'square', 0.1, 420, 0.05);
    this.playNoiseBurst(0.35, 0.28, 2600, 'highpass');
    for (let i = 0; i < 5; i++) this.tone(600 + (i % 3) * 340, 0.06, 'square', 0.08, 200, 0.06 + i * 0.06);
  }

  /** Ramp launch: a short rising whoosh as the kart leaves the ground. */
  playAirborne(): void {
    this.tone(300, 0.28, 'sine', 0.1, 760);
    this.playNoiseBurst(0.22, 0.1, 1800, 'bandpass');
  }

  /** Boss race intro: a low two-tone alarm with a sub hit. */
  playBossAlarm(): void {
    this.tone(110, 0.5, 'sawtooth', 0.16, 70);
    this.tone(110, 0.5, 'sawtooth', 0.16, 70, 0.55);
    this.tone(55, 0.9, 'sine', 0.22, 38, 0.02);
    this.tone(440, 0.25, 'square', 0.07, 220, 0.3);
  }

  /** Blue Drift Charge Strip entered: bright rising charge blip. */
  playStripCharge(): void {
    this.tone(740, 0.16, 'sine', 0.13, 1180);
    this.tone(1108, 0.2, 'triangle', 0.11, 1480, 0.05);
    this.playNoiseBurst(0.18, 0.08, 3400, 'highpass');
  }

  /** Double Strike locked on: two sharp targeting beeps. */
  playLockOn(): void {
    this.tone(1560, 0.07, 'square', 0.1);
    this.tone(1560, 0.07, 'square', 0.1, undefined, 0.12);
    this.tone(2340, 0.12, 'square', 0.11, undefined, 0.24);
  }

  /** Rocket launch: rushing whoosh with a heavy thump underneath. */
  playRocketLaunch(): void {
    this.playNoiseBurst(0.5, 0.3, 900, 'bandpass');
    this.tone(180, 0.4, 'sawtooth', 0.16, 60);
    this.tone(520, 0.3, 'sawtooth', 0.1, 980, 0.02);
  }

  /** Gravity Flip: a wobbly anti-gravity sweep that drops back with a thump. */
  playGravityFlip(): void {
    this.tone(180, 0.9, 'sine', 0.18, 720);
    this.tone(240, 0.9, 'triangle', 0.1, 960, 0.05);
    this.tone(90, 0.3, 'sine', 0.3, 40, 0.85);
    this.playNoiseBurst(0.5, 0.1, 1400, 'bandpass');
  }

  /** Body Swap: a quick whoosh-and-pop teleporter chirp. */
  playBodySwap(): void {
    this.tone(320, 0.35, 'sine', 0.16, 1240);
    this.tone(1240, 0.3, 'sine', 0.14, 320, 0.12);
    this.playNoiseBurst(0.3, 0.14, 2200, 'bandpass');
  }

  /** Pocket Black Hole: a sucking vacuum sweep into a heavy wobble. */
  playBlackHole(): void {
    this.tone(900, 1.1, 'sawtooth', 0.1, 90);
    this.tone(1200, 1.1, 'sine', 0.12, 140, 0.04);
    this.playNoiseBurst(1.1, 0.16, 600, 'lowpass');
    this.tone(70, 0.5, 'sine', 0.3, 36, 1.0);
  }

  /** Alien Egg: a wet squelch, then a squeaky hatch pop. */
  playEggAttach(): void {
    this.tone(520, 0.22, 'sine', 0.16, 210);
    this.playNoiseBurst(0.2, 0.12, 900, 'bandpass');
  }

  playEggHatch(): void {
    for (let i = 0; i < 4; i++) this.tone(700 + i * 180, 0.09, 'square', 0.09, 1200, i * 0.06);
    this.playNoiseBurst(0.25, 0.14, 1800, 'highpass');
  }

  /** Shrink Ray: a cartoon zap-shrink with a descending twinkle. */
  playShrinkRay(): void {
    this.tone(1500, 0.45, 'sine', 0.14, 240);
    this.tone(1900, 0.4, 'triangle', 0.09, 420, 0.04);
    this.playNoiseBurst(0.3, 0.1, 3000, 'highpass');
  }

  /** UFO Abduction: warbling tractor-beam hum with a rising scoop. */
  playUfo(): void {
    for (let i = 0; i < 6; i++) this.tone(440 + (i % 2) * 220, 0.16, 'sine', 0.1, undefined, i * 0.14);
    this.tone(160, 1.2, 'triangle', 0.12, 520, 0.05);
    this.playNoiseBurst(0.9, 0.08, 1200, 'bandpass');
  }

  /** Clone Decoys: a bright triple shimmer as the copies pop in. */
  playClones(): void {
    [660, 880, 1108].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.1, f * 1.5, i * 0.07));
  }

  /** Rocket impact: deep explosion boom with crackling debris. */
  playRocketHit(): void {
    this.tone(90, 0.9, 'sine', 0.42, 30);
    this.tone(300, 0.5, 'sawtooth', 0.16, 45, 0.02);
    this.playNoiseBurst(0.7, 0.36, 650, 'lowpass');
    for (let i = 0; i < 5; i++) {
      this.tone(700 + (i % 3) * 300, 0.08, 'square', 0.08, 180, 0.06 + i * 0.07);
    }
  }

  /** Shared short filtered noise burst used by the power-up sounds. */
  private playNoiseBurst(duration: number, volume: number, freq: number, type: BiquadFilterType): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + duration + 0.05);
  }

  dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
    }
    this.ctx = null;
    this.master = null;
  }
}
