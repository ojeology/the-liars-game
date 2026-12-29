/**
 * World scenery: one distinctive landmark pass per campaign world.
 *
 * The generic environment pass (environment.ts) dresses the road with alien flora for
 * every theme. This module adds the scenery that makes each world recognisable at a
 * glance — refineries for Robot Territory, canopy giants for the jungle, lava rivers on
 * the volcanic world, ice arches, desert mesas and ruins, ocean domes and the space
 * station ring. Everything is merged per material inside a Kit so each world adds only
 * a handful of draw calls (mobile-friendly), and every placement uses the same
 * `isClearOfTrack` test so nothing grows through the road.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TrackData } from '../track/trackData';
import { isClearOfTrack } from '../track/trackData';
import type { WorldTheme } from './environment';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Merges primitives of one material into a single mesh. */
class Kit {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly color = new THREE.Color();

  add(geo: THREE.BufferGeometry, hex: number, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(...scale),
    ));
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    this.color.setHex(hex);
    for (let i = 0; i < n; i++) { col[i * 3] = this.color.r; col[i * 3 + 1] = this.color.g; col[i * 3 + 2] = this.color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return this;
  }

  build(roughness = 0.75, metalness = 0.05): THREE.Mesh | null {
    if (!this.parts.length) return null;
    const mesh = new THREE.Mesh(
      mergeGeometries(this.parts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, flatShading: false }),
    );
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
const sph = (r: number, seg = 10) => new THREE.SphereGeometry(r, seg, Math.max(6, Math.floor(seg * 0.7)));

interface Spot { x: number; z: number; i: number; side: number }

/** Ring of scenery spots beside (and outside) the circuit. */
function spots(track: TrackData, rnd: () => number, count: number, near: number, far: number): Spot[] {
  const out: Spot[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 20) {
    const i = Math.floor(rnd() * track.count);
    const side = rnd() < 0.5 ? -1 : 1;
    const d = near + rnd() * (far - near);
    const x = track.points[i].x + track.rightX[i] * side * d;
    const z = track.points[i].z + track.rightZ[i] * side * d;
    if (!isClearOfTrack(track, x, z, 9)) continue;
    out.push({ x, z, i, side });
  }
  return out;
}

/** An arch over the road at `sample`, built from two legs and a beam. */
function addArch(kit: Kit, track: TrackData, sample: number, groundAt: (x: number, z: number) => number, color: number, legColor: number, halfWidth = 16, height = 11): void {
  const i = sample % track.count;
  const p = track.points[i];
  const rx = track.rightX[i], rz = track.rightZ[i];
  const yaw = Math.atan2(track.tangentX[i], track.tangentZ[i]);
  for (const side of [-1, 1]) {
    const x = p.x + rx * side * halfWidth;
    const z = p.z + rz * side * halfWidth;
    const gy = groundAt(x, z);
    kit.add(box(1.6, height, 1.6), legColor, [x, gy + height / 2, z], [0, yaw, 0]);
  }
  kit.add(box(halfWidth * 2.4, 1.5, 1.5), color, [p.x, groundAt(p.x, p.z) + height, p.z], [0, yaw, 0]);
}

