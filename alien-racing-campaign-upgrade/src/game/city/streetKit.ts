/**
 * ALIEN RACING - "Modern American Street" kit.
 *
 * Every circuit is now a real city street: two driving lanes with painted white/yellow lines,
 * a parking shoulder, concrete jersey barriers, raised sidewalks with kerbs, a frontage road
 * with traffic, street trees and cobra-head lamps, mast-arm traffic signals, zebra crosswalks,
 * office towers / storefront blocks / industrial sheds, cooling towers and chimneys.
 *
 * Geometry is laid out in a cross-section around the existing centreline (lateral offsets are
 * metres from the centreline; road half-width = 9 m, barrier = 15 m), so it follows the
 * circuit's real elevation and never intersects the driving surface. Buildings are merged into a
 * handful of draw calls and their window textures are generated once on a canvas.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackData } from '../track/trackData';
import type { ObstacleSpec } from '../track/obstacleSpecs';
import type { WorldTheme } from '../environment/environment';

export interface StreetHandle {
  group: THREE.Group;
  dispose(): void;
}

/** Cross-section (metres from centreline). */
const SIDEWALK_IN = 15.6;
const SIDEWALK_OUT = 19.8;
const FRONTAGE_OUT = 25.5;
const BUILD_START = 28;
const FLOOR_H = 3.6;

interface StreetTheme {
  tints: number[];
  windowLit: number;
  industrial: number;
  tree: number;
  lamp: number;
  nightBoost: number;
}

const STREET_THEMES: Record<WorldTheme, StreetTheme> = {
  beach: { tints: [0xe9e4da, 0xd7cfc2, 0xbfc7cf, 0xf1efe8], windowLit: 0xfff1c9, industrial: 0, tree: 0x4f9a46, lamp: 0xfff4d6, nightBoost: 0.25 },
  alien: { tints: [0x2a2350, 0x3b2f66, 0x1f3a4a, 0x4a2f5a], windowLit: 0x9ef5ff, industrial: 0, tree: 0x2b8a5a, lamp: 0xbff8ff, nightBoost: 0.9 },
  dusk: { tints: [0x6b4a52, 0x8c5a4f, 0x4f4a68, 0xb08a6a], windowLit: 0xffb066, industrial: 1, tree: 0x5b7a3a, lamp: 0xffc46b, nightBoost: 0.8 },
  night: { tints: [0x1d2433, 0x262d40, 0x30394d, 0x1a1f2e], windowLit: 0xffe2a0, industrial: 1, tree: 0x2e5a34, lamp: 0xffe6b0, nightBoost: 1.0 },
  robot: { tints: [0x6b7280, 0x4b5563, 0x9ca3af, 0x7c5b4a, 0x374151], windowLit: 0xffd9a0, industrial: 3, tree: 0x3f6b3a, lamp: 0xffe2b8, nightBoost: 0.7 },
  jungle: { tints: [0x3a5c46, 0x2f4f3c, 0x59705a, 0x7a6b52], windowLit: 0xc8ffb0, industrial: 0, tree: 0x1f8a3a, lamp: 0xd7ff9a, nightBoost: 0.8 },
  volcano: { tints: [0x3a2c2a, 0x4a3432, 0x5a4a46, 0x2c2222], windowLit: 0xff8a3a, industrial: 2, tree: 0x6b5a3a, lamp: 0xff9a4a, nightBoost: 0.9 },
  ice: { tints: [0xdfe9f2, 0xc5d3df, 0xb3c4d3, 0xe9f1f8], windowLit: 0xbff4ff, industrial: 0, tree: 0xb9d9c3, lamp: 0xe6fbff, nightBoost: 0.5 },
  desert: { tints: [0xd9b98a, 0xc89c6a, 0xb7825a, 0xe6cfa6], windowLit: 0xffe2a0, industrial: 1, tree: 0x7a9a48, lamp: 0xffd98a, nightBoost: 0.4 },
  ocean: { tints: [0x3c7b9b, 0x2d6a88, 0x5aa1b8, 0x7fbfd0], windowLit: 0x9ff6ff, industrial: 0, tree: 0x2d8a7a, lamp: 0x9ff6ff, nightBoost: 0.8 },
  cosmic: { tints: [0x2b1f4a, 0x3a2a5e, 0x1f2a4a, 0x4a2c6a], windowLit: 0xd9a8ff, industrial: 1, tree: 0x6b3bb0, lamp: 0xe6b8ff, nightBoost: 0.9 },
  robotCity: { tints: [0x5b6370, 0x47505c, 0x8d96a3, 0x6b5a4d], windowLit: 0x4df4ff, industrial: 2, tree: 0x3f6b3a, lamp: 0xc8f6ff, nightBoost: 0.9 },
};

