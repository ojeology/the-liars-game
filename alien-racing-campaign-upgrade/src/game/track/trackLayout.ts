/**
 * Circuit layouts. Every layout is a closed Catmull-Rom loop sampled into the
 * same 900 centreline samples (see trackData.ts), so the sample-keyed systems
 * (zones, obstacles, checkpoints, ramps) work unchanged on every circuit —
 * each layout just bends the loop into a different shape with its own corner
 * furniture (nitro canisters, chevron boards, drift strips) and apex-cut shortcuts.
 *
 *  - 'ridge'    "Nebula Sprint"      — the original Robot Territory loop (tutorial + training).
 *  - 'serpent'  "Ember Serpent"      — tighter, twistier lap with a stadium bowl.
 *  - 'serpent-m' "Ember Serpent MIRRORED" — same lap flipped: every corner runs the other way.
 *  - 'grand'    "Grand Circuit"      — big flowing GP lap: long sweepers, tall climb, fast descent.
 *
 * Index 0 of the sampled track is the start/finish line.
 */
import type { ObstacleSpec } from './obstacleSpecs';
import { planCircuit } from './layoutPlanner';

export type TrackLayoutId =
  | 'ridge' | 'serpent' | 'serpent-m' | 'grand'
  // seven-world campaign circuits
  | 'ironworks' | 'verdant-coil' | 'caldera' | 'glacier' | 'dunes' | 'abyss' | 'station-ring';

/** An apex-cut shortcut: a raised slab on the inside of a corner with a nitro canister on it. */
export interface ApexCutSpec {
  /** Centreline sample of the corner apex. */
  centreSample: number;
  /** Length of the slab along the centreline, in samples. */
  spanSamples: number;
  /** Lateral sign of the inside of the corner (+1 = track-right, -1 = track-left). */
  side: 1 | -1;
  /** Sign text painted at the shortcut entrance ("FOUNDRY CUT"). */
  name?: string;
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
  nitroPickups: readonly number[];
  chevrons: ReadonlyArray<ChevronSpec>;
  driftStrips: readonly LayoutDriftStrip[];
  apexCuts: readonly ApexCutSpec[];
  /** Rocks/crates for this circuit: placed on straights and corner entries, clear of pads, strips, cuts and ramp landings. */
  obstacles: readonly ObstacleSpec[];
  /** Jump ramps for this circuit: only on sustained straights, so launches always land on the road. */
  ramps: readonly RampSpec[];
}

/** "Nebula Sprint" — the original loop (unchanged). */
const RIDGE_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-120, 0, 70], // 0  start / finish line
  [-40, 0, 70],
  [40, 1.4, 70],
  [120, 4.2, 70],
  [185, 11.2, 60], // entry to the long sweeper (raised banking)
  [235, 16.8, 20],
  [240, 16.8, -40],
  [205, 12.6, -95],
  [150, 8.4, -120],
  [90, 4.2, -105], // tight bend in
  [55, 1.4, -70], // tight bend apex
  [70, 0, -35], // tight bend out
  [20, 0, -20],
  [-40, 0, -45], // infield chicane entry
  [-120, 0, -55],
  [-190, 1.4, -30],
  [-225, 8.4, 10], // western climb (elevated section)
  [-200, 12.6, 45],
  [-160, 14, 70], // elevated approach back onto the start straight
];

/** "Ember Serpent" — tighter lap: east sweeper, bottom kink, tight infield kink, stadium bowl. */
const SERPENT_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-130, 0, 80],
  [-45, 0, 80],
  [40, 1.6, 80],
  [115, 3.2, 76],
  [180, 6.4, 55],
  [222, 9.6, 8],
  [228, 12.8, -52],
  [190, 12.8, -105],
  [135, 9.6, -128],
  [85, 6.4, -124],
  [45, 4.8, -112],
  [25, 3.2, -85],
  [38, 1.6, -55], // tight infield kink apex
  [0, 0.6, -38],
  [-45, 0, -52],
  [-110, 1.6, -40],
  [-175, 3.2, -15],
  [-210, 4.8, 25], // stadium bowl
  [-185, 6.4, 62],
  [-140, 3.2, 80],
];

/** "Grand Circuit" — big flowing lap: long sweepers, a tall climb, esses and a fast descent. */
const GRAND_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-170, 0, 90],
  [-70, 0, 90],
  [30, 3.2, 90],
  [130, 6.4, 88],
  [215, 9.6, 70],
  [280, 16, 15],
  [295, 22.4, -65],
  [245, 25.6, -130],
  [165, 28.8, -152],
  [95, 32, -125],
  [55, 22.4, -65],
  [88, 12.8, -18], // esses kink
  [55, 6.4, 18],
  [-15, 3.2, 32],
  [-105, 6.4, 58],
  [-175, 9.6, 62],
  [-230, 6.4, 48],
  [-252, 3.2, 68], // western bowl
  [-232, 1.6, 98],
];

