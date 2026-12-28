import { TRACK_LAYOUTS } from './trackLayout';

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
 * Per-layout placement lives in trackLayout.ts (each circuit's obstacles are
 * tuned to its own corners: straights and corner entries, clear of nitro canisters,
 * drift strips, apex cuts and ramp landings). This export keeps the original
 * ridge-layout list for callers that do not know the layout.
 */
export const OBSTACLE_SPECS: readonly ObstacleSpec[] = TRACK_LAYOUTS.ridge.obstacles;