/** Small deterministic PRNG so the street is identical on every device. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Facade texture: a 4 x 4 window grid; the emissive map lights a random share of windows. */
function facadeTextures(theme: StreetTheme, seed: number): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const size = 256;
  const cell = size / 4;
  const mapC = document.createElement('canvas');
  mapC.width = size; mapC.height = size;
  const emC = document.createElement('canvas');
  emC.width = size; emC.height = size;
  const m = mapC.getContext('2d')!;
  const e = emC.getContext('2d')!;
  const r = rng(seed);
  m.fillStyle = '#e4e6ea';
  m.fillRect(0, 0, size, size);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, size, size);
  for (let cy = 0; cy < 4; cy++) {
    for (let cx = 0; cx < 4; cx++) {
      const x = cx * cell + 12, y = cy * cell + 14, w = cell - 24, h = cell - 26;
      m.fillStyle = '#2a3446';
      m.fillRect(x, y, w, h);
      m.fillStyle = 'rgba(160,190,220,0.22)';
      m.fillRect(x + 3, y + 3, w * 0.45, h - 6);
      m.fillStyle = '#c9ccd2';
      m.fillRect(x + w / 2 - 1, y, 2, h);
      if (r() < 0.42) {
        e.fillStyle = `#${theme.windowLit.toString(16).padStart(6, '0')}`;
        e.fillRect(x, y, w, h);
      }
    }
  }
  const map = new THREE.CanvasTexture(mapC);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissive = new THREE.CanvasTexture(emC);
  emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping;
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

/** Returns a copy of the geometry with real-world UVs (4 m tiles) and a per-building tint. */
function facadeGeometry(w: number, h: number, l: number, tint: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, l);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    let u: number, v: number;
    if (ny > 0.5) { u = pos.getX(i) / 4; v = pos.getZ(i) / 4; }
    else if (nx > 0.5) { u = pos.getZ(i) / 4; v = (pos.getY(i) + h / 2) / (FLOOR_H * 4); }
    else { u = pos.getX(i) / 4; v = (pos.getY(i) + h / 2) / (FLOOR_H * 4); }
    uv.setXY(i, u, v);
  }
  const c = new THREE.Color(tint);
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function cleanForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(n.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) n.deleteAttribute(name);
  }
  if (!n.getAttribute('uv')) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.getAttribute('position').count * 2), 2));
  if (!n.getAttribute('color')) {
    const count = n.getAttribute('position').count;
    n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  }
  return n;
}

