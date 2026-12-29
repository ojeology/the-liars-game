import * as THREE from 'three';
import { modelBones, modelGeometry, Palette } from '../assets/models';
import { makeCanvasTexture } from '../render/textures';

/**
 * Skinned characters with a real skeleton and an animated face.
 * In the rest pose (a T-pose facing +Z) every bone is axis-aligned, so poses are plain
 * rotations and the IK solver can aim any limb without per-bone corrections.
 */
export type CharacterKind = 'hero' | 'zarnok' | 'citizen';

export interface FaceState {
  /** 0 open .. 1 closed. */
  blink: number;
  /** -1 .. 1 horizontal and vertical gaze. */
  lookX: number;
  lookY: number;
  /** 0 closed .. 1 wide open. */
  mouth: number;
  /** -1 frown .. 1 smile. */
  smile: number;
  /** -1 angry .. 1 surprised. */
  brow: number;
}

export interface Character {
  root: THREE.Group;
  mesh: THREE.SkinnedMesh;
  bone(name: string): THREE.Bone;
  /** Returns every bone to the T-pose; call at the start of each pose update. */
  reset(): void;
  face(state: FaceState): void;
  dispose(): void;
}

const HERO_COLORS: Palette = { SciFi_Light: 0xf6f3ec, SciFi_MainDark: 0x16244d, SciFi_Light_Accent: 0xff7a1f, SciFi_Main: 0x2a62d9, Skin: 0xe8aa7c, Hair: 0x5a2f18 };
const ZARNOK_COLORS: Palette = { K_Blue: 0x5b23a8, K_Metal: 0x9a7bd8, K_Beige: 0xb6ff3b, K_Metal_Dark: 0x33184f, K_Skin: 0x57cf8c, K_DarkBrown: 0x2a1446, C_Gold: 0xffc93c, Skin: 0x57cf8c };
export const CITIZEN_LOOKS: Palette[] = [
  { LightBrown: 0x3a7bd5, Skin: 0xe8b48c, White: 0xffffff, Red_Dark: 0xc43b3b, Skin_Darker: 0xc98f68, Eyebrows: 0x3a2316, Hair: 0x3a2316, LightBlue: 0x39455f },
  { LightBrown: 0xe05a47, Skin: 0x8d5a3b, White: 0xffffff, Red_Dark: 0xf2f2f2, Skin_Darker: 0x6d4229, Eyebrows: 0x1a120e, Hair: 0x1a120e, LightBlue: 0x5a6072 },
  { LightBrown: 0xf2b035, Skin: 0xf0c6a2, White: 0xffffff, Red_Dark: 0x3b3f4a, Skin_Darker: 0xd29e78, Eyebrows: 0x8a5a2a, Hair: 0xb8782f, LightBlue: 0x2f6b62 },
  { LightBrown: 0xeef0f3, Skin: 0xb97a50, White: 0xffffff, Red_Dark: 0x2d6cdf, Skin_Darker: 0x94593a, Eyebrows: 0x20140f, Hair: 0x20140f, LightBlue: 0x7d5a44 },
];

function eyeTexture(iris: string, rim: string, slit: boolean): THREE.CanvasTexture {
  return makeCanvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#fbfaf5';
    c.fillRect(0, 0, w, h);
    const x = w * 0.25, y = h * 0.5, r = h * 0.25;
    const disc = (cx: number, cy: number, rx: number, ry: number, f: string) => { c.fillStyle = f; c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
    disc(x, y, r, r, rim);
    disc(x, y, r * 0.84, r * 0.84, iris);
    disc(x, y + r * 0.28, r * 0.6, r * 0.45, 'rgba(255,255,255,0.28)');
    disc(x, y, slit ? r * 0.16 : r * 0.46, slit ? r * 0.72 : r * 0.46, '#0a0612');
    // The sphere's U axis runs right-to-left as seen from outside, so the glint sits upper-left.
    disc(x + r * 0.34, y - r * 0.38, r * 0.23, r * 0.23, '#ffffff');
  });
}

const _v = new THREE.Vector3();

