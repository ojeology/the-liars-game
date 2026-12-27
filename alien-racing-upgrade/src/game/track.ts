import * as THREE from "three";
import { makeCheckerTexture, makeRoadTexture } from "./textures";

export const ROAD_HALF_WIDTH = 7;
export const WALL_OFFSET = 0.55;
export const WALL_HEIGHT = 0.9;
export const WALL_THICKNESS = 0.8;
export const SAMPLE_COUNT = 600;
export const CHECKPOINT_COUNT = 10;
/** Grid position, just before the start/finish line. */
export const GRID_PROGRESS = 0.985;

export interface TrackSample {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
}

export interface TrackQuery {
  index: number;
  /** Signed distance from the centre line; positive = right of the travel direction. */
  lateral: number;
  progress: number;
  surfaceY: number;
  distance: number;
}

export interface TrackPose {
  pos: THREE.Vector3;
  yaw: number;
}

/**
 * Level 1 - "Velora Springs Circuit".
 * Flow: long start straight -> long sweeping right -> S-curves -> climb -> tight hairpin
 * with a crest -> downhill -> long left sweeper -> flowing right-left esses -> back to the straight.
 */
const CONTROL_POINTS: [number, number, number][] = [
  [0, 0, 0],
  [2, 0, 62],
  [16, 0, 112],
  [56, 1, 160],
  [126, 3, 178],
  [178, 5, 148],
  [198, 7, 88],
  [178, 9, 38],
  [128, 11, 30],
  [96, 12, -14],
  [118, 13, -62],
  [165, 13, -88],
  [162, 13, -134],
  [126, 12.3, -148],
  [104, 14.6, -160],
  [78, 8.2, -184],
  [30, 5, -204],
  [-40, 3.5, -206],
  [-96, 2, -176],
  [-124, 1, -112],
  [-108, 0.7, -66],
  [-70, 0.3, -50],
  [-34, 0, -58],
];

type Vec3Tuple = [number, number, number];

