import * as THREE from 'three';
import { TrackData, projectToTrack, wrapIndex } from '../track/trackData';
import { PALETTE, colorOf } from '../render/palette';

/**
 * Wildlife: birds, grazing creatures and the occasional fair track-crossing event.
 *
 * Performance: every animal is drawn with InstancedMesh (one draw call per species),
 * animated by writing instance matrices from pooled state. Nothing here allocates
 * per frame, and the creature counts are small and fixed.
 *
 * Fairness of the crossing event:
 *  - a creature only ever starts from the verge and walks at a steady, slow pace,
 *  - a warning marker appears on the roadside before it steps onto the asphalt,
 *  - the event starts far enough ahead of the kart that there is time to steer,
 *  - it never spawns directly in front of the kart, and it walks off and recovers
 *    if the kart passes close by.
 */

export interface WildlifeHit {
  /** 0..1 severity of the contact, used for speed loss and feedback. */
  severity: number;
}

export interface WildlifeSystem {
  update(dt: number, time: number, kartX: number, kartZ: number, kartIndex: number, racing: boolean): WildlifeHit | null;
  dispose(): void;
}

interface Bird {
  /** Centre of the bird's circular flight path. */
  cx: number;
  cz: number;
  cy: number;
  radius: number;
  speed: number;
  phase: number;
  scale: number;
  flapOffset: number;
  dir: number;
}

interface Grazer {
  x: number;
  z: number;
  /** Angle the creature is facing. */
  heading: number;
  speed: number;
  timer: number;
  scale: number;
  hue: number;
  graze: number;
  /** Index of the centreline sample nearest to home. */
  homeIndex: number;
}

type CrossState = 'idle' | 'warning' | 'crossing' | 'clearing';

interface Crosser {
  state: CrossState;
  timer: number;
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  /** Sample index where the crossing happens. */
  index: number;
  /** Side the creature comes from (+1 = right). */
  side: number;
  heading: number;
  speed: number;
  hue: number;
  hit: boolean;
  active: boolean;
}

const BIRD_COUNT = 26;
const GRAZER_COUNT = 14;
const BIRD_BAND = 120; // distance band from the track for bird flight centres
const CROSS_COOLDOWN_RANGE: [number, number] = [9, 15]; // seconds between crossing events
const CROSS_WARNING_SECONDS = 1.6;
const CROSS_AHEAD_SAMPLES = 70; // roughly 90 units ahead when triggered
const CROSS_SPEED = 5.2; // units/s, slow enough to steer around
const CROSS_HALF_ROAD = 11; // creature walks from one verge to the other
const CROSS_RADIUS = 1.3; // collision radius

/** Deterministic PRNG so the wildlife layout is identical on every device. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

/** Sculpted avian silhouette: streamlined torso, head, sharp beak, and fanned notched tail. */
function birdGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.85);
  shape.quadraticCurveTo(0.18, 0.62, 0.27, 0.36);
  shape.quadraticCurveTo(0.44, 0.05, 0.32, -0.36);
  shape.lineTo(0.14, -0.62);
  shape.lineTo(0.48, -0.98);
  shape.lineTo(0.12, -0.84);
  shape.lineTo(0, -1.04);
  shape.lineTo(-0.12, -0.84);
  shape.lineTo(-0.48, -0.98);
  shape.lineTo(-0.14, -0.62);
  shape.lineTo(-0.32, -0.36);
  shape.quadraticCurveTo(-0.44, 0.05, -0.27, 0.36);
  shape.quadraticCurveTo(-0.18, 0.62, 0, 0.85);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.06, bevelSegments: 2 });
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.scale(0.88, 0.92, 1.08);
  return geo;
}

/** Tapered swept curved wing with pointed primary feathers (pivots at shoulder root). */
function wingGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.35);
  shape.quadraticCurveTo(0.75, 0.44, 1.52, 0.14);
  shape.lineTo(1.98, -0.26);
  shape.lineTo(1.56, -0.32);
  shape.lineTo(1.24, -0.27);
  shape.lineTo(0.92, -0.36);
  shape.lineTo(0.46, -0.29);
  shape.lineTo(0, -0.24);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 1 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0.08, 0.02, 0);
  return geo;
}

function grazerGeometry(): THREE.BufferGeometry {
  // Rounded body of a small six-legged alien grazer (legs are added as instanced boxes).
  const geo = new THREE.SphereGeometry(0.6, 10, 8);
  geo.scale(1.15, 0.8, 1.5);
  return geo;
}

