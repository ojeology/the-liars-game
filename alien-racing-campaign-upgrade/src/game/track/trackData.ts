import * as THREE from 'three';
import {
  CHECKPOINT_FRACTIONS,
  ROAD_HALF_WIDTH,
  SHOULDER_HALF_WIDTH,
  TRACK_LAYOUTS,
  TRACK_SAMPLE_COUNT,
  WALL_HALF_WIDTH,
  WALL_HEIGHT,
  type TrackLayoutId,
} from './trackLayout';

/** Resolved ramp on the sampled centreline (lip = last rising sample before the drop). */
export interface RampInfo {
  startSample: number;
  lipSample: number;
  height: number;
}

/**
 * Sampled, queryable representation of the circuit centreline.
 * All per-sample arrays are indexed 0..count-1 and wrap around (closed loop).
 */
export interface TrackData {
  count: number;
  length: number;
  /** Centreline positions. */
  points: THREE.Vector3[];
  /** Unit forward direction on the ground plane (y = 0). */
  tangentX: Float32Array;
  tangentZ: Float32Array;
  /** Unit right-hand direction on the ground plane. */
  rightX: Float32Array;
  rightZ: Float32Array;
  /** Heading used by the kart: forward = (sin h, 0, cos h). */
  headings: Float32Array;
  /** Distance along the track at each sample. */
  distances: Float32Array;
  /** Average spacing between samples. */
  spacing: number;
  /** Sample indices of the intermediate checkpoints. */
  checkpointIndices: [number, number];
  /** Jump ramps carved into the elevation profile. */
  ramps: RampInfo[];
  roadHalfWidth: number;
  shoulderHalfWidth: number;
  wallHalfWidth: number;
  wallHeight: number;
}

/** Result of projecting a world position onto the centreline. */
export interface TrackProjection {
  index: number;
  /** Signed lateral offset from centreline (positive = track-right). */
  lateral: number;
  /** Surface height at the nearest sample. */
  y: number;
  /** Distance from the centreline point, used for on-road tests. */
  distance: number;
}

const SEARCH_WINDOW = 30;

export function buildTrackData(layoutId: TrackLayoutId = 'ridge'): TrackData {
  const curve = new THREE.CatmullRomCurve3(
    TRACK_LAYOUTS[layoutId].controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    true,
    'centripetal',
  );
  const count = TRACK_SAMPLE_COUNT;
  const sampled = curve.getSpacedPoints(count);
  // getSpacedPoints returns count + 1 points for a closed curve (last == first).
  const points = sampled.slice(0, count);

  // Carve jump ramps into the elevation profile: the road climbs steeply to a lip and
  // then falls straight back to the base curve, so a fast kart launches off the crest.
  const ramps: RampInfo[] = [];
  for (const spec of TRACK_LAYOUTS[layoutId].ramps) {
    const start = wrapIndex(spec.startSample, count);
    for (let k = 0; k < spec.length; k++) {
      const t = spec.length <= 1 ? 1 : k / (spec.length - 1);
      const lift = spec.height * (0.55 * t + 0.45 * t * t * t);
      points[wrapIndex(start + k, count)].y += lift;
    }
    ramps.push({ startSample: start, lipSample: wrapIndex(start + spec.length - 1, count), height: spec.height });
  }

  const tangentX = new Float32Array(count);
  const tangentZ = new Float32Array(count);
  const rightX = new Float32Array(count);
  const rightZ = new Float32Array(count);
  const headings = new Float32Array(count);
  const distances = new Float32Array(count);

  let total = 0;
  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    tangentX[i] = tx;
    tangentZ[i] = tz;
    // right = forward x up  ->  (-cos h, 0, sin h) where forward = (sin h, 0, cos h)
    rightX[i] = -tz;
    rightZ[i] = tx;
    headings[i] = Math.atan2(tx, tz);

    distances[i] = total;
    total += points[i].distanceTo(next);
  }

  return {
    count,
    length: total,
    points,
    tangentX,
    tangentZ,
    rightX,
    rightZ,
    headings,
    distances,
    spacing: total / count,
    checkpointIndices: [
      Math.round(count * CHECKPOINT_FRACTIONS[0]),
      Math.round(count * CHECKPOINT_FRACTIONS[1]),
    ],
    ramps,
    roadHalfWidth: ROAD_HALF_WIDTH,
    shoulderHalfWidth: SHOULDER_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    wallHeight: WALL_HEIGHT,
  };
}

export function wrapIndex(i: number, count: number): number {
  return ((i % count) + count) % count;
}

/** Shortest signed difference between two sample indices, in (-count/2, count/2]. */
export function wrappedDelta(from: number, to: number, count: number): number {
  let d = (to - from) % count;
  if (d > count / 2) d -= count;
  if (d <= -count / 2) d += count;
  return d;
}

/**
 * Finds the closest centreline sample to a world position.
 * When a hint index is given (the usual case, every frame) only a small window
 * around it is searched, which keeps this cheap on mobile CPUs.
 */
export function projectToTrack(
  track: TrackData,
  x: number,
  z: number,
  hint: number,
): TrackProjection {
  const { count, points } = track;
  let best = -1;
  let bestD2 = Infinity;

  if (hint < 0) {
    for (let i = 0; i < count; i++) {
      const dx = x - points[i].x;
      const dz = z - points[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  } else {
    for (let k = -SEARCH_WINDOW; k <= SEARCH_WINDOW; k++) {
      const i = wrapIndex(hint + k, count);
      const dx = x - points[i].x;
      const dz = z - points[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }

  const dx = x - points[best].x;
  const dz = z - points[best].z;
  return {
    index: best,
    lateral: dx * track.rightX[best] + dz * track.rightZ[best],
    y: points[best].y,
    distance: Math.sqrt(bestD2),
  };
}

/** Returns true when a ground position is clear of the road, shoulders and walls. */
export function isClearOfTrack(track: TrackData, x: number, z: number, clearance: number): boolean {
  const limit = track.wallHalfWidth + clearance;
  const limit2 = limit * limit;
  for (let i = 0; i < track.count; i += 2) {
    const dx = x - track.points[i].x;
    const dz = z - track.points[i].z;
    if (dx * dx + dz * dz < limit2) return false;
  }
  return true;
}
