import * as THREE from "three";
import { makeShadowTexture } from "./textures";

export type KartMode = "idle" | "race" | "victory";

export interface KartVisualState {
  steer: number;
  drifting: boolean;
  driftDir: number;
  forwardSpeed: number;
  speedRatio: number;
  boosting: boolean;
  mode: KartMode;
}

export interface KartModel {
  /** Place at kart position; rotation.y = yaw, rotation.x = slope pitch. */
  root: THREE.Group;
  /** Soft blob shadow, positioned on the road surface under the kart. */
  shadow: THREE.Mesh;
  rearWheels: THREE.Object3D[];
  exhaustTips: THREE.Object3D[];
  animate(dt: number, time: number, v: KartVisualState): void;
  dispose(): void;
}

const LIME = 0x9bd63b;
const CREAM = 0xf6efe0;
const ORANGE = 0xff7a1a;
const SLATE = 0x2b3238;
const TEAL = 0x4fb8a8;
const YELLOW = 0xffd23f;
const CORAL = 0xe8467c;
const DARK = 0x23282c;

const std = (color: number, roughness: number, metalness: number) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Builds the original "Zib" alien driver and the "Velora Mk.I" kart from primitives. */
export function buildKart(): KartModel {
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);

  const mats = {
    body: keep(std(LIME, 0.35, 0.2)),
    cream: keep(std(CREAM, 0.5, 0.05)),
    orange: keep(std(ORANGE, 0.4, 0.1)),
    slate: keep(std(SLATE, 0.6, 0.3)),
    dark: keep(std(DARK, 0.8, 0)),
    skin: keep(std(TEAL, 0.6, 0)),
    suit: keep(std(CREAM, 0.7, 0)),
    yellow: keep(std(YELLOW, 0.3, 0)),
    coral: keep(std(CORAL, 0.6, 0)),
  };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = tilt) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  // --- Kart body: lime chassis, cream nose, orange side pods, rear wing
  mesh(box(1.5, 0.42, 2.7), mats.body, 0, 0.52, 0);
  mesh(box(1.1, 0.3, 1.0), mats.cream, 0, 0.5, 1.6);
  mesh(box(0.16, 0.4, 0.8), mats.orange, 0, 0.86, 1.25);
  mesh(box(1.2, 0.38, 0.9), mats.slate, 0, 0.8, -0.55);
  mesh(box(1.22, 0.5, 0.12), mats.slate, 0, 1.05, -0.95);
  for (const sx of [-1, 1]) mesh(box(0.42, 0.34, 1.5), mats.orange, sx * 0.93, 0.5, -0.1);
  mesh(box(1.9, 0.09, 0.5), mats.body, 0, 1.28, -1.45);
  for (const sx of [-1, 1]) mesh(box(0.1, 0.62, 0.12), mats.slate, sx * 0.55, 0.95, -1.45);
  const wheelGeo = keep(new THREE.TorusGeometry(0.22, 0.045, 8, 16));
  const steeringWheel = mesh(wheelGeo, mats.dark, 0, 1.02, 0.25);
  steeringWheel.rotation.x = -1.1;

  // Exhausts + nitro flames
  const pipeGeo = keep(new THREE.CylinderGeometry(0.11, 0.15, 0.5, 10));
  const ringGeo = keep(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10));
  const flameGeo = keep(new THREE.ConeGeometry(0.15, 0.9, 8)).rotateX(-Math.PI / 2).translate(0, 0, -0.45);
  const flameMat = keep(new THREE.MeshBasicMaterial({ color: 0x8ff0e6, transparent: true, opacity: 0.9 }));
  const flames: THREE.Mesh[] = [];
  const exhaustTips: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const pipe = mesh(pipeGeo, mats.dark, sx * 0.4, 0.72, -1.55);
    pipe.rotation.x = Math.PI / 2;
    const ring = mesh(ringGeo, mats.orange, sx * 0.4, 0.72, -1.78);
    ring.rotation.x = Math.PI / 2;
    const flame = mesh(flameGeo, flameMat, sx * 0.4, 0.72, -1.82);
    flame.visible = false;
    flames.push(flame);
    exhaustTips.push(flame);
  }

  // --- Wheels (front pair steers)
  const tireGeo = keep(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 14)).rotateZ(Math.PI / 2);
  const hubGeo = keep(new THREE.CylinderGeometry(0.22, 0.22, 0.38, 10)).rotateZ(Math.PI / 2);
  const wheels: { steer: THREE.Group; spin: THREE.Group }[] = [];
  const rearWheels: THREE.Object3D[] = [];
  const wheelSpec: [number, number, boolean][] = [[-0.95, 1.05, true], [0.95, 1.05, true], [-0.95, -1.05, false], [0.95, -1.05, false]];
  for (const [x, z, front] of wheelSpec) {
    const steer = new THREE.Group();
    steer.position.set(x, 0.42, z);
    tilt.add(steer);
    const spin = new THREE.Group();
    steer.add(spin);
    mesh(tireGeo, mats.dark, 0, 0, 0, spin);
    mesh(hubGeo, mats.cream, 0, 0, 0, spin);
    wheels.push({ steer, spin });
    if (!front) rearWheels.push(steer);
  }

  // --- Driver "Zib": teal skin, tall head with antennae, big yellow eyes, goggles, scarf
  const driver = new THREE.Group();
  driver.position.set(0, 0.82, -0.4);
  tilt.add(driver);
  mesh(box(0.5, 0.26, 0.5), mats.suit, 0, 0.1, 0.05, driver);
  for (const sx of [-1, 1]) mesh(box(0.16, 0.12, 0.34), mats.orange, sx * 0.2, 0.02, 0.62, driver);
  mesh(box(0.56, 0.62, 0.38), mats.suit, 0, 0.56, -0.02, driver);
  mesh(box(0.58, 0.14, 0.4), mats.skin, 0, 0.64, -0.02, driver);
  const armGeo = keep(new THREE.CylinderGeometry(0.07, 0.075, 0.56, 8));
  const handGeo = keep(new THREE.SphereGeometry(0.1, 10, 8));
  const arms: { pivot: THREE.Group; side: number }[] = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.33, 0.82, -0.02);
    driver.add(pivot);
    mesh(armGeo, mats.suit, 0, -0.28, 0, pivot);
    mesh(handGeo, mats.skin, 0, -0.56, 0, pivot);
    pivot.rotation.x = -1.15;
    arms.push({ pivot, side: sx });
  }
  const head = new THREE.Group();
  head.position.set(0, 1.08, -0.02);
  driver.add(head);
  const skull = mesh(keep(new THREE.SphereGeometry(0.3, 14, 12)), mats.skin, 0, 0, 0, head);
  skull.scale.set(1, 1.15, 0.95);
  const eyeGeo = keep(new THREE.SphereGeometry(0.12, 10, 8));
  const pupilGeo = keep(new THREE.SphereGeometry(0.055, 8, 6));
  for (const sx of [-1, 1]) {
    mesh(eyeGeo, mats.yellow, sx * 0.12, 0.05, 0.23, head);
    mesh(pupilGeo, mats.dark, sx * 0.12, 0.05, 0.335, head);
  }
  mesh(box(0.12, 0.03, 0.02), mats.dark, 0, -0.13, 0.28, head);
  mesh(box(0.6, 0.12, 0.2), mats.orange, 0, 0.2, 0.17, head);
  const lensGeo = keep(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 10));
  for (const sx of [-1, 1]) {
    const lens = mesh(lensGeo, mats.cream, sx * 0.14, 0.22, 0.28, head);
    lens.rotation.x = Math.PI / 2;
  }
  const antennaStem = keep(new THREE.CylinderGeometry(0.02, 0.025, 0.36, 6));
  const tipGeo = keep(new THREE.SphereGeometry(0.06, 8, 6));
  const antennae: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(sx * 0.13, 0.3, -0.04);
    head.add(a);
    mesh(antennaStem, mats.skin, 0, 0.18, 0, a);
    mesh(tipGeo, mats.coral, 0, 0.36, 0, a);
    a.rotation.z = -sx * 0.35;
    antennae.push(a);
  }
  mesh(box(0.5, 0.1, 0.18), mats.coral, 0, 0.86, -0.02, driver);
  const scarfTail = new THREE.Group();
  scarfTail.position.set(0.1, 0.84, -0.12);
  driver.add(scarfTail);
  mesh(box(0.16, 0.05, 0.6), mats.coral, 0, 0, -0.3, scarfTail);

  // --- Blob shadow (cheap replacement for real-time shadow maps)
  const shadow = new THREE.Mesh(
    keep(new THREE.CircleGeometry(1.7, 20)),
    keep(new THREE.MeshBasicMaterial({ map: keep(makeShadowTexture()), transparent: true, depthWrite: false })),
  );
  shadow.rotation.x = -Math.PI / 2;

  let roll = 0;
  let pitchExtra = 0;

  const animate = (dt: number, time: number, v: KartVisualState): void => {
    const k = Math.min(1, dt * 8);
    const speedK = Math.min(1, v.speedRatio);
    for (const w of wheels) w.spin.rotation.x -= (v.forwardSpeed / 0.42) * dt;
    const steerAngle = -v.steer * 0.45;
    wheels[0].steer.rotation.y = steerAngle;
    wheels[1].steer.rotation.y = steerAngle;
    steeringWheel.rotation.z = -v.steer * 0.6;

    const targetRoll = -(v.steer * 0.05 + (v.drifting ? v.driftDir * 0.09 : 0)) * speedK;
    roll += (targetRoll - roll) * k;
    tilt.rotation.z = roll;
    pitchExtra += ((v.boosting ? 0.045 : 0) - pitchExtra) * Math.min(1, dt * 5);
    tilt.rotation.x = pitchExtra;

    if (v.mode === "victory") {
      for (const a of arms) {
        a.pivot.rotation.x += (2.6 - a.pivot.rotation.x) * Math.min(1, dt * 4);
        a.pivot.rotation.z += (a.side * (0.55 + Math.sin(time * 8) * 0.3) - a.pivot.rotation.z) * Math.min(1, dt * 10);
      }
      head.rotation.z = Math.sin(time * 4) * 0.15;
      driver.position.y = 0.82 + Math.abs(Math.sin(time * 5)) * 0.06;
    } else {
      for (const a of arms) {
        a.pivot.rotation.x += (-1.15 - a.pivot.rotation.x) * Math.min(1, dt * 6);
        a.pivot.rotation.z += (-v.steer * 0.18 * a.side - a.pivot.rotation.z) * k;
      }
      head.rotation.z += (-v.steer * 0.12 - head.rotation.z) * k;
      driver.rotation.z += (v.steer * 0.1 - driver.rotation.z) * k;
      driver.rotation.y += (-v.steer * 0.22 - driver.rotation.y) * k;
      const bob = v.mode === "idle" ? Math.sin(time * 2) * 0.02 : Math.sin(time * 18) * 0.008 * speedK;
      driver.position.y = 0.82 + bob;
    }
    for (let i = 0; i < antennae.length; i++) {
      antennae[i].rotation.x = Math.sin(time * 9 + i * 1.7) * 0.08 * (0.3 + speedK) + (v.boosting ? -0.35 : 0);
    }
    scarfTail.rotation.x = 0.15 + speedK * 0.55 + Math.sin(time * 22) * 0.12 * speedK;
    for (const f of flames) {
      f.visible = v.boosting;
      if (v.boosting) {
        const s = 0.7 + Math.random() * 0.6;
        f.scale.set(s, s, s * 1.6);
      }
    }
  };

  return {
    root,
    shadow,
    rearWheels,
    exhaustTips,
    animate,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
