import { TrackData, wrapIndex } from '../track/trackData';

/**
 * Automatic corner-drift detection (no DRIFT button any more).
 *
 * The game looks ahead along the centreline and, when a real corner is
 * approaching, blends a gentle steering assist towards the corner and signals
 * an automatic drift, so the kart breaks into a drift by itself. On straights
 * there is no curvature ahead, so nothing assists and the kart simply drives
 * on - no drifting on straights, no spin-outs. The player's own steering keeps
 * influencing the line throughout. Blue Drift Charge Strips before corners add
 * extra meter charge on top of the drift charge itself (see driftStrips.ts).
 */

/** How far ahead (samples) the corner scan reaches. */
export const ASSIST_LOOKAHEAD_SAMPLES = 34;
/** Heading change (radians over the scan window) that counts as a corner. */
export const ASSIST_CORNER_THRESHOLD = 0.32;

export interface AssistedDriftInfo {
  /** -1 corner to the left, +1 corner to the right, 0 no corner ahead. */
  cornerSign: number;
  /** 0..1 strength of the upcoming corner. */
  strength: number;
}

/** Signed heading change from `index` over the lookahead window, wrapped to later samples. */
export function cornerAhead(track: TrackData, index: number, lookahead = ASSIST_LOOKAHEAD_SAMPLES): AssistedDriftInfo {
  const n = track.count;
  const h0 = track.headings[wrapIndex(index, n)];
  const h1 = track.headings[wrapIndex(index + lookahead, n)];
  let d = h1 - h0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  // Heading decreases towards track-right (see trackData), so a negative delta is a right corner.
  const strength = Math.min(1, Math.abs(d) / 1.1);
  if (Math.abs(d) < ASSIST_CORNER_THRESHOLD) return { cornerSign: 0, strength: 0 };
  return { cornerSign: d < 0 ? 1 : -1, strength };
}

/**
 * Blends player steering with the corner assist.
 * The player's own steering always keeps influence: assist adds towards the
 * corner, and steering the other way reduces (but does not instantly cancel) it.
 */
export function assistedSteer(playerSteer: number, info: AssistedDriftInfo, autoDriftAllowed: boolean): { steer: number; assisting: boolean } {
  if (!autoDriftAllowed || info.cornerSign === 0 || info.strength <= 0) {
    return { steer: playerSteer, assisting: false };
  }
  const assist = info.cornerSign * (0.45 + 0.4 * info.strength);
  const blended = Math.max(-1, Math.min(1, playerSteer * 0.65 + assist));
  return { steer: blended, assisting: true };
}
