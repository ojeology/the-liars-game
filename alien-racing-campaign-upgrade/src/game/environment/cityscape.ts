import * as THREE from 'three';
import { instanced, ModelName, Palette, Placement } from '../assets/models';
import { Character, CITIZEN_LOOKS, createCharacter, poseStanding, poseWalk } from '../characters/character';
import { makeCanvasTexture } from '../render/textures';

/**
 * A real-looking city block: detailed townhouses with doors, windows and roofs along an
 * avenue, glass office towers behind them, and street life (cars, trees, lamps, people).
 * The avenue runs along Z; the street is centred on X = 0 and buildings start at |X| = 11.
 */
export interface City {
  group: THREE.Group;
  /** panic 0 = an ordinary day, 1 = everyone is running from the fleet. */
  update(dt: number, time: number, panic: number): void;
  dispose(): void;
}

const HOUSES: Array<{ name: ModelName; width: number; depth: number; scale: number; palettes: Palette[] }> = [
  { name: 'house_red', width: 3.75, depth: 2.74, scale: 3.1, palettes: [{}, { DarkRed: 0x5a6b82, Beige: 0xdcc6a0, LightYellow: 0xead3a4 }] },
  { name: 'brick_wide', width: 4.71, depth: 4.39, scale: 2.9, palettes: [{}, { BrickRed: 0xc9a27a, Beige: 0xf0ead9 }] },
  { name: 'house_gable', width: 3.58, depth: 2.49, scale: 3.0, palettes: [{ GreyBlue: 0x8aa3ad, LightBlue: 0xbcd3da }, { LightBlue: 0xe9c9a4, GreyBlue: 0xb58c64, Grey: 0x8a6d55 }] },
  { name: 'stucco', width: 4.64, depth: 3.86, scale: 3.1, palettes: [{}, { LightBlue: 0xe4b9a0, WhiteBlue: 0xf5e6d8, GreyBlue: 0xa8765c }] },
  { name: 'flats', width: 2.42, depth: 2.53, scale: 3.9, palettes: [{}, { Bricks: 0x8da3b5, Main: 0x7890a5 }, { Bricks: 0xd9c08d, Main: 0xcdb079 }] },
  { name: 'brick_slim', width: 3.05, depth: 4.4, scale: 2.9, palettes: [{}, { BrickRed: 0x7b5a68, LightGrey: 0xe3dede }] },
  { name: 'flats_wide', width: 6.83, depth: 2.7, scale: 3.5, palettes: [{ Bricks: 0xb0654e, Main: 0xa35a45 }, { Bricks: 0xc8b7a0, Main: 0xbcaa92 }] },
  { name: 'tower_flats', width: 2.16, depth: 2.5, scale: 4.0, palettes: [{ Bricks: 0x9c5b48, Main: 0x8f5140 }, { Bricks: 0x9fb0ae, Main: 0x8fa19f }] },
];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Curtain-wall facade: floor slabs, mullions, tinted panes, a few lit offices and blinds. */
function facadeTexture(glass: string, frame: string, seed: number): THREE.CanvasTexture {
  const r = rng(seed);
  const t = makeCanvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = frame;
    c.fillRect(0, 0, w, h);
    const cols = 8, rows = 8, cw = w / cols, ch = h / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const px = x * cw + 2, py = y * ch + 6, pw = cw - 4, ph = ch - 8;
      const g = c.createLinearGradient(0, py, 0, py + ph);
      g.addColorStop(0, '#cfe6f5');
      g.addColorStop(0.35, glass);
      g.addColorStop(1, '#22364d');
      c.fillStyle = g;
      c.fillRect(px, py, pw, ph);
      const k = r();
      if (k < 0.1) { c.fillStyle = 'rgba(255,226,150,0.85)'; c.fillRect(px, py, pw, ph); }
      else if (k < 0.3) { c.fillStyle = 'rgba(240,240,235,0.5)'; c.fillRect(px, py, pw, ph * (0.25 + r() * 0.5)); }
      c.fillStyle = 'rgba(255,255,255,0.14)';
      c.fillRect(px + pw / 2 - 0.5, py, 1, ph);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** One box with facade UVs in world units (so windows are the same size on every tower). */
function towerBox(out: { p: number[]; n: number[]; u: number[] }, x: number, y: number, z: number, w: number, h: number, d: number): void {
  const face = (a: number[], b: number[], c: number[], e: number[], n: number[], uw: number, uh: number) => {
    for (const [v, u] of [[a, [0, 0]], [b, [uw, 0]], [c, [uw, uh]], [a, [0, 0]], [c, [uw, uh]], [e, [0, uh]]] as Array<[number[], number[]]>) { out.p.push(...v); out.n.push(...n); out.u.push(...u); }
  };
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h, W = Math.max(1, Math.round(w / 3.2)) / 8, D = Math.max(1, Math.round(d / 3.2)) / 8, H = Math.max(1, Math.round(h / 3.6)) / 8;
  face([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], W, H);
  face([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], W, H);
  face([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], D, H);
  face([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], D, H);
}

/** Glass towers with stepped tops, roof plant and masts. Few draw calls: one per facade style. */
export function buildTowers(spots: Array<{ x: number; z: number; w: number; d: number; h: number }>, seed = 5): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const styles = [['#5f9cc4', '#dfe6ec'], ['#4d7f8f', '#8a9aa5'], ['#7f8fb8', '#c9b79f'], ['#3f6f9c', '#41506a']].map(([a, b], i) => ({ tex: facadeTexture(a, b, seed + i), geo: { p: [] as number[], n: [] as number[], u: [] as number[] } }));
  const roof: THREE.Matrix4[] = [];
  const o = new THREE.Object3D();
  const box = (x: number, y: number, z: number, w: number, h: number, d: number) => { o.position.set(x, y + h / 2, z); o.scale.set(w, h, d); o.updateMatrix(); roof.push(o.matrix.clone()); };
  spots.forEach((s, i) => {
    const st = styles[i % styles.length].geo;
    const stepped = r() < 0.6 && s.h > 40;
    const h1 = stepped ? s.h * (0.55 + r() * 0.2) : s.h;
    towerBox(st, s.x, 0, s.z, s.w, h1, s.d);
    box(s.x, h1, s.z, s.w + 0.5, 0.9, s.d + 0.5);
    let top = h1, w = s.w, d = s.d;
    if (stepped) { w *= 0.68; d *= 0.68; towerBox(st, s.x, h1, s.z, w, s.h - h1, d); top = s.h; box(s.x, top, s.z, w + 0.5, 0.8, d + 0.5); }
    box(s.x - w * 0.15, top + 0.8, s.z, w * 0.4, 2.4, d * 0.4);
    if (r() < 0.5) box(s.x + w * 0.2, top + 0.8, s.z, 0.35, 9 + r() * 9, 0.35);
  });
  for (const s of styles) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(s.geo.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(s.geo.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(s.geo.u, 2));
    g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: s.tex })));
  }
  const cap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xaab2bd }), roof.length);
  roof.forEach((m, i) => cap.setMatrixAt(i, m));
  g.add(cap);
  return g;
}

