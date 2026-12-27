import * as THREE from "three";
import { ROAD_HALF_WIDTH, SAMPLE_COUNT, type Track } from "./track";
import { makeBannerTexture, makeGroundTexture, makePlanetTexture, makeSkyTexture } from "./textures";

export interface Environment {
  update(time: number): void;
  dispose(): void;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Disposable = { dispose(): void };

const CREAM = 0xf6efe0;
const ORANGE = 0xff7a1a;
const LIME = 0x9bd63b;
const TEAL = 0x2f9c8f;
const CORAL = 0xe8467c;
const SLATE = 0x2b3238;
const RUST = 0xc8652f;

/**
 * Planet Velora: teal sky, olive plains, four visually distinct track sections -
 * Crystal Gardens (start), Fungal Vale, Rust Spires (hairpin), Skybound Reach (floating stones).
 * Everything is instanced or single-mesh and lit by hemisphere + one directional light (no shadows).
 */
export function buildEnvironment(scene: THREE.Scene, track: Track): Environment {
  const rnd = mulberry32(20260);
  const disposables: Disposable[] = [];
  const keep = <T extends Disposable>(d: T): T => {
    disposables.push(d);
    return d;
  };

  scene.fog = new THREE.Fog(0xf1e3b4, 130, 980);

  // Sky dome
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(760, 24, 12)),
    keep(new THREE.MeshBasicMaterial({ map: keep(makeSkyTexture()), side: THREE.BackSide, fog: false })),
  );
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xdff6ee, 0x6b7a3a, 1.15));
  const sun = new THREE.DirectionalLight(0xfff0d2, 1.7);
  sun.position.set(120, 220, 90);
  scene.add(sun);

  // Plains
  const groundTex = keep(makeGroundTexture());
  groundTex.repeat.set(90, 90);
  const ground = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1700, 1700)),
    keep(new THREE.MeshLambertMaterial({ map: groundTex })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.36;
  scene.add(ground);

  // Road, shoulders, barriers, start line
  scene.add(track.buildMeshes());

  // Gas giant and moon on the horizon
  const planet = new THREE.Mesh(
    keep(new THREE.SphereGeometry(95, 24, 16)),
    keep(new THREE.MeshBasicMaterial({ map: keep(makePlanetTexture()), fog: false })),
  );
  planet.position.set(290, 100, 480);
  planet.rotation.z = 0.35;
  scene.add(planet);
  const moon = new THREE.Mesh(
    keep(new THREE.SphereGeometry(26, 16, 12)),
    keep(new THREE.MeshBasicMaterial({ color: CREAM, fog: false })),
  );
  moon.position.set(-430, 160, 300);
  scene.add(moon);

  // Distant mountain ring
  const mountains = new THREE.InstancedMesh(
    keep(new THREE.ConeGeometry(70, 110, 6)),
    keep(new THREE.MeshLambertMaterial({ color: 0x2f6f66 })),
    18,
  );
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rnd() * 0.3;
    const r = 520 + rnd() * 90;
    pos.set(Math.cos(a) * r, -2, Math.sin(a) * r);
    quat.setFromAxisAngle(up, rnd() * Math.PI);
    const s = 0.7 + rnd() * 0.9;
    scale.set(s, s * (0.8 + rnd() * 0.6), s);
    mountains.setMatrixAt(i, m4.compose(pos, quat, scale));
  }
  mountains.instanceMatrix.needsUpdate = true;
  scene.add(mountains);

  // --- Vegetation and rock instancing
  const geo = {
    crystal: keep(new THREE.ConeGeometry(0.7, 2.4, 5)).translate(0, 1.2, 0),
    stem: keep(new THREE.CylinderGeometry(0.28, 0.45, 2.4, 8)).translate(0, 1.2, 0),
    cap: keep(new THREE.SphereGeometry(1.5, 10, 7)).scale(1, 0.55, 1).translate(0, 2.45, 0),
    rock: keep(new THREE.DodecahedronGeometry(1.4, 0)).translate(0, 1.0, 0),
    spire: keep(new THREE.ConeGeometry(2.2, 12, 6)).translate(0, 6, 0),
    trunk: keep(new THREE.CylinderGeometry(0.18, 0.32, 4.5, 6)).translate(0, 2.25, 0),
    frond: keep(new THREE.ConeGeometry(2.1, 1.1, 8)).rotateX(Math.PI).translate(0, 4.6, 0),
    stone: keep(new THREE.DodecahedronGeometry(1.2, 0)),
  };
  const lam = (color: number, emissive = 0x000000, emissiveIntensity = 0) =>
    keep(new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity }));
  const mats = {
    crystal: lam(0x9ff2e8, 0x1f8f86, 0.55),
    stem: lam(0xefe4c8),
    cap: lam(CORAL, 0x5a1030, 0.35),
    rock: lam(RUST),
    spire: lam(0xb5552a),
    trunk: lam(0x8a5a3c),
    frond: lam(LIME, 0x2f5a10, 0.2),
    stone: lam(0x7fa39c),
  };
  type Key = keyof typeof geo;
  const capacity: Record<Key, number> = { crystal: 320, stem: 150, cap: 150, rock: 280, spire: 90, trunk: 170, frond: 170, stone: 40 };
  const inst = {} as Record<Key, THREE.InstancedMesh>;
  for (const key of Object.keys(geo) as Key[]) {
    const mesh = new THREE.InstancedMesh(geo[key], mats[key], capacity[key]);
    mesh.frustumCulled = false;
    inst[key] = mesh;
    scene.add(mesh);
  }
  const counts: Record<Key, number> = { crystal: 0, stem: 0, cap: 0, rock: 0, spire: 0, trunk: 0, frond: 0, stone: 0 };
  const place = (key: Key, x: number, y: number, z: number, rotY: number, sx: number, sy: number, sz: number) => {
    const mesh = inst[key];
    if (counts[key] >= capacity[key]) return;
    pos.set(x, y, z);
    quat.setFromAxisAngle(up, rotY);
    scale.set(sx, sy, sz);
    mesh.setMatrixAt(counts[key], m4.compose(pos, quat, scale));
    counts[key]++;
  };
  const tmp = new THREE.Vector3();

  for (let i = 0; i < SAMPLE_COUNT; i += 3) {
    const s = track.samples[i];
    const prog = i / SAMPLE_COUNT;
    const section = prog < 0.22 ? 0 : prog < 0.46 ? 1 : prog < 0.66 ? 2 : 3;
    for (const side of [-1, 1]) {
      if (rnd() < 0.18) continue;
      const off = ROAD_HALF_WIDTH + 3.5 + rnd() * 42;
      const x = s.pos.x + s.right.x * off * side;
      const z = s.pos.z + s.right.z * off * side;
      tmp.set(x, 0, z);
      const y = track.heightAt(tmp);
      const rot = rnd() * Math.PI * 2;
      const k = rnd();
      if (section === 0) {
        if (k < 0.6) {
          for (let j = 0; j < 3; j++) {
            const sc = 0.8 + rnd() * 1.2;
            place("crystal", x + (rnd() - 0.5) * 2.6, y, z + (rnd() - 0.5) * 2.6, rot, sc, sc * (1 + rnd() * 0.8), sc);
          }
        } else if (k < 0.8) {
          const sc = 0.6 + rnd() * 0.4;
          place("stem", x, y, z, rot, sc, sc, sc);
          place("cap", x, y, z, rot, sc, sc, sc);
        } else {
          const sc = 0.6 + rnd() * 0.8;
          place("rock", x, y, z, rot, sc, sc * 0.8, sc);
        }
      } else if (section === 1) {
        if (k < 0.7) {
          const sc = 1.2 + rnd() * 1.2;
          place("stem", x, y, z, rot, sc, sc, sc);
          place("cap", x, y, z, rot, sc, sc, sc);
        } else if (k < 0.85) {
          const sc = 0.9 + rnd() * 1.0;
          place("crystal", x, y, z, rot, sc, sc * 1.5, sc);
        } else {
          const sc = 1 + rnd() * 1.4;
          place("rock", x, y, z, rot, sc, sc, sc);
        }
      } else if (section === 2) {
        if (k < 0.5) {
          const sc = 1 + rnd() * 1.8;
          place("rock", x, y, z, rot, sc, sc * (0.7 + rnd() * 0.6), sc);
        } else if (k < 0.8) {
          const sc = 0.7 + rnd() * 0.8;
          place("spire", x, y, z, rot, sc, sc, sc);
        } else {
          const sc = 0.7 + rnd() * 0.5;
          place("stem", x, y, z, rot, sc, sc, sc);
          place("cap", x, y, z, rot, sc, sc, sc);
        }
      } else if (k < 0.55) {
        const sc = 0.9 + rnd() * 0.8;
        place("trunk", x, y, z, rot, sc, sc, sc);
        place("frond", x, y, z, rot, sc, sc, sc);
      } else if (k < 0.8) {
        const sc = 0.8 + rnd() * 1.4;
        place("rock", x, y, z, rot, sc, sc, sc);
      } else {
        const sc = 0.8 + rnd() * 0.9;
        place("crystal", x, y, z, rot, sc, sc * 1.4, sc);
      }
    }
  }
  for (const key of Object.keys(geo) as Key[]) {
    if (key === "stone") continue; // floating stones are filled below
    inst[key].count = counts[key];
    inst[key].instanceMatrix.needsUpdate = true;
  }

  // Floating stones over the Skybound Reach (animated)
  const stoneData: { x: number; y: number; z: number; s: number; phase: number; rot: number }[] = [];
  for (let i = 0; i < 28; i++) {
    const idx = Math.floor((0.56 + rnd() * 0.44) * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = track.samples[idx];
    const off = (ROAD_HALF_WIDTH + 10 + rnd() * 40) * (rnd() < 0.5 ? -1 : 1);
    const x = s.pos.x + s.right.x * off;
    const z = s.pos.z + s.right.z * off;
    stoneData.push({ x, y: s.pos.y + 9 + rnd() * 16, z, s: 1.4 + rnd() * 2.6, phase: rnd() * Math.PI * 2, rot: rnd() * Math.PI });
  }
  inst.stone.count = stoneData.length;

  // Start gate with banner
  const gate = new THREE.Group();
  const s0 = track.samples[0];
  const yaw0 = track.yawAt(0);
  const pillarMat = lam(SLATE);
  const trimMat = lam(ORANGE);
  const pillarGeo = keep(new THREE.BoxGeometry(1.4, 9, 1.4));
  for (const side of [-1, 1]) {
    const px = s0.pos.x + s0.right.x * (ROAD_HALF_WIDTH + 2.4) * side;
    const pz = s0.pos.z + s0.right.z * (ROAD_HALF_WIDTH + 2.4) * side;
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, s0.pos.y + 4.5, pz);
    gate.add(pillar);
    const trim = new THREE.Mesh(keep(new THREE.BoxGeometry(1.7, 0.5, 1.7)), trimMat);
    trim.position.set(px, s0.pos.y + 9.1, pz);
    gate.add(trim);
  }
  const bannerMat = keep(new THREE.MeshBasicMaterial({ map: keep(makeBannerTexture("ALIEN RACING")) }));
  const span = (ROAD_HALF_WIDTH + 2.4) * 2 + 1.4;
  const beam = new THREE.Mesh(keep(new THREE.BoxGeometry(span, 2.2, 1.0)), [trimMat, trimMat, trimMat, trimMat, bannerMat, bannerMat]);
  beam.position.set(s0.pos.x, s0.pos.y + 10.1, s0.pos.z);
  beam.rotation.y = yaw0;
  gate.add(beam);
  scene.add(gate);

  // Ring arches marking the three landmark corners
  const arches: [number, number][] = [[0.3, CREAM], [0.52, ORANGE], [0.8, TEAL]];
  for (const [prog, color] of arches) {
    const idx = Math.floor(prog * SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = track.samples[idx];
    const arch = new THREE.Mesh(keep(new THREE.TorusGeometry(ROAD_HALF_WIDTH + 2.6, 0.65, 8, 32, Math.PI)), lam(color));
    arch.position.copy(s.pos);
    arch.rotation.y = track.yawAt(idx);
    scene.add(arch);
  }

  return {
    update(time: number) {
      for (let i = 0; i < stoneData.length; i++) {
        const d = stoneData[i];
        pos.set(d.x, d.y + Math.sin(time * 0.6 + d.phase) * 1.2, d.z);
        quat.setFromAxisAngle(up, d.rot + time * 0.15);
        scale.setScalar(d.s);
        inst.stone.setMatrixAt(i, m4.compose(pos, quat, scale));
      }
      inst.stone.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
