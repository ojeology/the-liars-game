import { TrackData, wrapIndex } from '../track/trackData';

/**
 * Button-free drift detection (no DRIFT button any more).
 *
 * The game looks ahead along the centreline only to decide WHEN the player's
 * own steering counts as drift intent: steering into a detected corner makes
 * the kart break into a drift automatically, exactly like pressing an old
 * drift button. The scan never touches the steering itself - with hands off,
 * or steering on a straight, the kart simply drives where the player points
 * it (no auto-steer, no drifting on straights, no spin-outs).
 * Blue Drift Charge Strips before corners add extra meter charge on top of
 * the drift charge itself (see driftStrips.ts).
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
 * Player steering passes through untouched; this only signals drift intent.
 * Drifting engages when the player steers INTO a detected corner (any steer
 * of >= 0.12 towards the corner - the physics drift gate itself then demands
 * the usual minimum steer/speed). Steering away or hands-off never drifts,
 * so the kart can no longer drive itself.
 */
export const DRIFT_INTENT_STEER = 0.12;

export function driftIntent(playerSteer: number, info: AssistedDriftInfo, autoDriftAllowed: boolean): { steer: number; assisting: boolean } {
  const intoCorner = info.cornerSign !== 0 && playerSteer * info.cornerSign >= DRIFT_INTENT_STEER;
  return { steer: playerSteer, assisting: autoDriftAllowed && intoCorner };
}
