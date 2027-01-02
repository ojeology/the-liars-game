import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createKartModel, RaceResult } from './kartModel';
import { loftHull } from './loft';
import { createDriverRig, DriverRig, DriverPose, RigAction } from '../characters/driverRig';
import type { OpponentSpec, VehicleKind } from '../campaign/campaignData';
import type { KartState } from './kartPhysics';

/**
 * Procedural alien racing vehicles. Every vehicle category has its own silhouette,
 * wheel layout and riding position, so opponents are recognisable from a distance.
 * Static parts are merged into a single vertex-coloured mesh per vehicle; wheels stay
 * separate so they can spin and steer.
 */
export interface VehicleModel {
  root: THREE.Group;
  /** The seated driver rig (props and actions attach here), when this vehicle has one. */
  driver?: DriverRig | null;
  update(state: KartState, dt: number, time: number, result?: RaceResult, action?: RigAction): void;
  dispose(): void;
}

/** Vertex-coloured geometry builder: merges many primitives into one draw call. */
class Kit {
  private readonly lit: THREE.BufferGeometry[] = [];
  private readonly glow: THREE.BufferGeometry[] = [];
  private readonly tmpColor = new THREE.Color();

  add(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, glow = false): this {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    this.tmpColor.setHex(color);
    for (let i = 0; i < n; i++) { col[i * 3] = this.tmpColor.r; col[i * 3 + 1] = this.tmpColor.g; col[i * 3 + 2] = this.tmpColor.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (glow ? this.glow : this.lit).push(g);
    return this;
  }

  build(litMat: THREE.Material, glowMat: THREE.Material): THREE.Group {
    const grp = new THREE.Group();
    if (this.lit.length) grp.add(new THREE.Mesh(mergeGeometries(this.lit), litMat));
    if (this.glow.length) grp.add(new THREE.Mesh(mergeGeometries(this.glow), glowMat));
    return grp;
  }
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);

interface WheelSpec { x: number; y: number; z: number; r: number; w: number; front: boolean }

function makeWheel(r: number, w: number, color: number, hub: number): { group: THREE.Group; spin: THREE.Group } {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 14), new THREE.MeshLambertMaterial({ color: 0x14121c }));
  tyre.rotation.z = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w * 1.04, 10), new THREE.MeshLambertMaterial({ color }));
  rim.rotation.z = Math.PI / 2;
  const hubMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, r * 0.95, r * 0.22), new THREE.MeshLambertMaterial({ color: hub }));
  spin.add(tyre, rim, hubMesh);
  // Glowing rim rings so alien wheels read at distance and at night.
  const ringGeo = new THREE.TorusGeometry(r * 0.55, Math.max(0.03, r * 0.09), 6, 18);
  ringGeo.rotateY(Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: hub });
  for (const fx of [-w / 2 - 0.015, w / 2 + 0.015]) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.x = fx;
    spin.add(ring);
  }
  group.add(spin);
  return { group, spin };
}

/** Builds crest decoration relative to a driver's head (world-positioned in vehicle space). */
function addCrest(body: THREE.Object3D, headPos: THREE.Vector3, spec: OpponentSpec, colorMat: THREE.Material, glowMat: THREE.Material): void {
  if (!spec.crest || spec.crest === 'none') return;
  const g = new THREE.Group();
  g.position.copy(headPos);
  const p = spec.palette;
  if (spec.crest === 'horns') {
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 6), colorMat);
      horn.position.set(s * 0.14, 0.22, 0);
      horn.rotation.z = -s * 0.5;
      g.add(horn);
    }
  } else if (spec.crest === 'antennae') {
    for (const s of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.34, 5), colorMat);
      stalk.position.set(s * 0.1, 0.3, 0);
      stalk.rotation.z = -s * 0.25;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), glowMat);
      tip.position.set(s * 0.18, 0.48, 0);
      g.add(stalk, tip);
    }
  } else if (spec.crest === 'spikes') {
    for (let i = 0; i < 4; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), i % 2 ? glowMat : colorMat);
      spike.position.set(0, 0.26 - i * 0.02, -0.18 + i * 0.12);
      spike.rotation.x = -0.35;
      g.add(spike);
    }
  } else if (spec.crest === 'crown') {
    // A jagged metal crown: the champion's right to rule, visible from the chase camera.
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 18), glowMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.2, 0);
    g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 4), colorMat);
      spike.position.set(Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15);
      spike.rotation.z = Math.cos(a) * 0.35;
      spike.rotation.x = -Math.sin(a) * 0.35;
      g.add(spike);
    }
  } else if (spec.crest === 'tentacles') {
    // Tentacle hair: five curling strands that sway (rotated a little each frame by the
    // vehicle's animation loop reading group.userData.sway).
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const tentacle = new THREE.Group();
      tentacle.position.set(Math.cos(a) * 0.12, 0.16, Math.sin(a) * 0.12);
      let parent: THREE.Object3D = tentacle;
      for (let seg = 0; seg < 3; seg++) {
        const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.032 - seg * 0.007, 0.038 - seg * 0.007, 0.13, 5), seg === 2 ? glowMat : colorMat);
        piece.position.y = 0.065;
        const joint = new THREE.Group();
        joint.position.y = seg === 0 ? 0 : 0.125;
        joint.rotation.z = Math.cos(a) * 0.22 + seg * 0.12;
        joint.add(piece);
        parent.add(joint);
        parent = joint;
      }
      g.add(tentacle);
    }
  } else if (spec.crest === 'crystal') {
    // Grown crystal antlers: tall, faceted, glowing at the tips.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2 + i * 0.08, 5), i === 2 ? glowMat : colorMat);
        shard.position.set(s * (0.1 + i * 0.045), 0.24 + i * 0.06, (i - 1) * 0.06);
        shard.rotation.z = -s * (0.25 + i * 0.1);
        g.add(shard);
      }
    }
  } else if (spec.crest === 'mandibles') {
    // Insect mandibles: two curved pincers in front of the face plus two feelers.
    for (const s of [-1, 1]) {
      const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.26, 5), colorMat);
      pincer.position.set(s * 0.1, 0.02, 0.16);
      pincer.rotation.set(1.15, 0, s * 0.5);
      g.add(pincer);
      const feeler = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.3, 4), glowMat);
      feeler.position.set(s * 0.13, 0.26, 0.06);
      feeler.rotation.set(0.2, 0, -s * 0.55);
      g.add(feeler);
    }
  } else if (spec.crest === 'plumes') {
    // Feather/mane plumes for the desert champion.
    for (let i = 0; i < 7; i++) {
      const a = -0.9 + (i / 6) * 1.8;
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.34, 4), i % 2 ? glowMat : colorMat);
      plume.position.set(Math.sin(a) * 0.16, 0.26, -0.04 - Math.cos(a) * 0.05);
      plume.rotation.set(-0.35 - Math.cos(a) * 0.2, 0, Math.sin(a) * 0.6);
      g.add(plume);
    }
  } else if (spec.crest === 'orbit') {
    // Hovering orbital rings + satellites: the cosmic champion's halo.
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2 + i * 0.07, 0.012, 5, 20), glowMat);
      ring.position.set(0, 0.26 + i * 0.05, 0);
      ring.rotation.set(Math.PI / 2 + 0.3 - i * 0.5, i * 0.6, 0);
      g.add(ring);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), colorMat);
      moon.position.set(Math.cos(a) * 0.24, 0.28, Math.sin(a) * 0.24);
      g.add(moon);
    }
  } else if (spec.crest === 'visor') {
    // A wrap-around holographic visor band with two glowing sensor dots.
    const visor = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.028, 6, 22, Math.PI * 1.1), glowMat);
    visor.position.set(0, 0.12, 0.02);
    visor.rotation.set(Math.PI / 2, 0, Math.PI - 0.15);
    g.add(visor);
    for (const s of [-1, 1]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), glowMat);
      dot.position.set(s * 0.07, 0.12, 0.13);
      g.add(dot);
    }
  } else if (spec.crest === 'fin') {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 4), glowMat);
    fin.position.set(0, 0.32, -0.05);
    fin.scale.z = 1.6;
    g.add(fin);
  }
  void p;
  body.add(g);
}