export interface WildlifeOptions {
  /** Fraction of birds and grazers to spawn (quality tiers pass 0.35–1). */
  density?: number;
}

export function createWildlife(scene: THREE.Scene, track: TrackData, opts: WildlifeOptions = {}): WildlifeSystem {
  const density = Math.max(0, Math.min(1, opts.density ?? 1));
  const birdCount = Math.max(0, Math.round(BIRD_COUNT * density));
  const grazerCount = Math.max(0, Math.round(GRAZER_COUNT * density));
  const rnd = seeded(90210);
  const GROUND = -0.6;

  // ---- Birds -----------------------------------------------------------------
  const birds: Bird[] = [];
  const birdMesh = new THREE.InstancedMesh(
    birdGeometry(),
    new THREE.MeshLambertMaterial({ color: 0xfff4ff }),
    birdCount,
  );
  const wingMesh = new THREE.InstancedMesh(
    wingGeometry(),
    new THREE.MeshLambertMaterial({ color: 0xfff4ff, side: THREE.DoubleSide }),
    birdCount * 2,
  );
  birdMesh.frustumCulled = false;
  wingMesh.frustumCulled = false;
  for (let i = 0; i < birdCount; i++) {
    const idx = Math.floor(rnd() * track.count);
    const side = rnd() < 0.5 ? -1 : 1;
    const dist = 6 + rnd() * 30;
    const cx = track.points[idx].x + track.rightX[idx] * side * dist;
    const cz = track.points[idx].z + track.rightZ[idx] * side * dist;
    birds.push({
      cx,
      cz,
      cy: track.points[idx].y + 9 + rnd() * 9,
      radius: 12 + rnd() * 20,
      speed: 0.35 + rnd() * 0.3,
      phase: rnd() * Math.PI * 2,
      scale: 2.1 + rnd() * 1.6,
      flapOffset: rnd() * Math.PI * 2,
      dir: rnd() < 0.5 ? 1 : -1,
    });
  }
  const plumage = [0xffffff, 0x2de2e6, 0xffb52e, 0xff8fb1, 0x9dff57];
  for (let i = 0; i < birdCount; i++) {
    tmpColor.setHex(plumage[Math.floor(rnd() * plumage.length)]);
    birdMesh.setColorAt(i, tmpColor);
    wingMesh.setColorAt(i * 2, tmpColor);
    wingMesh.setColorAt(i * 2 + 1, tmpColor);
  }
  scene.add(birdMesh, wingMesh);
  void BIRD_BAND;

  // ---- Grazers ---------------------------------------------------------------
  const grazers: Grazer[] = [];
  const bodyMesh = new THREE.InstancedMesh(grazerGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, grazerCount));
  const headMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.3, 8, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    Math.max(1, grazerCount),
  );
  const legMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.09, 0.42, 0.09),
    new THREE.MeshLambertMaterial({ color: 0x2a1446 }),
    Math.max(1, grazerCount) * 6,
  );
  const eyeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0x0b0118 }), Math.max(1, grazerCount) * 2);
  const grazerColors = [PALETTE.lime, PALETTE.cyan, PALETTE.sun, 0xff8fb1];
  for (let i = 0; i < grazerCount; i++) {
    let x = 0;
    let z = 0;
    let idx = 0;
    // Place grazers on the verge (17-30 units from the centreline), never on the road.
    for (let tries = 0; tries < 40; tries++) {
      idx = Math.floor(rnd() * track.count);
      const side = rnd() < 0.5 ? -1 : 1;
      const d = 12.5 + rnd() * 7.5;
      x = track.points[idx].x + track.rightX[idx] * side * d;
      z = track.points[idx].z + track.rightZ[idx] * side * d;
      let ok = true;
      for (let j = 0; j < track.count; j += 6) {
        const dx = x - track.points[j].x;
        const dz = z - track.points[j].z;
        if (dx * dx + dz * dz < 13 * 13) {
          ok = false;
          break;
        }
      }
      if (ok) break;
    }
    const hue = grazerColors[Math.floor(rnd() * grazerColors.length)];
    grazers.push({
      x,
      z,
      heading: rnd() * Math.PI * 2,
      speed: 0,
      timer: rnd() * 3,
      scale: 1.05 + rnd() * 0.75,
      hue,
      graze: rnd(),
      homeIndex: idx,
    });
    tmpColor.copy(colorOf(hue));
    bodyMesh.setColorAt(i, tmpColor);
    headMesh.setColorAt(i, tmpColor);
  }
  bodyMesh.frustumCulled = false;
  headMesh.frustumCulled = false;
  legMesh.frustumCulled = false;
  eyeMesh.frustumCulled = false;
  scene.add(bodyMesh, headMesh, legMesh, eyeMesh);

  // ---- Crossing creature -----------------------------------------------------
  const crosser: Crosser = {
    state: 'idle',
    timer: 5 + rnd() * 6,
    x: 0,
    z: 0,
    fromX: 0,
    fromZ: 0,
    toX: 0,
    toZ: 0,
    index: 0,
    side: 1,
    heading: 0,
    speed: CROSS_SPEED,
    hue: PALETTE.lime,
    hit: false,
    active: false,
  };
  const crossGroup = new THREE.Group();
  const crossBody = new THREE.Mesh(grazerGeometry(), new THREE.MeshLambertMaterial({ color: PALETTE.lime }));
  crossBody.position.y = 0.55;
  const crossHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshLambertMaterial({ color: PALETTE.lime }));
  crossHead.position.set(0, 0.85, 0.95);
  crossGroup.add(crossBody, crossHead);
  const crossLegs: THREE.Mesh[] = [];
  for (let l = 0; l < 6; l++) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.1), new THREE.MeshLambertMaterial({ color: 0x2a1446 }));
    leg.position.set(l % 2 === 0 ? -0.4 : 0.4, 0.23, -0.7 + Math.floor(l / 2) * 0.7);
    crossGroup.add(leg);
    crossLegs.push(leg);
  }
  const crossEyes: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0x0b0118 }));
    eye.position.set(side * 0.13, 0.92, 1.22);
    crossGroup.add(eye);
    crossEyes.push(eye);
  }
  crossGroup.visible = false;
  crossGroup.scale.setScalar(1.35);
  scene.add(crossGroup);

  // Roadside warning marker: a pulsing amber sign that appears before the creature crosses.
  const warnMat = new THREE.MeshBasicMaterial({ color: PALETTE.sun, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const warnSign = new THREE.Mesh(new THREE.CircleGeometry(1.5, 20), warnMat);
  const warnGlyph = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.9), new THREE.MeshBasicMaterial({ color: 0x120524 }));
  warnGlyph.position.z = 0.02;
  warnSign.add(warnGlyph);
  warnSign.visible = false;
  scene.add(warnSign);

  const scratch = new THREE.Vector3();

  function placeGrazerMatrices(i: number, g: Grazer, time: number): void {
    const walk = g.speed > 0.01 ? Math.sin(time * 9 + i) : 0;
    dummy.position.set(g.x, GROUND + 0.5 * g.scale, g.z);
    dummy.rotation.set(0, g.heading, 0);
    dummy.scale.setScalar(g.scale);
    dummy.updateMatrix();
    bodyMesh.setMatrixAt(i, dummy.matrix);
    // Head bobs down when grazing
    const headY = g.graze > 0.5 ? 0.55 + Math.max(0, Math.sin(time * 0.8 + i)) * 0.3 : 0.9;
    dummy.position.set(
      g.x + Math.sin(g.heading) * 1.2 * g.scale,
      GROUND + headY * g.scale,
      g.z + Math.cos(g.heading) * 1.2 * g.scale,
    );
    dummy.rotation.set(g.graze > 0.5 ? 0.9 : 0, g.heading, 0);
    dummy.scale.setScalar(g.scale);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);
    // Eyes on the head
    for (let e = 0; e < 2; e++) {
      const side = e === 0 ? -1 : 1;
      scratch.set(side * 0.13, 0.08, 0.26).multiplyScalar(g.scale);
      dummy.position.set(
        g.x + Math.sin(g.heading) * 1.2 * g.scale + Math.cos(g.heading) * scratch.x,
        GROUND + headY * g.scale + scratch.y,
        g.z + Math.cos(g.heading) * 1.2 * g.scale - Math.sin(g.heading) * scratch.x,
      );
      dummy.updateMatrix();
      eyeMesh.setMatrixAt(i * 2 + e, dummy.matrix);
    }
    // Six legs alternate when walking
    for (let l = 0; l < 6; l++) {
      const side = l % 2 === 0 ? -1 : 1;
      const along = -0.7 + Math.floor(l / 2) * 0.7;
      const swing = walk * (l % 2 === 0 ? 1 : -1) * 0.18;
      scratch.set(side * 0.4, -0.26, along + swing).multiplyScalar(g.scale);
      dummy.position.set(
        g.x + Math.cos(g.heading) * scratch.x + Math.sin(g.heading) * scratch.z,
        GROUND + 0.5 * g.scale + scratch.y,
        g.z - Math.sin(g.heading) * scratch.x + Math.cos(g.heading) * scratch.z,
      );
      dummy.rotation.set(swing * 1.2, g.heading, 0);
      dummy.scale.setScalar(g.scale);
      dummy.updateMatrix();
      legMesh.setMatrixAt(i * 6 + l, dummy.matrix);
    }
  }

  function updateCrosser(dt: number, time: number): void {
    crosser.timer -= dt;
    if (crosser.state === 'idle') {
      crossGroup.visible = false;
      warnSign.visible = false;
      return;
    }
    if (crosser.state === 'warning') {
      // Marker pulses on the verge; the creature waits there, visible but off the road.
      crossGroup.visible = true;
      crossGroup.position.set(crosser.fromX, GROUND, crosser.fromZ);
      crossGroup.rotation.y = crosser.heading;
      warnSign.visible = true;
      warnMat.opacity = 0.55 + Math.sin(time * 14) * 0.35;
      if (crosser.timer <= 0) {
        crosser.state = 'crossing';
        // Crossing takes about 4 s across the 22-unit corridor.
        crosser.timer = (CROSS_HALF_ROAD * 2) / crosser.speed;
      }
      return;
    }
    warnSign.visible = false;
    if (crosser.state === 'crossing' || crosser.state === 'clearing') {
      const dirX = crosser.side * -1;
      crosser.x += dirX * crosser.speed * dt;
      crosser.z = crosser.fromZ;
      crossGroup.visible = true;
      const bob = Math.abs(Math.sin(time * 7)) * 0.12;
      crossGroup.position.set(crosser.x, GROUND + bob, crosser.z);
      crossGroup.rotation.y = crosser.heading;
      crossLegs.forEach((leg, l) => {
        leg.rotation.x = Math.sin(time * 9 + (l % 2) * Math.PI) * 0.5;
      });
      const reachedFarSide = crosser.side > 0 ? crosser.x < crosser.toX : crosser.x > crosser.toX;
      const past = crosser.state === 'clearing' && (crosser.side > 0 ? crosser.x < crosser.toX - 4 : crosser.x > crosser.toX + 4);
      if (reachedFarSide || past || crosser.timer <= 0) {
        crosser.state = 'idle';
        crosser.timer = CROSS_COOLDOWN_RANGE[0] + Math.random() * (CROSS_COOLDOWN_RANGE[1] - CROSS_COOLDOWN_RANGE[0]);
      }
    }
  }

  return {
    update(dt, time, kartX, kartZ, kartIndex, racing) {
      // Birds: circle their path, wings flap. They are far from the track and high up.
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const a = b.phase + time * b.speed * b.dir;
        const x = b.cx + Math.cos(a) * b.radius;
        const z = b.cz + Math.sin(a) * b.radius;
        const cycle = (time * 0.42 + b.flapOffset * 0.25) % 1;
        const gliding = cycle > 0.52;
        const liftBob = gliding ? Math.cos(cycle * Math.PI) * 1.8 : Math.sin(time * 1.1 + b.phase) * 1.6;
        const y = b.cy + liftBob;
        const heading = Math.atan2(-Math.sin(a) * b.dir, Math.cos(a) * b.dir);
        const bank = -b.dir * 0.28;
        const pitch = gliding ? 0.08 : -0.05;
        dummy.position.set(x, y, z);
        dummy.rotation.set(pitch, heading, bank);
        dummy.scale.setScalar(b.scale * 1.22);
        dummy.updateMatrix();
        birdMesh.setMatrixAt(i, dummy.matrix);
        const flapAmp = gliding ? 0.09 : 0.74;
        const flapAngle = (gliding ? 0.16 : 0.08) + Math.sin(time * (gliding ? 2.2 : 10.5) + b.flapOffset) * flapAmp;
        for (let w = 0; w < 2; w++) {
          const side = w === 0 ? -1 : 1;
          dummy.position.set(x, y + (gliding ? 0.05 : 0), z);
          dummy.rotation.set(pitch, heading, bank + side * flapAngle);
          dummy.scale.set(side * b.scale * 1.22, b.scale * 1.22, b.scale * 1.22);
          dummy.updateMatrix();
          wingMesh.setMatrixAt(i * 2 + w, dummy.matrix);
        }
      }
      birdMesh.instanceMatrix.needsUpdate = true;
      wingMesh.instanceMatrix.needsUpdate = true;

      // Grazers: alternate between grazing and short walks near their home spot.
      for (let i = 0; i < grazerCount; i++) {
        const g = grazers[i];
        g.timer -= dt;
        if (g.timer <= 0) {
          g.timer = 1.6 + Math.random() * 2.6;
          g.speed = g.speed > 0.01 ? 0 : 0.9 + Math.random() * 0.6;
          g.heading = Math.random() * Math.PI * 2;
          g.graze = g.speed > 0.01 ? 0 : 1;
        }
        if (g.speed > 0.01) {
          g.x += Math.sin(g.heading) * g.speed * dt;
          g.z += Math.cos(g.heading) * g.speed * dt;
          // Keep grazers on the verge: if they wander towards the road, turn them around.
          const p = projectToTrack(track, g.x, g.z, g.homeIndex);
          if (Math.abs(p.lateral) < 11.8) {
            const side = p.lateral >= 0 ? 1 : -1;
            g.x += track.rightX[p.index] * side * 1.5;
            g.z += track.rightZ[p.index] * side * 1.5;
            g.heading += Math.PI;
          }
        }
        placeGrazerMatrices(i, g, time);
      }
      bodyMesh.instanceMatrix.needsUpdate = true;
      headMesh.instanceMatrix.needsUpdate = true;
      legMesh.instanceMatrix.needsUpdate = true;
      eyeMesh.instanceMatrix.needsUpdate = true;

      // Crossing event: only while racing, with a cooldown, and always ahead of the kart.
      if (crosser.state === 'idle' && racing) {
        if (crosser.timer <= 0) {
          const idx = wrapIndex(kartIndex + CROSS_AHEAD_SAMPLES, track.count);
          const side = Math.random() < 0.5 ? -1 : 1;
          const from = track.points[idx];
          crosser.index = idx;
          crosser.side = side;
          crosser.fromX = from.x + track.rightX[idx] * side * CROSS_HALF_ROAD;
          crosser.fromZ = from.z + track.rightZ[idx] * side * CROSS_HALF_ROAD;
          crosser.toX = from.x - track.rightX[idx] * side * CROSS_HALF_ROAD;
          crosser.toZ = from.z - track.rightZ[idx] * side * CROSS_HALF_ROAD;
          crosser.x = crosser.fromX;
          crosser.z = crosser.fromZ;
          crosser.heading = Math.atan2(-track.rightX[idx] * side, -track.rightZ[idx] * side);
          crosser.state = 'warning';
          crosser.timer = CROSS_WARNING_SECONDS;
          crosser.hit = false;
          crossGroup.position.set(crosser.x, GROUND, crosser.z);
          warnSign.position.set(
            from.x + track.rightX[idx] * side * (CROSS_HALF_ROAD + 2),
            from.y + 2.4,
            from.z + track.rightZ[idx] * side * (CROSS_HALF_ROAD + 2),
          );
          warnSign.lookAt(kartX, from.y + 2.4, kartZ);
          warnGlyph.position.z = 0.02;
        }
      }
      updateCrosser(dt, time);

      // Collision: only while the creature is actually on the asphalt.
      if (crosser.state === 'crossing' && !crosser.hit) {
        const dx = kartX - crosser.x;
        const dz = kartZ - crosser.z;
        const r = CROSS_RADIUS + 1.0;
        if (dx * dx + dz * dz < r * r) {
          crosser.hit = true;
          crosser.state = 'clearing';
          // The creature scurries away faster and is unharmed.
          crosser.speed = CROSS_SPEED * 2.4;
          crosser.timer = 2.5;
          return { severity: 1 };
        }
      }
      if (crosser.state === 'idle') crosser.speed = CROSS_SPEED;
      return null;
    },
    dispose() {
      birdMesh.geometry.dispose();
      wingMesh.geometry.dispose();
      bodyMesh.geometry.dispose();
      headMesh.geometry.dispose();
      legMesh.geometry.dispose();
      eyeMesh.geometry.dispose();
      (birdMesh.material as THREE.Material).dispose();
      (wingMesh.material as THREE.Material).dispose();
      (bodyMesh.material as THREE.Material).dispose();
      (headMesh.material as THREE.Material).dispose();
      (legMesh.material as THREE.Material).dispose();
      (eyeMesh.material as THREE.Material).dispose();
      scene.remove(birdMesh, wingMesh, bodyMesh, headMesh, legMesh, eyeMesh, crossGroup, warnSign);
    },
  };
}
