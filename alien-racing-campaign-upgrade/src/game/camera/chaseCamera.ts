import * as THREE from 'three';
import { CAMERA_MODES, CAMERA_SETTINGS as C, CameraMode } from '../config/raceSettings';
import { VEHICLE_SETTINGS as V } from '../config/vehicleSettings';
import { KartState } from '../vehicle/kartPhysics';
import { TrackData, projectToTrack, wrapIndex } from '../track/trackData';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Third-person arcade chase camera.
 * - Follows smoothly behind and slightly above the kart.
 * - Camera rotation lags smoothly in drifts for dramatic sliding presentation.
 * - Smoothly widens FOV under high speed and nitro boost.
 * - Keeps camera strictly inside track barriers (no wall clipping).
 * - Supports selectable camera modes (close, normal, far) and kinetic shake.
 */
export class ChaseCamera {
  readonly camera: THREE.PerspectiveCamera;
  private heading = 0;
  private readonly position = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly lookOffset = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private initialised = false;
  private fov: number = C.base_fov;
  private mode: CameraMode = 'normal';
  private trauma = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(C.base_fov, aspect, 0.5, 2000);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  getMode(): CameraMode {
    return this.mode;
  }

  cycleMode(): CameraMode {
    const order: CameraMode[] = ['normal', 'close', 'far'];
    const nextIdx = (order.indexOf(this.mode) + 1) % order.length;
    this.mode = order[nextIdx];
    return this.mode;
  }

  /** Adds kinetic trauma for camera shake (e.g. on collision or nitro activation). */
  shake(amount: number): void {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  /** Jumps the camera directly behind the kart (used on start and after recovery). */
  snap(state: KartState): void {
    this.initialised = false;
    this.update(0, state, null, -1);
  }

  update(dt: number, state: KartState, track: TrackData | null, kartIndex: number): void {
    const speedFactor = clamp(Math.abs(state.forwardSpeed) / V.maximum_speed, 0, 1);
    const modeConfig = CAMERA_MODES[this.mode];

    if (!this.initialised) {
      this.heading = state.heading;
    } else {
      const rate = state.drifting ? C.drift_rotation_response : C.rotation_response;
      this.heading += angleDiff(this.heading, state.heading) * (1 - Math.exp(-rate * dt));
    }

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);

    const airborne = state.airborne;
    const distance =
      modeConfig.distance +
      C.follow_distance_speed_bonus * speedFactor +
      (state.nitroActive || state.manualBoostActive ? C.follow_distance_nitro_bonus : 0) +
      (airborne ? 1.6 : 0);

    const desired = new THREE.Vector3(
      state.x - fx * distance,
      state.y + modeConfig.height + (airborne ? 0.9 + state.airHeight * 0.35 : 0),
      state.z - fz * distance,
    );

    if (!this.initialised) {
      this.position.copy(desired);
      this.look.set(state.x + fx * C.look_ahead, state.y + 1.2, state.z + fz * C.look_ahead);
      this.anchor.set(state.x, state.y, state.z);
      this.offset.copy(this.position).sub(this.anchor);
      this.lookOffset.copy(this.look).sub(this.anchor);
      this.fov = modeConfig.fov;
      this.initialised = true;
    } else {
      // Smooth the offset from the kart, not the world position: a world-space follow trails
      // further behind the faster the kart goes, which made the hero tiny at speed.
      const t = 1 - Math.exp(-C.position_response * dt);
      this.offset.lerp(desired.sub(this.anchor.set(state.x, state.y, state.z)), t);
      this.position.copy(this.anchor).add(this.offset);
      const lookTarget = new THREE.Vector3(
        state.x + fx * C.look_ahead,
        state.y + 1.2,
        state.z + fz * C.look_ahead,
      );
      this.lookOffset.lerp(lookTarget.sub(this.anchor), 1 - Math.exp(-(C.position_response + 2) * dt));
      this.look.copy(this.anchor).add(this.lookOffset);
    }

    // Apply trauma decay and camera shake offset
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 2.8 * dt);
      const shakeMag = this.trauma * this.trauma * 0.35;
      this.position.x += (Math.random() - 0.5) * shakeMag;
      this.position.y += (Math.random() - 0.5) * shakeMag;
      this.position.z += (Math.random() - 0.5) * shakeMag;
    }

    // Keep the camera inside the barrier corridor (no clipping through walls).
    if (track && kartIndex >= 0) {
      const hint = wrapIndex(kartIndex, track.count);
      const proj = projectToTrack(track, this.position.x, this.position.z, hint);
      const limit = track.wallHalfWidth - C.barrier_margin;
      if (Math.abs(proj.lateral) > limit) {
        const over = Math.abs(proj.lateral) - limit;
        const side = proj.lateral > 0 ? 1 : -1;
        this.position.x -= track.rightX[proj.index] * side * over;
        this.position.z -= track.rightZ[proj.index] * side * over;
      }
    }

    // Never let the camera drop into the ground.
    this.position.y = Math.max(this.position.y, state.y + 1.0);

    const nitroActive = state.nitroActive || state.manualBoostActive;
    const targetFov = modeConfig.fov + C.speed_fov * speedFactor + (nitroActive ? C.nitro_fov : 0) + (state.airborne ? 5 : 0) + (state.voltSurgeActive ? 6 : 0);
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-3.5 * dt));

    this.camera.position.copy(this.position);
    this.camera.lookAt(this.look);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