const BASE_PADS: readonly number[] = [220, 530, 760];


// ---------------------------------------------------------------- seven-world circuits
// Every campaign world gets its own silhouette. Heights, corner tightness and the
// number of sweepers differ per world so the layouts feel distinct to drive, not just
// to look at; the corner furniture is derived by layoutPlanner.planCircuit so every
// invariant (ramps only on straights, cuts only on inside apexes, ...) still holds.

/** Robot Territory — "Foundry Loop": long industrial straights, hard 90° corners. */
const IRONWORKS_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-150, 0, 80],
  [-50, 0, 80],
  [50, 1.6, 78],
  [140, 3.2, 60],
  [200, 6.4, 10],
  [205, 8.0, -50],
  [160, 9.6, -95],
  [80, 9.6, -100],
  [20, 6.4, -78],
  [-25, 3.2, -40],
  [-90, 3.2, -35],
  [-150, 6.4, -55],
  [-195, 9.6, -20],
  [-200, 6.4, 40],
  [-175, 3.2, 78],
];

/** Alien Jungle — "Verdant Coil": tight switchbacks through the canopy. */
const VERDANT_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-120, 0, 60],
  [-30, 0.8, 66],
  [55, 2.4, 58],
  [95, 4.0, 20],
  [88, 5.6, -25],
  [40, 6.4, -55],
  [-20, 5.6, -50],
  [-55, 3.2, -20],
  [-95, 1.6, -5],
  [-140, 1.6, -25],
  [-175, 3.2, -70],
  [-160, 5.6, -120],
  [-95, 6.4, -130],
  [-40, 4.0, -105],
  [-25, 1.6, -60],
  [-60, 0, -20],
  [-105, 0, 15],
];

/** Volcanic Planet — "Caldera Rim": a climbing rim with a fast descent and a lava gorge. */
const CALDERA_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-160, 0, 70],
  [-60, 1.6, 72],
  [40, 6.4, 70],
  [120, 14.4, 55],
  [175, 24.0, 10],
  [180, 33.6, -55],
  [130, 42.4, -105],
  [45, 47.2, -115],
  [-30, 44.0, -95],
  [-80, 36.0, -55],
  [-95, 26.4, -5],
  [-70, 16.0, 38],
  [-105, 8.0, 68],
  [-160, 3.2, 88],
];

/** Frozen World — "Glacier Run": smooth, wide, very fast sweepers with one hairpin. */
const GLACIER_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-180, 0, 60],
  [-70, 0, 62],
  [40, 0.8, 60],
  [150, 2.4, 45],
  [235, 5.6, -5],
  [250, 9.6, -80],
  [200, 13.6, -140],
  [110, 15.2, -160],
  [35, 13.6, -140],
  [-5, 9.6, -90],
  [-45, 6.4, -50],
  [-110, 4.0, -40],
  [-170, 2.4, -15],
  [-215, 0.8, 30],
];

/** Desert Wasteland — "Dune Sea": wide sandy curves, one long canyon straight. */
const DUNES_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-150, 0, 90],
  [-40, 1.6, 92],
  [70, 4.0, 88],
  [165, 7.2, 65],
  [215, 9.6, 10],
  [200, 11.2, -55],
  [140, 11.2, -95],
  [55, 9.6, -100],
  [-10, 7.2, -75],
  [-45, 4.0, -35],
  [-110, 3.2, -22],
  [-180, 4.8, -45],
  [-225, 6.4, -5],
  [-215, 3.2, 55],
];

/** Ocean Planet — "Trench Run": long, flowing, deep-sea curves at depth pressure. */
const ABYSS_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-170, 0, 75],
  [-60, 1.6, 78],
  [50, 4.0, 74],
  [145, 8.0, 55],
  [205, 12.8, 5],
  [215, 16.8, -60],
  [165, 19.2, -115],
  [80, 19.2, -135],
  [10, 16.0, -115],
  [-35, 11.2, -75],
  [-90, 8.0, -55],
  [-155, 5.6, -60],
  [-205, 3.2, -20],
  [-200, 1.6, 40],
];

/** Cosmic Frontier — "Station Ring": banked ring around the orbital station. */
const STATION_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  [-190, 0, 55],
  [-90, 2.4, 62],
  [10, 6.4, 60],
  [105, 11.2, 45],
  [175, 17.6, 5],
  [185, 24.0, -60],
  [140, 30.4, -110],
  [55, 34.4, -125],
  [-15, 32.0, -105],
  [-60, 26.4, -65],
  [-95, 20.0, -25],
  [-150, 14.4, -5],
  [-215, 9.6, -25],
  [-245, 4.8, -85],
  [-215, 1.6, -25],
];