function buildStrip(
  rows: number,
  cols: number,
  getVertex: (row: number, col: number) => Vec3Tuple,
  getColor?: (row: number, col: number) => Vec3Tuple,
  getUv?: (row: number, col: number) => [number, number],
): THREE.BufferGeometry {
  const vertCount = (rows + 1) * cols;
  const pos = new Float32Array(vertCount * 3);
  const col = getColor ? new Float32Array(vertCount * 3) : null;
  const uv = getUv ? new Float32Array(vertCount * 2) : null;
  for (let r = 0; r <= rows; r++) {
    const rr = r % rows;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const v = getVertex(rr, c);
      pos[i * 3] = v[0];
      pos[i * 3 + 1] = v[1];
      pos[i * 3 + 2] = v[2];
      if (col && getColor) {
        const k = getColor(rr, c);
        col[i * 3] = k[0];
        col[i * 3 + 1] = k[1];
        col[i * 3 + 2] = k[2];
      }
      if (uv && getUv) {
        const t = getUv(rr, c);
        uv[i * 2] = t[0];
        uv[i * 2 + 1] = t[1];
      }
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      // Columns run along the track's "right" vector (-x when travelling +z), so this
      // ordering makes every strip's front face point up / toward the road.
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  if (uv) g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Track {
  readonly samples: TrackSample[] = [];
  readonly length: number;
  readonly segLength: number;
  /** Lateral distance at which the kart touches the barrier. */
  readonly wallLimit: number;
  private readonly curve: THREE.CatmullRomCurve3;

  constructor() {
    this.curve = new THREE.CatmullRomCurve3(
      CONTROL_POINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      true,
      "centripetal",
    );
    this.curve.arcLengthDivisions = 2000;
    this.length = this.curve.getLength();
    this.segLength = this.length / SAMPLE_COUNT;
    this.wallLimit = ROAD_HALF_WIDTH + WALL_OFFSET - 1.0;
    const pts = this.curve.getSpacedPoints(SAMPLE_COUNT);
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = pts[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const next = pts[(i + 1) % SAMPLE_COUNT];
      const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      this.samples.push({ pos: pts[i].clone(), tangent, right });
    }
  }

  /** Nearest centre-line sample. Uses a windowed search around `hint` when available. */
  query(pos: THREE.Vector3, hint = -1): TrackQuery {
    let best = -1;
    let bestD = Infinity;
    if (hint >= 0) {
      for (let k = -18; k <= 18; k++) {
        const i = (hint + k + SAMPLE_COUNT * 2) % SAMPLE_COUNT;
        const s = this.samples[i];
        const dx = pos.x - s.pos.x;
        const dz = pos.z - s.pos.z;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (bestD > 40 * 40) best = -1;
    }
    if (best < 0) {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const s = this.samples[i];
        const dx = pos.x - s.pos.x;
        const dz = pos.z - s.pos.z;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    const s = this.samples[best];
    const dx = pos.x - s.pos.x;
    const dz = pos.z - s.pos.z;
    return {
      index: best,
      lateral: dx * s.right.x + dz * s.right.z,
      progress: best / SAMPLE_COUNT,
      surfaceY: this.surfaceHeight(pos, best),
      distance: Math.sqrt(bestD),
    };
  }

  /** Road height under a position, interpolated along the local segment. */
  surfaceHeight(pos: THREE.Vector3, index: number): number {
    const s = this.samples[index];
    const dx = pos.x - s.pos.x;
    const dz = pos.z - s.pos.z;
    const along = dx * s.tangent.x + dz * s.tangent.z;
    const t = Math.max(-1, Math.min(1, along / this.segLength));
    if (t >= 0) {
      const n = this.samples[(index + 1) % SAMPLE_COUNT];
      return s.pos.y + t * (n.pos.y - s.pos.y);
    }
    const p = this.samples[(index - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    return s.pos.y + t * (s.pos.y - p.pos.y);
  }

  /** Ground height for camera anti-clipping: road, shoulder, then embankment down to the plains. */
  heightAt(pos: THREE.Vector3): number {
    const q = this.query(pos);
    const al = Math.abs(q.lateral);
    const roadY = q.surfaceY;
    if (al <= ROAD_HALF_WIDTH) return roadY;
    const shoulderY = roadY - 0.25;
    if (al <= ROAD_HALF_WIDTH + 14) return shoulderY;
    if (al <= ROAD_HALF_WIDTH + 60) {
      const t = (al - ROAD_HALF_WIDTH - 14) / 46;
      return shoulderY + (-0.35 - shoulderY) * t;
    }
    return -0.35;
  }

  yawAt(index: number): number {
    const t = this.samples[index].tangent;
    return Math.atan2(t.x, t.z);
  }

  poseAt(progress: number): TrackPose {
    const index = Math.floor(((progress % 1) + 1) % 1 * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = this.samples[index];
    return { pos: s.pos.clone(), yaw: this.yawAt(index) };
  }

  /** Road slope along the travel direction at a sample (positive = uphill). */
  pitchAt(index: number): number {
    const a = this.samples[(index - 2 + SAMPLE_COUNT) % SAMPLE_COUNT].pos;
    const b = this.samples[(index + 2) % SAMPLE_COUNT].pos;
    return Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
  }

  buildMeshes(): THREE.Group {
    const N = SAMPLE_COUNT;
    const half = ROAD_HALF_WIDTH;
    const group = new THREE.Group();
    const cream: Vec3Tuple = [0.965, 0.937, 0.878];
    const orange: Vec3Tuple = [1.0, 0.478, 0.102];
    const greenDark: Vec3Tuple = [0.42, 0.56, 0.27];
    const green: Vec3Tuple = [0.48, 0.62, 0.3];

    // Road ribbon with markings
    const repeats = this.length / 18;
    const roadGeo = buildStrip(
      N,
      2,
      (r, c) => {
        const s = this.samples[r];
        const off = c === 0 ? -half : half;
        return [s.pos.x + s.right.x * off, s.pos.y, s.pos.z + s.right.z * off];
      },
      undefined,
      (r, c) => [c, (r / N) * repeats],
    );
    const roadTex = makeRoadTexture();
    roadTex.repeat.set(1, 1);
    const road = new THREE.Mesh(roadGeo, new THREE.MeshLambertMaterial({ map: roadTex }));
    group.add(road);

    // Shoulders / embankments with rumble-strip edge colours
    const skirtMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const shoulder = (side: 1 | -1) => {
      const offsets = side === 1 ? [half - 0.05, half + 14, half + 60] : [-(half + 60), -(half + 14), -(half - 0.05)];
      const heights = side === 1 ? [-0.03, -0.25, -0.35] : [-0.35, -0.25, -0.03];
      const colorFor = (r: number, c: number): Vec3Tuple => {
        const stripe = r % 10 < 5;
        const edge = side === 1 ? c === 0 : c === 2;
        const mid = side === 1 ? c === 1 : c === 1;
        if (edge) return stripe ? cream : orange;
        if (mid) return greenDark;
        return green;
      };
      const geo = buildStrip(
        N,
        3,
        (r, c) => {
          const s = this.samples[r];
          return [s.pos.x + s.right.x * offsets[c], s.pos.y + heights[c], s.pos.z + s.right.z * offsets[c]];
        },
        colorFor,
      );
      return new THREE.Mesh(geo, skirtMat);
    };
    group.add(shoulder(1), shoulder(-1));

    // Barriers: cream / orange blocks
    const wallMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const wall = (side: 1 | -1) => {
      const o = WALL_OFFSET;
      const t = WALL_THICKNESS;
      const offsets = side === 1 ? [half + o, half + o, half + o + t, half + o + t] : [-(half + o + t), -(half + o + t), -(half + o), -(half + o)];
      const heights = [0, WALL_HEIGHT, WALL_HEIGHT, 0];
      const geo = buildStrip(
        N,
        4,
        (r, c) => {
          const s = this.samples[r];
          return [s.pos.x + s.right.x * offsets[c], s.pos.y + heights[c], s.pos.z + s.right.z * offsets[c]];
        },
        (r) => (r % 20 < 10 ? cream : orange),
      );
      return new THREE.Mesh(geo, wallMat);
    };
    group.add(wall(1), wall(-1));

    // Start / finish line
    const s0 = this.samples[0];
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2 - 0.6, 3),
      new THREE.MeshBasicMaterial({ map: makeCheckerTexture(12) }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(s0.pos.x, s0.pos.y + 0.06, s0.pos.z);
    line.rotation.z = this.yawAt(0);
    group.add(line);

    return group;
  }
}
