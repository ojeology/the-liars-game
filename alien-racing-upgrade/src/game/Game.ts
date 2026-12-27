import * as THREE from "three";
import { AudioManager } from "./audio";
import { ChaseCamera, type CameraMode } from "./camera";
import { buildEnvironment, type Environment } from "./environment";
import { Effects } from "./effects";
import { InputManager } from "./input";
import { buildKart, type KartModel, type KartMode } from "./kartModel";
import { KartController, type KartInput } from "./physics";
import { COUNTDOWN_SECONDS, RaceManager, type RaceEvent, type RaceState, TOTAL_LAPS } from "./race";
import { GRID_PROGRESS, Track } from "./track";

export interface HudSnapshot {
  state: RaceState;
  countdown: number;
  lap: number;
  totalLaps: number;
  lapTime: number;
  lastLap: number | null;
  bestLap: number | null;
  raceTime: number;
  speedKmh: number;
  nitro: number;
  nitroReady: boolean;
  boosting: boolean;
  drifting: boolean;
  wrongWay: boolean;
  muted: boolean;
  lapTimes: number[];
  newRecord: boolean;
}

export type GameEvent =
  | { type: "toast"; text: string; tone: "info" | "accent" | "record" }
  | { type: "recover" }
  | { type: "error"; message: string };

export const INITIAL_HUD: HudSnapshot = {
  state: "menu",
  countdown: 0,
  lap: 1,
  totalLaps: TOTAL_LAPS,
  lapTime: 0,
  lastLap: null,
  bestLap: null,
  raceTime: 0,
  speedKmh: 0,
  nitro: 0,
  nitroReady: false,
  boosting: false,
  drifting: false,
  wrongWay: false,
  muted: false,
  lapTimes: [],
  newRecord: false,
};

/** Owns the renderer, the simulation, the presentation layers and the main loop. */
export class Game {
  readonly input = new InputManager();
  readonly audio = new AudioManager();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly track = new Track();
  private readonly env: Environment;
  private readonly kartModel: KartModel;
  private readonly effects: Effects;
  private readonly kart = new KartController();
  private readonly race = new RaceManager();
  private readonly cameraRig: ChaseCamera;
  private readonly resizeObs: ResizeObserver | null;
  private readonly inputFrame: KartInput = { steer: 0, drift: false, brake: false, nitro: false };
  private readonly backward = new THREE.Vector3();
  private raf = 0;
  private last = 0;
  private time = 0;
  private hudAcc = 0;
  private hidden = false;
  private disposed = false;
  private started = false;
  private wallHitCooldown = 0;
  private wrongWayTime = 0;
  private wrongWay = false;
  private pitch = 0;
  private finishTimer = 0;
  private previousBest: number | null = null;
  private newRecord = false;

