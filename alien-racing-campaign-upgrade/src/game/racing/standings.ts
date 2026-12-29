/**
 * Final classification (pure logic, no rendering).
 *
 * Every race ends with a truthful classification: who came first, in what time, how far
 * back everyone else was, and — for elimination races — the exact order racers were cut.
 *
 * Rules that are deliberately covered by tests:
 *  - a racer who finished the distance always outranks a racer who did not,
 *  - finishers are ordered by total race time, never by a frame-by-frame guess,
 *  - in an elimination race the survivors are ranked by track progress, and every
 *    eliminated racer is placed behind ALL survivors, ordered by how long they lasted
 *    (the last one cut is the best of the casualties),
 *  - the player is never given a position they did not earn: getting cut first means
 *    last place, with the classification showing it.
 */

export type StandingStatus = 'finished' | 'running' | 'eliminated';

/** One racer as the world sees it at classification time. */
export interface StandingInput {
  id: string;
  name: string;
  isPlayer: boolean;
  /** Monotonic track progress score (higher = further). */
  progress: number;
  /** Completed the full distance. */
  finished: boolean;
  /** Total race time in ms (only meaningful when `finished`). */
  timeMs: number | null;
  /** Order the racer finished in (1 = first), 0 when unfinished. */
  finishOrder: number;
  /** Knocked out of an elimination race. */
  eliminated: boolean;
  /** 1-based order the racer was cut (0 when never cut). */
  eliminationOrder: number;
  /** Laps completed when the classification was taken. */
  lapsCompleted?: number;
}

/** One row of the results table as the HUD / results screen shows it. */
export interface StandingRow {
  position: number;
  id: string;
  name: string;
  isPlayer: boolean;
  status: StandingStatus;
  /** Total race time in ms, null when the racer never completed the distance. */
  timeMs: number | null;
  /** Time behind the winner in ms (0 for the winner, null when unknown). */
  gapMs: number | null;
  lapsCompleted: number;
  /** 1-based order the racer was cut in an elimination race (0 = never cut). */
  eliminationOrder: number;
}

export interface StandingsOptions {
  /** 'elimination' changes the ordering rules entirely. */
  kind: string;
  /** Total laps, used for the "how far did they get" line on unfinished racers. */
  totalLaps?: number;
}

/**
 * Builds the classification. The returned array is already in finishing order; the first
 * row is the winner.
 */
export function buildStandings(input: readonly StandingInput[], opts: StandingsOptions): StandingRow[] {
  const elimination = opts.kind === 'elimination';

  const ordered = [...input].sort((a, b) => {
    if (elimination) {
      // Survivors first (by progress), then the eliminated — last one cut ranks highest.
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.eliminated && b.eliminated) {
        if (a.eliminationOrder !== b.eliminationOrder) return b.eliminationOrder - a.eliminationOrder;
        return b.progress - a.progress;
      }
      return b.progress - a.progress;
    }
    // Normal race: finishers by time, then everyone else by progress.
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) {
      const at = a.timeMs ?? Number.POSITIVE_INFINITY;
      const bt = b.timeMs ?? Number.POSITIVE_INFINITY;
      if (at !== bt) return at - bt;
      if (a.finishOrder !== b.finishOrder) return a.finishOrder - b.finishOrder;
    }
    return b.progress - a.progress;
  });

  const winnerMs = ordered.find((r) => r.finished && r.timeMs !== null)?.timeMs ?? null;

  return ordered.map((r, i) => {
    const status: StandingStatus = r.eliminated ? 'eliminated' : r.finished ? 'finished' : 'running';
    let gapMs: number | null = null;
    if (r.finished && r.timeMs !== null && winnerMs !== null) gapMs = Math.max(0, r.timeMs - winnerMs);
    return {
      position: i + 1,
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      status,
      timeMs: r.finished ? r.timeMs : null,
      gapMs,
      lapsCompleted: r.lapsCompleted ?? 0,
      eliminationOrder: r.eliminationOrder,
    };
  });
}

/** Position of one racer in a classification (1-based), or 0 when they are not in it. */
export function positionOf(rows: readonly StandingRow[], id: string): number {
  return rows.find((r) => r.id === id)?.position ?? 0;
}

/** Human line for a row: '1:24.318', '+2.914', 'OUT' or 'LAP 2/3'. */
export function standingResultLabel(row: StandingRow, totalLaps: number, format: (ms: number) => string): string {
  if (row.status === 'eliminated') return 'OUT';
  if (row.timeMs !== null) {
    if (row.position === 1) return format(row.timeMs);
    if (row.gapMs !== null) return `+${format(row.gapMs)}`;
    return format(row.timeMs);
  }
  return `LAP ${Math.min(totalLaps, row.lapsCompleted + 1)}/${totalLaps}`;
}
