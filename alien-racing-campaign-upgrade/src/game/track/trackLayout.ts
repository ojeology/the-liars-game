/**
 * Circuit layouts. Every layout is a closed Catmull-Rom loop sampled into the
 * same 900 centreline samples (see trackData.ts), so the sample-keyed systems
 * (zones, obstacles, checkpoints, ramps) work unchanged on every circuit —
 * each layout just bends the loop into a different shape with its own corner
 * furniture (boost pads, chevron boards, drift strips) and apex-cut shortcuts.
 *
 *  - 'ridge'    "Nebula Sprint"      — the original Robot Territory loop (tutorial + training).
 *  - 'serpent'  "Ember Serpent"      — tighter, twistier lap with a stadium bowl.
 *  - 'serpent-m' "Ember Serpent MIRRORED" — same lap flipped: every corner runs the other way.
 *  - 'grand'    "Grand Circuit"      — big flowing GP lap: long sweepers, tall climb, fast descent.
 *
 * Index 0 of the sampled track is the start/finish line.
 */
export type TrackLayoutId = 'ridge' | 'serpent' | 'serpent-m' | 'grand';

/** An apex-cut shortcut: a raised slab on the inside of a corner with a boost pad on it. */
export interface ApexCutSpec {
  /** Centreline sample of the corner apex. */
  centreSample: number;
  /** Length of the slab along the centreline, in samples. */
  spanSamples: number;
  /** Lateral sign of the inside of the corner (+1 = track-right, -1 = track-left). */
  side: 1 | -1;
}

export interface LayoutDriftStrip {
  id: string;
  startSample: number;
  lengthSamples: number;
}

export interface ChevronSpec {
  sample: number;
  side: 'left' | 'right';
  count: number;
}

export interface TrackLayoutDef {
  id: TrackLayoutId;
  name: string;
  controlPoints: ReadonlyArray<readonly [number, number, number]>;
  boostPads: readonly number[];
  chevrons: ReadonlyArray<ChevronSpec>;
  driftStrips: readonly LayoutDriftStrip[];
  apexCuts: readonly ApexCutSpec[];
}

/** "Nebula Sprint" — the original loop (unchanged). */
const RIDGE_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-120, 0, 70], // 0  start / finish line
  [-40, 0, 70],
  [40, 0.5, 70],
  [120, 1.5, 70],
  [185, 4, 60], // entry to the long sweeper (raised banking)
  [235, 6, 20],
  [240, 6, -40],
  [205, 4.5, -95],
  [150, 3, -120],
  [90, 1.5, -105], // tight bend in
  [55, 0.5, -70], // tight bend apex
  [70, 0, -35], // tight bend out
  [20, 0, -20],
  [-40, 0, -45], // infield chicane entry
  [-120, 0, -55],
  [-190, 0.5, -30],
  [-225, 3, 10], // western climb (elevated section)
  [-200, 4.5, 45],
  [-160, 5, 70], // elevated approach back onto the start straight
];

/** "Ember Serpent" — tighter lap: east sweeper, bottom kink, tight infield kink, stadium bowl. */
const SERPENT_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-130, 0, 80],
  [-45, 0, 80],
  [40, 0.5, 80],
  [115, 1, 76],
  [180, 2, 55],
  [222, 3, 8],
  [228, 4, -52],
  [190, 4, -105],
  [135, 3, -128],
  [85, 2, -124],
  [45, 1.5, -112],
  [25, 1, -85],
  [38, 0.5, -55], // tight infield kink apex
  [0, 0.2, -38],
  [-45, 0, -52],
  [-110, 0.5, -40],
  [-175, 1, -15],
  [-210, 1.5, 25], // stadium bowl
  [-185, 2, 62],
  [-140, 1, 80],
];

/** "Grand Circuit" — big flowing lap: long sweepers, a tall climb, esses and a fast descent. */
const GRAND_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-170, 0, 90],
  [-70, 0, 90],
  [30, 1, 90],
  [130, 2, 88],
  [215, 3, 70],
  [280, 5, 15],
  [295, 7, -65],
  [245, 8, -130],
  [165, 9, -152],
  [95, 10, -125],
  [55, 7, -65],
  [88, 4, -18], // esses kink
  [55, 2, 18],
  [-15, 1, 32],
  [-105, 2, 58],
  [-175, 3, 62],
  [-230, 2, 48],
  [-252, 1, 68], // western bowl
  [-232, 0.5, 98],
];

const BASE_PADS: readonly number[] = [220, 530, 760];