/** Long strip built from a cross-section profile along the whole circuit. A `null` height means "the terrain". */
function profileStrip(
  track: TrackData,
  profile: ReadonlyArray<readonly [number, number | null]>,
  groundAt?: (x: number, z: number) => number,
): THREE.BufferGeometry {
  const n = track.count;
  const k = profile.length;
  const pos = new Float32Array(n * k * 3);
  for (let i = 0; i < n; i++) {
    const p = track.points[i];
    const rx = track.rightX[i], rz = track.rightZ[i];
    for (let j = 0; j < k; j++) {
      const [lat, h] = profile[j];
      const x = p.x + rx * lat;
      const z = p.z + rz * lat;
      const y = h === null ? (groundAt ? groundAt(x, z) : p.y - 0.6) : p.y + h;
      const o = (i * k + j) * 3;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % n;
    for (let j = 0; j < k - 1; j++) {
      const a = i * k + j, b = i2 * k + j, c = i2 * k + j + 1, d = i * k + j + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Planar UVs along the road so asphalt grain tiles.
  const uv = new Float32Array(n * k * 2);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const o = (i * k + j) * 2;
    uv[o] = profile[j][0] / 6;
    uv[o + 1] = track.distances[i] / 8;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function mtx(x: number, y: number, z: number, ry: number, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(sx, sy, sz),
  );
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[]): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
  m.count = mats.length;
  mats.forEach((mm, i) => m.setMatrixAt(i, mm));
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

/** Circular index distance on the 900-sample loop. */
function loopDist(a: number, b: number, n: number): number {
  const d = Math.abs(a - b) % n;
  return Math.min(d, n - d);
}

/**
 * Builds the complete modern street around the circuit.
 * `groundAt` is the terrain height function (used for kerb skirts and building bases).
 */
export function buildStreet(scene: THREE.Scene, track: TrackData, theme: WorldTheme, groundAt?: (x: number, z: number) => number): StreetHandle {
  const T = STREET_THEMES[theme] ?? STREET_THEMES.robot;
  const group = new THREE.Group();
  group.name = 'modern-street';
  const n = track.count;
  const disposables: Array<{ dispose(): void }> = [];
  const r = rng(7000 + theme.length * 131 + n);

  // ---------- road surface cross-section (shoulder/parking lane, kerbs, sidewalks, frontage road)
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x2c2f36, roughness: 0.93, metalness: 0, side: THREE.DoubleSide });
  const frontageMat = new THREE.MeshStandardMaterial({ color: 0x33363e, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xb9b8b0, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  disposables.push(asphaltMat, frontageMat, concreteMat);

  const sidewalkGeo = profileStrip(track, [
    [SIDEWALK_IN - 0.4, 0.02], [SIDEWALK_IN, 0.24], [SIDEWALK_OUT, 0.24], [SIDEWALK_OUT, null],
  ], groundAt);
  group.add(new THREE.Mesh(sidewalkGeo, concreteMat));
  // Mirror the sidewalk to the other side of the road.
  const sidewalkGeoL = profileStrip(track, [
    [-(SIDEWALK_IN - 0.4), 0.02], [-SIDEWALK_IN, 0.24], [-SIDEWALK_OUT, 0.24], [-SIDEWALK_OUT, null],
  ], groundAt);
  group.add(new THREE.Mesh(sidewalkGeoL, concreteMat));

  const frontageGeo = profileStrip(track, [[SIDEWALK_OUT, 0.0], [FRONTAGE_OUT, 0.0], [FRONTAGE_OUT, null]], groundAt);
  const frontageGeoL = profileStrip(track, [[-SIDEWALK_OUT, 0.0], [-FRONTAGE_OUT, 0.0], [-FRONTAGE_OUT, null]], groundAt);
  group.add(new THREE.Mesh(frontageGeo, frontageMat), new THREE.Mesh(frontageGeoL, frontageMat));
  disposables.push(sidewalkGeo, sidewalkGeoL, frontageGeo, frontageGeoL);

  // Dashed white lane line on the frontage road.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe8e8e4, side: THREE.DoubleSide });
  const dashGeoSrc = profileStrip(track, [[22.6, 0.03], [22.75, 0.03]]);
  disposables.push(dashGeoSrc, dashMat);
  group.add(new THREE.Mesh(dashGeoSrc, dashMat));

  // ---------- facades: office towers, storefront blocks and warehouses, both sides of the street
  const winTex = facadeTextures(T, 91 + theme.length);
  const facadeMat = new THREE.MeshStandardMaterial({
    map: winTex.map,
    emissiveMap: winTex.emissive,
    emissive: 0xffffff,
    emissiveIntensity: 0.25 + T.nightBoost * 0.55,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.06,
  });
  disposables.push(winTex.map, winTex.emissive, facadeMat);

  const facadeGeos: THREE.BufferGeometry[] = [];
  const roofGeos: THREE.BufferGeometry[] = [];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a4e57, roughness: 0.8, metalness: 0.2 });
  disposables.push(roofMat);

  const placedCentres: Array<{ i: number; x: number; z: number }> = [];
  for (const side of [1, -1]) {
    let i = Math.floor(r() * 12);
    while (i < n) {
      const stride = 10 + Math.floor(r() * 9);
      const along = stride * track.spacing - 1.6;
      const depth = 14 + r() * 12;
      const roll = r();
      const industrial = T.industrial > 0 && roll < 0.14 * T.industrial;
      const tower = !industrial && roll < 0.2;
      const low = !industrial && !tower && roll < 0.55;
      const h = industrial ? 9 + r() * 4 : tower ? 42 + r() * 74 : low ? 6 + r() * 6 : 16 + r() * 26;
      const lateral = side * (BUILD_START + depth / 2);
      const pIdx = i % n;
      const p = track.points[pIdx];
      const cx = p.x + track.rightX[pIdx] * lateral;
      const cz = p.z + track.rightZ[pIdx] * lateral;
      // Keep blocks clear of any other stretch of the circuit (their footprint must not touch the road).
      let clear = true;
      for (let j = 0; j < n; j += 4) {
        if (loopDist(j, pIdx, n) < 60) continue;
        const dx = track.points[j].x - cx, dz = track.points[j].z - cz;
        if (dx * dx + dz * dz < 36 * 36) { clear = false; break; }
      }
      if (clear) {
        const groundY = groundAt ? groundAt(cx, cz) : p.y - 0.6;
        const baseY = Math.min(groundY, p.y) - 0.4;
        const tint = T.tints[Math.floor(r() * T.tints.length)];
        const g = facadeGeometry(depth, h, along, tint);
        g.applyMatrix4(mtx(cx, baseY + h / 2, cz, track.headings[pIdx]));
        facadeGeos.push(cleanForMerge(g));
        placedCentres.push({ i: pIdx, x: cx, z: cz });
        // Rooftop plant boxes and a parapet line.
        const plants = 1 + Math.floor(r() * 3);
        for (let k = 0; k < plants; k++) {
          const pg = new THREE.BoxGeometry(2.6 + r() * 2.4, 1.6 + r() * 1.4, 2.8 + r() * 2.8);
          const ox = (r() - 0.5) * (depth * 0.6), oz = (r() - 0.5) * (along * 0.6);
          pg.applyMatrix4(mtx(cx + track.rightX[pIdx] * ox, baseY + h + 0.8, cz + track.rightZ[pIdx] * ox + oz, track.headings[pIdx]));
          roofGeos.push(cleanForMerge(pg));
        }
        if (tower && r() < 0.6) {
          // Antenna mast on towers.
          const mast = new THREE.CylinderGeometry(0.18, 0.3, 8, 6);
          mast.applyMatrix4(mtx(cx, baseY + h + 4, cz, 0));
          roofGeos.push(cleanForMerge(mast));
        }
      }
      i += stride;
    }
  }
  if (facadeGeos.length) group.add(new THREE.Mesh(mergeGeometries(facadeGeos), facadeMat));
  if (roofGeos.length) group.add(new THREE.Mesh(mergeGeometries(roofGeos), roofMat));
  for (const g of [...facadeGeos, ...roofGeos]) disposables.push(g);

  // ---------- street furniture: lamps, trees, hydrants, signals, crosswalks
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a4e58, roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshBasicMaterial({ color: T.lamp, toneMapped: false });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: T.tree, roughness: 0.9, metalness: 0 });
  const signalBoxMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.6, metalness: 0.2 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf2f2ee });
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xd62b2b, roughness: 0.5 });
  disposables.push(poleMat, lampMat, trunkMat, canopyMat, signalBoxMat, stripeMat, hydrantMat);

  const poleGeo = new THREE.CylinderGeometry(0.13, 0.18, 8.8, 8);
  const armGeo = new THREE.BoxGeometry(1.8, 0.14, 0.14);
  const headGeo = new THREE.BoxGeometry(0.9, 0.16, 0.45);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 3.2, 8);
  const canopyGeo = new THREE.IcosahedronGeometry(1.9, 1);
  const hydrantGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.9, 8);
  disposables.push(poleGeo, armGeo, headGeo, trunkGeo, canopyGeo, hydrantGeo);

  const lampPoles: THREE.Matrix4[] = [], lampArms: THREE.Matrix4[] = [], lampHeads: THREE.Matrix4[] = [];
  const trees: THREE.Matrix4[] = [], canopies: THREE.Matrix4[] = [], hydrants: THREE.Matrix4[] = [];
  for (let i = 0; i < n; i += 40) {
    for (const side of [1, -1]) {
      const ly = track.points[i].y;
      const x = track.points[i].x + track.rightX[i] * side * 18.9;
      const z = track.points[i].z + track.rightZ[i] * side * 18.9;
      const h = track.headings[i];
      lampPoles.push(mtx(x, ly + 4.4, z, 0));
      const ax = track.points[i].x + track.rightX[i] * side * 17.9, az = track.points[i].z + track.rightZ[i] * side * 17.9;
      lampArms.push(mtx(ax, ly + 8.6, az, h));
      const hx = track.points[i].x + track.rightX[i] * side * 17.2, hz = track.points[i].z + track.rightZ[i] * side * 17.2;
      lampHeads.push(mtx(hx, ly + 8.45, hz, h));
    }
  }
  for (let i = 13; i < n; i += 26) {
    const side = (i / 26) % 2 === 0 ? 1 : -1;
    const x = track.points[i].x + track.rightX[i] * side * 17.1;
    const z = track.points[i].z + track.rightZ[i] * side * 17.1;
    trees.push(mtx(x, track.points[i].y + 1.6, z, 0));
    canopies.push(mtx(x, track.points[i].y + 4.3, z, 0, 1, 1.15, 1));
  }
  for (let i = 60; i < n; i += 118) {
    const side = (i / 118) % 2 === 0 ? -1 : 1;
    const x = track.points[i].x + track.rightX[i] * side * 16.5;
    const z = track.points[i].z + track.rightZ[i] * side * 16.5;
    hydrants.push(mtx(x, track.points[i].y + 0.45, z, track.headings[i]));
  }
  group.add(instanced(poleGeo, poleMat, lampPoles), instanced(armGeo, poleMat, lampArms), instanced(headGeo, lampMat, lampHeads));
  group.add(instanced(trunkGeo, trunkMat, trees), instanced(canopyGeo, canopyMat, canopies));
  group.add(instanced(hydrantGeo, hydrantMat, hydrants));

  // Intersections: zebra crosswalk, mast-arm signal across the road, pedestrian signal poles.
  const stripeGeo = new THREE.BoxGeometry(0.55, 0.03, 3.4);
  const stripes: THREE.Matrix4[] = [];
  const mastGeo = new THREE.BoxGeometry(19.8, 0.34, 0.34);
  const sigPoleGeo = new THREE.BoxGeometry(0.28, 6.7, 0.28);
  const headBoxGeo = new THREE.BoxGeometry(0.46, 1.2, 0.4);
  const lensGeo = new THREE.SphereGeometry(0.14, 8, 6);
  disposables.push(stripeGeo, mastGeo, sigPoleGeo, headBoxGeo, lensGeo);
  const masts: THREE.Matrix4[] = [], sigPoles: THREE.Matrix4[] = [], heads: THREE.Matrix4[] = [];
  const lensColors = [0xff3b3b, 0xffc83b, 0x3bff7a];
  const lensMats = lensColors.map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  disposables.push(...lensMats);
  const lensMatrices: THREE.Matrix4[][] = [[], [], []];
  const crossings = [Math.floor(n * 0.07), Math.floor(n * 0.36), Math.floor(n * 0.61), Math.floor(n * 0.84)];
  for (const ci of crossings) {
    const p = track.points[ci];
    const h = track.headings[ci];
    for (let k = -8; k <= 8; k += 1.3) {
      stripes.push(mtx(p.x + track.rightX[ci] * k, p.y + 0.04, p.z + track.rightZ[ci] * k, h));
    }
    masts.push(mtx(p.x, p.y + 6.5, p.z, h));
    for (const side of [-1, 1]) {
      const sx = p.x + track.rightX[ci] * side * 9.9, sz = p.z + track.rightZ[ci] * side * 9.9;
      sigPoles.push(mtx(sx, p.y + 3.35, sz, h));
    }
    for (const off of [-6.5, 6.5]) {
      const hx = p.x + track.rightX[ci] * off, hz = p.z + track.rightZ[ci] * off;
      heads.push(mtx(hx, p.y + 5.5, hz, h));
      for (let c = 0; c < 3; c++) {
        lensMatrices[c].push(new THREE.Matrix4().compose(
          new THREE.Vector3(hx, p.y + 5.9 - c * 0.38, hz),
          new THREE.Quaternion(), new THREE.Vector3(1, 1, 1),
        ));
      }
    }
  }
  group.add(instanced(stripeGeo, stripeMat, stripes));
  group.add(instanced(mastGeo, signalBoxMat, masts));
  group.add(instanced(sigPoleGeo, poleMat, sigPoles));
  group.add(instanced(headBoxGeo, signalBoxMat, heads));
  lensMats.forEach((m, c) => group.add(instanced(lensGeo, m, lensMatrices[c])));

  // ---------- industry: cooling towers, chimneys and sheds on the outer blocks (robot / volcano / desert / cosmic)
  if (T.industrial > 0) {
    const chimGeo = new THREE.CylinderGeometry(1.6, 2.1, 46, 14);
    const coolGeo = new THREE.CylinderGeometry(7.5, 5.2, 13, 18, 1, true);
    const shedGeo = new THREE.BoxGeometry(22, 9, 14);
    const beaconGeo = new THREE.SphereGeometry(0.5, 8, 6);
    disposables.push(chimGeo, coolGeo, shedGeo, beaconGeo);
    const industrialMat = new THREE.MeshStandardMaterial({ color: 0x7d838e, roughness: 0.7, metalness: 0.35 });
    const shedMat = new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.8, metalness: 0.15 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false });
    disposables.push(industrialMat, shedMat, beaconMat);
    const chims: THREE.Matrix4[] = [], cools: THREE.Matrix4[] = [], sheds: THREE.Matrix4[] = [], beacons: THREE.Matrix4[] = [];
    for (let i = 30; i < n; i += 96) {
      const side = (i / 96) % 2 === 0 ? 1 : -1;
      const lat = side * (BUILD_START + 40 + r() * 16);
      const x = track.points[i].x + track.rightX[i] * lat;
      const z = track.points[i].z + track.rightZ[i] * lat;
      const ground = groundAt ? groundAt(x, z) : track.points[i].y - 0.6;
      const kind = Math.floor(r() * 3);
      if (kind === 0) {
        chims.push(mtx(x, ground + 23, z, 0));
        beacons.push(mtx(x, ground + 46.2, z, 0));
      } else if (kind === 1) {
        cools.push(mtx(x, ground + 6.5, z, 0));
      } else {
        sheds.push(mtx(x, ground + 4.5, z, track.headings[i]));
      }
    }
    group.add(instanced(chimGeo, industrialMat, chims), instanced(coolGeo, industrialMat, cools), instanced(shedGeo, shedMat, sheds));
    group.add(instanced(beaconGeo, beaconMat, beacons));
  }

  scene.add(group);
  disposables.push({ dispose: () => group.parent?.remove(group) });
  return {
    group,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Replaces the racing "rock" and "crate" obstacles with real road-works props on the same
 * collision footprint: concrete jersey barriers and wheelie dumpsters.
 */
export function buildStreetObstacles(scene: THREE.Scene, track: TrackData, specs: readonly ObstacleSpec[]): StreetHandle {
  const group = new THREE.Group();
  group.name = 'street-obstacles';
  const disposables: Array<{ dispose(): void }> = [];
  const jerseyGeo = new THREE.BoxGeometry(0.9, 0.95, 2.9);
  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0xc8c6bd, roughness: 0.8, metalness: 0.05 });
  const stripeGeo = new THREE.BoxGeometry(0.92, 0.12, 2.92);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  const dumpGeo = new THREE.BoxGeometry(1.7, 1.5, 2.4);
  const lidGeo = new THREE.BoxGeometry(1.76, 0.1, 2.46);
  const dumpMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3d, roughness: 0.6, metalness: 0.25 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x1e1f22, roughness: 0.5, metalness: 0.4 });
  disposables.push(jerseyGeo, stripeGeo, stripeMat, dumpGeo, lidGeo, jerseyMat, dumpMat, lidMat);
  const jerseys: THREE.Matrix4[] = [], stripes: THREE.Matrix4[] = [], dumps: THREE.Matrix4[] = [], lids: THREE.Matrix4[] = [];
  for (const s of specs) {
    const i = ((s.sample % track.count) + track.count) % track.count;
    const x = track.points[i].x + track.rightX[i] * s.lateral;
    const z = track.points[i].z + track.rightZ[i] * s.lateral;
    const y = track.points[i].y;
    const h = track.headings[i];
    if (s.kind === 'rocks') {
      jerseys.push(mtx(x, y + 0.47, z, h));
      stripes.push(mtx(x, y + 0.12, z, h));
    } else {
      dumps.push(mtx(x, y + 0.75, z, h));
      lids.push(mtx(x, y + 1.55, z, h));
    }
  }
  group.add(new THREE.InstancedMesh(jerseyGeo, jerseyMat, Math.max(1, jerseys.length)));
  const jm = group.children[group.children.length - 1] as THREE.InstancedMesh;
  jm.count = jerseys.length; jerseys.forEach((m, k) => jm.setMatrixAt(k, m)); jm.instanceMatrix.needsUpdate = true;
  group.add(instanced(stripeGeo, stripeMat, stripes), instanced(dumpGeo, dumpMat, dumps), instanced(lidGeo, lidMat, lids));
  scene.add(group);
  disposables.push({ dispose: () => group.parent?.remove(group) });
  return { group, dispose() { for (const d of disposables) d.dispose(); } };
}
