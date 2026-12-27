/** Solid track obstacles. Pure data, shared by the renderer, the physics, the rival and the map. */
export interface ObstacleSpec {
  /** Centreline sample index where the obstacle sits. */
  sample: number;
  /** Lateral offset from the centreline (positive = track-right). */
  lateral: number;
  kind: 'rocks' | 'crates';
  /** Collision radius in world units. */
  radius: number;
}

/**
 * Every obstacle leaves at least 9 units of clear road on one side, and none sits within
 * 80 units after a boost pad (samples 220, 530 and 760), so there is always time to react.
 */
export const OBSTACLE_SPECS: readonly ObstacleSpec[] = [
  { sample: 95, lateral: -5.2, kind: 'rocks', radius: 1.7 },
  { sample: 178, lateral: 4.6, kind: 'crates', radius: 1.4 },
  { sample: 305, lateral: -3.4, kind: 'rocks', radius: 1.8 },
  { sample: 372, lateral: 5.2, kind: 'crates', radius: 1.4 },
  { sample: 432, lateral: -5.4, kind: 'rocks', radius: 1.7 },
  { sample: 486, lateral: 3.2, kind: 'crates', radius: 1.4 },
  { sample: 606, lateral: 4.2, kind: 'rocks', radius: 1.8 },
  { sample: 668, lateral: -4.4, kind: 'crates', radius: 1.4 },
  { sample: 716, lateral: 5.0, kind: 'rocks', radius: 1.7 },
  { sample: 838, lateral: -3.8, kind: 'crates', radius: 1.4 },
];
