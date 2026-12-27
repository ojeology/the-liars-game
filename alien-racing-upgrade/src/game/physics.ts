import * as THREE from "three";
import { VEHICLE_SETTINGS, type VehicleSettings } from "./vehicleSettings";
import { Track } from "./track";

export interface KartInput {
  /** -1 = full left, +1 = full right (eased internally). */
  steer: number;
  drift: boolean;
  brake: boolean;
  /** Edge-triggered: true only on the frame the nitro control was pressed. */
  nitro: boolean;
}

export const NEUTRAL_INPUT: KartInput = { steer: 0, drift: false, brake: true, nitro: false };

export interface KartEvents {
  wallHit: number;
  landed: boolean;
  driftStarted: boolean;
  boostStarted: boolean;
}

export interface KartTelemetry {
  speed: number;
  forwardSpeed: number;
  lateralSpeed: number;
  speedRatio: number;
  drifting: boolean;
  driftDir: number;
  steer: number;
  grounded: boolean;
  boosting: boolean;
  boostFraction: number;
  nitroMeter: number;
  nitroReady: boolean;
}

/**
 * Arcade kart controller.
 * Model: forward speed with automatic acceleration; lateral slide removed by "grip",
 * mostly redirected into forward momentum (arcade cornering) with a small scrub.
 * Drifting lowers grip and adds yaw authority so the rear steps out, charging nitro.
 */
export class KartController {
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  verticalVelocity = 0;
  grounded = true;
  airTime = 0;
  steer = 0;
  drifting = false;
  driftDir = 0;
  nitroMeter = 0;
  boostTime = 0;
  boostTotal = 1;
  nitroCooldown = 0;
  queryIndex = -1;
  stationaryTime = 0;
  wallContact = false;
  readonly events: KartEvents = { wallHit: 0, landed: false, driftStarted: false, boostStarted: false };
  readonly telemetry: KartTelemetry = {
    speed: 0, forwardSpeed: 0, lateralSpeed: 0, speedRatio: 0, drifting: false, driftDir: 0,
    steer: 0, grounded: true, boosting: false, boostFraction: 0, nitroMeter: 0, nitroReady: false,
  };

  reset(track: Track, progress: number): void {
    const pose = track.poseAt(progress);
    this.position.copy(pose.pos);
    this.yaw = pose.yaw;
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.grounded = true;
    this.airTime = 0;
    this.steer = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.nitroMeter = 0;
    this.boostTime = 0;
    this.nitroCooldown = 0;
    this.stationaryTime = 0;
    const q = track.query(this.position, -1);
    this.queryIndex = q.index;
    this.position.y = q.surfaceY;
  }

  recover(track: Track): void {
    const i = this.queryIndex >= 0 ? this.queryIndex : track.query(this.position, -1).index;
    const s = track.samples[i];
    this.position.set(s.pos.x, s.pos.y, s.pos.z);
    this.yaw = Math.atan2(s.tangent.x, s.tangent.z);
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.grounded = true;
    this.airTime = 0;
    this.drifting = false;
    this.driftDir = 0;
    this.steer = 0;
    this.boostTime = 0;
    this.stationaryTime = 0;
    this.queryIndex = i;
  }

