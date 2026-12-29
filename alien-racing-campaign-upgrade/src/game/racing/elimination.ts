/**
 * Elimination race rules (pure logic, no rendering).
 *
 * The final event of every world is an elimination race:
 *  - all racers start together,
 *  - a visible countdown runs; at 0 the racer running LAST is eliminated and the
 *    countdown restarts,
 *  - the race ends when only `finalists` racers are left (3 by default),
 *  - the surviving racers are ranked by their track progress.
 *
 * Fairness rules (deliberate, and covered by tests):
 *  - nobody is eliminated during the first `graceSeconds` of racing (grid settling),
 *  - a checkpoint is skipped when the last two racers are within `tieEpsilon` of each
 *    other on the road, so a scoring wobble can never eliminate someone unfairly,
 *  - the player is never used as a tie-breaker: if the player is in the last place with
 *    a tie, the checkpoint is skipped and the countdown restarts,
 *  - eliminations happen on a checkpoint only, never mid-corner from a single frame.
 */

export interface EliminationEntryState {
  id: string;
  /** Monotonic track progress score in samples (higher = further round the lap). */
  progress: number;
  eliminated: boolean;
  isPlayer: boolean;
}

export interface EliminationConfig {
  /** Seconds between automated eliminations. */
  checkpointSeconds: number;
  /** Survivors required for the race to finish. */
  finalists: number;
  /** Seconds at the start where no elimination can happen. */
  graceSeconds: number;
  /** Progress gap under which two racers count as tied and no elimination happens. */
  tieEpsilon: number;
}

export const DEFAULT_ELIMINATION: EliminationConfig = {
  checkpointSeconds: 20,
  finalists: 3,
  graceSeconds: 4,
  tieEpsilon: 0.35,
};

export interface EliminationTick {
  /** Racers eliminated by this tick (usually 0 or 1). */
  eliminated: string[];
  /** True when this tick was skipped and why (HUD shows the reason). */
  skipped?: 'grace' | 'tie' | 'finished';
  /** True when the race objective is complete (only finalists remain). */
  complete: boolean;
  /** The racer currently in last place and therefore in danger. */
  lastPlaceId: string | null;
}

/**
 * Advances the elimination clock. Called once per simulation step with the live field.
 * Returns what happened so the presentation layer can play warnings and animations.
 */
export class EliminationDirector {
  config: EliminationConfig;
  /** Seconds until the next checkpoint. */
  timeToCheckpoint: number;
  /** Set once the objective is complete. */
  complete = false;
  /** Racers in the order they were eliminated. */
  readonly eliminatedOrder: string[] = [];
  /** Set for ~2 s after a racer is knocked out (HUD dramatises it). */
  lastEliminated: { id: string; age: number } | null = null;
  /** Set when the most recent checkpoint was skipped for fairness. */
  lastSkipReason: 'grace' | 'tie' | null = null;

  constructor(config: Partial<EliminationConfig> = {}) {
    this.config = { ...DEFAULT_ELIMINATION, ...config };
    this.timeToCheckpoint = this.config.checkpointSeconds;
  }

  reset(): void {
    this.timeToCheckpoint = this.config.checkpointSeconds;
    this.complete = false;
    this.eliminatedOrder.length = 0;
    this.lastEliminated = null;
    this.lastSkipReason = null;
  }

  /** Racers still running. */
  static survivors<T extends EliminationEntryState>(entries: readonly T[]): T[] {
    return entries.filter((e) => !e.eliminated);
  }

  /** The racer in last place among the survivors (null when fewer than two remain). */
  static lastPlace<T extends EliminationEntryState>(entries: readonly T[]): T | null {
    const alive = EliminationDirector.survivors(entries);
    if (alive.length < 2) return null;
    let last = alive[0];
    for (const e of alive) if (e.progress < last.progress) last = e;
    return last;
  }

  /**
   * Advances the timer and runs one checkpoint when it expires.
   * `entries` is mutated: the eliminated racer gets `eliminated = true`.
   */
  update<T extends EliminationEntryState>(dt: number, entries: T[], opts: { racing: boolean; raceTime: number }): EliminationTick {
    if (this.complete) return { eliminated: [], complete: true, lastPlaceId: null, skipped: 'finished' };
    if (this.lastEliminated) {
      this.lastEliminated.age += dt;
      if (this.lastEliminated.age > 2.2) this.lastEliminated = null;
    }
    const alive = EliminationDirector.survivors(entries);
    if (alive.length <= this.config.finalists) {
      this.complete = true;
      return { eliminated: [], complete: true, lastPlaceId: null };
    }
    if (!opts.racing) return { eliminated: [], complete: false, lastPlaceId: EliminationDirector.lastPlace(entries)?.id ?? null };

    this.timeToCheckpoint -= dt;
    if (this.timeToCheckpoint > 0) {
      return { eliminated: [], complete: false, lastPlaceId: EliminationDirector.lastPlace(entries)?.id ?? null };
    }

    // Checkpoint reached: decide whether the elimination is fair to apply right now.
    this.timeToCheckpoint += this.config.checkpointSeconds;
    if (opts.raceTime < this.config.graceSeconds) {
      this.lastSkipReason = 'grace';
      return { eliminated: [], complete: false, lastPlaceId: EliminationDirector.lastPlace(entries)?.id ?? null, skipped: 'grace' };
    }
    const last = EliminationDirector.lastPlace(entries);
    if (!last) {
      this.lastSkipReason = 'tie';
      return { eliminated: [], complete: false, lastPlaceId: null, skipped: 'tie' };
    }
    // Tie guard: if the two backmarkers are effectively level, nobody is knocked out.
    let secondLast: T | null = null;
    for (const e of alive) {
      if (e.id === last.id) continue;
      if (!secondLast || e.progress < secondLast.progress) secondLast = e;
    }
    if (secondLast && Math.abs(secondLast.progress - last.progress) <= this.config.tieEpsilon) {
      this.lastSkipReason = 'tie';
      return { eliminated: [], complete: false, lastPlaceId: last.id, skipped: 'tie' };
    }
    this.lastSkipReason = null;
    last.eliminated = true;
    this.eliminatedOrder.push(last.id);
    this.lastEliminated = { id: last.id, age: 0 };
    const remaining = alive.length - 1;
    const complete = remaining <= this.config.finalists;
    if (complete) this.complete = true;
    return { eliminated: [last.id], complete, lastPlaceId: EliminationDirector.lastPlace(entries)?.id ?? null };
  }

  /** Final ranking of the survivors by progress, first place first. */
  static ranking<T extends EliminationEntryState>(entries: readonly T[]): T[] {
    return [...EliminationDirector.survivors(entries)].sort((a, b) => b.progress - a.progress);
  }
}

/** Countdown text for the HUD ('20' -> 'NEXT ELIMINATION IN 20'). */
export function eliminationCountdownLabel(seconds: number): string {
  return `NEXT ELIMINATION IN ${Math.max(0, Math.ceil(seconds))}`;
}
