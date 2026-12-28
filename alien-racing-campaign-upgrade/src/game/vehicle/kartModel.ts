import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KartState } from './kartPhysics';
import type { DeployFrame, WeaponFrame } from '../characters/driverRig';
import { createDriverRig, DriverRig, DriverStyle } from '../characters/driverRig';
import { makeBannerTexture, makeGlowDotTexture } from '../render/textures';

/** Front-wheel steering angle at full lock (radians). */
const WHEEL_STEER_MAX = 0.42;
/** Wheel radius, used to convert forward speed into spin. */
const WHEEL_RADIUS = 0.62;
/** Steering wheel rotation at full lock (visual only). */
const WHEEL_VISUAL_LOCK = 1.4;

export type KartTheme = 'hero' | 'rival';
export type RaceResult = 'none' | 'win' | 'lose';
/** 0..1 HEAD BOOST activation amount for the driver pose and kart effects. */

export interface KartOptions {
  /** 'none' leaves the seat empty (used when the character stands beside the kart). */
  driver: DriverStyle | 'none';
  theme: KartTheme;
  plateNumber: string;
  /** Optional paint overrides (cosmetics, boss/battle colours). */
  palette?: Partial<ThemeColors>;
  /** Optional driver skin/material palette overrides (outfits, robot champion). */
  driverPalette?: Record<string, number>;
}

export interface FlameRig {
  group: THREE.Group;
  outer: THREE.Mesh;
  mid: THREE.Mesh;
  core: THREE.Mesh;
  glow: THREE.Sprite;
}

export interface KartModel {
  /** Root transform: position, heading (yaw), pitch and roll. */
  root: THREE.Group;
  /** Front wheel pivots (steer). */
  frontPivots: THREE.Object3D[];
  /** Wheel spin objects (all four). */
  wheelSpins: THREE.Object3D[];
  steeringWheel: THREE.Object3D;
  driver: DriverRig | null;
  /** Local-space exhaust nozzle positions. */
  exhaustPoints: THREE.Vector3[];
  /** Local-space rear tire road contact positions (for skidmarks). */
  rearTireLeft: THREE.Vector3;
  rearTireRight: THREE.Vector3;
  /** Layered flame rigs (outer plume, mid cone, white core, glow) shown during nitro. */
  flames: FlameRig[];
  /** Advance the visual animation for this frame. */
  update(state: KartState, dt: number, time: number, result: RaceResult, headBoost?: number, deploy?: DeployFrame, weapon?: WeaponFrame): void;
  /** Lets the driver react to a collision (strength ~ impact speed). */
  reactImpact(strength: number): void;
  dispose(): void;
}

export interface ThemeColors {
  paint: number;
  paintDark: number;
  nose: number;
  pods: number;
  stripe: number;
  glow: number;
  flame: number;
}

const THEMES: Record<KartTheme, ThemeColors> = {
  hero: { paint: 0xe2246b, paintDark: 0x9c0f4a, nose: 0x2de2e6, pods: 0xb6ff3b, stripe: 0xffd23f, glow: 0x2de2e6, flame: 0x2de2e6 },
  rival: { paint: 0x6b2bd6, paintDark: 0x3f1280, nose: 0xb6ff3b, pods: 0xff3ea5, stripe: 0x2de2e6, glow: 0xb6ff3b, flame: 0xff3ea5 },
};

/** Rounded box helper. */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
  const rr = Math.min(Math.max(r, 0.02), w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, rr), mat);
}

/** Positions a mesh and returns it. */
function placed(mesh: THREE.Mesh, x: number, y: number, z: number): THREE.Mesh {
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * Merges every plain coloured child mesh into one mesh per shading type, with the colours
 * baked into the vertices. This turns about 60 draw calls per kart into two.
 */
function batch(parent: THREE.Object3D, skip: Set<THREE.Object3D>): void {
  const groups = { lit: [] as THREE.BufferGeometry[], glow: [] as THREE.BufferGeometry[] };
  for (const child of [...parent.children]) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || skip.has(child) || mesh.children.length) continue;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    if (mat.map || mat.transparent) continue;
    mesh.updateMatrix();
    const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) mat.color.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (mat instanceof THREE.MeshBasicMaterial ? groups.glow : groups.lit).push(g);
    parent.remove(child);
  }
  if (groups.lit.length) parent.add(new THREE.Mesh(mergeGeometries(groups.lit), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.22 })));
  if (groups.glow.length) parent.add(new THREE.Mesh(mergeGeometries(groups.glow), new THREE.MeshBasicMaterial({ vertexColors: true })));
}

