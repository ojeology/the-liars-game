import { TrackData, wrapIndex } from '../track/trackData';

/**
 * Automatic corner-drift detection (no DRIFT button) - PLAYER-LED.
 *
 * The game looks ahead along the centreline and, when a real corner is
 * approaching, it only helps steering the PLAYER actually commits into that
 * corner: pressing into the corner amplifies the turn and signals the drift,
 * so corners are easy to drift through without a button. With no player
 * steering (or steering against the corner) there is NO assist and NO drift -
 * holding only the accelerator will not drive the kart for you. On straights
 * there is no curvature ahead, so nothing assists either. Blue Drift Charge
 * Strips before corners add extra meter charge on top of the drift charge
 * itself (see driftStrips.ts).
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

/** Player steering below this (signed towards the corner) is not "intent". */
export const ASSIST_INTENT_DEADZONE = 0.12;
/** Intent at/above this gives the assist nudge its full strength. */
export const ASSIST_FULL_INTENT = 0.5;

/**
 * Blends player steering with the corner assist - but ONLY when the player is
 * steering INTO the corner. The assist follows and amplifies committed player
 * input (never replaces it); zero or counter steering drives exactly as asked.
 */
export function assistedSteer(playerSteer: number, info: AssistedDriftInfo, autoDriftAllowed: boolean): { steer: number; assisting: boolean } {
  if (!autoDriftAllowed || info.cornerSign === 0 || info.strength <= 0) {
    return { steer: playerSteer, assisting: false };
  }
  const intent = playerSteer * info.cornerSign; // > 0 only when turning INTO the corner
  if (intent <= ASSIST_INTENT_DEADZONE) {
    return { steer: playerSteer, assisting: false }; // hands-off / wrong-way: the kart obeys the player, not the track
  }
  const commit = Math.min(1, (intent - ASSIST_INTENT_DEADZONE) / (ASSIST_FULL_INTENT - ASSIST_INTENT_DEADZONE));
  const nudge = info.cornerSign * (0.18 + 0.3 * info.strength) * commit;
  return { steer: Math.max(-1, Math.min(1, playerSteer + nudge)), assisting: true };
}
