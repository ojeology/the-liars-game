/**
 * Three-position podium celebration.
 *
 * After a finished race the first three real finishers are lifted out of the race and
 * placed on a lit podium: winner centre and highest, second on the left, third on the
 * right. Each one dances with its own variation (bounce + fist pumps + spin), uses its
 * actual vehicle and driver model, and is named on the overlay.
 *
 * The stage owns its own models so the race scene does not have to be mutated mid-state:
 * the caller hides the race karts and lets this stage drive the camera for a few seconds.
 */
import * as THREE from 'three';
import { createAlienVehicle } from '../vehicle/alienVehicles';
import { createKartModel } from '../vehicle/kartModel';
import { createKartState } from '../vehicle/kartPhysics';
import { championSpecFor } from '../vehicle/racerVehicle';
import type { RacerDef } from '../campaign/worldData';

export interface PodiumParticipant {
  /** 1-based finishing position (1..3). */
  position: number;
  /** Display name. */
  name: string;
  /** Racer definition when this finisher is playable (gives us their machine). */
  racer?: RacerDef;
  /** Opponent spec for AI finishers. */
  spec?: Parameters<typeof createAlienVehicle>[0];
  /** Accent colour for the plinth lights and the confetti bursts. */
  accent: number;
  isPlayer: boolean;
}

interface Dancer {
  participant: PodiumParticipant;
  root: THREE.Group;
  model: { update: (state: never, dt: number, time: number, result: 'win' | 'lose' | 'none', action?: never) => void; dispose?: () => void } | null;
  baseY: number;
  phase: number;
  dance: 'pump' | 'bounce' | 'spin';
  update: (time: number) => void;
  dispose: () => void;
}

const PLINTH_HEIGHTS: Record<number, number> = { 1: 1.5, 2: 0.95, 3: 0.62 };
const SLOT_X: Record<number, number> = { 1: 0, 2: -4.6, 3: 4.6 };

export class PodiumStage {
  readonly group = new THREE.Group();
  private readonly dancers: Dancer[] = [];
  private readonly scene: THREE.Scene;
  private time = 0;
  private readonly confetti: Array<{ mesh: THREE.Mesh; vy: number; vr: THREE.Vector3 }> = [];
  private readonly lights: THREE.PointLight[] = [];
  private readonly centre = new THREE.Vector3();