  forwardVector(out: THREE.Vector3): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  step(dt: number, input: KartInput, track: Track, settings: VehicleSettings = VEHICLE_SETTINGS, controlEnabled = true): void {
    const ev = this.events;
    ev.wallHit = 0;
    ev.landed = false;
    ev.driftStarted = false;
    ev.boostStarted = false;
    const inp = controlEnabled ? input : NEUTRAL_INPUT;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const fx = sinY;
    const fz = cosY; // forward
    const rx = -cosY;
    const rz = sinY; // right
    let vf = this.velocity.x * fx + this.velocity.z * fz;
    let vl = this.velocity.x * rx + this.velocity.z * rz;

    // --- steering (eased so binary buttons give smooth steering)
    const steerTarget = Math.max(-1, Math.min(1, inp.steer));
    const response = settings.steering_response * (this.grounded ? 1 : 0.5);
    this.steer += (steerTarget - this.steer) * Math.min(1, response * dt);
    if (steerTarget === 0 && Math.abs(this.steer) < 0.01) this.steer = 0;

    const boosting = this.boostTime > 0;
    const maxSpeed = settings.maximum_speed * (boosting ? settings.nitro_strength : 1);
    const speedRatio = Math.min(1, Math.abs(vf) / settings.maximum_speed);

    // --- nitro timing
    if (this.nitroCooldown > 0) this.nitroCooldown = Math.max(0, this.nitroCooldown - dt);
    if (this.boostTime > 0) this.boostTime = Math.max(0, this.boostTime - dt);
    if (inp.nitro && !boosting && this.nitroCooldown <= 0 && this.nitroMeter >= settings.nitro_min_charge) {
      this.boostTotal = settings.nitro_duration * (0.45 + 0.55 * this.nitroMeter);
      this.boostTime = this.boostTotal;
      this.nitroMeter = 0;
      this.nitroCooldown = this.boostTotal + settings.nitro_cooldown;
      ev.boostStarted = true;
    }

    // --- drift state machine
    if (this.drifting) {
      if (!inp.drift || !this.grounded || Math.abs(vf) < settings.drift_minimum_speed * 0.5) {
        this.drifting = false;
        this.driftDir = 0;
      } else {
        if (this.driftDir === 0 && Math.abs(this.steer) > 0.25) this.driftDir = Math.sign(this.steer);
        const steerAmount = 0.45 + 0.55 * Math.abs(this.steer);
        const speedFactor = Math.min(1, (Math.abs(vf) / settings.maximum_speed) * 1.6);
        this.nitroMeter = Math.min(1, this.nitroMeter + settings.drift_charge_rate * steerAmount * speedFactor * dt);
      }
    } else if (inp.drift && this.grounded && Math.abs(vf) >= settings.drift_minimum_speed) {
      this.drifting = true;
      this.driftDir = Math.abs(this.steer) > 0.25 ? Math.sign(this.steer) : 0;
      vl -= this.driftDir * settings.drift_entry_kick;
      ev.driftStarted = true;
    }

    // --- yaw
    let steerInput = this.steer;
    if (this.drifting && this.driftDir !== 0) steerInput = this.steer * 0.9 + this.driftDir * 0.35;
    const moveFactor = Math.min(1, Math.abs(vf) / 4);
    const turnFactor = (0.3 + 0.7 * speedRatio) * moveFactor * (vf < 0 ? -1 : 1) * (this.grounded ? 1 : settings.air_control);
    const yawRate = steerInput * settings.steering_strength * (this.drifting ? settings.drift_steer_multiplier : 1) * turnFactor;
    this.yaw -= yawRate * dt; // positive steer = turn right = decreasing yaw in this convention

    // --- grip: remove lateral slide, redirect most of it forward, scrub the rest
    const grip = this.grounded ? (this.drifting ? settings.drift_grip : settings.normal_grip) : 0.35;
    const scrub = this.drifting ? settings.drift_scrub : settings.normal_scrub;
    const removedFrac = 1 - Math.exp(-grip * dt);
    const vlBefore = vl;
    vl -= vlBefore * removedFrac;
    if (this.grounded) {
      // Exact momentum-preserving redirect: the speed taken out of the slide goes forward,
      // minus a small scrub. Keeps cornering fast and arcade-like without inflating speed.
      const preserved = Math.sqrt(Math.max(0, vf * vf + vlBefore * vlBefore - vl * vl));
      const target = Math.sign(vf || 1) * preserved;
      vf += (target - vf) * (1 - scrub);
    }

    // --- forward speed (automatic acceleration)
    if (this.boostTime > 0) {
      vf += settings.acceleration * 2.2 * (1 - Math.min(1, Math.max(0, vf) / maxSpeed)) * dt;
    } else {
      vf += settings.acceleration * (1 - Math.min(1, Math.max(0, vf) / settings.maximum_speed)) * dt;
    }
    if (inp.brake) {
      if (vf > 0) vf = Math.max(0, vf - settings.braking_strength * dt);
      else if (controlEnabled) vf = Math.max(-settings.reverse_speed, vf - settings.braking_strength * 0.45 * dt);
    }
    if (vf > maxSpeed) vf -= (vf - maxSpeed) * settings.boost_decay * dt;

    this.velocity.set(fx * vf + rx * vl, 0, fz * vf + rz * vl);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    // --- track query and barriers
    const q = track.query(this.position, this.queryIndex);
    this.queryIndex = q.index;
    const s = track.samples[q.index];
    let touching = false;
    if (Math.abs(q.lateral) > track.wallLimit) {
      const side = Math.sign(q.lateral);
      const push = Math.abs(q.lateral) - track.wallLimit;
      this.position.x -= s.right.x * side * push;
      this.position.z -= s.right.z * side * push;
      const vr = this.velocity.x * s.right.x + this.velocity.z * s.right.z;
      if (vr * side > 0) {
        const impact = Math.abs(vr);
        // Bounce and speed loss happen once, on first contact. While the kart keeps
        // touching the wall only the normal velocity is cancelled plus a light drag,
        // so a shallow brush never grinds the kart to a halt.
        const bounce = this.wallContact ? 1 : 1 + settings.wall_restitution;
        this.velocity.x -= s.right.x * vr * bounce;
        this.velocity.z -= s.right.z * vr * bounce;
        if (!this.wallContact) {
          const loss = 1 - (1 - settings.wall_friction) * Math.min(1, impact / 12);
          this.velocity.x *= loss;
          this.velocity.z *= loss;
          ev.wallHit = impact;
        } else {
          const drag = Math.exp(-0.6 * dt * Math.min(1, impact / 6));
          this.velocity.x *= drag;
          this.velocity.z *= drag;
        }
        touching = true;
      }
    }
    this.wallContact = touching;

    // --- vertical: follow the surface, launch over crests, land
    const moved = Math.hypot(this.velocity.x, this.velocity.z) * dt;
    if (this.grounded) {
      const dy = q.surfaceY - this.position.y;
      const slope = moved > 1e-4 ? dy / moved : 0;
      if (slope < -0.15 && this.verticalVelocity > -6) {
        this.grounded = false;
        this.airTime = 0;
      } else {
        this.position.y = q.surfaceY;
        const targetVy = dt > 0 ? dy / dt : 0;
        this.verticalVelocity += (targetVy - this.verticalVelocity) * Math.min(1, dt * 20);
      }
    }
    if (!this.grounded) {
      this.airTime += dt;
      this.verticalVelocity -= 26 * dt;
      this.position.y += this.verticalVelocity * dt;
      if (this.position.y <= q.surfaceY) {
        this.position.y = q.surfaceY;
        this.grounded = true;
        this.verticalVelocity = 0;
        if (this.airTime > 0.15) ev.landed = true;
        this.airTime = 0;
      }
    }

    // --- stuck detection support (only while the player actually has control,
    //     so the countdown grid time is never mistaken for being stuck)
    const sp = Math.hypot(this.velocity.x, this.velocity.z);
    if (controlEnabled && this.grounded && sp < 1) this.stationaryTime += dt;
    else this.stationaryTime = 0;

    // --- telemetry
    const t = this.telemetry;
    t.speed = sp;
    t.forwardSpeed = vf;
    t.lateralSpeed = vl;
    t.speedRatio = Math.min(1.3, sp / settings.maximum_speed);
    t.drifting = this.drifting;
    t.driftDir = this.driftDir;
    t.steer = this.steer;
    t.grounded = this.grounded;
    t.boosting = this.boostTime > 0;
    t.boostFraction = this.boostTime > 0 ? this.boostTime / this.boostTotal : 0;
    t.nitroMeter = this.nitroMeter;
    t.nitroReady = this.nitroMeter >= settings.nitro_min_charge && this.nitroCooldown <= 0 && this.boostTime <= 0;
  }
}
