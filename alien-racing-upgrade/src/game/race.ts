import { CHECKPOINT_COUNT, type Track } from "./track";

export type RaceState = "menu" | "countdown" | "racing" | "finished";

export const TOTAL_LAPS = 3;
export const COUNTDOWN_SECONDS = 3;
export const BEST_LAP_KEY = "alienRacing.bestLap.v1";

export interface RaceEvent {
  type: "countdownTick" | "go" | "lap" | "finalLap" | "finish" | "newBest";
  lap?: number;
  time?: number;
}

export function loadBestLap(): number | null {
  try {
    const raw = window.localStorage.getItem(BEST_LAP_KEY);
    if (!raw) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function saveBestLap(value: number): void {
  try {
    window.localStorage.setItem(BEST_LAP_KEY, String(value));
  } catch {
    /* storage unavailable: best lap simply isn't persisted */
  }
}

/**
 * Three-lap race with checkpoint-ordered lap validation.
 * The track is split into CHECKPOINT_COUNT zones; zone 0 contains the finish line.
 * A lap only counts when every zone was visited in order and the line is crossed forwards.
 */
export class RaceManager {
  state: RaceState = "menu";
  countdown = 0;
  lap = 1;
  raceTime = 0;
  lapStartTime = 0;
  lapTimes: number[] = [];
  bestLap: number | null;
  private nextCheckpoint = 0;
  private lastProgress = 0;
  private lastTick = -1;

  constructor() {
    this.bestLap = loadBestLap();
  }

  get currentLapTime(): number {
    return this.state === "racing" ? this.raceTime - this.lapStartTime : 0;
  }

  get lastLap(): number | null {
    return this.lapTimes.length ? this.lapTimes[this.lapTimes.length - 1] : null;
  }

  beginCountdown(): void {
    this.state = "countdown";
    this.countdown = COUNTDOWN_SECONDS;
    this.lap = 1;
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.lapTimes = [];
    this.nextCheckpoint = 0;
    this.lastTick = -1;
  }

  toMenu(): void {
    this.state = "menu";
  }

  /** Progress = 0..1 position along the lap. */
  update(dt: number, progress: number, track: Track, events: RaceEvent[]): void {
    if (this.state === "countdown") {
      this.countdown -= dt;
      const tick = Math.ceil(this.countdown);
      if (tick !== this.lastTick && tick > 0) {
        this.lastTick = tick;
        events.push({ type: "countdownTick" });
      }
      if (this.countdown <= 0) {
        this.state = "racing";
        this.lastProgress = progress;
        events.push({ type: "go" });
      }
      return;
    }
    if (this.state !== "racing") return;

    this.raceTime += dt;
    const zone = Math.min(CHECKPOINT_COUNT - 1, Math.floor(progress * CHECKPOINT_COUNT));
    const wrappedForward = this.lastProgress > 0.9 && progress < 0.1;
    const wrappedBackward = this.lastProgress < 0.1 && progress > 0.9;

    if (wrappedForward) {
      if (this.nextCheckpoint === 0) {
        // Leaving the grid: the first crossing of the line starts lap 1 properly.
        this.nextCheckpoint = 1;
      } else if (this.nextCheckpoint >= CHECKPOINT_COUNT) {
        this.completeLap(track, events);
      }
    } else if (!wrappedBackward && zone === this.nextCheckpoint && zone !== 0) {
      this.nextCheckpoint++;
    }
    this.lastProgress = progress;
  }

  private completeLap(_track: Track, events: RaceEvent[]): void {
    const lapTime = this.raceTime - this.lapStartTime;
    this.lapStartTime = this.raceTime;
    this.lapTimes.push(lapTime);
    let newBest = false;
    if (this.bestLap === null || lapTime < this.bestLap) {
      this.bestLap = lapTime;
      saveBestLap(lapTime);
      newBest = true;
    }
    if (newBest) events.push({ type: "newBest", time: lapTime });
    this.nextCheckpoint = 1;
    if (this.lap >= TOTAL_LAPS) {
      this.state = "finished";
      events.push({ type: "finish", time: this.raceTime });
    } else {
      this.lap++;
      events.push({ type: this.lap === TOTAL_LAPS ? "finalLap" : "lap", lap: this.lap, time: lapTime });
    }
  }
}