/**
 * Per-racer body proportions. Every champion is built from the same base rig, then the
 * bones are scaled so the silhouettes genuinely differ (a squat tank, a tall thin scout,
 * a lanky insect...) instead of only swapping colours.
 *
 * All values are multipliers: 1 = the standard racer.
 */
export interface CharacterBuild {
  /** Head size (bigger heads read as younger/smaller species). */
  head: number;
  /** Torso width/depth (shoulders, chest, abdomen). */
  torso: number;
  /** Overall height (legs + spine length). */
  height: number;
  /** Arm thickness/length. */
  arms: number;
  /** Leg thickness/length. */
  legs: number;
  /** Neck length. */
  neck: number;
  /** Whole-body scale, applied last (after the bone edits). */
  overall: number;
}

export function createCharacter(kind: CharacterKind, palette?: Palette, build?: Partial<CharacterBuild>): Character {
  const root = new THREE.Group();
  root.name = `character-${kind}`;
  const alien = kind === 'zarnok';
  const colors = palette ?? (alien ? ZARNOK_COLORS : kind === 'hero' ? HERO_COLORS : CITIZEN_LOOKS[0]);
  const defs = modelBones(kind);
  const bones = defs.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  defs.forEach(([, parent, x, y, z], i) => {
    const p = parent >= 0 ? defs[parent] : null;
    bones[i].position.set(x - (p ? p[2] : 0), y - (p ? p[3] : 0), z - (p ? p[4] : 0));
    (parent >= 0 ? bones[parent] : root).add(bones[i]);
  });
  const byName = new Map(bones.map((b) => [b.name, b]));
  const bone = (n: string): THREE.Bone => { const b = byName.get(n); if (!b) throw new Error(`Missing bone ${n}`); return b; };
  root.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(modelGeometry(kind, colors), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04 }));
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  mesh.frustumCulled = false;
  root.add(mesh);

  // ---- Face -----------------------------------------------------------------
  const own: Array<{ dispose(): void }> = [];
  const keep = <T extends { dispose(): void }>(o: T): T => { own.push(o); return o; };
  const headBone = bone('Head');
  const headDef = defs.find((d) => d[0] === 'Head')!;
  const eyes: THREE.Mesh[] = [], lids: THREE.Mesh[] = [], brows: THREE.Mesh[] = [];
  let smileMesh: THREE.Mesh | null = null, openMesh: THREE.Group | null = null;
  if (kind !== 'citizen') {
    // Heads are enlarged for a readable, stylised look from the chase camera.
    headBone.scale.set(alien ? 1.42 : 1.36, alien ? 1.5 : 1.36, alien ? 1.4 : 1.36);
    const f = new THREE.Group();
    f.position.set(-headDef[2], -headDef[3], -headDef[4]);
    headBone.add(f);
    const skin = keep(new THREE.MeshStandardMaterial({ color: colors.Skin, roughness: 0.62, metalness: 0.04 }));
    const browMat = keep(new THREE.MeshStandardMaterial({ color: alien ? 0x1d6b48 : 0x43210f, roughness: 0.8 }));
    const eyeMat = keep(new THREE.MeshStandardMaterial({ map: keep(eyeTexture(alien ? '#ffd23f' : '#2f8fe0', alien ? '#8a4b00' : '#123a66', alien)), roughness: 0.25 }));
    const r = alien ? 0.034 : 0.03;
    const eyeGeo = keep(new THREE.SphereGeometry(r, 20, 14));
    const lidGeo = keep(new THREE.SphereGeometry(r * 1.09, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2));
    const ex = alien ? 0.043 : 0.039;
    for (const side of [-1, 1]) {
      const socket = new THREE.Group();
      socket.position.set(side * ex, 1.692, alien ? 0.134 : 0.135);
      socket.rotation.y = side * 0.2;
      socket.scale.set(1, 1.2, 0.8);
      f.add(socket);
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      const lid = new THREE.Mesh(lidGeo, skin);
      socket.add(eye, lid);
      eyes.push(eye);
      lids.push(lid);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-side * 0.021, -0.003, 0.007), new THREE.Vector3(0, 0.011, 0.007), new THREE.Vector3(side * 0.031, -0.004, -0.013));
      const brow = new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 8, 0.0062, 6)), browMat);
      brow.position.set(side * (ex + 0.002), 1.739, 0.157);
      f.add(brow);
      brows.push(brow);
    }
    const lip = keep(new THREE.MeshStandardMaterial({ color: alien ? 0x1c5a3f : 0x9c4a3a, roughness: 0.6 }));
    smileMesh = new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.03, 0.007, -0.011), new THREE.Vector3(0, -0.012, 0.005), new THREE.Vector3(0.03, 0.007, -0.011)), 12, 0.0042, 6)), lip);
    smileMesh.position.set(0, 1.615, 0.154);
    openMesh = new THREE.Group();
    openMesh.position.set(0, 1.611, 0.147);
    const cavity = new THREE.Mesh(keep(new THREE.SphereGeometry(0.026, 16, 10)), keep(new THREE.MeshStandardMaterial({ color: 0x4a0f18, roughness: 0.8 })));
    cavity.scale.set(1, 0.8, 0.36);
    const teeth = new THREE.Mesh(keep(new THREE.SphereGeometry(0.021, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42)), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })));
    teeth.scale.set(1, 0.72, 0.42);
    teeth.position.set(0, 0.001, 0.003);
    openMesh.add(cavity, teeth);
    f.add(smileMesh, openMesh);
    // Racing helmet: shell dome + centre stripe + tinted visor band, so every
    // driver reads as geared-up racer from the chase camera. Crests (horns,
    // antennae...) still poke out above the shell on alien drivers.
    const shell = new THREE.Mesh(
      keep(new THREE.SphereGeometry(0.124, 18, 12, 0, Math.PI * 2, 0, 1.85)),
      keep(new THREE.MeshStandardMaterial({ color: colors.White, roughness: 0.32, metalness: 0.12 })),
    );
    shell.position.set(0, 1.712, -0.02);
    shell.scale.set(1.16, 1.3, 1.24);
    f.add(shell);
    const stripe = new THREE.Mesh(
      keep(new THREE.BoxGeometry(0.06, 0.07, 0.3)),
      keep(new THREE.MeshStandardMaterial({ color: colors.Red_Dark, roughness: 0.4 })),
    );
    stripe.position.set(0, 1.868, -0.018);
    f.add(stripe);
    const visor = new THREE.Mesh(
      keep(new THREE.SphereGeometry(0.12, 18, 8, Math.PI / 2 - 0.85, 1.7, 1.42, 0.6)),
      keep(new THREE.MeshStandardMaterial({ color: alien ? 0xffd23f : 0x2de2e6, roughness: 0.15, metalness: 0.35, emissive: alien ? 0x8a4b00 : 0x0a4a66 })),
    );
    visor.position.copy(shell.position);
    visor.scale.copy(shell.scale);
    f.add(visor);
    if (alien) {
      const fin = keep(new THREE.ConeGeometry(0.03, 0.13, 10));
      for (const side of [-1, 1]) { const m = new THREE.Mesh(fin, skin); m.position.set(side * 0.15, 1.7, -0.01); m.rotation.z = -side * 1.05; m.scale.z = 0.4; f.add(m); }
    }
    f.traverse((o) => { o.castShadow = false; });
  }

  const rest = bones.map((b) => b.position.clone());
  // ---- Proportions ----------------------------------------------------------
  // Applied after the face/helmet are built so the head overlays scale with the bone.
  if (build) {
    const b: CharacterBuild = {
      head: build.head ?? 1, torso: build.torso ?? 1, height: build.height ?? 1,
      arms: build.arms ?? 1, legs: build.legs ?? 1, neck: build.neck ?? 1, overall: build.overall ?? 1,
    };
    const scaleBone = (name: string, sx: number, sy: number, sz = sx) => {
      const boneRef = byName.get(name);
      if (!boneRef) return; // never assume a bone exists
      boneRef.scale.set(boneRef.scale.x * sx, boneRef.scale.y * sy, boneRef.scale.z * sz);
    };
    // Head first: multiply the existing no/small-head scaling rather than overwrite it.
    scaleBone('Head', b.head, b.head, b.head);
    scaleBone('Neck', b.neck, b.neck);
    for (const side of ['L', 'R']) {
      scaleBone(`UpperArm.${side}`, b.arms, b.arms);
      scaleBone(`LowerArm.${side}`, b.arms, b.arms);
      scaleBone(`UpperLeg.${side}`, b.legs, b.height * b.legs);
      scaleBone(`LowerLeg.${side}`, b.legs, b.height * b.legs);
    }
    for (const name of ['Abdomen', 'Torso', 'Chest']) scaleBone(name, b.torso, b.height, b.torso);
    // Shoulders follow the torso so wide racers keep their arms attached.
    for (const side of ['L', 'R']) scaleBone(`Shoulder.${side}`, b.torso, b.torso, b.torso);
    if (b.overall !== 1) root.scale.multiplyScalar(b.overall);
  }

  return {
    root,
    mesh,
    bone,
    reset() {
      bones.forEach((b, i) => { b.quaternion.identity(); b.position.copy(rest[i]); });
    },
    face(s) {
      for (let i = 0; i < eyes.length; i++) {
        const side = i === 0 ? -1 : 1;
        eyes[i].rotation.set(-s.lookY * 0.3, s.lookX * 0.42 - side * 0.2, 0);
        lids[i].rotation.x = THREE.MathUtils.lerp(alien ? -0.24 : -0.42, 1.15, s.blink);
        brows[i].position.y = 1.739 + s.brow * 0.009;
        brows[i].rotation.z = side * (s.brow < 0 ? -s.brow * 0.5 : -s.brow * 0.16);
      }
      if (smileMesh && openMesh) {
        const open = s.mouth > 0.12;
        smileMesh.visible = !open;
        openMesh.visible = open;
        smileMesh.scale.set(1, Math.abs(s.smile) < 0.1 ? 0.15 : s.smile, 1);
        openMesh.scale.set(1 - s.mouth * 0.12, 0.35 + s.mouth * 0.95, 1);
      }
    },
    dispose() {
      own.forEach((o) => o.dispose());
      (mesh.material as THREE.Material).dispose();
      mesh.skeleton.dispose();
      root.removeFromParent();
    },
  };
}

