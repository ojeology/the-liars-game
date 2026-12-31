import * as THREE from 'three';
import type { TrackData } from '../track/trackData';
import type { WorldTheme } from './environment';

/**
 * Modern City Skyline, Street Infrastructure & Alive Moving Traffic System.
 *
 * Uses InstancedMesh pooling (minimal draw calls, mobile-friendly) to transform tracks into
 * towering, lived-in worlds:
 *  - Modern skyscrapers, glowing neon billboards, window grids, traffic gantries & streetlamps
 *  - Alive moving traffic cruising parallel scenic outer avenues & elevated bypass lanes
 *    (sedans, sports coupes, yellow taxis, BRT buses, delivery vans, electric cycles)
 *    with rotating wheels, headlights, red tail lights & predictable non-blocking lane spacing.
 *  - Theme-adaptive colours so each of the 7 worlds keeps its unique architectural identity!
 */

interface TrafficUnit {
  laneSide: -1 | 1;
  offsetFromEdge: number;
  speed: number;
  dir: 1 | -1;
  sampleF: number;
  kind: 'sedan' | 'sports' | 'bus' | 'van' | 'taxi' | 'bike';
  bodyY: number;
  sx: number;
  sy: number;
  sz: number;
  wheelR: number;
  colorHex: number;
  elevY: number;
}