function driverPoseFromState(state: KartState, result: RaceResult): DriverPose {
  return {
    steer: state.steer, drifting: state.drifting, braking: state.braking ? 1 : 0,
    boosting: state.voltSurgeActive ? 1 : 0, speedNorm: Math.min(1, Math.abs(state.forwardSpeed) / 46),
    victory: result === 'win' ? 1 : 0, defeat: result === 'lose' ? 1 : 0, headBoost: 0,
  };
}

function attachDriver(root: THREE.Group, body: THREE.Group, spec: OpponentSpec, seat: THREE.Vector3, wheel: THREE.Object3D, pedals: [THREE.Vector3, THREE.Vector3], leanX: number, steerMax: number) {
  const driver: DriverRig = createDriverRig('alien', {
    frame: body, kartRoot: root, wheel, seat, pedalAccel: pedals[0], pedalBrake: pedals[1],
  }, spec.driverPalette, spec.build);
  driver.root.rotation.x = leanX;
  root.updateMatrixWorld(true);
  // Keep the crest at the head position measured in the vehicle body's local space.
  driver.update(driverPoseFromState({ steer: 0, drifting: false, braking: false, voltSurgeActive: false, forwardSpeed: 0 } as never, 'none'), 1 / 60, 0);
  root.updateMatrixWorld(true);
  const headW = driver.bone('Head').getWorldPosition(new THREE.Vector3());
  const headLocal = body.worldToLocal(headW.clone());
  addCrest(body, headLocal, spec, new THREE.MeshLambertMaterial({ color: spec.palette.body }), new THREE.MeshBasicMaterial({ color: spec.palette.glow }));
  return { driver, steerMax };
}

/**
 * Builds an alien racing vehicle of the requested category for one opponent spec.
 * The returned root is positioned by the caller (GameWorld) each frame.
 */