/** Builds the landmark pass for a world theme. Returns the group (may be empty). */
export function addWorldScenery(scene: THREE.Scene, theme: WorldTheme, track: TrackData, groundAt: (x: number, z: number) => number): THREE.Group {
  const group = new THREE.Group();
  group.name = `scenery-${theme}`;
  const rnd = mulberry32(9001 + theme.length * 131);

  if (theme === 'robotCity') {
    const kit = new Kit();
    // Refinery towers with smokestacks, cooling drums and pipe runs.
    for (const s of spots(track, rnd, 22, 30, 110)) {
      const gy = groundAt(s.x, s.z);
      const h = 12 + rnd() * 26;
      const w = 4 + rnd() * 5;
      kit.add(box(w, h, w), 0x59606f, [s.x, gy + h / 2, s.z], [0, rnd() * 3, 0]);
      kit.add(cyl(w * 0.35, w * 0.42, h * 0.5, 10), 0x3f4551, [s.x + w * 0.6, gy + h * 0.25, s.z], [0, 0, 0]);
      kit.add(cyl(0.9, 1.2, h * 0.55, 8), 0x2f343d, [s.x - w * 0.35, gy + h * 0.8, s.z + w * 0.3]);
      kit.add(cyl(w * 0.5, w * 0.5, 0.8, 10), 0xff8a2e, [s.x, gy + h + 0.4, s.z]);
    }
    // Gantry arches you race under.
    for (const sample of [120, 330, 560, 790]) addArch(kit, track, sample, groundAt, 0xff9a3a, 0x4a505c);
    // Pipe runs beside the road.
    for (const s of spots(track, rnd, 12, 17, 26)) {
      const gy = groundAt(s.x, s.z);
      const i = s.i;
      const yaw = Math.atan2(track.tangentX[i], track.tangentZ[i]);
      kit.add(cyl(0.9, 0.9, 16, 8), 0x6b5a4a, [s.x, gy + 1.1, s.z], [Math.PI / 2, yaw, 0]);
    }
    const mesh = kit.build(0.62, 0.35);
    if (mesh) group.add(mesh);
  }

  if (theme === 'jungle') {
    const kit = new Kit();
    // Canopy giants: tall trunks with layered crowns.
    for (const s of spots(track, rnd, 26, 26, 95)) {
      const gy = groundAt(s.x, s.z);
      const h = 16 + rnd() * 20;
      kit.add(cyl(1.1, 2.2, h, 9), 0x2f4a2a, [s.x, gy + h / 2, s.z]);
      for (let k = 0; k < 3; k++) {
        const r = 5.4 - k * 1.2;
        kit.add(sph(r, 9), k % 2 ? 0x2f9a4a : 0x1f7a3a, [s.x + (rnd() - 0.5) * 2, gy + h * 0.72 + k * 2.4, s.z + (rnd() - 0.5) * 2], [0, 0, 0], [1, 0.7, 1]);
      }
      kit.add(sph(0.8, 8), 0xb6ff3b, [s.x + 2, gy + h * 0.5, s.z + 2]);
    }
    // Hanging vines over the road and glowing root arches.
    for (const sample of [95, 300, 515, 720]) addArch(kit, track, sample, groundAt, 0x7cff6b, 0x2f5a32, 15, 12);
    // Root buttresses beside the track.
    for (const s of spots(track, rnd, 18, 16, 28)) {
      const gy = groundAt(s.x, s.z);
      kit.add(cone(2.4, 5 + rnd() * 3, 6), 0x3a5a34, [s.x, gy + 2.2, s.z], [0.12, rnd() * 3, 0.15]);
    }
    const mesh = kit.build(0.85, 0.02);
    if (mesh) group.add(mesh);
  }

  if (theme === 'volcano') {
    const kit = new Kit();
    // Cinder cones on the horizon.
    for (const s of spots(track, rnd, 16, 55, 150)) {
      const gy = groundAt(s.x, s.z);
      const h = 24 + rnd() * 40;
      kit.add(cone(14 + rnd() * 12, h, 9), 0x2a1410, [s.x, gy + h / 2, s.z]);
      kit.add(cyl(2.2, 3.4, 1.2, 8), 0xff7a2e, [s.x, gy + h - 0.4, s.z]);
    }
    // Basalt columns and cooled lava shelves beside the road.
    for (const s of spots(track, rnd, 26, 17, 60)) {
      const gy = groundAt(s.x, s.z);
      kit.add(cyl(0.9, 1.4, 4 + rnd() * 7, 6), 0x24120e, [s.x, gy + 2.2, s.z], [0, rnd() * 3, (rnd() - 0.5) * 0.2]);
    }
    // Volcanic rock arches.
    for (const sample of [140, 380, 640]) addArch(kit, track, sample, groundAt, 0xff7a2e, 0x2a1410, 16, 10);
    const mesh = kit.build(0.9, 0.02);
    if (mesh) group.add(mesh);
    // Lava rivers: glowing ribbons just outside the barriers.
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff4a1f, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    for (const s of spots(track, rnd, 9, 19, 34)) {
      const i = s.i;
      const yaw = Math.atan2(track.tangentX[i], track.tangentZ[i]);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(6 + rnd() * 6, 42 + rnd() * 60), lavaMat);
      strip.rotation.set(-Math.PI / 2, 0, yaw + Math.PI / 2);
      strip.position.set(s.x, groundAt(s.x, s.z) + 0.12, s.z);
      group.add(strip);
    }
  }

  if (theme === 'ice') {
    const kit = new Kit();
    // Ice spires and glacier walls.
    for (const s of spots(track, rnd, 28, 24, 100)) {
      const gy = groundAt(s.x, s.z);
      const h = 8 + rnd() * 22;
      kit.add(cone(1.6 + rnd() * 2.2, h, 6), 0xdff4ff, [s.x, gy + h / 2, s.z], [0, rnd() * 3, 0]);
      kit.add(cone(2.6 + rnd() * 2, h * 0.5, 6), 0xbfe0f5, [s.x + 1.6, gy + h * 0.25, s.z + 1.2], [0, rnd() * 3, 0]);
    }
    // Frozen arches you drive through.
    for (const sample of [110, 350, 600, 820]) addArch(kit, track, sample, groundAt, 0xeaf8ff, 0x9ec8e0, 15, 12);
    // Snow banks.
    for (const s of spots(track, rnd, 22, 16, 26)) {
      const gy = groundAt(s.x, s.z);
      kit.add(sph(2.4 + rnd() * 2, 8), 0xffffff, [s.x, gy + 0.5, s.z], [0, 0, 0], [1.4, 0.5, 1.4]);
    }
    const mesh = kit.build(0.45, 0.08);
    if (mesh) group.add(mesh);
  }

  if (theme === 'desert') {
    const kit = new Kit();
    // Mesas and buttes.
    for (const s of spots(track, rnd, 20, 40, 140)) {
      const gy = groundAt(s.x, s.z);
      const h = 18 + rnd() * 34;
      kit.add(cyl(9 + rnd() * 6, 12 + rnd() * 8, h, 7), 0xb08050, [s.x, gy + h / 2, s.z], [0, rnd() * 3, 0]);
      kit.add(cyl(10 + rnd() * 5, 9 + rnd() * 5, 2.5, 7), 0xd0a262, [s.x, gy + h + 1, s.z]);
    }
    // Ancient alien ruins: broken pillars and a gate.
    for (const s of spots(track, rnd, 16, 22, 46)) {
      const gy = groundAt(s.x, s.z);
      kit.add(box(1.6, 5 + rnd() * 7, 1.6), 0xd8c0a0, [s.x, gy + 3, s.z], [0, rnd(), (rnd() - 0.5) * 0.15]);
      kit.add(box(2.6, 0.5, 2.6), 0xc0a888, [s.x, gy + 0.25, s.z]);
    }
    for (const sample of [150, 470, 700]) {
      const i = sample % track.count;
      const p = track.points[i];
      const yaw = Math.atan2(track.tangentX[i], track.tangentZ[i]);
      kit.add(box(20, 2, 2.4), 0xd8c0a0, [p.x, groundAt(p.x, p.z) + 9, p.z], [0, yaw, 0]);
      for (const side of [-1, 1]) {
        const x = p.x + track.rightX[i] * side * 9.5;
        const z = p.z + track.rightZ[i] * side * 9.5;
        kit.add(box(2.4, 9, 2.4), 0xd8c0a0, [x, groundAt(x, z) + 4.5, z], [0, yaw, 0]);
      }
    }
    const mesh = kit.build(0.9, 0.0);
    if (mesh) group.add(mesh);
  }

  if (theme === 'ocean') {
    const kit = new Kit();
    // Pressurised domes and research towers.
    for (const s of spots(track, rnd, 18, 30, 95)) {
      const gy = groundAt(s.x, s.z);
      const r = 5 + rnd() * 7;
      kit.add(sph(r, 12), 0x8df0ff, [s.x, gy + r * 0.55, s.z], [0, 0, 0], [1, 0.8, 1]);
      kit.add(cyl(r * 0.4, r * 0.5, 6, 8), 0x1f6a7a, [s.x, gy + r * 0.8 + 3, s.z]);
      kit.add(sph(r * 0.5, 8), 0xff4fd8, [s.x, gy + r * 0.8 + 6.4, s.z]);
    }
    // Coral towers and rib arches.
    for (const s of spots(track, rnd, 22, 17, 40)) {
      const gy = groundAt(s.x, s.z);
      const h = 3 + rnd() * 9;
      kit.add(cone(1.1 + rnd(), h, 6), rnd() < 0.5 ? 0xff7ac0 : 0x59f3ff, [s.x, gy + h / 2, s.z], [0, rnd() * 3, 0]);
    }
    for (const sample of [130, 400, 660]) addArch(kit, track, sample, groundAt, 0x7dfff0, 0x1f6a7a, 16, 11);
    const mesh = kit.build(0.7, 0.12);
    if (mesh) group.add(mesh);
  }

  if (theme === 'cosmic') {
    const kit = new Kit();
    // Station modules and docking arms floating beside the ring.
    for (const s of spots(track, rnd, 20, 34, 120)) {
      const gy = groundAt(s.x, s.z) + 6 + rnd() * 22;
      const len = 8 + rnd() * 16;
      kit.add(cyl(2.4, 2.4, len, 10), 0xb0b8d0, [s.x, gy, s.z], [Math.PI / 2, rnd() * 3, 0]);
      kit.add(cyl(3.2, 3.2, 1.6, 10), 0xffd23f, [s.x, gy, s.z], [Math.PI / 2, rnd() * 3, 0]);
      kit.add(box(1.2, 6, 6), 0x6a7a9a, [s.x, gy - 4, s.z]);
    }
    // Ring arcs over the road.
    for (const sample of [90, 320, 560, 800]) {
      const i = sample % track.count;
      const p = track.points[i];
      const yaw = Math.atan2(track.tangentX[i], track.tangentZ[i]);
      kit.add(new THREE.TorusGeometry(15, 0.8, 6, 26, Math.PI), 0xffd23f, [p.x, groundAt(p.x, p.z), p.z], [0, yaw, 0]);
    }
    const mesh = kit.build(0.35, 0.6);
    if (mesh) group.add(mesh);
    // Nebula glow sprites.
    const glow = new THREE.SpriteMaterial({ color: 0xc8a6ff, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Sprite(glow.clone());
      sp.position.set((rnd() - 0.5) * 900, 120 + rnd() * 160, (rnd() - 0.5) * 900);
      sp.scale.setScalar(180 + rnd() * 220);
      group.add(sp);
    }
  }

  scene.add(group);
  return group;
}