// ---- Posing helpers -----------------------------------------------------------

const _pq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _d = new THREE.Quaternion();
const _rest = new THREE.Vector3(), _dir = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _axis = new THREE.Vector3(), _perp = new THREE.Vector3(), _mid = new THREE.Vector3();

/** Rotates a bone so its child lies in world direction 'dir'. */
function aim(b: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3): void {
  b.parent!.getWorldQuaternion(_pq);
  _rest.copy(child.position).normalize().applyQuaternion(_pq);
  _wq.copy(_d.setFromUnitVectors(_rest, dir)).multiply(_pq);
  b.quaternion.copy(_pq.invert().multiply(_wq));
}

/** Two-bone IK in world space: puts 'end' at 'target' with the joint bending towards 'pole'. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3): void {
  upper.getWorldPosition(_a);
  const scale = upper.getWorldScale(_v).x;
  const l1 = lower.position.length() * scale, l2 = end.position.length() * scale;
  _axis.copy(target).sub(_a);
  const dist = THREE.MathUtils.clamp(_axis.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.998);
  _axis.normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  _perp.copy(pole).sub(_a);
  _perp.addScaledVector(_axis, -_perp.dot(_axis)).normalize();
  _mid.copy(_a).addScaledVector(_axis, along).addScaledVector(_perp, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  _b.copy(_a).addScaledVector(_axis, dist);
  aim(upper, lower, _dir.copy(_mid).sub(_a).normalize());
  aim(lower, end, _dir.copy(_b).sub(_mid).normalize());
}

/** Gives a bone an absolute world orientation. */
export function setWorldQuaternion(b: THREE.Object3D, q: THREE.Quaternion): void {
  b.parent!.getWorldQuaternion(_pq);
  b.quaternion.copy(_pq.invert().multiply(q));
}