/** Plans are derived, never hand-tuned: one call per circuit, one shortcut count each. */
const IRONWORKS_PLAN = planCircuit(IRONWORKS_POINTS, { shortcuts: 2, shortcutName: 'FOUNDRY CUT', crateBias: 0.75, rampHeight: [2.6, 3.2] });
const VERDANT_PLAN = planCircuit(VERDANT_POINTS, { shortcuts: 3, shortcutName: 'JUNGLE LINE', crateBias: 0.1, rampHeight: [3.2, 4.0] });
const CALDERA_PLAN = planCircuit(CALDERA_POINTS, { shortcuts: 2, shortcutName: 'MAGMA VENT', crateBias: 0.25, rampHeight: [3.6, 4.4] });
const GLACIER_PLAN = planCircuit(GLACIER_POINTS, { shortcuts: 2, shortcutName: 'ICE TUNNEL', crateBias: 0.2, rampHeight: [2.4, 3.0] });
const DUNES_PLAN = planCircuit(DUNES_POINTS, { shortcuts: 2, shortcutName: 'CANYON GAP', crateBias: 0.3, rampHeight: [3.0, 3.8] });
const ABYSS_PLAN = planCircuit(ABYSS_POINTS, { shortcuts: 2, shortcutName: 'TRENCH RUN', crateBias: 0.15, rampHeight: [2.8, 3.4] });
const STATION_PLAN = planCircuit(STATION_POINTS, { shortcuts: 3, shortcutName: 'STATION CUT', crateBias: 0.6, rampHeight: [3.4, 4.2] });

/** Rounds the planned furniture into a layout definition. */
function plannedLayout(
  id: TrackLayoutId, name: string,
  controlPoints: ReadonlyArray<readonly [number, number, number]>,
  plan: ReturnType<typeof planCircuit>,
): TrackLayoutDef {
  return { id, name, controlPoints, ...plan };
}

const CAMPAIGN_LAYOUTS: Record<string, TrackLayoutDef> = {
  ironworks: plannedLayout('ironworks', 'Foundry Loop', IRONWORKS_POINTS, IRONWORKS_PLAN),
  'verdant-coil': plannedLayout('verdant-coil', 'Verdant Coil', VERDANT_POINTS, VERDANT_PLAN),
  caldera: plannedLayout('caldera', 'Caldera Rim', CALDERA_POINTS, CALDERA_PLAN),
  glacier: plannedLayout('glacier', 'Glacier Run', GLACIER_POINTS, GLACIER_PLAN),
  dunes: plannedLayout('dunes', 'Dune Sea', DUNES_POINTS, DUNES_PLAN),
  abyss: plannedLayout('abyss', 'Trench Run', ABYSS_POINTS, ABYSS_PLAN),
  'station-ring': plannedLayout('station-ring', 'Station Ring', STATION_POINTS, STATION_PLAN),
};

