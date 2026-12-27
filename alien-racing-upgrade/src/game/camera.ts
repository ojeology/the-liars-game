import * as THREE from "three";
import type { KartController } from "./physics";
import type { Track } from "./track";

export type CameraMode = "chase" | "orbit" | "swoop";

/**
 * Third-person racing camera: smooth follow behind and above the kart, blends toward the
 * velocity direction while drifting so the slide reads clearly, widens FOV with speed and
 * nitro, and never dips below the road/shoulder surface.
 */
export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly f = new THREE.Vector3();
  private readonly follow = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private orbitAngle = 0.6;
  private fov = 62;
  private readonly swoopFrom = new THREE.Vector3();

  /** Place the camera at the front three-quarter view where the countdown sweep begins. */
  beginSwoop(kart: KartController): void {
    kart.forwardVector(this.f);
    this.tmp.set(-this.f.z, 0, this.f.x);
    this.swoopFrom.copy(kart.position).addScaledVector(this.f, 9).addScaledVector(this.tmp, -5);
    this.swoopFrom.y = kart.position.y + 2.2;
    this.pos.copy(this.swoopFrom);
    this.look.copy(kart.position).setY(kart.position.y + 1.2);
  }

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.3, 1600);
  }

  private chasePose(kart: KartController, track: Track, speedRatio: number, boostFraction: number, outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    kart.forwardVector(this.f);
    this.follow.copy(this.f);
    const speed = kart.telemetry.speed;
    if (kart.drifting && speed > 3) {
      this.tmp.copy(kart.velocity).multiplyScalar(1 / speed);
      this.follow.multiplyScalar(0.5).addScaledVector(this.tmp, 0.5).normalize();
    }
    const dist = 7.2 + speedRatio * 1.2 + boostFraction * 1.6;
    const height = 3.0 + speedRatio * 0.4;
    outPos.copy(kart.position).addScaledVector(this.follow, -dist);
    outPos.y += height;
    outPos.y = Math.max(outPos.y, track.heightAt(outPos) + 1.6);
    outLook.copy(kart.position).addScaledVector(this.f, 5).setY(kart.position.y + 1.1);
  }

  /** Orbit look target: slightly screen-left of the kart so it sits right of centre, clear of menu text. */
  private orbitTarget(kart: KartController, out: THREE.Vector3): void {
    const dx = kart.position.x - this.pos.x;
    const dz = kart.position.z - this.pos.z;
    const len = Math.hypot(dx, dz) || 1;
    out.set(kart.position.x + (dz / len) * 2.2, kart.position.y + 1, kart.position.z - (dx / len) * 2.2);
  }

  snap(kart: KartController, track: Track, mode: CameraMode): void {
    if (mode === "orbit") {
      this.pos.set(kart.position.x + Math.sin(this.orbitAngle) * 9, kart.position.y + 3.2, kart.position.z + Math.cos(this.orbitAngle) * 9);
      this.orbitTarget(kart, this.look);
    } else {
      this.chasePose(kart, track, 0, 0, this.pos, this.look);
    }
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  update(dt: number, time: number, kart: KartController, track: Track, mode: CameraMode, swoopT: number, boostFraction: number): void {
    const speedRatio = Math.min(1.2, kart.telemetry.speedRatio);
    if (mode === "orbit") {
      this.orbitAngle += dt * 0.28;
      this.desired.set(
        kart.position.x + Math.sin(this.orbitAngle) * 9,
        kart.position.y + 3.2,
        kart.position.z + Math.cos(this.orbitAngle) * 9,
      );
      this.desired.y = Math.max(this.desired.y, track.heightAt(this.desired) + 1.4);
      this.pos.lerp(this.desired, 1 - Math.exp(-dt * 4));
      this.orbitTarget(kart, this.target);
      this.look.lerp(this.target, 1 - Math.exp(-dt * 6));
      this.fov += (58 - this.fov) * Math.min(1, dt * 3);
    } else if (mode === "swoop") {
      // Countdown: sweep from a front three-quarter view into the chase position.
      kart.forwardVector(this.f);
      this.chasePose(kart, track, 0, 0, this.desired, this.target);
      const t = swoopT * swoopT * (3 - 2 * swoopT);
      this.pos.copy(this.swoopFrom).lerp(this.desired, t);
      this.pos.y = Math.max(this.pos.y, track.heightAt(this.pos) + 1.4);
      this.target.copy(kart.position).addScaledVector(this.f, 2).setY(kart.position.y + 1.2);
      this.look.lerp(this.target, Math.min(1, dt * 10));
      this.fov += (56 - this.fov) * Math.min(1, dt * 3);
    } else {
      this.chasePose(kart, track, speedRatio, boostFraction, this.desired, this.target);
      this.pos.lerp(this.desired, 1 - Math.exp(-dt * 7));
      this.look.lerp(this.target, 1 - Math.exp(-dt * 12));
      const targetFov = 60 + speedRatio * 12 + boostFraction * 12;
      this.fov += (targetFov - this.fov) * Math.min(1, dt * 4);
    }
    const shake = boostFraction * 0.04;
    this.camera.position.copy(this.pos);
    if (shake > 0) {
      this.camera.position.x += Math.sin(time * 41) * shake;
      this.camera.position.y += Math.sin(time * 53) * shake;
    }
    this.camera.lookAt(this.look);
    if (Math.abs(this.camera.fov - this.fov) > 0.02) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
