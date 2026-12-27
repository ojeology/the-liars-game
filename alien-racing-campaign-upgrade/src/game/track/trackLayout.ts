/**
 * LEVEL 1 - "Nebula Sprint" on the first alien planet.
 *
 * The circuit is defined by control points (x, y, z). The curve is closed and
 * sampled into evenly spaced points by trackData.ts. Index 0 of the sampled
 * track is the start/finish line, which sits on the first control point.
 *
 * Layout summary (clockwise, looking down from above):
 *  - Start/finish straight along +X with a gentle rise.
 *  - Sweeping right-hand bend (long sweeper) on the eastern side.
 *  - Tight hairpin-style bend at the north-east corner.
 *  - Return leg through the infield with a left-right chicane.
 *  - Western climb and a short hill before returning to the grid.
 */
export const TRACK_CONTROL_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-120, 0, 70], // 0  start / finish line
  [-40, 0, 70],
  [40, 0.5, 70],
  [120, 1.5, 70],
  [185, 3, 60], // entry to the long sweeper
  [235, 4, 20],
  [240, 4, -40],
  [205, 3, -95],
  [150, 2, -120],
  [90, 1, -105], // tight bend in
  [55, 0.5, -70], // tight bend apex
  [70, 0, -35], // tight bend out
  [20, 0, -20],
  [-40, 0, -45], // infield chicane entry
  [-120, 0, -55],
  [-190, 0, -30],
  [-225, 1, 10], // western descent
  [-200, 2, 45],
  [-160, 3, 70], // back onto the start straight
];

/** Number of evenly spaced samples along the centreline. */
export const TRACK_SAMPLE_COUNT = 900;

/** Half-width of the asphalt racing surface (road is 2x this wide). */
export const ROAD_HALF_WIDTH = 9;

/** Half-width including the grass/crystal shoulder on each side. */
export const SHOULDER_HALF_WIDTH = 14;

/** Centre-line offset of the barrier walls (inner face is at this value). */
export const WALL_HALF_WIDTH = 15;

/** Barrier wall height above the track surface. */
export const WALL_HEIGHT = 1.6;

/** Fractions of the lap where the two intermediate checkpoints sit. */
export const CHECKPOINT_FRACTIONS: readonly [number, number] = [1 / 3, 2 / 3];