/** Curls the fingers: 0 = flat hand, 1 = fist. Side +1 is the character's left hand (+X). */
export function curl(c: Character, side: 1 | -1, amount: number): void {
  const s = side > 0 ? 'L' : 'R';
  for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const n of [2, 3, 4]) c.bone(`${f}${n}.${s}`).rotation.z = -side * amount * (n === 2 ? 1.0 : 1.25);
  c.bone(`Thumb2.${s}`).rotation.set(0, side * 0.35 * amount, -side * 0.35 * amount);
  c.bone(`Thumb3.${s}`).rotation.set(0, side * 0.6 * amount, 0);
}

export interface StandOptions { time: number; talk?: number; gesture?: number; armsUp?: number; lookYaw?: number; lookPitch?: number; fist?: number }

/** Relaxed standing pose with breathing; 'gesture' raises the right arm to point or declaim. */
export function poseStanding(c: Character, o: StandOptions): void {
  c.reset();
  const t = o.time, g = o.gesture ?? 0, up = o.armsUp ?? 0, breath = Math.sin(t * 1.7) * 0.018;
  c.bone('Hips').position.x += Math.sin(t * 0.6) * 0.012;
  c.bone('Hips').rotation.z = Math.sin(t * 0.6) * 0.02;
  c.bone('Abdomen').rotation.set(0.02 + breath, Math.sin(t * 0.5) * 0.04 + g * 0.12, -Math.sin(t * 0.6) * 0.03);
  c.bone('Chest').rotation.x = -0.03 - breath;
  c.bone('Head').rotation.set((o.lookPitch ?? 0) + (o.talk ?? 0) * Math.sin(t * 7) * 0.05, o.lookYaw ?? 0, Math.sin(t * 0.8) * 0.03);
  c.bone('UpperArm.L').rotation.set(0.05, 0, -1.28 + breath + up * 2.3);
  c.bone('LowerArm.L').rotation.set(0, -0.3 - up * 0.2, 0);
  c.bone('UpperArm.R').rotation.set(0.05 + g * 0.1, g * 1.15, 1.28 - breath - g * 1.0 - up * 2.3);
  c.bone('LowerArm.R').rotation.set(0, 0.3 + g * (0.25 + Math.sin(t * 2.6) * 0.18) + up * 0.2, 0);
  curl(c, 1, Math.max(0.35, (o.fist ?? 0)));
  curl(c, -1, Math.max(g > 0.5 ? 0.15 : 0.35, (o.fist ?? 0)));
}