  constructor(scene: THREE.Scene, participants: PodiumParticipant[], centre: THREE.Vector3, facing: number) {
    this.scene = scene;
    this.centre.copy(centre);
    this.group.position.copy(centre);
    this.group.rotation.y = facing;
    this.group.name = 'podium';

    // Plinths + back wall of light beams.
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x2a2340, roughness: 0.5, metalness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.25, metalness: 0.8, emissive: 0x4a3200 });
    for (const p of participants) {
      const h = PLINTH_HEIGHTS[p.position] ?? 0.6;
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.8, h, 20), p.position === 1 ? goldMat : plinthMat);
      plinth.position.set(SLOT_X[p.position] ?? 0, h / 2, 0);
      plinth.receiveShadow = false;
      this.group.add(plinth);
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(2.55, 0.09, 6, 26),
        new THREE.MeshBasicMaterial({ color: p.accent, toneMapped: false }),
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(SLOT_X[p.position] ?? 0, h + 0.04, 0);
      this.group.add(rim);
      const light = new THREE.PointLight(p.accent, 2.4, 18, 2);
      light.position.set(SLOT_X[p.position] ?? 0, h + 3.2, 1.4);
      this.group.add(light);
      this.lights.push(light);
    }
    // Backdrop ring so the podium reads against the sky.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.22, 8, 44), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, toneMapped: false }));
    ring.position.set(0, 5.5, -5.5);
    this.group.add(ring);

    for (const p of participants) this.addDancer(p);
    scene.add(this.group);
    this.spawnConfetti(participants);
  }

  private addDancer(p: PodiumParticipant): void {
    const slotX = SLOT_X[p.position] ?? 0;
    const baseY = PLINTH_HEIGHTS[p.position] ?? 0.6;
    let root: THREE.Group;
    let updateState: Dancer['model'] = null;

    if (p.racer) {
      if (p.racer.id === 'hero') {
        const kart = createKartModel({ driver: 'human', theme: 'hero', plateNumber: '1' });
        kart.root.scale.setScalar(1.15);
        kart.root.position.set(0, -0.35, 0);
        root = kart.root;
        updateState = { update: (s, dt, t, r) => kart.update(s as never, dt, t, r) };
      } else {
        const vehicle = createAlienVehicle(championSpecFor(p.racer));
        vehicle.root.position.set(0, -0.2, 0);
        root = vehicle.root;
        updateState = { update: (s, dt, t, r) => vehicle.update(s as never, dt, t, r) };
      }
    } else if (p.spec) {
      const vehicle = createAlienVehicle(p.spec);
      vehicle.root.position.set(0, -0.2, 0);
      root = vehicle.root;
      updateState = { update: (s, dt, t, r) => vehicle.update(s as never, dt, t, r) };
    } else {
      root = new THREE.Group();
    }

    const holder = new THREE.Group();
    holder.position.set(slotX, baseY, 0);
    holder.add(root);
    this.group.add(holder);
    const dance: Dancer['dance'] = p.position === 1 ? 'pump' : p.position === 2 ? 'bounce' : 'spin';
    const phase = p.position * 1.3;
    const state = createKartState();
    state.forwardSpeed = 0;
    let last = 0;
    const dancer: Dancer = {
      participant: p,
      root: holder,
      model: updateState,
      baseY,
      phase,
      dance,
      update: (time: number) => {
        const dt = Math.min(0.05, Math.max(0, time - last));
        last = time;
        const beat = Math.sin(time * 5.2 + phase);
        if (dance === 'pump') {
          holder.position.y = baseY + Math.abs(beat) * 0.42;
          holder.rotation.z = beat * 0.07;
        } else if (dance === 'bounce') {
          holder.position.y = baseY + Math.max(0, beat) * 0.3;
          holder.rotation.y = Math.sin(time * 2.4 + phase) * 0.28;
        } else {
          holder.position.y = baseY + Math.max(0, beat) * 0.22;
          holder.rotation.y = Math.sin(time * 1.6 + phase) * 0.5;
        }
        // The driver celebrates too (victory pose on the shared rig).
        if (dancer.model) {
          state.steer = beat * 0.18;
          state.forwardSpeed = 0;
          try { dancer.model.update(state as never, dt, time, p.position === 1 ? 'win' : 'none'); } catch { /* model keeps its last pose */ }
        }
      },
      dispose: () => {
        if (dancer.model && 'dispose' in (dancer.model as object)) (dancer.model as { dispose?: () => void }).dispose?.();
      },
    };
    this.dancers.push(dancer);
  }

  private spawnConfetti(participants: PodiumParticipant[]): void {
    const colors = participants.map((p) => p.accent);
    for (let i = 0; i < 60; i++) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.18),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length] ?? 0xffd23f, side: THREE.DoubleSide, toneMapped: false }),
      );
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 7;
      mesh.position.set(Math.cos(a) * r, 7 + Math.random() * 6, Math.sin(a) * r * 0.5);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.group.add(mesh);
      this.confetti.push({ mesh, vy: -1.4 - Math.random() * 1.8, vr: new THREE.Vector3(Math.random() * 3, Math.random() * 3, Math.random() * 3) });
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (const d of this.dancers) d.update(this.time);
    for (const c of this.confetti) {
      c.mesh.position.y += c.vy * dt;
      c.mesh.rotation.x += c.vr.x * dt;
      c.mesh.rotation.y += c.vr.y * dt;
      c.mesh.rotation.z += c.vr.z * dt;
      if (c.mesh.position.y < 0.2) {
        c.mesh.position.y = 10 + Math.random() * 4;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 7;
        c.mesh.position.x = Math.cos(a) * r;
        c.mesh.position.z = Math.sin(a) * r * 0.5;
      }
    }
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].intensity = 1.8 + Math.sin(this.time * 4 + i) * 0.7;
    }
  }

  /** Camera pose for the celebration (orbits the podium, winner framed centre). */
  cameraPose(time: number): { position: THREE.Vector3; look: THREE.Vector3 } {
    const angle = 0.35 + Math.sin(time * 0.28) * 0.55;
    const radius = 13.5 - Math.min(3, time * 0.25);
    const local = new THREE.Vector3(Math.sin(angle) * radius, 5.2 + Math.sin(time * 0.4) * 0.5, Math.cos(angle) * radius);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
    const look = new THREE.Vector3(0, 3.1, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y).add(this.centre);
    return { position: local.add(this.centre), look };
  }

  dispose(): void {
    for (const d of this.dancers) d.dispose();
    this.dancers.length = 0;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[];
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
      }
    });
    this.scene.remove(this.group);
    this.confetti.length = 0;
    this.lights.length = 0;
  }
}
