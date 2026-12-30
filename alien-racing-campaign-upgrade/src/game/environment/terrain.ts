import * as THREE from 'three';
import type { TrackData } from '../track/trackData';
import type { WorldTheme } from './environment';

/**
 * Rolling heightfield terrain that the circuit is carved through.
 *
 * Replaces the old flat ground plane: broad fBm swells grow with distance from
 * the road (gentle beside the corridor, proper hills a few hundred metres out),
 * a rim of hazy mountains closes the horizon, and the heightfield is blended
 * flat to the road profile inside the track corridor so the asphalt sits in
 * cuttings and on causeways instead of floating over a tabletop. Lakes are
 * depressed basins (the road keeps its shelf, the shoreline falls away), and
 * Nova City gets a level plateau. `heightAt` is the single source of truth:
 * scenery placement, the road's bank strip and support pillars all sit on it.
 */

export interface Terrain {
  heightAt(x: number, z: number): number;
  mesh: THREE.Mesh;
}

interface TerrainPalette {
  low: number; mid: number; high: number; rock: number; snow: number; bed: number;
}

const PALETTES: Record<WorldTheme, TerrainPalette> = {
  beach: { low: 0x6d7178, mid: 0x5f636a, high: 0x80848b, rock: 0x6b6f76, snow: 0xffffff, bed: 0x4a4d54 },
  alien: { low: 0x6a6f78, mid: 0x5b6068, high: 0x7a7e86, rock: 0x575b63, snow: 0xf0f2f5, bed: 0x3e4149 },
  dusk: { low: 0xa8763e, mid: 0x8a5a52, high: 0x6e4a63, rock: 0x5e4a63, snow: 0xffe9d9, bed: 0x7a5c40 },
  night: { low: 0x175263, mid: 0x1c3a5e, high: 0x3a4470, rock: 0x3a3f66, snow: 0xbcd8ff, bed: 0x102a3a },
  robot: { low: 0x6e4234, mid: 0x54343a, high: 0x6e4a4a, rock: 0x5e3f38, snow: 0xd8c8bd, bed: 0x3f2a26 },
  // Seven-world palettes: each world reads differently even from a distance.
  robotCity: { low: 0x4a3a3a, mid: 0x6b4038, high: 0x8a5a4a, rock: 0x3f3438, snow: 0xd8c8bd, bed: 0x2a1e1e },
  jungle: { low: 0x2f8f4a, mid: 0x1f6f52, high: 0x2a8a6e, rock: 0x3f5a44, snow: 0xd8ffe0, bed: 0x14402f },
  volcano: { low: 0x3a221a, mid: 0x55261a, high: 0x7a3524, rock: 0x2a1a16, snow: 0xffd9a8, bed: 0x8a2a10 },
  ice: { low: 0xdfeef8, mid: 0xc8e2f2, high: 0xeaf7ff, rock: 0x8aa8bc, snow: 0xffffff, bed: 0x8ec8e0 },
  desert: { low: 0xe8c98a, mid: 0xd8a86a, high: 0xc08a54, rock: 0x9a6a3a, snow: 0xfff4d8, bed: 0xb08a4a },
  ocean: { low: 0x1f6a7a, mid: 0x14505f, high: 0x2a8a92, rock: 0x123840, snow: 0xd8ffff, bed: 0x08202a },
  cosmic: { low: 0x2a2444, mid: 0x1e1a35, high: 0x3a2a5a, rock: 0x2a2440, snow: 0xe0d0ff, bed: 0x100c1e },
};

