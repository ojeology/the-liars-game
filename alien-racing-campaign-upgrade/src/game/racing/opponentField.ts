import { TrackData, wrapIndex } from '../track/trackData';
import { LapTracker } from './lapTracker';
import { OtherRacer, RivalRacer } from './rivalRacer';
import type { OpponentSpec } from '../campaign/campaignData';
import { OBSTACLE_SPECS, type ObstacleSpec } from '../track/obstacleSpecs';

/**
 * Multi-opponent field for qualifying races (pure racing logic, no rendering).
 * Every opponent is a real racer: it follows the track, brakes for corners, steers
 * around obstacles and traffic, can crash and recovers, and completes timed laps.
 * Opponents start AHEAD of the player on the grid, so overtaking is required.
 */
export interface OpponentEntry {
  spec: OpponentSpec;
  racer: RivalRacer;
  lap: LapTracker;
  lapsDone: number;
  finished: boolean;
  finishTime: number;
  finishOrder: number;
  gridIndex: number;
}

/**
 * Qualifying grid layout. The human starts last (a challenger), behind the whole field, and
 * everyone starts behind the finish line. `QUALIFIER_HERO_GRID_OFFSET` is how many samples
 * before the line the player's grid slot is; opponents sit 5..21 samples ahead of that.
 */
export const QUALIFIER_HERO_GRID_OFFSET = 26;
export const OPPONENT_GRID_OFFSETS: readonly number[] = [5, 9, 13, 17, 21];
export const OPPONENT_GRID_LANES: readonly number[] = [2.8, -2.8, 0, 2.8, -2.8];

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class OpponentField {
  entries: OpponentEntry[] = [];
  private finishCounter = 0;
  private specSource: OpponentSpec[] = [];

  constructor(private readonly track: TrackData, private readonly obstacles: readonly ObstacleSpec[] = OBSTACLE_SPECS) {}

  /** Removes all opponents (tutorial / boss race). */
  clear(): void {
    this.entries = [];
    this.specSource = [];
    this.finishCounter = 0;
  }

  /**
   * Builds the field for a race. Opponents are placed ahead of the player on the grid.
   * @param seed deterministic per race attempt so AI behaviour is reproducible in tests
   */
  build(opponents: OpponentSpec[], gridIndex: number, seed = 1337): void {
    this.clear();
    this.specSource = opponents;
    const rng = mulberry(seed);
    const count = this.track.count;
    opponents.forEach((spec, i) => {
      const wanted = OPPONENT_GRID_OFFSETS[i % OPPONENT_GRID_OFFSETS.length] + Math.floor(i / OPPONENT_GRID_OFFSETS.length) * 4;
      // Never place a racer over the finish line: clamp to the last grid slot behind it.
      const offset = Math.min(wanted, count - gridIndex - 1);
      const startIndex = wrapIndex(gridIndex + offset, count);
      const lane = OPPONENT_GRID_LANES[i % OPPONENT_GRID_LANES.length];
      const racer = new RivalRacer(this.track, {
        startIndex, racingLine: lane, random: rng,
        topSpeed: spec.stats.topSpeed, cornerGrip: spec.stats.cornerGrip, obstacles: this.obstacles,
        obstacleAwareness: spec.stats.awareness, maxClean: spec.stats.maxClean,
        // Regular rivals are not artificially slowed while ahead (no rubber-band teleports).
        easeOffFrom: 70, easeOffFull: 240, easeOffStrength: 0.9,
      });
      const lap = new LapTracker(this.track, startIndex, count - startIndex);
      this.entries.push({ spec, racer, lap, lapsDone: 0, finished: false, finishTime: 0, finishOrder: 0, gridIndex: startIndex });
    });
    this.finishCounter = 0;
  }

  /** Index of the next racer to finish (1-based), increments as opponents complete their laps. */
  private nextOrder(): number {
    this.finishCounter += 1;
    return this.finishCounter;
  }

  /**
   * Advances every opponent. `othersFor(entry)` returns the world positions of all other racers
   * (hero + other opponents) so they can steer around traffic and overtake.
   */
  update(dt: number, racing: boolean, totalLaps: number, raceTime: number, playerProgress: number, othersFor: (excludeIndex: number) => OtherRacer[]): { newlyFinished: OpponentEntry[] } {
    const newlyFinished: OpponentEntry[] = [];
    const entries = this.entries;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const lead = (this.progressOf(e) - playerProgress) * this.track.spacing;
      e.racer.update(dt, racing, 1, lead, othersFor(i));
      if (!racing) continue;
      if (!e.finished) {
        if (e.lap.update(e.racer.index).lapCompleted) {
          e.lapsDone += 1;
          if (e.lapsDone >= totalLaps) {
            e.finished = true;
            e.finishTime = raceTime;
            e.finishOrder = this.nextOrder();
            newlyFinished.push(e);
          }
        }
      }
      // Finished racers keep driving (no more laps counted) so the scene stays alive.
    }
    return { newlyFinished };
  }

  /** Comparable progress score in samples (finished racers always rank above unfinished ones). */
  progressOf(e: OpponentEntry): number {
    if (e.finished) return this.track.count * 1000 - e.finishOrder;
    return e.lap.getProgress();
  }

  /** Live standings progress for a racer's position calculation (finished racers included). */
  scoreboard(): Array<{ x: number; z: number; heading: number; progress: number; spec: OpponentSpec; finished: boolean }> {
    return this.entries.map((e) => ({
      x: e.racer.state.x, z: e.racer.state.z, heading: e.racer.state.heading,
      progress: this.progressOf(e), spec: e.spec, finished: e.finished,
    }));
  }

  get count(): number {
    return this.entries.length;
  }

  /** World positions of other racers for the traffic-awareness list. */
  static others(list: Array<{ x: number; z: number; speed: number }>, exclude: number): OtherRacer[] {
    const out: OtherRacer[] = [];
    for (let i = 0; i < list.length; i++) if (i !== exclude) out.push(list[i]);
    return out;
  }

  /** Specs used to build this field (diagnostics). */
  get specs(): OpponentSpec[] {
    return this.specSource;
  }
}