/** Walk or run cycle. 'phase' advances by about 2*PI per two steps; run 0..1 blends to a sprint. */
export function poseWalk(c: Character, phase: number, run: number, lookUp = 0): void {
  c.reset();
  const s = Math.sin(phase), amp = 0.5 + run * 0.45;
  c.bone('Hips').position.y += Math.abs(Math.cos(phase)) * (0.02 + run * 0.05) - 0.02;
  c.bone('Hips').rotation.y = s * 0.1;
  c.bone('Abdomen').rotation.set(0.04 + run * 0.22, -s * 0.16, 0);
  c.bone('Head').rotation.x = -lookUp * 0.75 - run * 0.12;
  for (const side of [1, -1] as const) {
    const k = side > 0 ? 'L' : 'R', q = s * side;
    c.bone(`UpperLeg.${k}`).rotation.x = -q * amp;
    c.bone(`LowerLeg.${k}`).rotation.x = Math.max(0, Math.cos(phase) * -side) * (0.7 + run * 0.7) + 0.08;
    c.bone(`UpperArm.${k}`).rotation.set(0, side * q * (amp * 0.9), -side * (1.25 - run * 0.1));
    c.bone(`LowerArm.${k}`).rotation.y = -side * (0.35 + run * 1.1);
    curl(c, side, 0.4 + run * 0.3);
  }
}
