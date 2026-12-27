import { wrapIndex } from '../track/trackData';

/**
 * Blue Drift Charge Strips: glowing road strips laid across the racing line on
 * the approach to corners. Driving over one charges the drift/nitro meter
 * (visible HUD increase, blue energy flowing into the vehicle); the kart then
 * drifts the corner AUTOMATICALLY - there is no DRIFT button any more.
 * AI racers collect from the same strips under the same rules.
 */
export interface DriftStripSpec {
  id: string;
  /** First centreline sample of the strip. */
  startSample: number;
  /** Strip length in samples (wide enough to collect without pixel-perfect driving). */
  lengthSamples: number;
}

/** Strip placements: approaches to the sweeper, the hairpin, the chicane, the
 *  elevated western climb and the final western turn back to the grid. */
export const DRIFT_STRIP_SPECS: readonly DriftStripSpec[] = [
  { id: 'strip-sweeper', startSample: 198, lengthSamples: 18 },
  { id: 'strip-hairpin', startSample: 400, lengthSamples: 18 },
  { id: 'strip-chicane', startSample: 552, lengthSamples: 18 },
  { id: 'strip-climb', startSample: 728, lengthSamples: 16 },
  { id: 'strip-west', startSample: 778, lengthSamples: 18 },
];

/** Drift-meter charge per second while driving over a strip. */
export const DRIFT_STRIP_CHARGE_RATE = 0.28;

/** True when centreline sample `index` lies inside any drift strip (wrap-aware). */
export function stripAtIndex(trackCount: number, index: number, specs: readonly DriftStripSpec[] = DRIFT_STRIP_SPECS): boolean {
  const i = wrapIndex(index, trackCount);
  for (const spec of specs) {
    const start = wrapIndex(spec.startSample, trackCount);
    const offset = wrapIndex(i - start, trackCount);
    if (offset < spec.lengthSamples) return true;
  }
  return false;
}