const BASE_LAYOUTS: Record<string, TrackLayoutDef> = {
  ridge: {
    id: 'ridge',
    name: 'Nebula Sprint',
    controlPoints: RIDGE_POINTS,
    nitroPickups: BASE_PADS,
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
    obstacles: [
      { sample: 112, lateral: 5.4, kind: 'rocks', radius: 1.7 },
      { sample: 132, lateral: -5.6, kind: 'crates', radius: 1.3 },
      { sample: 158, lateral: 5.8, kind: 'rocks', radius: 1.6 },
      { sample: 300, lateral: -5.4, kind: 'crates', radius: 1.3 },
      { sample: 326, lateral: 5.6, kind: 'rocks', radius: 1.7 },
      { sample: 438, lateral: -5.8, kind: 'crates', radius: 1.3 },
      { sample: 464, lateral: 5.4, kind: 'rocks', radius: 1.6 },
      { sample: 490, lateral: -5.6, kind: 'crates', radius: 1.3 },
      { sample: 610, lateral: 5.8, kind: 'rocks', radius: 1.7 },
      { sample: 636, lateral: -5.4, kind: 'crates', radius: 1.3 },
    ],
    ramps: [
      { startSample: 56, length: 11, height: 3.1 }, // start straight
      { startSample: 364, length: 11, height: 3.6 }, // mid-lap sweeper
      { startSample: 670, length: 11, height: 3.0 }, // infield straight
    ],
  },
  serpent: {
    id: 'serpent',
    name: 'Ember Serpent',
    controlPoints: SERPENT_POINTS,
    nitroPickups: BASE_PADS,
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
    obstacles: [
      { sample: 114, lateral: 5.4, kind: 'rocks', radius: 1.7 },
      { sample: 134, lateral: -5.6, kind: 'crates', radius: 1.3 },
      { sample: 160, lateral: 5.8, kind: 'rocks', radius: 1.6 },
      { sample: 186, lateral: -5.4, kind: 'crates', radius: 1.3 },
      { sample: 350, lateral: 5.6, kind: 'rocks', radius: 1.7 },
      { sample: 450, lateral: -5.8, kind: 'crates', radius: 1.3 },
      { sample: 628, lateral: 5.4, kind: 'rocks', radius: 1.6 },
      { sample: 654, lateral: -5.6, kind: 'crates', radius: 1.3 },
      { sample: 680, lateral: 5.8, kind: 'rocks', radius: 1.7 },
    ],
    ramps: [
      { startSample: 58, length: 11, height: 3.0 }, // start straight
      { startSample: 394, length: 11, height: 3.6 }, // bottom sweeper
      { startSample: 702, length: 11, height: 3.0 }, // west straight
    ],
  },
  'serpent-m': {
    id: 'serpent-m',
    name: 'Ember Serpent (Mirrored)',
    // Same lap with every corner flipped: z mirrored, circulation reversed.
    controlPoints: SERPENT_POINTS.map(([x, y, z]) => [x, y, -z] as const),
    nitroPickups: BASE_PADS,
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
    obstacles: [
      { sample: 114, lateral: -5.4, kind: 'rocks', radius: 1.7 },
      { sample: 134, lateral: 5.6, kind: 'crates', radius: 1.3 },
      { sample: 160, lateral: -5.8, kind: 'rocks', radius: 1.6 },
      { sample: 186, lateral: 5.4, kind: 'crates', radius: 1.3 },
      { sample: 350, lateral: -5.6, kind: 'rocks', radius: 1.7 },
      { sample: 450, lateral: 5.8, kind: 'crates', radius: 1.3 },
      { sample: 628, lateral: -5.4, kind: 'rocks', radius: 1.6 },
      { sample: 654, lateral: 5.6, kind: 'crates', radius: 1.3 },
      { sample: 680, lateral: -5.8, kind: 'rocks', radius: 1.7 },
    ],
    ramps: [
      { startSample: 58, length: 11, height: 3.0 }, // start straight
      { startSample: 394, length: 11, height: 3.6 }, // bottom sweeper
      { startSample: 702, length: 11, height: 3.0 }, // west straight
    ],
  },
  grand: {
    id: 'grand',
    name: 'Grand Circuit',
    controlPoints: GRAND_POINTS,
    nitroPickups: BASE_PADS,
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
    obstacles: [
      { sample: 106, lateral: 5.4, kind: 'rocks', radius: 1.7 },
      { sample: 126, lateral: -5.6, kind: 'crates', radius: 1.3 },
      { sample: 152, lateral: 5.8, kind: 'rocks', radius: 1.6 },
      { sample: 178, lateral: -5.4, kind: 'crates', radius: 1.3 },
      { sample: 204, lateral: 5.6, kind: 'rocks', radius: 1.7 },
      { sample: 352, lateral: -5.8, kind: 'crates', radius: 1.3 },
      { sample: 452, lateral: 5.4, kind: 'rocks', radius: 1.6 },
      { sample: 472, lateral: -5.6, kind: 'crates', radius: 1.3 },
      { sample: 628, lateral: 5.8, kind: 'rocks', radius: 1.7 },
      { sample: 654, lateral: -5.4, kind: 'crates', radius: 1.3 },
    ],
    ramps: [
      { startSample: 50, length: 11, height: 3.1 }, // start straight
      { startSample: 396, length: 11, height: 3.6 }, // east climb sweeper
      { startSample: 702, length: 11, height: 3.0 }, // fast descent straight
    ],
  },
};

export const TRACK_LAYOUTS: Record<TrackLayoutId, TrackLayoutDef> = {
  ...(BASE_LAYOUTS as Record<TrackLayoutId, TrackLayoutDef>),
  ironworks: CAMPAIGN_LAYOUTS.ironworks,
  'verdant-coil': CAMPAIGN_LAYOUTS['verdant-coil'],
  caldera: CAMPAIGN_LAYOUTS.caldera,
  glacier: CAMPAIGN_LAYOUTS.glacier,
  dunes: CAMPAIGN_LAYOUTS.dunes,
  abyss: CAMPAIGN_LAYOUTS.abyss,
  'station-ring': CAMPAIGN_LAYOUTS['station-ring'],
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
 * Landing zones are deliberately free of obstacles, gates and canisters.
 */
export const RAMP_SPECS: readonly RampSpec[] = TRACK_LAYOUTS.ridge.ramps;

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