/** Alternating tread blocks around a tyre, merged into one geometry. */
function buildTread(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  const box = new THREE.BoxGeometry(0.26, 0.032, 0.14).toNonIndexed();
  const m = new THREE.Matrix4(), r = new THREE.Matrix4(), v = new THREE.Vector3();
  for (let i = 0; i < 16; i++) for (const side of [-1, 1]) {
    const a = ((i + (side > 0 ? 0.5 : 0)) / 16) * Math.PI * 2;
    m.makeRotationX(a).multiply(r.makeTranslation(side * 0.15, WHEEL_RADIUS - 0.004, 0));
    const p = box.getAttribute('position');
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m); idx.push(pos.length / 3); pos.push(v.x, v.y, v.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Seat anchor (driver hips) and pedal positions in body space. */
const SEAT = new THREE.Vector3(0, 0.98, -0.24);
/** The right foot (-X) works the accelerator, the left foot (+X) the brake. */
const PEDAL_ACCEL = new THREE.Vector3(-0.2, 0.86, 0.72);
const PEDAL_BRAKE = new THREE.Vector3(0.2, 0.86, 0.72);

export function createKartModel(options: KartOptions): KartModel {
  const colors = { ...THEMES[options.theme], ...(options.palette ?? {}) };
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.name = `kart-${options.theme}`;

  // Wheels and suspension arms attach to 'root' (unsprung); everything else is the sprung 'body'.
  const body = new THREE.Group();
  root.add(body);

  // ---- Materials (Lambert: cheap on mobile GPUs) ---------------------------
  const paint = new THREE.MeshLambertMaterial({ color: colors.paint });
  const paintDark = new THREE.MeshLambertMaterial({ color: colors.paintDark });
  const nose = new THREE.MeshLambertMaterial({ color: colors.nose });
  const pods = new THREE.MeshLambertMaterial({ color: colors.pods });
  const stripe = new THREE.MeshLambertMaterial({ color: colors.stripe });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1a0630 });
  const carbon = new THREE.MeshLambertMaterial({ color: 0x241236 });
  const tire = new THREE.MeshLambertMaterial({ color: 0x120820 });
  const chrome = new THREE.MeshLambertMaterial({ color: 0xd9c8ff });
  const glowMat = new THREE.MeshBasicMaterial({ color: colors.glow });
  const lights = new THREE.MeshBasicMaterial({ color: 0xfff4e0 });
  const tailLight = new THREE.MeshBasicMaterial({ color: 0x6b1030 });

  // ---- Chassis -------------------------------------------------------------
  // Sculpted teardrop tub: a lathed cocoon flattened vertically, so the body
  // flows nose-to-tail instead of reading as a slab-sided box.
  const tubProfile = [[0.02, -1.55], [0.40, -1.52], [0.64, -1.32], [0.84, -0.85], [0.95, -0.20], [0.97, 0.35], [0.88, 0.85], [0.68, 1.15], [0.30, 1.32], [0.02, 1.38]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const tubGeo = new THREE.LatheGeometry(tubProfile, 36);
  tubGeo.rotateX(Math.PI / 2);
  const tub = new THREE.Mesh(tubGeo, paint);
  tub.scale.set(1.06, 0.34, 1);
  tub.position.set(0, 0.60, -0.05);
  body.add(tub);
  // Centre spine stripe: a flattened capsule hugging the tub's crown.
  const spineGeo = new THREE.CapsuleGeometry(0.32, 1.5, 6, 16);
  spineGeo.rotateX(Math.PI / 2);
  const spine = new THREE.Mesh(spineGeo, stripe);
  spine.scale.set(1.05, 0.15, 1);
  spine.position.set(0, 0.93, -0.25);
  body.add(spine);
  // Cockpit coaming: a dark flattened dome the driver emerges from.
  const coaming = placed(new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), dark), 0, 0.80, -0.18);
  coaming.scale.set(0.86, 0.30, 1.45);
  body.add(coaming);
  // Nose: a tapered wedge that starts at the front axle and narrows forward, sitting on the chassis.
  const noseProfile = [[0.50, 0], [0.52, 0.22], [0.44, 0.55], [0.30, 0.85], [0.14, 1.05], [0.02, 1.14]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const noseGeo = new THREE.LatheGeometry(noseProfile, 28);
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.scale(1, 0.55, 1);
  const noseMesh = new THREE.Mesh(noseGeo, nose);
  noseMesh.position.set(0, 0.62, 1.02);
  body.add(noseMesh);
  // Front splitter under the nose
  body.add(placed(rbox(1.55, 0.09, 0.55, 0.03, carbon), 0, 0.38, 1.95));
  // Centre stripe runs up over the nose
  body.add(placed(rbox(0.22, 0.05, 1.05, 0.02, stripe), 0, 0.88, 1.62));
  // Chunky hood scoop with a glowing intake lip — reads instantly from behind.
  const scoop = placed(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), paintDark), 0, 0.92, 1.28);
  scoop.scale.set(0.30, 0.13, 0.52);
  scoop.rotation.x = -0.1;
  body.add(scoop);
  const scoopLip = placed(rbox(0.44, 0.1, 0.05, 0.02, glowMat), 0, 1.0, 1.74);
  scoopLip.rotation.x = -0.1;
  body.add(scoopLip);
  // Headlights recessed into the nose and small glow sprites just in front of them
  const headGlow = new THREE.SpriteMaterial({ map: makeGlowDotTexture(), color: 0xfff4e0, transparent: true, opacity: 0.7, depthWrite: false });
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), lights);
    lens.scale.set(1.35, 0.8, 0.6);
    lens.position.set(side * 0.3, 0.62, 2.12);
    body.add(lens);
    const g = new THREE.Sprite(headGlow);
    g.position.set(side * 0.3, 0.62, 2.2);
    g.scale.set(0.52, 0.52, 1);
    body.add(g);
    // Front indicator strips on the fenders
    body.add(placed(rbox(0.36, 0.06, 0.09, 0.02, glowMat), side * 1.08, 0.86, 1.52));
  }
  // Side intakes and glowing strips
  for (const side of [-1, 1]) {
    body.add(placed(rbox(0.1, 0.06, 2.0, 0.02, glowMat), side * 1.01, 0.82, -0.15));
  }

  // ---- Cockpit: seat bucket, dashboard and roll cage -----------------------
  body.add(placed(rbox(0.9, 0.22, 0.95, 0.08, carbon), 0, 0.78, SEAT.z));
  body.add(placed(rbox(0.72, 0.5, 0.16, 0.08, carbon), 0, 1.04, SEAT.z - 0.36));
  body.add(placed(rbox(0.8, 0.12, 0.3, 0.05, paintDark), 0, 0.94, 0.34));
  // Seat bolsters and a headrest hug the driver
  for (const side of [-1, 1]) {
    const bolsterGeo = new THREE.CapsuleGeometry(0.10, 0.5, 4, 12);
    bolsterGeo.rotateX(Math.PI / 2);
    const bolster = new THREE.Mesh(bolsterGeo, paintDark);
    bolster.position.set(side * 0.46, 0.98, SEAT.z + 0.02);
    body.add(bolster);
  }
  body.add(placed(rbox(0.5, 0.08, 0.17, 0.03, stripe), 0, 1.3, SEAT.z - 0.36));
  // Front bumper bar
  const bumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 1.7, 4, 10), chrome);
  bumper.rotation.z = Math.PI / 2;
  bumper.position.set(0, 0.54, 2.2);
  body.add(bumper);
  // Wide front wing with endplates and a glowing leading edge.
  const frontWingGeo = new THREE.CapsuleGeometry(0.16, 1.72, 6, 16);
  frontWingGeo.rotateZ(Math.PI / 2);
  const frontWing = new THREE.Mesh(frontWingGeo, paintDark);
  frontWing.scale.set(1, 0.30, 1.55);
  frontWing.position.set(0, 0.32, 2.05);
  body.add(frontWing);
  const frontGlowGeo = new THREE.CapsuleGeometry(0.035, 1.95, 4, 10);
  frontGlowGeo.rotateZ(Math.PI / 2);
  const frontGlow = new THREE.Mesh(frontGlowGeo, glowMat);
  frontGlow.scale.set(1, 0.5, 1);
  frontGlow.position.set(0, 0.34, 2.28);
  body.add(frontGlow);
  for (const side of [-1, 1]) {
    body.add(placed(rbox(0.07, 0.3, 0.56, 0.02, stripe), side * 1.02, 0.42, 2.05));
    body.add(placed(rbox(0.09, 0.28, 0.34, 0.03, carbon), side * 0.32, 0.44, 1.92));
  }
  // Roll hoop behind the driver (arch in the XY plane)
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.065, 8, 18, Math.PI), chrome);
  hoop.position.set(0, 0.8, -0.74);
  body.add(hoop);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.55, 6), chrome);
    strut.position.set(side * 0.44, 0.62, -0.7);
    body.add(strut);
  }
  // Wing mirrors on stalks — they catch a highlight from the chase cam.
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), chrome);
    stalk.rotation.z = side * 1.1;
    stalk.position.set(side * 0.62, 1.32, 0.55);
    body.add(stalk);
    const mirrorShell = placed(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), paintDark), side * 0.78, 1.42, 0.55);
    mirrorShell.scale.set(0.05, 0.11, 0.19);
    body.add(mirrorShell);
    const mirrorGlass = placed(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), chrome), side * 0.83, 1.42, 0.55);
    mirrorGlass.scale.set(0.02, 0.09, 0.16);
    body.add(mirrorGlass);
  }

  // Steering column and wheel
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.45, 8), chrome);
  column.position.set(0, 1.2, 0.52);
  column.rotation.x = -0.85;
  body.add(column);
  // Pedals
  for (const pedal of [PEDAL_ACCEL, PEDAL_BRAKE]) {
    const plate = placed(rbox(0.17, 0.2, 0.05, 0.02, chrome), pedal.x, pedal.y + 0.05, pedal.z + 0.16);
    plate.rotation.x = -0.55;
    body.add(plate);
  }

  // ---- Side pods, fenders and rear section ---------------------------------
  for (const side of [-1, 1]) {
    const podGeo = new THREE.CapsuleGeometry(0.30, 1.1, 6, 16);
    podGeo.rotateX(Math.PI / 2);
    const pod = new THREE.Mesh(podGeo, pods);
    pod.scale.set(0.85, 0.78, 1);
    pod.position.set(side * 1.05, 0.60, -0.2);
    body.add(pod);
    const podGlowGeo = new THREE.CapsuleGeometry(0.045, 1.3, 4, 10);
    podGlowGeo.rotateX(Math.PI / 2);
    const podGlow = new THREE.Mesh(podGlowGeo, glowMat);
    podGlow.scale.set(1, 0.55, 1);
    podGlow.position.set(side * 1.28, 0.44, -0.2);
    body.add(podGlow);
  }
  // Racing-number boards on the side pods (only when this kart carries a number).
  if (options.plateNumber) {
    const sideTex = makeBannerTexture(options.plateNumber, options.theme === 'hero' ? '#ffd23f' : '#b6ff3b', options.theme === 'hero' ? '#120524' : '#1a0630');
    for (const side of [-1, 1]) {
      const board = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.34), new THREE.MeshBasicMaterial({ map: sideTex }));
      board.position.set(side * 1.31, 0.62, -0.2);
      board.rotation.y = side * Math.PI / 2;
      body.add(board);
    }
  }
  // Chunky mudguard flares over the oversized wheels, with a painted crown stripe.
  const fenderPositions: Array<[number, number]> = [
    [-1.02, 1.02], [1.02, 1.02], [-1.02, -1.08], [1.02, -1.08],
  ];
  for (const [x, z] of fenderPositions) {
    const fenderGeo = new THREE.CapsuleGeometry(0.30, 0.9, 6, 16);
    fenderGeo.rotateX(Math.PI / 2);
    const fender = new THREE.Mesh(fenderGeo, paint);
    fender.scale.set(1.08, 0.42, 1);
    fender.position.set(x, 1.16, z);
    body.add(fender);
    const fenderStripeGeo = new THREE.CapsuleGeometry(0.16, 0.85, 4, 12);
    fenderStripeGeo.rotateX(Math.PI / 2);
    const fenderStripe = new THREE.Mesh(fenderStripeGeo, stripe);
    fenderStripe.scale.set(1.1, 0.35, 1);
    fenderStripe.position.set(x, 1.27, z);
    body.add(fenderStripe);
  }
  const engineHump = placed(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), carbon), 0, 0.82, -1.45);
  engineHump.scale.set(0.68, 0.30, 0.52);
  body.add(engineHump);
  const reactorShell = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 20), pods);
  reactorShell.position.set(0, 0.98, -1.98);
  body.add(reactorShell);
  const reactorCore = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), glowMat);
  reactorCore.position.set(0, 0.98, -1.98);
  body.add(reactorCore);

  // Exhausts and flames: LAYERED additive flame rigs per nozzle — a wide outer
  // plume, a bright mid cone, a white-hot core and a glow sprite at the tip.
  // (The old single solid cone looked like a dumb spike; this reads as fire.)
  const exhaustPoints: THREE.Vector3[] = [new THREE.Vector3(-0.44, 0.74, -1.98), new THREE.Vector3(0.44, 0.74, -1.98)];
  const flames: FlameRig[] = [];
  const pipeMat = new THREE.MeshLambertMaterial({ color: 0x6b5a8c });
  for (const p of exhaustPoints) {
    // Short, dark exhaust tips set into the rear panel, ending flush with the bumper.
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.32, 20), pipeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.copy(p).add(new THREE.Vector3(0, 0.02, 0.08));
    body.add(pipe);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), dark);
    inner.position.copy(p).add(new THREE.Vector3(0, 0.02, -0.06));
    inner.rotation.y = Math.PI;
    body.add(inner);
    const rig = new THREE.Group();
    rig.position.copy(p).add(new THREE.Vector3(0, 0.02, -0.12));
    const mkCone = (r: number, len: number, color: number, opacity: number): THREE.Mesh => {
      const geo = new THREE.ConeGeometry(r, len, 12);
      geo.rotateX(-Math.PI / 2); // cone tip points backwards (-Z)
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); // normal blending: additive cones pointing at the chase cam blow out to white
      mesh.position.z = -len / 2;
      rig.add(mesh);
      return mesh;
    };
    const outer = mkCone(0.38, 2.3, colors.flame, 0.35);
    const mid = mkCone(0.23, 1.7, colors.flame, 0.7);
    const core = mkCone(0.1, 0.95, 0xffffff, 0.9);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowDotTexture(), color: colors.flame, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(0.5, 0.5, 1);
    glow.position.z = -0.25;
    rig.add(glow);
    rig.visible = false;
    body.add(rig);
    flames.push({ group: rig, outer, mid, core, glow });
  }

  // Boost plume: one wide tapered energy cone trailing the whole kart (the
  // Beach-Buggy-style volume trail). Tier 3 cycles rainbow like the classics.
  const plumeGeo = new THREE.ConeGeometry(0.95, 5.4, 16);
  plumeGeo.rotateX(-Math.PI / 2);
  const plume = new THREE.Mesh(plumeGeo, new THREE.MeshBasicMaterial({ color: colors.flame, transparent: true, opacity: 0.26, depthWrite: false }));
  plume.position.set(0, 0.8, -4.6);
  plume.visible = false;
  body.add(plume);

  // Tail lights
  for (const side of [-1, 1]) {
    body.add(placed(rbox(0.38, 0.12, 0.06, 0.02, tailLight), side * 0.6, 0.7, -1.94));
  }

  // Rear wing: wide, with endplates and posts
  const rearWingGeo = new THREE.CapsuleGeometry(0.15, 2.3, 6, 16);
  rearWingGeo.rotateZ(Math.PI / 2);
  const rearWing = new THREE.Mesh(rearWingGeo, stripe);
  rearWing.scale.set(1, 0.32, 1.8);
  rearWing.position.set(0, 1.34, -1.78);
  body.add(rearWing);
  const flapGeo = new THREE.CapsuleGeometry(0.09, 2.05, 6, 14);
  flapGeo.rotateZ(Math.PI / 2);
  const wingFlap = new THREE.Mesh(flapGeo, paint);
  wingFlap.scale.set(1, 0.30, 1.7);
  wingFlap.position.set(0, 1.2, -1.72);
  wingFlap.rotation.x = 0.18;
  body.add(wingFlap);
  const rearGlowGeo = new THREE.CapsuleGeometry(0.03, 2.45, 4, 10);
  rearGlowGeo.rotateZ(Math.PI / 2);
  const rearGlow = new THREE.Mesh(rearGlowGeo, glowMat);
  rearGlow.position.set(0, 1.34, -2.05);
  body.add(rearGlow);
  for (const side of [-1, 1]) {
    body.add(placed(rbox(0.09, 0.62, 0.74, 0.03, paintDark), side * 1.29, 1.16, -1.76));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.85, 8), dark);
    post.position.set(side * 0.72, 1.02, -1.74);
    body.add(post);
  }
  // Racing number plate on the rear wing (canvas texture)
  const plateTex = makeBannerTexture(options.plateNumber, options.theme === 'hero' ? '#ffd23f' : '#b6ff3b', options.theme === 'hero' ? '#120524' : '#1a0630');
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.44), new THREE.MeshBasicMaterial({ map: plateTex }));
  plate.position.set(0, 1.34, -2.07);
  plate.rotation.y = Math.PI;
  body.add(plate);

  // ---- Wheels: tyres, rims and spokes; front pivots steer ------------------
  const tyreProfile = [[0.30, -0.29], [0.50, -0.285], [0.585, -0.21], [0.622, -0.09], [0.63, 0], [0.622, 0.09], [0.585, 0.21], [0.50, 0.285], [0.30, 0.29]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const tyreGeo = new THREE.LatheGeometry(tyreProfile, 40);
  tyreGeo.rotateZ(Math.PI / 2);
  // Tread blocks make the rotation readable at speed (one merged mesh per wheel).
  const treadGeo = buildTread();
  const treadMat = new THREE.MeshLambertMaterial({ color: 0x35304a });
  const rimGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.6, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.13, 0.74, 0.09);
  const frontPivots: THREE.Object3D[] = [];
  const wheelSpins: THREE.Object3D[] = [];
  const wheelPositions: Array<[number, number, boolean]> = [
    [-1.02, 1.02, true], [1.02, 1.02, true], [-1.02, -1.08, false], [1.02, -1.08, false],
  ];
  for (const [x, z, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(x, WHEEL_RADIUS, z);
    root.add(pivot);
    // Suspension arm from the chassis to the wheel hub (visible pushrod)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), chrome);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(x * 0.78, WHEEL_RADIUS + 0.12, z);
    body.add(arm);
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), glowMat);
    spring.position.set(x * 0.72, WHEEL_RADIUS + 0.28, z);
    body.add(spring);
    const spin = new THREE.Group();
    pivot.add(spin);
    spin.add(new THREE.Mesh(tyreGeo, tire));
    spin.add(new THREE.Mesh(treadGeo, treadMat));
    const rimMesh = new THREE.Mesh(rimGeo, new THREE.MeshStandardMaterial({ color: 0xd9c8ff, roughness: 0.28, metalness: 0.75 }));
    spin.add(rimMesh);
    const spokeA = new THREE.Mesh(spokeGeo, paintDark);
    const spokeB = new THREE.Mesh(spokeGeo, paintDark);
    spokeA.rotation.x = Math.PI / 4;
    spokeB.rotation.x = -Math.PI / 4;
    spin.add(spokeA);
    spin.add(spokeB);
    // Glowing rim rings on both faces + a hub cap: the wheels catch the eye at night.
    const ringGeo = new THREE.TorusGeometry(0.335, 0.045, 8, 22);
    ringGeo.rotateY(Math.PI / 2);
    for (const fx of [-0.29, 0.29]) {
      const ring = new THREE.Mesh(ringGeo, glowMat);
      ring.position.x = fx;
      spin.add(ring);
    }
    const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), glowMat);
    hubCap.scale.x = 0.55;
    spin.add(hubCap);
    batch(spin, new Set([rimMesh]));
    wheelSpins.push(spin);
    if (isFront) frontPivots.push(pivot);
  }

  // ---- Steering wheel (driver hands attach to it) --------------------------
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 1.36, 0.36);
  steeringWheel.rotation.x = 0.45;
  body.add(steeringWheel);
  steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.036, 8, 26), dark));
  steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.04), dark));
  steeringWheel.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glowMat));

  // ---- Visual upgrade detail kit (merged like the rest of the body) --------
  // Front canards: small aero winglets beside the nose.
  for (const side of [-1, 1]) {
    const canard = placed(rbox(0.56, 0.06, 0.4, 0.02, carbon), side * 0.86, 0.56, 2.0);
    canard.rotation.z = side * -0.18;
    body.add(canard);
    // Side skirt with a glowing lower edge.
    body.add(placed(rbox(0.18, 0.26, 1.1, 0.05, carbon), side * 1.16, 0.42, 0));
    body.add(placed(rbox(0.16, 0.07, 1.1, 0.02, glowMat), side * 1.22, 0.3, 0));
    // Wheel-arch flare trim strips.
  }
  // Roof fin + whip antenna with a glowing tip behind the driver.
  body.add(placed(rbox(0.09, 0.42, 0.85, 0.03, paintDark), 0, 1.28, -1.1));
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.72, 6), chrome);
  antenna.position.set(0.36, 1.34, -1.35);
  antenna.rotation.z = -0.2;
  body.add(antenna);
  const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glowMat);
  antennaTip.position.set(0.43, 1.68, -1.35);
  body.add(antennaTip);
  // Beach-buggy safety flag on the whip — a bright silhouette marker that flutters with speed.
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.19, 0.02, 0, 0, -0.88, 0, -0.19, 0.02], 3));
  flagGeo.computeVertexNormals();
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshBasicMaterial({ color: colors.glow, side: THREE.DoubleSide }));
  flag.position.set(0.43, 1.68, -1.35);
  body.add(flag);
  // Twin deck exhaust stacks with glowing rings.
  for (const side of [-1, 1]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.38, 10), pipeMat);
    stack.position.set(side * 0.44, 1.14, -1.52);
    body.add(stack);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.032, 6, 14), glowMat);
    ring.position.set(side * 0.44, 1.32, -1.52);
    ring.rotation.x = Math.PI / 2;
    body.add(ring);
  }
  // Dashboard holo screen (tilted glowing panel).
  const holo = placed(rbox(0.74, 0.36, 0.04, 0.02, glowMat), 0, 1.24, 0.55);
  holo.rotation.x = -0.5;
  body.add(holo);
  // Underbody glow pool so the kart reads planted and lit at speed.
  const underGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.5), new THREE.MeshBasicMaterial({ map: makeGlowDotTexture(), color: colors.glow, transparent: true, opacity: 0.65, depthWrite: false }));
  underGlow.rotation.x = -Math.PI / 2;
  underGlow.position.set(0, 0.14, -0.1);
  body.add(underGlow);

  const tails = new Set<THREE.Object3D>(body.children.filter((c) => (c as THREE.Mesh).material === tailLight));
  batch(steeringWheel, new Set());
  batch(body, new Set<THREE.Object3D>([reactorCore, flag, ...tails])); // flame rigs are groups: batch() skips them naturally

  // ---- Driver (human hero or alien rival) ----------------------------------
  const driver = options.driver === 'none' ? null : createDriverRig(options.driver, {
    frame: body,
    kartRoot: root,
    wheel: steeringWheel,
    seat: SEAT.clone(),
    pedalAccel: PEDAL_ACCEL.clone(),
    pedalBrake: PEDAL_BRAKE.clone(),
  }, options.driverPalette);

  // Karts cast and receive shadows (flame rigs and glow sprites excluded via transparency).
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m.material as THREE.Material | undefined)?.transparent) { m.castShadow = true; m.receiveShadow = true; }
  });

  return {
    root,
    frontPivots,
    wheelSpins,
    steeringWheel,
    driver,
    exhaustPoints,
    rearTireLeft: new THREE.Vector3(-1.02, 0.02, -1.08),
    rearTireRight: new THREE.Vector3(1.02, 0.02, -1.08),
    flames,
    update(state, dt, time, result, headBoost, deploy, weapon) {
      // Front wheels steer visually; they droop slightly while airborne off a ramp.
      const steerAngle = -state.steer * WHEEL_STEER_MAX;
      for (const p of frontPivots) {
        p.rotation.y = steerAngle;
        p.position.y = WHEEL_RADIUS - (state.airborne ? 0.14 : 0);
      }

      // Wheels spin with road speed
      const spinDelta = (state.forwardSpeed * dt) / WHEEL_RADIUS;
      for (const s of wheelSpins) s.rotation.x += spinDelta;

      steeringWheel.rotation.z = -state.steer * WHEEL_VISUAL_LOCK;
      // Safety flag flutters harder the faster the kart goes.
      const flagSpeed = Math.min(1, Math.abs(state.forwardSpeed) / 40);
      flag.rotation.y = 0.45 + Math.sin(time * (6 + flagSpeed * 22)) * (0.1 + flagSpeed * 0.35);
      flag.rotation.z = Math.sin(time * (9 + flagSpeed * 18) + 1.2) * 0.1;

      // Sprung body: bounces on the suspension over kerbs and bumps, pitches under
      // acceleration/braking and rolls in corners. Wheels stay planted on the road.
      body.position.y = state.suspensionY;
      body.rotation.set(state.suspensionPitch - (state.nitroActive || state.manualBoostActive || state.voltSurgeActive ? 0.04 : 0), 0, state.suspensionRoll + state.bodyRoll * 0.7, 'YXZ');
      // Brake lights brighten while braking; headlights pulse during a boost.
      tailLight.color.setHex(state.braking ? 0xff2d55 : 0x6b1030);
      const glowPulse = state.nitroActive || state.manualBoostActive || state.voltSurgeActive ? 0.8 + Math.sin(time * 30) * 0.2 : 0.7;
      headGlow.opacity = glowPulse;

      const speedNorm = Math.min(1, Math.max(0, state.forwardSpeed) / 58);
      driver?.update(
        {
          steer: state.steer,
          drifting: state.drifting,
          braking: state.braking ? 1 : 0,
          boosting: state.nitroActive || state.manualBoostActive || state.voltSurgeActive ? 1 : 0,
          speedNorm,
          victory: result === 'win' ? 1 : 0,
          defeat: result === 'lose' ? 1 : 0,
          headBoost: headBoost ?? 0,
        },
        dt,
        time,
        deploy,
        weapon,
      );

      // Reactor pulse and nitro flames
      const pulse = 0.85 + Math.sin(time * 12) * 0.18;
      reactorCore.scale.set(pulse, pulse, pulse);
      const showFlame = state.nitroActive || state.manualBoostActive || state.voltSurgeActive;
      const tierColor = state.activeNitroTier === 3 ? 0xffd23f : state.activeNitroTier === 2 ? 0xff3ea5 : colors.flame;
      const flameWhite = new THREE.Color(0xffffff);
      for (const f of flames) {
        f.group.visible = showFlame;
        if (showFlame) {
          (f.outer.material as THREE.MeshBasicMaterial).color.setHex(tierColor);
          (f.mid.material as THREE.MeshBasicMaterial).color.setHex(tierColor);
          (f.core.material as THREE.MeshBasicMaterial).color.setHex(tierColor).lerp(flameWhite, 0.3);
          (f.glow.material as THREE.SpriteMaterial).color.setHex(tierColor);
          const flicker = 0.9 + Math.sin(time * 42) * 0.2;
          const lengthMult = state.activeNitroTier === 3 ? 1.35 : state.activeNitroTier === 2 ? 1.18 : 1.0;
          f.outer.scale.set(flicker, flicker, (1 + Math.sin(time * 36) * 0.25) * lengthMult);
          f.mid.scale.set(flicker * 0.95, flicker * 0.95, (1 + Math.sin(time * 47 + 1.3) * 0.35) * lengthMult);
          f.core.scale.set(1, 1, (0.85 + Math.sin(time * 55 + 2.1) * 0.3) * lengthMult);
          const gs = (0.55 + Math.sin(time * 31) * 0.16) * lengthMult;
          f.glow.scale.set(gs, gs, 1);
        }
      }
      plume.visible = showFlame;
      if (showFlame) {
        const pm = plume.material as THREE.MeshBasicMaterial;
        if (state.activeNitroTier === 3) pm.color.setHSL((time * 0.6) % 1, 0.9, 0.6);
        else pm.color.setHex(tierColor);
        const plength = (state.activeNitroTier === 3 ? 1.5 : state.activeNitroTier === 2 ? 1.25 : 1.0) * (0.92 + Math.sin(time * 30) * 0.1);
        plume.scale.set(1, 1, plength);
        plume.position.z = -2.1 - 2.7 * plength;
      }
    },
    reactImpact(strength: number) {
      driver?.reactImpact(strength);
    },
    dispose() {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    },
  };
}