/** Lake basins [centreX, centreZ, radius] — keep in sync with environment.ts water discs. */
const LAKES: ReadonlyArray<readonly [number, number, number]> = [
  [268, -18, 78],
  [196, -46, 62],
  [252, 52, 48],
  [-20, 20, 24],
];
const LAKE_FLOOR_Y = -1.5;
const CITY_Y = -0.6;
const CITY_RECT = { x0: 305, x1: 505, z0: -115, z1: 235, feather: 45 } as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Deterministic integer-lattice hash → [0, 1). */
function hash2(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves: number): number {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(x * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

interface TrackProbe { dist: number; roadY: number }

export function buildTerrain(track: TrackData, theme: WorldTheme, scene: THREE.Scene): Terrain {
  // --- spatial hash of centreline points for corridor distance/Y queries ---
  const CELL = 48;
  const grid = new Map<string, Array<{ x: number; z: number; y: number }>>();
  for (let i = 0; i < track.count; i += 2) {
    const p = track.points[i];
    const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
    const arr = grid.get(key);
    if (arr) arr.push({ x: p.x, z: p.z, y: p.y });
    else grid.set(key, [{ x: p.x, z: p.z, y: p.y }]);
  }
  const nearestTrack = (x: number, z: number): TrackProbe => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let bestD2 = Infinity, roadY = 0;
    for (let gx = cx - 2; gx <= cx + 2; gx++) {
      for (let gz = cz - 2; gz <= cz + 2; gz++) {
        const arr = grid.get(`${gx},${gz}`);
        if (!arr) continue;
        for (const p of arr) {
          const dx = x - p.x, dz = z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) { bestD2 = d2; roadY = p.y; }
        }
      }
    }
    return { dist: Math.sqrt(bestD2), roadY };
  };

  const plateauMask = (x: number, z: number): number => {
    const dx = Math.max(CITY_RECT.x0 - x, x - CITY_RECT.x1, 0);
    const dz = Math.max(CITY_RECT.z0 - z, z - CITY_RECT.z1, 0);
    return 1 - smoothstep(0, CITY_RECT.feather, Math.hypot(dx, dz));
  };

  const heightAt = (x: number, z: number): number => {
    const { dist, roadY } = nearestTrack(x, z);
    const grow = smoothstep(18, 150, dist);
    const n1 = fbm(x * 0.0035, z * 0.0035, 4) - 0.5;
    const n2 = fbm(x * 0.016 + 37.2, z * 0.016 - 11.7, 3) - 0.5;
    let h = n1 * 2 * (6 + 34 * grow) + n2 * 2 * (3 + 6 * grow);
    // Rim mountains closing the horizon. They start well inside the fog range
    // and tower up to ~150 m so the range reads from the chase camera.
    const r = Math.hypot(x, z);
    if (r > 380) {
      const rim = smoothstep(380, 900, r);
      h += rim * rim * (55 + 95 * fbm(x * 0.0016 + 9.3, z * 0.0016 - 4.1, 3));
    }
    // Level plateau under Nova City.
    const pm = plateauMask(x, z);
    if (pm > 0) h = h * (1 - pm) + CITY_Y * pm;
    // Lake basins.
    let lakeM = 0;
    for (const [lx, lz, lr] of LAKES) {
      const d = Math.hypot(x - lx, z - lz);
      if (d < lr + 22) lakeM = Math.max(lakeM, smoothstep(lr + 18, lr * 0.62, d));
    }
    if (lakeM > 0) h = h * (1 - lakeM) + LAKE_FLOOR_Y * lakeM;
    // Carve the corridor: flatten to the road profile, but let the ground fall
    // away sooner beside lakes so the bridge causeway meets the water.
    let t = smoothstep(16, 55, dist);
    if (lakeM > 0) t = Math.max(t, lakeM * smoothstep(13, 40, dist));
    return roadY * (1 - t) + h * t;
  };

  // --- mesh ---
  const SIZE = 2400, SEG = 320;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const dists = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    dists[i] = nearestTrack(x, z).dist;
  }
  geo.computeVertexNormals();
  const pal = PALETTES[theme];
  const cLow = new THREE.Color(pal.low), cMid = new THREE.Color(pal.mid);
  const cHigh = new THREE.Color(pal.high), cRock = new THREE.Color(pal.rock);
  const cSnow = new THREE.Color(pal.snow), cBed = new THREE.Color(pal.bed);
  const nrm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = nrm.getY(i);
    c.copy(cLow).lerp(cMid, smoothstep(-2, 16, y));
    c.lerp(cHigh, smoothstep(8, 34, y));
    c.lerp(cRock, clamp01((0.88 - ny) / 0.32) * 0.9);
    c.lerp(cSnow, smoothstep(26, 52, y) * smoothstep(0.4, 0.75, ny));
    if (y < -0.2) c.lerp(cBed, smoothstep(-0.2, -1.3, y) * 0.75);
    const v = 0.82 + 0.36 * fbm(x * 0.05 + 13.7, z * 0.05 - 4.2, 2);
    colors[i * 3] = c.r * v;
    colors[i * 3 + 1] = c.g * v;
    colors[i * 3 + 2] = c.b * v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  scene.add(mesh);

  return { heightAt, mesh };
}
