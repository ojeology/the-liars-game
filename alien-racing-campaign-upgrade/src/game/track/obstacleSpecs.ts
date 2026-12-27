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
 * Fair placement: every obstacle hugs one side of the road and leaves at least 10 units of
 * clear road on the other side, none sits in a ramp landing zone (ramps at samples
 * 148/452/690) or within 80 units after a boost pad (220, 530, 760), so there is always a
 * visible avoidance route and time to react. The challenge remains - the placement is fair.
 */
export const OBSTACLE_SPECS: readonly ObstacleSpec[] = [
  { sample: 95, lateral: -5.8, kind: 'rocks', radius: 1.6 },
  { sample: 202, lateral: 5.6, kind: 'crates', radius: 1.3 },
  { sample: 305, lateral: -5.8, kind: 'rocks', radius: 1.7 },
  { sample: 372, lateral: 5.8, kind: 'crates', radius: 1.3 },
  { sample: 432, lateral: -5.8, kind: 'rocks', radius: 1.6 },
  { sample: 508, lateral: -5.4, kind: 'crates', radius: 1.3 },
  { sample: 606, lateral: 5.4, kind: 'rocks', radius: 1.7 },
  { sample: 668, lateral: -5.6, kind: 'crates', radius: 1.3 },
  { sample: 738, lateral: 5.8, kind: 'rocks', radius: 1.6 },
  { sample: 838, lateral: -5.4, kind: 'crates', radius: 1.3 },
];