/** Rows of townhouses along the avenue; returns placements grouped per model and palette. */
function placeHouses(length: number, r: () => number): Map<string, { name: ModelName; palette: Palette; at: Placement[] }> {
  const groups = new Map<string, { name: ModelName; palette: Palette; at: Placement[] }>();
  for (const side of [-1, 1]) {
    let z = 16, last = -1;
    while (z > -length) {
      let k = Math.floor(r() * HOUSES.length);
      if (k === last) k = (k + 1) % HOUSES.length;
      last = k;
      const h = HOUSES[k], w = h.width * h.scale, d = h.depth * h.scale;
      // Leave a side street every so often.
      if (r() < 0.14) z -= 7;
      const p = Math.floor(r() * h.palettes.length), key = `${h.name}${p}`;
      if (!groups.has(key)) groups.set(key, { name: h.name, palette: h.palettes[p], at: [] });
      groups.get(key)!.at.push({ x: side * (11 + d / 2), y: 0.15, z: z - w / 2, rot: side > 0 ? -Math.PI / 2 : Math.PI / 2, scale: h.scale });
      z -= w + 0.15;
    }
  }
  return groups;
}

function carGeometry(): THREE.BufferGeometry {
  // Side profile extruded and rounded: bonnet, windscreen, roof and boot read as a real car.
  const s = new THREE.Shape();
  s.moveTo(-2.1, 0.32);
  s.lineTo(-2.15, 0.78); s.quadraticCurveTo(-2.1, 0.95, -1.75, 0.98);
  s.lineTo(-1.35, 1.02); s.quadraticCurveTo(-0.95, 1.46, -0.55, 1.48);
  s.lineTo(0.45, 1.48); s.quadraticCurveTo(0.8, 1.44, 1.2, 0.98);
  s.lineTo(1.9, 0.88); s.quadraticCurveTo(2.15, 0.82, 2.15, 0.5);
  s.lineTo(2.1, 0.32); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -0.75);
  g.rotateY(-Math.PI / 2);
  return g;
}