  constructor(
    private readonly container: HTMLElement,
    private readonly onHud: (s: HudSnapshot) => void,
    private readonly onEvent: (e: GameEvent) => void,
  ) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.6 : 2));
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.env = buildEnvironment(this.scene, this.track);
    this.kartModel = buildKart();
    this.scene.add(this.kartModel.root, this.kartModel.shadow);
    this.effects = new Effects(this.scene);
    this.kart.reset(this.track, GRID_PROGRESS);
    this.cameraRig = new ChaseCamera((container.clientWidth || 1) / (container.clientHeight || 1));
    this.cameraRig.snap(this.kart, this.track, "orbit");

    this.input.attach();
    this.resizeObs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => this.resize()) : null;
    this.resizeObs?.observe(container);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.pushHud();
  }

  private onVisibility = () => {
    this.hidden = document.hidden;
    this.last = performance.now();
  };

  start(): void {
    if (this.started || this.disposed) return;
    this.started = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  startRace(): void {
    if (this.disposed) return;
    this.audio.unlock();
    this.audio.playClick();
    this.kart.reset(this.track, GRID_PROGRESS);
    this.race.beginCountdown();
    this.cameraRig.beginSwoop(this.kart);
    this.previousBest = this.race.bestLap;
    this.newRecord = false;
    this.finishTimer = 0;
    this.wrongWay = false;
    this.wrongWayTime = 0;
    this.pushHud();
  }

  toMenu(): void {
    if (this.disposed) return;
    this.audio.unlock();
    this.audio.playClick();
    this.race.toMenu();
    this.kart.reset(this.track, GRID_PROGRESS);
    this.cameraRig.snap(this.kart, this.track, "orbit");
    this.pushHud();
  }

  setMuted(muted: boolean): void {
    this.audio.unlock();
    this.audio.setMuted(muted);
    if (!muted) this.audio.playClick();
    this.pushHud();
  }

  private resize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.cameraRig.camera.aspect = w / h;
    this.cameraRig.camera.updateProjectionMatrix();
  }

  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    if (this.hidden) return;
    try {
      this.update(dt);
    } catch (err) {
      cancelAnimationFrame(this.raf);
      this.disposed = true;
      this.onEvent({ type: "error", message: err instanceof Error ? err.message : String(err) });
    }
  };

  private recover(): void {
    this.kart.recover(this.track);
    this.cameraRig.snap(this.kart, this.track, "chase");
    this.wrongWay = false;
    this.wrongWayTime = 0;
    this.onEvent({ type: "recover" });
  }

  private handleRaceEvent(e: RaceEvent): void {
    switch (e.type) {
      case "countdownTick":
        this.audio.playCountdownTick();
        break;
      case "go":
        this.audio.playGo();
        this.onEvent({ type: "toast", text: "GO!", tone: "accent" });
        break;
      case "lap":
        this.audio.playLap(false);
        this.onEvent({ type: "toast", text: `LAP ${e.lap}  ·  ${formatTime(e.time ?? 0)}`, tone: "info" });
        break;
      case "finalLap":
        this.audio.playLap(true);
        this.onEvent({ type: "toast", text: "FINAL LAP", tone: "accent" });
        break;
      case "newBest":
        if (this.previousBest !== null) this.onEvent({ type: "toast", text: `NEW BEST LAP  ${formatTime(e.time ?? 0)}`, tone: "record" });
        break;
      case "finish":
        this.audio.playFinish();
        this.finishTimer = 0;
        this.newRecord = this.race.bestLap !== null && (this.previousBest === null || this.race.bestLap < this.previousBest);
        break;
    }
  }

  private update(dt: number): void {
    this.time += dt;
    const race = this.race;
    const k = this.kart;
    const st = this.input.state;
    const racing = race.state === "racing";
    const nitroPress = this.input.takeNitro();
    this.inputFrame.steer = st.steer;
    this.inputFrame.drift = st.drift;
    this.inputFrame.brake = st.brake;
    this.inputFrame.nitro = racing && nitroPress;

    k.step(dt, this.inputFrame, this.track, undefined, racing);

    if (this.wallHitCooldown > 0) this.wallHitCooldown -= dt;
    if (k.events.wallHit > 2.5 && this.wallHitCooldown <= 0) {
      this.audio.playWallHit(k.events.wallHit);
      this.effects.wallHit(k.position);
      this.wallHitCooldown = 0.3;
    }
    if (k.events.boostStarted) this.audio.playNitro();
    if (k.events.landed) this.effects.landing(k.position);

    const q = this.track.query(k.position, k.queryIndex);
    const events: RaceEvent[] = [];
    race.update(dt, q.progress, this.track, events);
    for (const e of events) this.handleRaceEvent(e);

    if (racing) {
      if (k.stationaryTime > 3) this.recover();
      const s = this.track.samples[k.queryIndex];
      const along = k.velocity.x * s.tangent.x + k.velocity.z * s.tangent.z;
      this.wrongWayTime = along < -3 ? this.wrongWayTime + dt : 0;
      this.wrongWay = this.wrongWayTime > 1.2;
    } else {
      this.wrongWayTime = 0;
      this.wrongWay = false;
    }
    if (race.state === "finished") this.finishTimer += dt;

    // --- visuals
    const model = this.kartModel;
    const targetPitch = k.grounded ? this.track.pitchAt(q.index) : -0.08;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 6);
    model.root.position.copy(k.position);
    model.root.rotation.set(this.pitch, k.yaw, 0, "YXZ");
    const t = k.telemetry;
    let mode: KartMode = "idle";
    if (race.state === "racing" || (race.state === "finished" && t.speed >= 3)) mode = "race";
    else if (race.state === "finished") mode = "victory";
    else if (race.state === "countdown") mode = "race";
    model.animate(dt, this.time, {
      steer: t.steer,
      drifting: t.drifting,
      driftDir: t.driftDir,
      forwardSpeed: t.forwardSpeed,
      speedRatio: t.speedRatio,
      boosting: t.boosting,
      mode,
    });
    const airH = Math.max(0, k.position.y - q.surfaceY);
    model.shadow.position.set(k.position.x, q.surfaceY + 0.07, k.position.z);
    const sh = Math.max(0.45, 1 - airH * 0.25);
    model.shadow.scale.set(sh, sh, sh);

    this.effects.drift(dt, model.rearWheels, t.drifting && k.grounded && race.state !== "menu", t.speedRatio);
    k.forwardVector(this.backward).multiplyScalar(-1);
    this.effects.boost(dt, model.exhaustTips, t.boosting, this.backward);
    this.effects.update(dt, this.cameraRig.camera.quaternion);

    let camMode: CameraMode = "chase";
    if (race.state === "menu" || (race.state === "finished" && this.finishTimer > 2.2)) camMode = "orbit";
    else if (race.state === "countdown") camMode = "swoop";
    const swoopT = Math.max(0, Math.min(1, 1 - race.countdown / COUNTDOWN_SECONDS));
    this.cameraRig.update(dt, this.time, k, this.track, camMode, swoopT, t.boostFraction);

    this.audio.update(t.speedRatio, t.boosting, t.drifting, race.state !== "menu");

    this.renderer.render(this.scene, this.cameraRig.camera);

    this.hudAcc += dt;
    if (this.hudAcc >= 0.05) {
      this.hudAcc = 0;
      this.pushHud();
    }
  }

  private pushHud(): void {
    if (this.disposed) return;
    const r = this.race;
    const t = this.kart.telemetry;
    this.onHud({
      state: r.state,
      countdown: r.countdown,
      lap: r.lap,
      totalLaps: TOTAL_LAPS,
      lapTime: r.currentLapTime,
      lastLap: r.lastLap,
      bestLap: r.bestLap,
      raceTime: r.raceTime,
      speedKmh: Math.round(t.speed * 3.8),
      nitro: this.kart.nitroMeter,
      nitroReady: t.nitroReady,
      boosting: t.boosting,
      drifting: t.drifting,
      wrongWay: this.wrongWay,
      muted: this.audio.muted,
      lapTimes: r.lapTimes,
      newRecord: this.newRecord,
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.input.detach();
    this.resizeObs?.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.audio.dispose();
    this.env.dispose();
    this.kartModel.dispose();
    this.effects.dispose();
    this.renderer.dispose();
    const canvas = this.renderer.domElement;
    if (canvas.parentElement === this.container) this.container.removeChild(canvas);
  }
}

export function formatTime(t: number | null | undefined): string {
  if (t === null || t === undefined || !Number.isFinite(t)) return "-:--.--";
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}
