import { RACE_SETTINGS } from '../config/raceSettings';
import { POWERUP } from '../powerups/powerupTypes';

/** 'intro' = camera introduces the racers; then countdown, racing, finished. */
export type RacePhase = 'ready' | 'intro' | 'countdown' | 'racing' | 'finished';
export type RaceOutcome = 'win' | 'lose' | null;

/** Seconds spent on the grid camera introduction before the countdown. */
export const RACE_INTRO_SECONDS = 4.5;

/** One-shot events the presentation layer can react to. */
export type RaceEvent =
  | { type: 'countdown'; value: number }
  | { type: 'go' }
  | { type: 'cheat' }
  | { type: 'lap'; lapNumber: number; lapMs: number; isBest: boolean }
  | { type: 'finish'; outcome: 'win' | 'lose'; totalMs: number; bestMs: number | null };

export function loadBestLapMs(): number | null {
  try {
    const raw = window.localStorage.getItem(RACE_SETTINGS.best_lap_storage_key);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch { return null; }
}

function saveBestLapMs(ms: number): void {
  try { window.localStorage.setItem(RACE_SETTINGS.best_lap_storage_key, String(Math.round(ms))); } catch { /* unavailable */ }
}

/**
 * Race state machine: ready -> intro -> countdown -> racing -> finished.
 * Timers are seconds internally and reported in milliseconds. Laps and the rival's
 * countdown cheat are configurable per race (tutorial = 2 laps, boss = cheat on).
 */
export class RaceSession {
  phase: RacePhase = 'ready';
  outcome: RaceOutcome = null;
  /** True when the rival's countdown Volt Surge has fired in this race. */
  cheatHappened = false;
  totalLaps: number;
  cheatEnabled: boolean;
  introRemaining = 0;
  countdownRemaining = 0;
  raceTime = 0;
  lapStartTime = 0;
  lapsCompleted = 0;
  lastLapMs: number | null = null;
  bestLapMs: number | null;
  finishTotalMs: number | null = null;
  lapTimes: number[] = [];
  private lastCountdownShown = -1;
  private cheatTriggered = false;

  constructor(totalLaps: number = RACE_SETTINGS.total_laps, cheatEnabled = false) {
    this.totalLaps = totalLaps;
    this.cheatEnabled = cheatEnabled;
    this.bestLapMs = loadBestLapMs();
  }

  /** Starts a new attempt with the grid introduction. Keeps the stored best lap. */
  beginIntro(laps: number = this.totalLaps, cheatEnabled: boolean = this.cheatEnabled): void {
    this.phase = 'intro';
    this.outcome = null;
    this.cheatHappened = false;
    this.cheatTriggered = false;
    this.totalLaps = Math.max(1, Math.floor(laps));
    this.cheatEnabled = cheatEnabled;
    this.introRemaining = RACE_INTRO_SECONDS;
    this.countdownRemaining = RACE_SETTINGS.countdown_seconds;
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.lapsCompleted = 0;
    this.lastLapMs = null;
    this.finishTotalMs = null;
    this.lapTimes = [];
    this.lastCountdownShown = -1;
  }

  beginCountdown(): void {
    this.beginIntro();
    this.introRemaining = 0;
    this.phase = 'countdown';
  }

  toReady(): void {
    this.phase = 'ready';
    this.outcome = null;
    this.countdownRemaining = 0;
    this.introRemaining = 0;
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.lapsCompleted = 0;
    this.lastLapMs = null;
    this.finishTotalMs = null;
    this.lapTimes = [];
  }

  update(dt: number): RaceEvent[] {
    const events: RaceEvent[] = [];
    if (this.phase === 'intro') {
      this.introRemaining -= dt;
      if (this.introRemaining <= 0) this.phase = 'countdown';
    } else if (this.phase === 'countdown') {
      this.countdownRemaining -= dt;
      const shown = Math.ceil(this.countdownRemaining);
      if (this.countdownRemaining > 0 && shown !== this.lastCountdownShown) {
        this.lastCountdownShown = shown;
        events.push({ type: 'countdown', value: shown });
      }
      if (this.cheatEnabled && !this.cheatTriggered && this.countdownRemaining <= POWERUP.cheat_at_remaining && this.countdownRemaining > 0) {
        this.cheatTriggered = true;
        this.cheatHappened = true;
        events.push({ type: 'cheat' });
      }
      if (this.countdownRemaining <= 0) {
        this.phase = 'racing';
        this.raceTime = 0;
        this.lapStartTime = 0;
        events.push({ type: 'go' });
      }
    } else if (this.phase === 'racing') {
      this.raceTime += dt;
    }
    return events;
  }

  currentLapMs(): number {
    return Math.max(0, (this.raceTime - this.lapStartTime) * 1000);
  }

  completeLap(): RaceEvent[] {
    if (this.phase !== 'racing') return [];
    const events: RaceEvent[] = [];
    const lapMs = (this.raceTime - this.lapStartTime) * 1000;
    this.lapStartTime = this.raceTime;
    this.lapsCompleted += 1;
    this.lapTimes.push(lapMs);
    this.lastLapMs = lapMs;
    let isBest = false;
    if (this.bestLapMs === null || lapMs < this.bestLapMs) {
      this.bestLapMs = lapMs;
      isBest = true;
      saveBestLapMs(lapMs);
    }
    events.push({ type: 'lap', lapNumber: this.lapsCompleted, lapMs, isBest });
    if (this.lapsCompleted >= this.totalLaps) events.push(...this.finish('win'));
    return events;
  }

  finish(outcome: 'win' | 'lose'): RaceEvent[] {
    if (this.phase !== 'racing') return [];
    this.phase = 'finished';
    this.outcome = outcome;
    this.finishTotalMs = this.raceTime * 1000;
    return [{ type: 'finish', outcome, totalMs: this.finishTotalMs, bestMs: this.bestLapMs }];
  }

  displayLap(): number {
    return Math.min(this.totalLaps, this.lapsCompleted + 1);
  }
}