export const TRACK_LAYOUTS: Record<TrackLayoutId, TrackLayoutDef> = {
  ridge: {
    id: 'ridge',
    name: 'Nebula Sprint',
    controlPoints: RIDGE_POINTS,
    boostPads: BASE_PADS,
    chevrons: [
      { sample: 240, side: 'left', count: 3 }, // Long sweeper mid-apex
      { sample: 440, side: 'left', count: 4 }, // Tight hairpin apex
      { sample: 615, side: 'right', count: 3 }, // Infield chicane
      { sample: 820, side: 'left', count: 3 }, // Western turn back to grid
    ],
    driftStrips: [
      { id: 'strip-sweeper', startSample: 198, lengthSamples: 18 },
      { id: 'strip-hairpin', startSample: 400, lengthSamples: 18 },
      { id: 'strip-chicane', startSample: 552, lengthSamples: 18 },
      { id: 'strip-climb', startSample: 728, lengthSamples: 16 },
      { id: 'strip-west', startSample: 778, lengthSamples: 18 },
    ],
    apexCuts: [
      { centreSample: 546, spanSamples: 36, side: 1 }, // tight bend apex (inside right)
      { centreSample: 799, spanSamples: 30, side: -1 }, // western climb turn (inside left)
    ],
  },
  serpent: {
    id: 'serpent',
    name: 'Ember Serpent',
    controlPoints: SERPENT_POINTS,
    boostPads: BASE_PADS,
    chevrons: [
      { sample: 355, side: 'right', count: 3 }, // east sweeper exit
      { sample: 588, side: 'left', count: 4 }, // tight infield kink
      { sample: 815, side: 'right', count: 3 }, // stadium bowl
    ],
    driftStrips: [
      { id: 'strip-sweeper', startSample: 312, lengthSamples: 18 },
      { id: 'strip-bottom', startSample: 488, lengthSamples: 18 },
      { id: 'strip-kink', startSample: 545, lengthSamples: 18 },
      { id: 'strip-bowl', startSample: 772, lengthSamples: 18 },
    ],
    apexCuts: [
      { centreSample: 588, spanSamples: 36, side: 1 },
      { centreSample: 815, spanSamples: 30, side: -1 },
    ],
  },
  'serpent-m': {
    id: 'serpent-m',
    name: 'Ember Serpent (Mirrored)',
    // Same lap with every corner flipped: z mirrored, circulation reversed.
    controlPoints: SERPENT_POINTS.map(([x, y, z]) => [x, y, -z] as const),
    boostPads: BASE_PADS,
    chevrons: [
      { sample: 355, side: 'left', count: 3 },
      { sample: 588, side: 'right', count: 4 },
      { sample: 815, side: 'left', count: 3 },
    ],
    driftStrips: [
      { id: 'strip-sweeper', startSample: 312, lengthSamples: 18 },
      { id: 'strip-bottom', startSample: 488, lengthSamples: 18 },
      { id: 'strip-kink', startSample: 545, lengthSamples: 18 },
      { id: 'strip-bowl', startSample: 772, lengthSamples: 18 },
    ],
    apexCuts: [
      { centreSample: 588, spanSamples: 36, side: -1 },
      { centreSample: 815, spanSamples: 30, side: 1 },
    ],
  },
  grand: {
    id: 'grand',
    name: 'Grand Circuit',
    controlPoints: GRAND_POINTS,
    boostPads: BASE_PADS,
    chevrons: [
      { sample: 551, side: 'right', count: 3 }, // descent into the esses
      { sample: 597, side: 'left', count: 4 }, // esses kink
      { sample: 834, side: 'right', count: 3 }, // western bowl
    ],
    driftStrips: [
      { id: 'strip-sweeper', startSample: 313, lengthSamples: 18 },
      { id: 'strip-descent', startSample: 508, lengthSamples: 18 },
      { id: 'strip-esses', startSample: 554, lengthSamples: 18 },
      { id: 'strip-bowl', startSample: 790, lengthSamples: 18 },
    ],
    apexCuts: [
      { centreSample: 597, spanSamples: 32, side: 1 },
      { centreSample: 834, spanSamples: 30, side: -1 },
    ],
  },
};

/** Original circuit points (kept for compatibility; identical to the 'ridge' layout). */
export const TRACK_CONTROL_POINTS = RIDGE_POINTS;

/** A jump ramp on the centreline: rises over `length` samples to `height`, then drops at the lip. */
export interface RampSpec {
  /** First centreline sample of the ramp. */
  startSample: number;
  /** Rising length in samples. */
  length: number;
  /** Height of the lip above the base curve. */
  height: number;
}

/**
 * Launch ramps carved into the sampled elevation profile (see trackData.ts).
 * Landing zones are deliberately free of obstacles, gates and boost pads.
 */
export const RAMP_SPECS: readonly RampSpec[] = [
  { startSample: 148, length: 11, height: 2.4 },
  { startSample: 452, length: 11, height: 2.9 },
  { startSample: 690, length: 12, height: 2.3 },
];

/** Number of evenly spaced samples along the centreline (same for every layout). */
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