export function createCity(options: { length?: number; people?: number; towers?: boolean } = {}): City {
  const length = options.length ?? 190;
  const r = rng(77);
  const group = new THREE.Group();
  const own: Array<{ dispose(): void }> = [];

  // ---- Ground: asphalt with lane markings and crossings, paved footpaths, a park beyond
  const asphalt = makeCanvasTexture(256, 512, (c, w, h) => {
    c.fillStyle = '#4b4e58';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { const v = 60 + r() * 45; c.fillStyle = `rgba(${v},${v},${v + 8},0.5)`; c.fillRect(r() * w, r() * h, 1.6, 1.6); }
    c.strokeStyle = 'rgba(35,37,44,0.55)'; c.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) { c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y); for (let j = 0; j < 7; j++) { x += (r() - 0.5) * 40; y += r() * 36; c.lineTo(x, y); } c.stroke(); }
    c.fillStyle = '#efe9d6';
    c.fillRect(10, 0, 5, h); c.fillRect(w - 15, 0, 5, h);
    c.fillStyle = '#ffd36b';
    c.fillRect(w / 2 - 6, 0, 4, h); c.fillRect(w / 2 + 2, 0, 4, h);
    c.fillStyle = '#efe9d6';
    for (let y = 0; y < h; y += 128) { c.fillRect(w * 0.27, y, 5, 60); c.fillRect(w * 0.73, y, 5, 60); }
  });
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(1, length / 24);
  const paving = makeCanvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#a9a6a0'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 185 + r() * 26; c.fillStyle = `rgb(${v},${v - 4},${v - 12})`; c.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); }
  });
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;
  paving.repeat.set(2, length / 4);
  const flat = (w: number, l: number, m: THREE.Material, x: number, y: number, z: number) => { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.receiveShadow = true; group.add(k); own.push(g); return k; };
  const zMid = 30 - length / 2;
  flat(14, length + 60, new THREE.MeshLambertMaterial({ map: asphalt }), 0, 0.02, zMid);
  const paveMat = new THREE.MeshLambertMaterial({ map: paving });
  const kerbMat = new THREE.MeshLambertMaterial({ color: 0xd8d5cc });
  for (const s of [-1, 1]) {
    flat(5, length + 60, paveMat, s * 9.6, 0.16, zMid);
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, length + 60), kerbMat);
    kerb.position.set(s * 7.05, 0.08, zMid);
    group.add(kerb);
  }
  flat(900, 900, new THREE.MeshLambertMaterial({ color: 0x8f959c }), 0, -0.02, -120);
  // Zebra crossing
  const zebra = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.02, 3.4), new THREE.MeshLambertMaterial({ color: 0xf5f1e6 }), 9);
  const o = new THREE.Object3D();
  for (let i = 0; i < 9; i++) { o.position.set(-5.8 + i * 1.45, 0.04, -9); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); zebra.setMatrixAt(i, o.matrix); }
  group.add(zebra);

  // ---- Buildings
  for (const h of placeHouses(length, r).values()) { const m = instanced(h.name, h.at, h.palette); m.castShadow = m.receiveShadow = true; group.add(m); }
  if (options.towers !== false) {
    const spots: Array<{ x: number; z: number; w: number; d: number; h: number }> = [];
    for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1; spots.push({ x: s * (42 + r() * 110), z: 20 - r() * (length + 130), w: 13 + r() * 12, d: 13 + r() * 12, h: 26 + r() ** 1.7 * 88 }); }
    // The avenue ends in a cluster of the tallest towers.
    for (let i = 0; i < 9; i++) spots.push({ x: -56 + i * 14, z: -length - 34 - (i % 3) * 20, w: 13, d: 14, h: 58 + ((i * 37) % 60) });
    group.add(buildTowers(spots));
  }

  // ---- Street furniture and trees
  const lamps: Placement[] = [], oaks: Placement[] = [], oaks2: Placement[] = [];
  for (let z = 8; z > -length; z -= 15) for (const s of [-1, 1]) {
    lamps.push({ x: s * 7.9, y: 0.16, z, rot: 0, scale: 4.4 });
    (r() < 0.5 ? oaks : oaks2).push({ x: s * 8.4, y: 0.1, z: z - 7.5, rot: r() * 6, scale: 1.7 + r() * 0.5 });
  }
  group.add(instanced('lamp', lamps));
  for (const [n, p] of [['oak', oaks], ['oak2', oaks2]] as Array<[ModelName, Placement[]]>) { const m = instanced(n, p); m.castShadow = true; group.add(m); }
  group.add(instanced('traffic_light', [{ x: 7.6, y: 0.16, z: -6.6, rot: 0, scale: 5 }, { x: -7.6, y: 0.16, z: -11.6, rot: Math.PI, scale: 5 }]));

  // ---- Cars
  const N = 14;
  const carGeo = carGeometry();
  const glassGeo = new THREE.BoxGeometry(1.76, 0.36, 1.5);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  own.push(carGeo, glassGeo, wheelGeo);
  const bodies = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.2 }), N);
  const glass = new THREE.InstancedMesh(glassGeo, new THREE.MeshStandardMaterial({ color: 0x1c2b3a, roughness: 0.15, metalness: 0.3 }), N);
  const wheels = new THREE.InstancedMesh(wheelGeo, new THREE.MeshLambertMaterial({ color: 0x1c1d22 }), N * 4);
  const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }), N * 2);
  const carColors = [0xd8433b, 0xf4f4f2, 0x2c6bd1, 0xf2b61f, 0x33363f, 0x2f9c74, 0xb9c1c9];
  const cars = Array.from({ length: N }, (_, i) => ({ dir: i % 2 ? 1 : -1, z: 20 - (i / N) * (length + 20) - r() * 5, v: 6 + r() * 3 }));
  for (let i = 0; i < N; i++) { bodies.setColorAt(i, new THREE.Color(carColors[i % carColors.length])); lights.setColorAt(i * 2, new THREE.Color(0xfff6d8)); lights.setColorAt(i * 2 + 1, new THREE.Color(0xff3020)); }
  for (const m of [bodies, glass, wheels, lights]) { m.frustumCulled = false; group.add(m); }
  bodies.castShadow = true;

  // ---- People
  const people: Array<{ c: Character; x: number; z: number; dir: number; phase: number; v: number; still: boolean }> = [];
  for (let i = 0; i < (options.people ?? 9); i++) {
    const c = createCharacter('citizen', CITIZEN_LOOKS[i % CITIZEN_LOOKS.length]);
    const s = i % 2 ? 1 : -1;
    people.push({ c, x: s * (8.9 + r() * 1.6), z: -3 - i * 4.2 - r() * 2, dir: r() < 0.5 ? 1 : -1, phase: r() * 6, v: 1.15 + r() * 0.4, still: i % 4 === 3 });
    c.root.scale.setScalar(1.0);
    group.add(c.root);
  }

  let fleeing = false;
  return {
    group,
    update(dt, time, panic) {
      if (panic > 0.9 && !fleeing) {
        // The crowd bursts out of the side streets and runs down the avenue.
        fleeing = true;
        people.forEach((p, i) => { p.z = -7 - i * 2.6; p.x = 3.6 + ((i * 5) % 7) * 0.95; });
      } else if (panic < 0.9) fleeing = false;
      cars.forEach((car, i) => {
        const v = car.v * (1 - panic * 0.75);
        car.z += car.dir * v * dt;
        const span = length + 30;
        if (car.z > 28) car.z -= span; else if (car.z < 28 - span) car.z += span;
        const x = car.dir > 0 ? -3.4 : 3.4;
        o.scale.setScalar(1); o.rotation.set(0, car.dir > 0 ? 0 : Math.PI, 0);
        o.position.set(x, 0.02, car.z); o.updateMatrix(); bodies.setMatrixAt(i, o.matrix);
        const put = (m: THREE.InstancedMesh, k: number, ox: number, oy: number, oz: number, rx = 0) => { o.position.set(x + ox, oy, car.z + oz * car.dir); o.rotation.x = rx; o.updateMatrix(); m.setMatrixAt(k, o.matrix); o.rotation.x = 0; };
        put(glass, i, 0, 1.22, -0.05);
        for (let w = 0; w < 4; w++) put(wheels, i * 4 + w, w % 2 ? 0.8 : -0.8, 0.34, w < 2 ? 1.3 : -1.3, (time * v) / 0.34);
        put(lights, i * 2, 0, 0.66, 2.24);
        put(lights, i * 2 + 1, 0, 0.72, -2.22);
      });
      for (const m of [bodies, glass, wheels, lights]) m.instanceMatrix.needsUpdate = true;
      for (const p of people) {
        if (p.still && panic < 0.1) { poseStanding(p.c, { time: time + p.phase, lookYaw: Math.sin(time * 0.5 + p.phase) * 0.5 }); p.c.root.position.set(p.x, 0.16, p.z); p.c.root.rotation.y = p.x > 0 ? -1.4 : 1.4; continue; }
        const scared = panic > 0.1;
        // First they stop and stare at the sky, then they run towards the camera.
        const stare = scared && panic < 0.45;
        if (stare) { poseStanding(p.c, { time: time + p.phase, lookPitch: -0.6, armsUp: p.still ? 0.35 : 0 }); p.c.root.rotation.y = Math.PI; p.c.root.position.set(p.x, 0.16, p.z); continue; }
        const v = scared ? 4.6 : p.v, dir = scared ? 1 : p.dir;
        p.phase += dt * (scared ? 10.5 : 5.4);
        p.z += dir * v * dt;
        if (!scared) { if (p.z > 6) p.dir = -1; if (p.z < -46) p.dir = 1; }
        poseWalk(p.c, p.phase, scared ? 1 : 0, scared ? 0.15 : 0);
        p.c.root.position.set(p.x, 0.16, p.z);
        p.c.root.rotation.y = dir > 0 ? 0 : Math.PI;
      }
    },
    dispose() {
      people.forEach((p) => p.c.dispose());
      own.forEach((g) => g.dispose());
    },
  };
}