export function createAlienVehicle(spec: OpponentSpec): VehicleModel {
  const kind: VehicleKind = spec.vehicle;
  // Existing kart model, recoloured, for standard karts and the Robot Champion's battle machine.
  if (kind === 'kart' || kind === 'boss') {
    const kart = createKartModel({
      driver: 'alien', theme: 'rival', plateNumber: spec.vehicle === 'boss' ? '00' : '',
      palette: { paint: spec.palette.body, paintDark: spec.palette.body2, nose: spec.palette.accent, pods: spec.palette.body2, stripe: spec.palette.glow, glow: spec.palette.glow, flame: spec.palette.glow },
      driverPalette: spec.driverPalette,
    });
    kart.root.scale.setScalar(spec.scale);
    return {
      root: kart.root,
      driver: kart.driver,
      update(state, dt, time, result = 'none', action?: RigAction) { kart.update(state, dt, time, result, 0, action?.deploy, action?.weapon); },
      dispose() { kart.dispose(); },
    };
  }

  const p = spec.palette;
  const root = new THREE.Group();
  root.name = `vehicle-${spec.id}`;
  root.scale.setScalar(spec.scale);
  const body = new THREE.Group();
  root.add(body);
  const litMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

  const spinner: Array<{ spin: THREE.Group; r: number; pivot?: THREE.Group }> = [];
  const wheels: WheelSpec[] = [];
  let steerGroup: THREE.Object3D;
  let driver: DriverRig | null = null;
  let steerMax = 0.35;
  let seat = new THREE.Vector3(0, 0.95, -0.3);
  let wheelObj = new THREE.Group();
  let pedals: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(-0.2, 0.3, 0.4), new THREE.Vector3(0.2, 0.3, 0.4)];
  let leanX = 0;
  let hoverBob = 0;

  if (kind === 'speedster') {
    const k = new Kit();
    // Low, long arrow body with twin tail fins.
    // Lofted arrow hull: pinched nose, full hips, squared tail.
    k.add(loftHull([
      { z: 1.72, w: 0.14, h: 0.07, y: 0.52, power: 2.2 },
      { z: 1.55, w: 0.34, h: 0.14, y: 0.52 },
      { z: 1.20, w: 0.56, h: 0.21, y: 0.53 },
      { z: 0.70, w: 0.70, h: 0.26, y: 0.55 },
      { z: 0.10, w: 0.74, h: 0.29, y: 0.56 },
      { z: -0.55, w: 0.71, h: 0.28, y: 0.57 },
      { z: -1.15, w: 0.62, h: 0.25, y: 0.58 },
      { z: -1.62, w: 0.44, h: 0.20, y: 0.59 },
    ], 16, 3.0), p.body)
      .add(cone(0.7, 1.7, 4), p.accent, 0, 0.5, 2.3, Math.PI / 2, 0, 0).add(box(1.0, 0.2, 1.6), p.body2, 0, 0.74, 0.2)
      .add(box(0.14, 0.7, 1.0), p.accent, -0.6, 0.88, -1.5, -0.25, 0, 0).add(box(0.14, 0.7, 1.0), p.accent, 0.6, 0.88, -1.5, -0.25, 0, 0)
      .add(box(1.85, 0.09, 0.42), p.glow, 0, 1.08, -1.55, 0, 0, 0, true).add(cyl(0.14, 0.18, 0.36), p.body2, -0.32, 0.68, -1.85, Math.PI / 2, 0, 0).add(cyl(0.14, 0.18, 0.36), p.body2, 0.32, 0.68, -1.85, Math.PI / 2, 0, 0);
    body.add(k.build(litMat, glowMat));
    wheels.push({ x: -0.84, y: 0.46, z: 1.3, r: 0.46, w: 0.34, front: true }, { x: 0.84, y: 0.46, z: 1.3, r: 0.46, w: 0.34, front: true }, { x: -0.84, y: 0.54, z: -1.25, r: 0.54, w: 0.42, front: false }, { x: 0.84, y: 0.54, z: -1.25, r: 0.54, w: 0.42, front: false });
    seat.set(0, 0.78, -0.62); wheelObj.position.set(0, 0.95, 0.05); wheelObj.rotation.x = -0.5; pedals = [new THREE.Vector3(-0.17, 0.55, 0.45), new THREE.Vector3(0.17, 0.55, 0.45)]; leanX = 0.16; steerMax = 0.3;
  } else if (kind === 'monster') {
    const k = new Kit();
    k.add(box(2.15, 0.7, 3.1), p.body, 0, 1.3, 0).add(box(1.7, 0.8, 1.3), p.body2, 0, 1.85, 0.55).add(box(1.5, 0.2, 1.9), p.body2, 0, 1.02, 1.0, 0.12, 0, 0)
      .add(box(2.3, 0.38, 0.4), p.accent, 0, 1.05, 2.08).add(box(0.14, 0.8, 0.14), p.accent, -0.72, 1.85, -0.1).add(box(0.14, 0.8, 0.14), p.accent, 0.72, 1.85, -0.1)
      .add(box(1.65, 0.14, 0.14), p.accent, 0, 2.25, -0.1).add(cyl(0.15, 0.18, 0.8), p.body2, -0.55, 1.95, -1.35, 0.25, 0, 0).add(cyl(0.15, 0.18, 0.8), p.body2, 0.55, 1.95, -1.35, 0.25, 0, 0)
      .add(box(1.9, 0.12, 0.16), p.glow, 0, 1.48, -1.58, 0, 0, 0, true).add(box(0.5, 0.1, 0.08), p.glow, -0.55, 1.15, 2.05, 0, 0, 0, true).add(box(0.5, 0.1, 0.08), p.glow, 0.55, 1.15, 2.05, 0, 0, 0, true);
    body.add(k.build(litMat, glowMat));
    wheels.push({ x: -1.35, y: 1.0, z: 1.2, r: 1.0, w: 0.95, front: true }, { x: 1.35, y: 1.0, z: 1.2, r: 1.0, w: 0.95, front: true }, { x: -1.35, y: 1.0, z: -1.2, r: 1.0, w: 0.95, front: false }, { x: 1.35, y: 1.0, z: -1.2, r: 1.0, w: 0.95, front: false });
    seat.set(0, 2.02, 0.55); wheelObj.position.set(0, 2.55, 1.12); wheelObj.rotation.x = 0.4; pedals = [new THREE.Vector3(-0.22, 1.8, 1.05), new THREE.Vector3(0.22, 1.8, 1.05)]; leanX = 0; steerMax = 0.28; wheelObj.scale.setScalar(1.3);
  } else if (kind === 'bike') {
    const k = new Kit();
    k.add(box(0.44, 0.4, 2.0), p.body, 0, 0.94, -0.05).add(box(0.3, 0.42, 0.5), p.body2, 0, 1.05, 0.45, -0.35, 0, 0).add(box(0.56, 0.36, 0.72), p.accent, 0, 1.05, -0.82, 0.15, 0, 0)
      .add(cyl(0.06, 0.07, 0.72), p.body2, 0, 0.62, 0.95, 0.55, 0, 0).add(cyl(0.05, 0.06, 0.6), p.accent, 0, 1.32, 0.62, 0, 0, Math.PI / 2)
      .add(box(0.12, 0.1, 0.56), p.body2, 0, 1.96, 0.5, 0, 0, Math.PI / 2).add(box(0.2, 0.16, 0.3), p.glow, 0, 1.05, -1.05, 0, 0, 0, true).add(cone(0.14, 0.5, 6), p.glow, 0, 1.2, -1.28, -Math.PI / 2, 0, 0, true);
    body.add(k.build(litMat, glowMat));
    wheels.push({ x: 0, y: 0.66, z: 1.18, r: 0.66, w: 0.36, front: true }, { x: 0, y: 0.74, z: -1.05, r: 0.74, w: 0.46, front: false });
    seat.set(0, 1.02, -0.42); wheelObj.position.set(0, 1.82, 0.1); wheelObj.rotation.x = 0.7; pedals = [new THREE.Vector3(-0.3, 0.68, -0.15), new THREE.Vector3(0.3, 0.68, -0.15)]; leanX = 0.22; steerMax = 0.35; wheelObj.scale.setScalar(1.25);
    // Lower the handlebar mount to the frame bar (driver hands reach it through IK).
    wheelObj.position.set(0, 1.3, 0.62); wheelObj.rotation.x = 0.2;
  } else if (kind === 'truck') {
    const k = new Kit();
    // Lofted cab: upright windscreen, rounded roof, flared shoulders over the front wheels.
    k.add(loftHull([
      { z: 1.74, w: 0.72, h: 0.26, y: 1.24, power: 4.5 },
      { z: 1.58, w: 0.92, h: 0.46, y: 1.38, power: 4.2 },
      { z: 1.20, w: 0.97, h: 0.58, y: 1.46, power: 4.0 },
      { z: 0.70, w: 0.96, h: 0.58, y: 1.48, power: 4.0 },
      { z: 0.40, w: 0.88, h: 0.50, y: 1.44, power: 3.8 },
    ], 14, 4.0), p.body)
      .add(box(1.85, 0.75, 0.1), p.body2, 0, 1.95, 1.72, 0.12, 0, 0).add(box(2.0, 1.55, 2.25), p.body2, 0, 1.72, -0.72)
      .add(box(2.04, 0.16, 0.16), p.glow, 0, 2.45, -0.72, 0, 0, 0, true).add(box(0.12, 1.1, 0.12), p.accent, -0.98, 2.4, 1.95, 0.1, 0, 0).add(box(0.12, 1.1, 0.12), p.accent, 0.98, 2.4, 1.95, 0.1, 0, 0)
      .add(cyl(0.13, 0.15, 1.1), p.accent, -0.8, 2.85, 0.35, 0.1, 0, 0).add(cyl(0.13, 0.15, 1.1), p.accent, -0.8, 2.85, 0.35, 0.1, 0, 0).add(cyl(0.13, 0.15, 1.0), p.accent, -0.78, 2.95, 0.95, 0.05, 0, 0)
      .add(box(1.5, 0.1, 0.1), p.glow, 0, 1.15, 3.0, 0, 0, 0, true).add(box(2.05, 0.16, 0.2), p.body2, 0, 1.1, 2.85).add(box(0.14, 0.55, 0.14), p.accent, -0.9, 2.4, -1.78).add(box(0.14, 0.55, 0.14), p.accent, 0.9, 2.4, -1.78);
    body.add(k.build(litMat, glowMat));
    wheels.push({ x: -1.16, y: 0.72, z: 1.78, r: 0.72, w: 0.52, front: true }, { x: 1.16, y: 0.72, z: 1.78, r: 0.72, w: 0.52, front: true }, { x: -1.16, y: 0.72, z: -0.3, r: 0.72, w: 0.52, front: false }, { x: 1.16, y: 0.72, z: -0.3, r: 0.72, w: 0.52, front: false }, { x: -1.16, y: 0.72, z: -1.45, r: 0.72, w: 0.52, front: false }, { x: 1.16, y: 0.72, z: -1.45, r: 0.72, w: 0.52, front: false });
    seat.set(0, 2.02, 1.0); wheelObj.position.set(0, 2.42, 1.6); wheelObj.rotation.x = 0.35; pedals = [new THREE.Vector3(-0.24, 1.52, 1.85), new THREE.Vector3(0.24, 1.52, 1.85)]; leanX = 0; steerMax = 0.3; wheelObj.scale.setScalar(1.25);
  } else if (kind === 'mech') {
    // ROBOT CHAMPION: a walking-machine style battle kart — four legs' worth of wheels,
    // a glowing reactor core, armoured pauldrons and two claw arms reaching forward.
    const k = new Kit();
    // Squared-off armour chassis: the section power keeps the mechanical read.
    k.add(loftHull([
      { z: 1.55, w: 0.72, h: 0.16, y: 1.05, power: 5.0 },
      { z: 1.30, w: 0.95, h: 0.26, y: 1.05, power: 5.0 },
      { z: 0.80, w: 1.02, h: 0.30, y: 1.06, power: 5.0 },
      { z: 0.00, w: 1.05, h: 0.31, y: 1.06, power: 5.0 },
      { z: -0.90, w: 1.00, h: 0.29, y: 1.06, power: 5.0 },
      { z: -1.45, w: 0.86, h: 0.24, y: 1.06, power: 5.0 },
    ], 14, 5.0), p.body)
      .add(box(1.7, 0.75, 1.4), p.body2, 0, 1.55, 0.35)
      .add(box(2.35, 0.35, 0.6), p.accent, 0, 1.15, 1.6).add(box(2.25, 0.3, 0.5), p.body2, 0, 1.2, -1.55)
      .add(cyl(0.42, 0.42, 0.5), p.body2, -0.85, 1.85, -0.3, 0, 0, Math.PI / 2).add(cyl(0.42, 0.42, 0.5), p.body2, 0.85, 1.85, -0.3, 0, 0, Math.PI / 2)
      .add(new THREE.SphereGeometry(0.3, 14, 10), p.glow, 0, 1.62, 0.78, 0, 0, 0, true)
      .add(box(0.16, 0.7, 0.16), p.accent, -1.0, 2.15, 0.1).add(box(0.16, 0.7, 0.16), p.accent, 1.0, 2.15, 0.1)
      .add(box(0.9, 0.12, 0.12), p.glow, 0, 2.42, 0.1, 0, 0, 0, true);
    body.add(k.build(litMat, glowMat));
    // Pauldron cones + claw arms (static geometry, animated by the body sway).
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 6), new THREE.MeshLambertMaterial({ color: p.accent }));
      pauldron.position.set(s * 1.0, 1.98, 0.45);
      pauldron.rotation.z = -s * 0.3;
      body.add(pauldron);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.9), new THREE.MeshLambertMaterial({ color: p.body2 }));
      arm.position.set(s * 0.95, 1.5, 1.5);
      body.add(arm);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 4), new THREE.MeshBasicMaterial({ color: p.glow }));
      claw.position.set(s * 0.95, 1.5, 2.0);
      claw.rotation.x = Math.PI / 2;
      body.add(claw);
    }
    wheels.push(
      { x: -1.25, y: 0.85, z: 1.25, r: 0.85, w: 0.6, front: true }, { x: 1.25, y: 0.85, z: 1.25, r: 0.85, w: 0.6, front: true },
      { x: -1.25, y: 0.85, z: -1.25, r: 0.85, w: 0.6, front: false }, { x: 1.25, y: 0.85, z: -1.25, r: 0.85, w: 0.6, front: false },
    );
    seat.set(0, 1.72, 0.2); wheelObj.position.set(0, 1.95, 0.95); wheelObj.rotation.x = 0.3;
    pedals = [new THREE.Vector3(-0.22, 1.25, 0.95), new THREE.Vector3(0.22, 1.25, 0.95)];
    leanX = 0.05; steerMax = 0.32; wheelObj.scale.setScalar(1.2);
  } else if (kind === 'star') {
    // COSMIC CHAMPION: a hovering star-cruiser — spherical hull in a halo cage, swept
    // nacelles and a bright singularity drive.
    const k = new Kit();
    const hull = new THREE.SphereGeometry(0.95, 18, 12); hull.scale(1.05, 0.72, 1.55);
    k.add(hull, p.body, 0, 1.05, 0)
      .add(new THREE.TorusGeometry(1.15, 0.08, 6, 30), p.glow, 0, 1.05, 0, Math.PI / 2, 0, 0, true)
      .add(new THREE.TorusGeometry(0.85, 0.06, 6, 26), p.accent, 0, 1.05, 0, Math.PI / 2, 0.35, 0, true)
      .add(box(0.5, 0.22, 1.9), p.body2, -1.15, 0.95, -0.15).add(box(0.5, 0.22, 1.9), p.body2, 1.15, 0.95, -0.15)
      .add(cyl(0.16, 0.1, 0.5, 12), p.glow, -1.15, 0.95, -1.25, Math.PI / 2, 0, 0, true)
      .add(cyl(0.16, 0.1, 0.5, 12), p.glow, 1.15, 0.95, -1.25, Math.PI / 2, 0, 0, true)
      .add(box(0.85, 0.1, 0.4), p.accent, 0, 0.75, 1.55, 0.3, 0, 0);
    body.add(k.build(litMat, glowMat));
    hoverBob = 1;
    seat.set(0, 1.32, -0.25); wheelObj.position.set(0, 1.55, 0.62); wheelObj.rotation.x = 0.35;
    pedals = [new THREE.Vector3(-0.22, 0.95, 0.42), new THREE.Vector3(0.22, 0.95, 0.42)];
    leanX = 0.08; steerMax = 0.4; wheelObj.scale.setScalar(1.1);
    (body as THREE.Group & { __hoverBaseY?: number }).__hoverBaseY = 0.14;
    body.position.y = 0.14;
  } else if (kind === 'hover') {
    const k = new Kit();
    // Lifted, rounded hover pod with glowing lift rings and outrigger pods.
    const hull = new THREE.SphereGeometry(0.82, 14, 10); hull.scale(1.08, 0.6, 1.75);
    k.add(hull, p.body, 0, 0.95, 0).add(box(0.95, 0.34, 1.3), p.body2, 0, 1.06, -0.45, 0.12, 0, 0).add(cone(0.6, 1.15, 8), p.accent, 0, 0.95, 1.48, Math.PI / 2, 0, 0)
      .add(new THREE.TorusGeometry(0.74, 0.1, 6, 22), p.glow, 0, 0.58, -0.66, Math.PI / 2, 0, 0, true).add(new THREE.TorusGeometry(0.86, 0.11, 6, 22), p.glow, 0, 0.58, 0.66, Math.PI / 2, 0, 0, true)
      .add(box(0.4, 0.2, 1.6), p.body2, -1.14, 0.95, -0.1).add(box(0.4, 0.2, 1.6), p.body2, 1.14, 0.95, -0.1).add(cyl(0.15, 0.1, 0.38, 10), p.glow, -1.14, 0.68, -0.1, 0, 0, 0, true).add(cyl(0.15, 0.1, 0.38, 10), p.glow, 1.14, 0.68, -0.1, 0, 0, 0, true)
      .add(box(1.15, 0.07, 0.5), p.accent, 0, 1.06, -1.36, 0.2, 0, 0);
    const hullGroup = k.build(litMat, glowMat);
    body.add(hullGroup);
    hoverBob = 1;
    seat.set(0, 1.12, -0.35); wheelObj.position.set(0, 1.4, 0.55); wheelObj.rotation.x = 0.35; pedals = [new THREE.Vector3(-0.22, 0.85, 0.45), new THREE.Vector3(0.22, 0.85, 0.45)]; leanX = 0.08; steerMax = 0.4; wheelObj.scale.setScalar(1.15);
    // Lift glow under the hull.
    (body as THREE.Group & { __hoverBaseY?: number }).__hoverBaseY = 0.1;
    body.position.y = 0.1;
  } else {
    // trike: one front wheel, two wide rear wheels, low wedge with a single seat.
    const k = new Kit();
    // Lofted wedge: blunt nose, broad middle, cut tail.
    k.add(loftHull([
      { z: 1.30, w: 0.30, h: 0.13, y: 0.66, power: 2.6 },
      { z: 1.00, w: 0.52, h: 0.19, y: 0.66 },
      { z: 0.50, w: 0.68, h: 0.24, y: 0.67 },
      { z: -0.10, w: 0.72, h: 0.26, y: 0.68 },
      { z: -0.75, w: 0.68, h: 0.25, y: 0.69 },
      { z: -1.20, w: 0.54, h: 0.21, y: 0.70 },
    ], 14, 3.2), p.body)
      .add(cone(0.55, 1.3, 5), p.accent, 0, 0.62, 1.55, Math.PI / 2, 0, 0).add(box(0.9, 0.3, 0.9), p.body2, 0, 0.86, -0.25)
      .add(box(0.14, 0.56, 0.14), p.accent, -0.6, 1.1, -0.95).add(box(0.14, 0.56, 0.14), p.accent, 0.6, 1.1, -0.95).add(box(1.75, 0.12, 0.4), p.accent, 0, 1.48, -1.1)
      .add(box(0.12, 0.14, 0.7), p.glow, -0.66, 0.82, -0.5, 0, 0, 0, true).add(box(0.12, 0.14, 0.7), p.glow, 0.66, 0.82, -0.5, 0, 0, 0, true);
    body.add(k.build(litMat, glowMat));
    wheels.push({ x: 0, y: 0.58, z: 1.4, r: 0.58, w: 0.36, front: true }, { x: -1.0, y: 0.68, z: -1.0, r: 0.68, w: 0.6, front: false }, { x: 1.0, y: 0.68, z: -1.0, r: 0.68, w: 0.6, front: false });
    seat.set(0, 1.0, -0.35); wheelObj.position.set(0, 1.3, 0.62); wheelObj.rotation.x = 0.35; pedals = [new THREE.Vector3(-0.2, 0.72, 0.62), new THREE.Vector3(0.2, 0.72, 0.62)]; leanX = 0.1; steerMax = 0.35; wheelObj.scale.setScalar(1.2);
  }

  // Steering wheel / handlebar visual.
  wheelObj.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16), new THREE.MeshLambertMaterial({ color: 0x16131f })));
  wheelObj.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.035), new THREE.MeshLambertMaterial({ color: 0x16131f })));
  body.add(wheelObj);
  steerGroup = wheelObj;

  // Wheels.
  for (const w of wheels) {
    const pivot = new THREE.Group();
    pivot.position.set(w.x, w.y, w.z);
    root.add(pivot);
    const { group, spin } = makeWheel(w.r, w.w, p.body2, p.accent);
    pivot.add(group);
    spinner.push({ spin, r: w.r, pivot: w.front ? pivot : undefined });
  }

  // Driver + crest.
  const dr = attachDriver(root, body, spec, seat, steerGroup, pedals, leanX, steerMax);
  driver = dr.driver;

  // Exhaust / thruster flame: layered additive cones — a speed-fed outer plume
  // plus a white-hot core that only shows while boosting (Volt/strip boost).
  const exhaustGroup = new THREE.Group();
  exhaustGroup.position.set(0, seat.y * 0.52 + 0.1, kind === 'monster' ? -1.85 : -1.62);
  const exhaustLen = kind === 'bike' ? 0.85 : 1.5;
  const exhaustOuterGeo = new THREE.ConeGeometry(kind === 'bike' ? 0.16 : 0.26, exhaustLen, 10);
  exhaustOuterGeo.rotateX(-Math.PI / 2);
  const exhaustOuter = new THREE.Mesh(exhaustOuterGeo, new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
  exhaustOuter.position.z = -exhaustLen / 2;
  exhaustGroup.add(exhaustOuter);
  const exhaustCoreGeo = new THREE.ConeGeometry(kind === 'bike' ? 0.08 : 0.12, exhaustLen * 0.55, 8);
  exhaustCoreGeo.rotateX(-Math.PI / 2);
  const exhaustCore = new THREE.Mesh(exhaustCoreGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  exhaustCore.position.z = (-exhaustLen * 0.55) / 2;
  exhaustCore.visible = false;
  exhaustGroup.add(exhaustCore);
  body.add(exhaustGroup);
  const exhausts = [exhaustOuter];

  // ---- Visual upgrade detail kit per vehicle type --------------------------
  {
    const lit = new THREE.MeshLambertMaterial({ color: p.body2 });
    const acc = new THREE.MeshLambertMaterial({ color: p.accent });
    const glow = new THREE.MeshBasicMaterial({ color: p.glow });
    const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      body.add(m);
      return m;
    };
    if (kind === 'monster') {
      // Spare tire on the tailgate + roof light bar.
      addMesh(new THREE.CylinderGeometry(0.52, 0.52, 0.3, 14), lit, 0, 1.5, -1.62, Math.PI / 2);
      addMesh(new THREE.BoxGeometry(1.3, 0.12, 0.16), glow, 0, 2.32, -0.1);
      for (const sd of [-1, 1]) addMesh(new THREE.BoxGeometry(0.08, 0.16, 2.2), glow, sd * 1.12, 1.45, -0.2);
      for (let bI = -1; bI <= 1; bI++) addMesh(new THREE.SphereGeometry(0.11, 8, 6), glow, bI * 0.45, 2.44, -0.1);
      addMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.7, 8), acc, -0.8, 1.9, -1.5, 0.3);
      addMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.7, 8), acc, 0.8, 1.9, -1.5, 0.3);
    } else if (kind === 'bike') {
      // Windscreen + headlight glow.
      const screen = addMesh(new THREE.BoxGeometry(0.4, 0.42, 0.05), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: 0.45, depthWrite: false }), 0, 1.45, 0.78, -0.5);
      screen.castShadow = false;
      addMesh(new THREE.SphereGeometry(0.11, 10, 8), glow, 0, 1.12, 1.02);
      addMesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 8), lit, 0.16, 0.85, -0.3, Math.PI / 2 - 0.25);
      for (const sd of [-1, 1]) addMesh(new THREE.BoxGeometry(0.18, 0.34, 0.6), acc, sd * 0.36, 0.98, -0.88);
      addMesh(new THREE.BoxGeometry(0.3, 0.08, 0.5), glow, 0, 1.3, -0.98);
    } else if (kind === 'truck') {
      // Cargo barrels on the bed + beacon mast.
      addMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12), acc, -0.5, 2.85, -0.9);
      addMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.9, 12), lit, 0.45, 2.85, -1.2);
      addMesh(new THREE.SphereGeometry(0.13, 10, 8), glow, 0, 3.35, 1.6);
      addMesh(new THREE.BoxGeometry(1.9, 0.1, 0.12), glow, 0, 1.25, 3.0);
      for (const sd of [-1, 1]) addMesh(new THREE.BoxGeometry(0.08, 0.2, 2.0), glow, sd * 1.06, 1.7, -0.7);
    } else if (kind === 'mech') {
    // ROBOT CHAMPION: a walking-machine style battle kart — four legs' worth of wheels,
    // a glowing reactor core, armoured pauldrons and two claw arms reaching forward.
    const k = new Kit();
    k.add(box(2.0, 0.55, 3.0), p.body, 0, 1.05, 0).add(box(1.7, 0.75, 1.4), p.body2, 0, 1.55, 0.35)
      .add(box(2.35, 0.35, 0.6), p.accent, 0, 1.15, 1.6).add(box(2.25, 0.3, 0.5), p.body2, 0, 1.2, -1.55)
      .add(cyl(0.42, 0.42, 0.5), p.body2, -0.85, 1.85, -0.3, 0, 0, Math.PI / 2).add(cyl(0.42, 0.42, 0.5), p.body2, 0.85, 1.85, -0.3, 0, 0, Math.PI / 2)
      .add(new THREE.SphereGeometry(0.3, 14, 10), p.glow, 0, 1.62, 0.78, 0, 0, 0, true)
      .add(box(0.16, 0.7, 0.16), p.accent, -1.0, 2.15, 0.1).add(box(0.16, 0.7, 0.16), p.accent, 1.0, 2.15, 0.1)
      .add(box(0.9, 0.12, 0.12), p.glow, 0, 2.42, 0.1, 0, 0, 0, true);
    body.add(k.build(litMat, glowMat));
    // Pauldron cones + claw arms (static geometry, animated by the body sway).
    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 6), new THREE.MeshLambertMaterial({ color: p.accent }));
      pauldron.position.set(s * 1.0, 1.98, 0.45);
      pauldron.rotation.z = -s * 0.3;
      body.add(pauldron);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.9), new THREE.MeshLambertMaterial({ color: p.body2 }));
      arm.position.set(s * 0.95, 1.5, 1.5);
      body.add(arm);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 4), new THREE.MeshBasicMaterial({ color: p.glow }));
      claw.position.set(s * 0.95, 1.5, 2.0);
      claw.rotation.x = Math.PI / 2;
      body.add(claw);
    }
    wheels.push(
      { x: -1.25, y: 0.85, z: 1.25, r: 0.85, w: 0.6, front: true }, { x: 1.25, y: 0.85, z: 1.25, r: 0.85, w: 0.6, front: true },
      { x: -1.25, y: 0.85, z: -1.25, r: 0.85, w: 0.6, front: false }, { x: 1.25, y: 0.85, z: -1.25, r: 0.85, w: 0.6, front: false },
    );
    seat.set(0, 1.72, 0.2); wheelObj.position.set(0, 1.95, 0.95); wheelObj.rotation.x = 0.3;
    pedals = [new THREE.Vector3(-0.22, 1.25, 0.95), new THREE.Vector3(0.22, 1.25, 0.95)];
    leanX = 0.05; steerMax = 0.32; wheelObj.scale.setScalar(1.2);
  } else if (kind === 'star') {
    // COSMIC CHAMPION: a hovering star-cruiser — spherical hull in a halo cage, swept
    // nacelles and a bright singularity drive.
    const k = new Kit();
    const hull = new THREE.SphereGeometry(0.95, 18, 12); hull.scale(1.05, 0.72, 1.55);
    k.add(hull, p.body, 0, 1.05, 0)
      .add(new THREE.TorusGeometry(1.15, 0.08, 6, 30), p.glow, 0, 1.05, 0, Math.PI / 2, 0, 0, true)
      .add(new THREE.TorusGeometry(0.85, 0.06, 6, 26), p.accent, 0, 1.05, 0, Math.PI / 2, 0.35, 0, true)
      .add(box(0.5, 0.22, 1.9), p.body2, -1.15, 0.95, -0.15).add(box(0.5, 0.22, 1.9), p.body2, 1.15, 0.95, -0.15)
      .add(cyl(0.16, 0.1, 0.5, 12), p.glow, -1.15, 0.95, -1.25, Math.PI / 2, 0, 0, true)
      .add(cyl(0.16, 0.1, 0.5, 12), p.glow, 1.15, 0.95, -1.25, Math.PI / 2, 0, 0, true)
      .add(box(0.85, 0.1, 0.4), p.accent, 0, 0.75, 1.55, 0.3, 0, 0);
    body.add(k.build(litMat, glowMat));
    hoverBob = 1;
    seat.set(0, 1.32, -0.25); wheelObj.position.set(0, 1.55, 0.62); wheelObj.rotation.x = 0.35;
    pedals = [new THREE.Vector3(-0.22, 0.95, 0.42), new THREE.Vector3(0.22, 0.95, 0.42)];
    leanX = 0.08; steerMax = 0.4; wheelObj.scale.setScalar(1.1);
    (body as THREE.Group & { __hoverBaseY?: number }).__hoverBaseY = 0.14;
    body.position.y = 0.14;
  } else if (kind === 'hover') {
      // Thruster skirt glow disc (communicates hover) + antenna.
      const disc = addMesh(new THREE.CircleGeometry(1.4, 24), new THREE.MeshBasicMaterial({ color: p.glow, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), 0, 0.42, 0, -Math.PI / 2);
      disc.castShadow = false;
      addMesh(new THREE.CylinderGeometry(0.015, 0.025, 0.5, 6), lit, 0.3, 1.5, -0.8, 0, 0, -0.25);
      addMesh(new THREE.SphereGeometry(0.06, 8, 6), glow, 0.37, 1.76, -0.8);
    } else if (kind === 'speedster') {
      addMesh(new THREE.BoxGeometry(0.5, 0.1, 1.1), glow, 0, 0.9, 0.6);
      addMesh(new THREE.ConeGeometry(0.1, 0.4, 6), acc, 0, 1.15, -1.2, -0.4);
      addMesh(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8), lit, -0.35, 0.7, -1.8, Math.PI / 2);
      addMesh(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 8), lit, 0.35, 0.7, -1.8, Math.PI / 2);
    } else {
      // trike: rear wing light strip + twin tail pipes.
      addMesh(new THREE.BoxGeometry(1.65, 0.1, 0.34), glow, 0, 1.56, -1.14);
      addMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.45, 8), lit, -0.3, 0.72, -1.25, Math.PI / 2);
      addMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.45, 8), lit, 0.3, 0.72, -1.25, Math.PI / 2);
      addMesh(new THREE.SphereGeometry(0.09, 10, 8), glow, 0, 0.85, 2.05);
    }
  }

  const tmpRoot = root;
  return {
    root,
    driver,
    update(state, dt, time, result = 'none', action?: RigAction) {
      const speedNorm = Math.min(1, Math.abs(state.forwardSpeed) / 46);
      for (const w of spinner) {
        w.spin.rotation.x += (state.forwardSpeed * dt) / w.r;
        if (w.pivot) w.pivot.rotation.y = -state.steer * steerMax;
      }
      if (kind !== 'bike') wheelObj.rotation.z = -state.steer * 0.9;
      else wheelObj.rotation.y = -state.steer * 0.55;
      // Body lean + hover/idle bob.
      body.rotation.z = state.steer * 0.05 + state.bodyRoll * 0.45;
      body.rotation.x = state.suspensionPitch * 0.4;
      if (hoverBob) body.position.y = 0.1 + Math.sin(time * 2.3 + spec.stats.topSpeed) * 0.07;
      for (const ex of exhausts) {
        ex.visible = speedNorm > 0.05;
        const flick = 0.5 + speedNorm * 0.9 + Math.sin(time * 22) * 0.08;
        ex.scale.set(flick, flick, flick * (state.voltSurgeActive ? 1.7 : 1));
        (ex.material as THREE.MeshBasicMaterial).opacity = 0.15 + speedNorm * 0.35;
      }
      exhaustCore.visible = !!state.voltSurgeActive;
      if (exhaustCore.visible) {
        const cf = (1.5 + Math.sin(time * 40) * 0.45) * (0.7 + speedNorm * 0.8);
        exhaustCore.scale.set(cf, cf, cf);
      }
      driver?.update(driverPoseFromState(state, result), dt, time, action?.deploy, action?.weapon);
      tmpRoot.updateMatrixWorld(true);
    },
    dispose() {
      driver?.dispose();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat.dispose());
      });
      root.removeFromParent();
    },
  };
}

export { driverPoseFromState };
export type { DriverRig };