export interface CityTrafficSystem {
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

const CITY_THEMES: Record<WorldTheme, {
  buildingBase: number;
  buildingLit: number;
  neonA: number;
  neonB: number;
  denseCity: boolean;
  trafficColors: number[];
}> = {
  robot: {
    buildingBase: 0x202736, buildingLit: 0xff6f40, neonA: 0x2de2e6, neonB: 0xff4054,
    denseCity: true, trafficColors: [0xffd23f, 0xe8edf5, 0x2b8cff, 0xff3b5c, 0x2de2e6, 0xff8a1f],
  },
  robotCity: {
    buildingBase: 0x1b2336, buildingLit: 0x4df4ff, neonA: 0x2de2e6, neonB: 0xff8a1f,
    denseCity: true, trafficColors: [0xffd23f, 0xffffff, 0x2b8cff, 0xff3b5c, 0x00e5ff, 0xff8a1f],
  },
  beach: {
    buildingBase: 0xdce6f2, buildingLit: 0x5ec8f2, neonA: 0x2de2e6, neonB: 0xff8a1f,
    denseCity: true, trafficColors: [0xffd23f, 0xffffff, 0xff5a36, 0x00bfff, 0x16a34a, 0xff3ea5],
  },
  dusk: {
    buildingBase: 0x2b1d3d, buildingLit: 0xffb066, neonA: 0xff6bd9, neonB: 0xffc43d,
    denseCity: true, trafficColors: [0xffc43d, 0xd8ddee, 0xe2246b, 0x2de2e6, 0xff7a2e],
  },
  night: {
    buildingBase: 0x0f1226, buildingLit: 0x9df3ff, neonA: 0x00ffff, neonB: 0xff3ea5,
    denseCity: true, trafficColors: [0xffd23f, 0x3be8ff, 0xff3ea5, 0xb6ff3b, 0xffffff],
  },
  alien: {
    buildingBase: 0x26164a, buildingLit: 0x9d6bff, neonA: 0x2de2e6, neonB: 0xff8fb1,
    denseCity: true, trafficColors: [0x2de2e6, 0xff8fb1, 0xb6ff3b, 0xffd23f, 0x9d6bff],
  },
  jungle: {
    buildingBase: 0x123828, buildingLit: 0x6bffb2, neonA: 0x36ff9e, neonB: 0xd7ff38,
    denseCity: false, trafficColors: [0x6bffb2, 0xd7ff38, 0x1ee68c, 0xffd23f],
  },
  volcano: {
    buildingBase: 0x241212, buildingLit: 0xff6a1a, neonA: 0xff5a1a, neonB: 0xffd23f,
    denseCity: false, trafficColors: [0xff5a1a, 0xffd23f, 0x8b93a8, 0xff2438],
  },
  ice: {
    buildingBase: 0x5c8ab5, buildingLit: 0xbff4ff, neonA: 0x80f2ff, neonB: 0xffffff,
    denseCity: false, trafficColors: [0xe6fbff, 0x2de2e6, 0xff5a36, 0x72dcff],
  },
  desert: {
    buildingBase: 0x8f5d32, buildingLit: 0xffdf80, neonA: 0xffd23f, neonB: 0x2de2e6,
    denseCity: false, trafficColors: [0xffd23f, 0xf2f0e6, 0x29c2c9, 0xd8413b],
  },
  ocean: {
    buildingBase: 0x0b3a5c, buildingLit: 0x4df4ff, neonA: 0x00e5ff, neonB: 0xff59d6,
    denseCity: false, trafficColors: [0x00e5ff, 0xff59d6, 0x8dffef, 0xffd23f],
  },
  cosmic: {
    buildingBase: 0x180a3d, buildingLit: 0xc280ff, neonA: 0xd06bff, neonB: 0x00ffff,
    denseCity: true, trafficColors: [0x00ffff, 0xd06bff, 0xff59d6, 0xffd23f, 0xffffff],
  },
};

const dummy = new THREE.Object3D();
const tmpCol = new THREE.Color();

function makeWindowTexture(baseHex: number, litHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = `#${baseHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 128, 256);

  const lit = `#${litHex.toString(16).padStart(6, '0')}`;
  for (let y = 8; y < 248; y += 16) {
    for (let x = 8; x < 120; x += 18) {
      const r = Math.sin(x * 12.9 + y * 78.2) * 43758.5;
      const frac = r - Math.floor(r);
      if (frac > 0.36) {
        ctx.fillStyle = frac > 0.8 ? lit : 'rgba(220,240,255,0.42)';
        ctx.fillRect(x, y, 10, 9);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBillboardTexture(label: string, accent: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CityTrafficOptions {
  /**
   * Fraction of the skyline and traffic to build (quality tiers pass 0.35–1). Buildings stay
   * on the horizon either way; the moving traffic is what costs per-frame updates.
   */
  density?: number;
}

export function createCityTraffic(scene: THREE.Scene, track: TrackData, theme: WorldTheme, opts: CityTrafficOptions = {}): CityTrafficSystem {
  const density = Math.max(0.2, Math.min(1, opts.density ?? 1));
  const spec = CITY_THEMES[theme] ?? CITY_THEMES.robot;
  const group = new THREE.Group();
  group.name = 'city-traffic-system';
  const disposables: Array<{ dispose(): void }> = [];

  // 1. Towering Skyscraper Skyline & Illuminated Architecture Framing the Circuit!
  const bldgCount = Math.max(10, Math.round((spec.denseCity ? 44 : 24) * Math.max(0.5, density)));
  const winTex = makeWindowTexture(spec.buildingBase, spec.buildingLit);
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshStandardMaterial({
    map: winTex,
    roughness: 0.35,
    metalness: 0.55,
    emissive: spec.buildingLit,
    emissiveMap: winTex,
    emissiveIntensity: theme === 'beach' ? 0.16 : 0.48,
  });
  const bldgMesh = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgCount);
  const roofNeonGeo = new THREE.BoxGeometry(1.04, 0.04, 1.04);
  const roofNeonMat = new THREE.MeshBasicMaterial({ color: spec.neonA });
  const roofMesh = new THREE.InstancedMesh(roofNeonGeo, roofNeonMat, bldgCount);
  disposables.push(winTex, bldgGeo, bldgMat, roofNeonGeo, roofNeonMat);

  let placed = 0;
  for (let i = 0; i < bldgCount; i++) {
    const idx = Math.floor((i / bldgCount) * track.count) % track.count;
    const side = i % 2 === 0 ? 1 : -1;
    // Place well outside the road barriers & parallel scenic boulevard so zero track clipping!
    const distOut = 42 + ((i * 19) % 34);
    const px = track.points[idx].x + track.rightX[idx] * side * distOut;
    const pz = track.points[idx].z + track.rightZ[idx] * side * distOut;
    const baseY = track.points[idx].y - 3.5;

    // Make sure this tower does NOT sit near any other segment of the track!
    let tooClose = false;
    for (let s = 0; s < track.count; s += 18) {
      const dx = px - track.points[s].x;
      const dz = pz - track.points[s].z;
      if (dx * dx + dz * dz < 31 * 31) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const w = spec.denseCity ? 14 + (i % 5) * 4 : 11 + (i % 4) * 3;
    const d = spec.denseCity ? 14 + ((i * 3) % 5) * 4 : 11 + ((i * 3) % 4) * 3;
    const h = spec.denseCity ? 38 + (i % 7) * 16 : 20 + (i % 5) * 10;

    dummy.position.set(px, baseY + h / 2, pz);
    dummy.rotation.set(0, track.headings[idx], 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldgMesh.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(px, baseY + h + 0.6, pz);
    dummy.scale.set(w * 1.02, 1.3, d * 1.02);
    dummy.updateMatrix();
    roofMesh.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  bldgMesh.count = placed;
  roofMesh.count = placed;
  bldgMesh.instanceMatrix.needsUpdate = true;
  roofMesh.instanceMatrix.needsUpdate = true;
  group.add(bldgMesh, roofMesh);

  // 2. Massive Glowing City/Track Billboards & Traffic Signal Gantries
  const ads = [
    { text: 'ALIEN GP', accent: '#2de2e6', bg: '#0c0824' },
    { text: 'NITRO MAX', accent: '#ff8a1f', bg: '#210c05' },
    { text: 'DAILY SPIN', accent: '#ffd23f', bg: '#1e1604' },
    { text: 'TURBO ZONE', accent: '#ff3ea5', bg: '#210519' },
  ];
  const boardGeo = new THREE.PlaneGeometry(16, 6);
  const poleGeo = new THREE.CylinderGeometry(0.28, 0.35, 11, 8);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2130, metalness: 0.7, roughness: 0.3 });
  disposables.push(boardGeo, poleGeo, poleMat);

  for (let i = 0; i < 8; i++) {
    const idx = Math.floor(((i + 0.5) / 8) * track.count) % track.count;
    const side = i % 2 === 0 ? -1 : 1;
    const ad = ads[i % ads.length];
    const tex = makeBillboardTexture(ad.text, ad.accent, ad.bg);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    disposables.push(tex, mat);

    const bx = track.points[idx].x + track.rightX[idx] * side * (track.wallHalfWidth + 6.5);
    const bz = track.points[idx].z + track.rightZ[idx] * side * (track.wallHalfWidth + 6.5);
    const by = track.points[idx].y;

    const holder = new THREE.Group();
    holder.position.set(bx, by, bz);
    holder.rotation.y = track.headings[idx] + (side > 0 ? -Math.PI / 2.6 : Math.PI / 2.6);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 5.5;
    const board = new THREE.Mesh(boardGeo, mat);
    board.position.y = 11.2;
    holder.add(pole, board);
    group.add(holder);
  }

  // 3. ALIVE MOVING CITY TRAFFIC (Outer Scenic Lanes & Elevated Expressway — Fair & Non-Blocking!)
  const trafficCount = Math.max(6, Math.round((spec.denseCity ? 26 : 16) * density));
  const units: TrafficUnit[] = [];
  const kinds: TrafficUnit['kind'][] = ['sedan', 'sports', 'bus', 'van', 'taxi', 'bike'];

  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.6 });
  const cabinGeo = new THREE.BoxGeometry(0.84, 0.45, 0.56);
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x0b1224, roughness: 0.1, metalness: 0.85 });
  const headGeo = new THREE.BoxGeometry(0.76, 0.18, 0.12);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
  const tailGeo = new THREE.BoxGeometry(0.78, 0.16, 0.12);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2438 });
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.8 });

  const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, trafficCount);
  const cabinMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, trafficCount);
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, trafficCount);
  const tailMesh = new THREE.InstancedMesh(tailGeo, tailMat, trafficCount);
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, trafficCount * 4);
  disposables.push(bodyGeo, bodyMat, cabinGeo, cabinMat, headGeo, headMat, tailGeo, tailMat, wheelGeo, wheelMat);

  for (let i = 0; i < trafficCount; i++) {
    const kind = kinds[i % kinds.length];
    const laneSide: -1 | 1 = i % 2 === 0 ? 1 : -1;
    const isBus = kind === 'bus';
    const isVan = kind === 'van';
    const isSports = kind === 'sports';
    const isBike = kind === 'bike';

    const sx = isBus ? 2.55 : isVan ? 2.25 : isBike ? 0.92 : 1.98;
    const sy = isBus ? 2.95 : isVan ? 2.15 : isSports ? 1.05 : isBike ? 1.15 : 1.38;
    const sz = isBus ? 9.8 : isVan ? 5.2 : isSports ? 4.4 : isBike ? 2.2 : 4.3;
    const elevY = (theme === 'cosmic' || i % 5 === 0) ? 14.5 : 0.0; // Hover/skyway elevated expressway lane!
    const colorHex = kind === 'taxi' ? 0xffd23f : spec.trafficColors[i % spec.trafficColors.length];

    units.push({
      laneSide,
      offsetFromEdge: track.wallHalfWidth + (laneSide > 0 ? 5.5 : 6.0) + (i % 2) * 3.8,
      speed: isBus ? 14 : isSports ? 34 : isBike ? 31 : 22 + (i % 7),
      dir: laneSide > 0 ? 1 : -1,
      sampleF: (i / trafficCount) * track.count,
      kind,
      bodyY: sy * 0.5 + 0.35 + elevY,
      sx, sy, sz,
      wheelR: isBus ? 0.55 : isBike ? 0.38 : 0.42,
      colorHex,
      elevY,
    });

    tmpCol.setHex(colorHex);
    bodyMesh.setColorAt(i, tmpCol);
  }
  if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;

  group.add(bodyMesh, cabinMesh, headMesh, tailMesh, wheelMesh);
  scene.add(group);

  const update = (dt: number, elapsed: number) => {
    const n = track.count;
    for (let i = 0; i < trafficCount; i++) {
      const u = units[i];
      u.sampleF = (u.sampleF + (u.speed * u.dir * dt) / track.spacing + n) % n;
      const i0 = Math.floor(u.sampleF);
      const i1 = (i0 + 1) % n;
      const frac = u.sampleF - i0;

      const cx = track.points[i0].x + (track.points[i1].x - track.points[i0].x) * frac;
      const cy = track.points[i0].y + (track.points[i1].y - track.points[i0].y) * frac;
      const cz = track.points[i0].z + (track.points[i1].z - track.points[i0].z) * frac;
      const rx = track.rightX[i0] + (track.rightX[i1] - track.rightX[i0]) * frac;
      const rz = track.rightZ[i0] + (track.rightZ[i1] - track.rightZ[i0]) * frac;

      const heading = track.headings[i0] + (u.dir < 0 ? Math.PI : 0);
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const wx = cx + rx * u.laneSide * u.offsetFromEdge;
      const wz = cz + rz * u.laneSide * u.offsetFromEdge;
      const wy = cy + u.bodyY + (u.elevY > 0 ? Math.sin(elapsed * 1.8 + i) * 0.25 : 0);

      // Chassis body
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(u.sx, u.sy * 0.62, u.sz);
      dummy.updateMatrix();
      bodyMesh.setMatrixAt(i, dummy.matrix);

      // Glass cabin
      dummy.position.set(wx, wy + u.sy * 0.36, wz - fx * (u.kind === 'sports' ? 0.2 : 0.05));
      dummy.scale.set(u.sx, u.sy * 0.72, u.sz * (u.kind === 'bus' ? 1.45 : 0.95));
      dummy.updateMatrix();
      cabinMesh.setMatrixAt(i, dummy.matrix);

      // Bright headlights (front) & glowing red tail lights (rear)
      dummy.position.set(wx + fx * (u.sz * 0.51), wy - u.sy * 0.05, wz + fz * (u.sz * 0.51));
      dummy.scale.set(u.sx * 0.9, 1, 1);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx - fx * (u.sz * 0.51), wy - u.sy * 0.05, wz - fz * (u.sz * 0.51));
      dummy.scale.set(u.sx * 0.92, 1, 1);
      dummy.updateMatrix();
      tailMesh.setMatrixAt(i, dummy.matrix);

      // Spinning wheels
      const spin = elapsed * (u.speed / u.wheelR);
      const axleOffsets = u.kind === 'bike'
        ? [[0, u.sz * 0.34], [0, -u.sz * 0.34], [0, -999], [0, -999]]
        : [
            [-u.sx * 0.48, u.sz * 0.31], [u.sx * 0.48, u.sz * 0.31],
            [-u.sx * 0.48, -u.sz * 0.31], [u.sx * 0.48, -u.sz * 0.31],
          ];
      for (let w = 0; w < 4; w++) {
        const [lx, lz] = axleOffsets[w];
        if (lz < -100) {
          dummy.scale.set(0, 0, 0);
        } else {
          const wWorldX = wx + rx * u.dir * lx + fx * lz;
          const wWorldZ = wz + rz * u.dir * lx + fz * lz;
          dummy.position.set(wWorldX, cy + u.wheelR + u.elevY, wWorldZ);
          dummy.rotation.set(spin, heading, 0);
          dummy.scale.setScalar(u.wheelR * 2.1);
        }
        dummy.updateMatrix();
        wheelMesh.setMatrixAt(i * 4 + w, dummy.matrix);
      }
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    cabinMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    tailMesh.instanceMatrix.needsUpdate = true;
    wheelMesh.instanceMatrix.needsUpdate = true;
  };

  update(0.016, 0);

  return {
    update,
    dispose() {
      group.parent?.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}
