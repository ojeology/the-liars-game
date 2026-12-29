import { VEHICLE_SETTINGS as S } from '../config/vehicleSettings';
import { POWERUP } from '../powerups/powerupTypes';

/** Normalised driver intent for one frame. */
export interface DriveInput {
  /** -1 = full left, 0 = centre, +1 = full right. */
  steer: number;
  /**
   * Automatic drift signal computed by the game from corner detection
   * (there is no DRIFT button): true while a suitable corner is ahead.
   */
  autoDrift: boolean;
  /** BRAKE button held. */
  brake: boolean;
}

/**
 * Coordinates of the track surface beneath the kart, supplied by the track system.
 * Lateral offset is positive towards the track's right-hand side.
 */
export interface SurfaceInfo {
  lateral: number;
  rightX: number;
  rightZ: number;
  onShoulder: boolean;
  /** Track surface height (Y) under the kart. Optional: when supplied, ramp launches/jumps engage. */
  surfaceY?: number;
}

/** Complete physical state of the kart. Read-only for the rest of the game. */
export interface KartState {
  x: number;
  y: number;
  z: number;
  /** Nose direction on the ground plane: forward = (sin h, 0, cos h). */
  heading: number;
  vx: number;
  vz: number;
  /** Speed along the nose (negative = reversing). */
  forwardSpeed: number;
  /** Speed sideways relative to the nose (drift slide). */
  lateralSpeed: number;
  /** Smoothed steering input in [-1, 1]. */
  steer: number;
  drifting: boolean;
  /** Nitro meter 0..1, charged by drifting. */
  driftCharge: number;
  /** Current charged drift boost tier: 0 (none), 1 (mini), 2 (super), 3 (hyper). */
  driftTier: 0 | 1 | 2 | 3;
  /** True for one frame when the drift tier increases (triggers sound/visual cue). */
  driftTierUp: boolean;
  /** True for one frame when drift initiates and kart hops. */
  driftHopJustStarted: boolean;
  /** Vertical micro-hop offset in world units. */
  hopOffset: number;
  /** Body pitch angle (radians) reacting to acceleration/braking. */
  bodyPitch: number;
  /** Body roll angle (radians) reacting to steering and drift. */
  bodyRoll: number;
  nitroActive: boolean;
  nitroRemaining: number;
  nitroDuration: number;
  nitroCooldown: number;
  /** Active boost tier while nitro is firing: 1 | 2 | 3. */
  activeNitroTier: 1 | 2 | 3;
  /** True for exactly one frame when a nitro boost starts. */
  nitroJustStarted: boolean;
  /** Manually activated Nitro Boost (canister pickup / stunt reward) active state. */
  manualBoostActive: boolean;
  manualBoostRemaining: number;
  /** Top-speed fraction this manual boost adds (set at activation). */
  manualBoostFraction: number;
  /** HEAD BOOST kart surge: active flag and remaining time. */
  headBoostActive: boolean;
  headBoostRemaining: number;
  /** Speed the surge holds the kart at (units/s). */
  headBoostTarget: number;
  /** True for one frame when a manual boost is triggered. */
  manualBoostJustStarted: boolean;
  /** Impact speed of a barrier hit this frame (0 when no collision). */
  impactSpeed: number;
  /** True while the automatic corner-drift signal is active (drift visuals/sound). */
  autoDrift: boolean;
  /** Whether the kart is currently on the shoulder (slower surface). */
  onShoulder: boolean;
  /** BRAKE held this frame (drives the driver's braking lean). */
  braking: boolean;
  /** Vertical suspension offset of the body (bumps and kerbs), world units. */
  suspensionY: number;
  /** Pitch of the body on its suspension from acceleration and braking (radians). */
  suspensionPitch: number;
  /** Roll of the body on its suspension from cornering (radians). */
  suspensionRoll: number;
  /** Vertical velocity of the suspension (used for bounce). */
  suspensionVel: number;
  /** 0..1 how hard the suspension is currently compressed (drives the bump feel). */
  bumpIntensity: number;
  /** Volt Surge (player or scripted): active flag, remaining seconds and speed cap. */
  voltSurgeActive: boolean;
  voltSurgeRemaining: number;
  voltSurgeDuration: number;
  voltSurgeSpeed: number;
  /** Seconds of Pulse Mine steering interference remaining (0 = normal driving). */
  mineDisruptRemaining: number;
  mineDisruptDuration: number;
  /** Brief immunity after a speed-cutting disruption lands, so hits cannot chain-stun the kart. */
  disruptGraceRemaining: number;
  /** Pulse Mine launch: vertical offset, time left, spin angle and spin/vertical speed. */
  launchOffset: number;
  launchTime: number;
  launchSpin: number;
  launchVel: number;
  launchSpinVel: number;
  /** Ramp jump: airborne flag, height above the surface, vertical velocity and air pitch (radians, +nose up). */
  airborne: boolean;
  airHeight: number;
  airVelY: number;
  airPitch: number;
  /** Signed pitch rotation accumulated during the current jump (radians; + = backflip). */
  airPitchSpin: number;
  /** One-frame: flips completed on this landing (0 = none / rough). */
  stuntFlips: number;
  /** One-frame: flip direction of the landing stunt (+1 backflip, -1 frontflip, 0 none). */
  stuntDirection: number;
  /** One-frame: landed far from level after a jump. */
  badLanding: boolean;
  /** Gravity Flip (advanced power): seconds left floating, total duration and live height offset. */
  gravityRemaining: number;
  gravityDuration: number;
  gravityOffset: number;
  /** Shrink Ray (advanced power): seconds left tiny. */
  shrinkRemaining: number;
  shrinkDuration: number;
  /** Alien Egg creature (advanced power): seconds of passenger steering chaos left. */
  eggRemaining: number;
  /** Alien Egg parasite: seconds left with genuinely REVERSED steering (set by the egg power-up). */
  steerReversedRemaining: number;
  /** Full duration of the current reversal, for HUD gauges. */
  steerReversedDuration: number;
  /** Full spins during Gravity Flip float, for the model presentation. */
  gravitySpin: number;
  /** One-frame flags for launch/landing feedback (sound, suspension, camera). */
  justLaunched: boolean;
  justLanded: boolean;
}

export function createKartState(): KartState {
  return {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    vx: 0,
    vz: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    steer: 0,
    drifting: false,
    driftCharge: 0,
    driftTier: 0,
    driftTierUp: false,
    driftHopJustStarted: false,
    hopOffset: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    nitroActive: false,
    nitroRemaining: 0,
    nitroDuration: 0,
    nitroCooldown: 0,
    activeNitroTier: 1,
    nitroJustStarted: false,
    manualBoostActive: false,
    manualBoostRemaining: 0,
    manualBoostFraction: 0,
    headBoostActive: false,
    headBoostRemaining: 0,
    headBoostTarget: 0,
    manualBoostJustStarted: false,
    impactSpeed: 0,
    autoDrift: false,
    onShoulder: false,
    braking: false,
    suspensionY: 0,
    suspensionPitch: 0,
    suspensionRoll: 0,
    suspensionVel: 0,
    bumpIntensity: 0,
    voltSurgeActive: false,
    voltSurgeRemaining: 0,
    voltSurgeDuration: 0,
    voltSurgeSpeed: POWERUP.volt_surge_speed,
    mineDisruptRemaining: 0,
    mineDisruptDuration: 0,
    disruptGraceRemaining: 0,
    launchOffset: 0,
    launchTime: 0,
    launchSpin: 0,
    launchVel: 0,
    launchSpinVel: 0,
    airborne: false,
    airHeight: 0,
    airVelY: 0,
    airPitch: 0,
    airPitchSpin: 0,
    stuntFlips: 0,
    stuntDirection: 0,
    badLanding: false,
    gravityRemaining: 0,
    gravityDuration: 0,
    gravityOffset: 0,
    shrinkRemaining: 0,
    shrinkDuration: 0,
    eggRemaining: 0,
  steerReversedRemaining: 0,
  steerReversedDuration: 0,
    gravitySpin: 0,
    justLaunched: false,
    justLanded: false,
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Arcade kart controller with multi-stage drift boosting, micro-hop,
 * and dynamic suspension pitch/roll.
 */
export class KartPhysics {
  readonly state: KartState = createKartState();
  private hopVelocity = 0;
  private prevForwardSpeed = 0;
  private prevHeading = 0;
  private kerbCooldown = 0;
  private hitCooldown = 0;
  private wallContact = false;
  private disruptClock = 0;
  private lastSurfaceY: number | null = null;
  private prevGroundSlope = 0;
  private surfaceFrames = 0;
  private topSpeedMul = 1;
  private accelMul = 1;

  /** Applies Engine upgrade multipliers (1 = stock). Kept separate from the shared tuning table. */
  setUpgrades(topSpeedMul: number, accelMul: number): void {
    this.topSpeedMul = topSpeedMul;
    this.accelMul = accelMul;
  }

  /** True while the kart is flying through the air from a Pulse Mine blast. */
  get airborneFromMine(): boolean {
    return this.state.launchTime > 0;
  }

  reset(x: number, z: number, heading: number, y = 0): void {
    const s = this.state;
    s.x = x;
    s.y = y;
    s.z = z;
    s.heading = heading;
    s.vx = 0;
    s.vz = 0;
    s.forwardSpeed = 0;
    s.lateralSpeed = 0;
    s.steer = 0;
    s.drifting = false;
    s.autoDrift = false;
    s.driftCharge = 0;
    s.driftTier = 0;
    s.driftTierUp = false;
    s.driftHopJustStarted = false;
    s.hopOffset = 0;
    s.bodyPitch = 0;
    s.bodyRoll = 0;
    s.nitroActive = false;
    s.nitroRemaining = 0;
    s.nitroDuration = 0;
    s.nitroCooldown = 0;
    s.activeNitroTier = 1;
    s.nitroJustStarted = false;
    s.manualBoostActive = false;
    s.manualBoostRemaining = 0;
    s.manualBoostFraction = 0;
    s.manualBoostJustStarted = false;
    s.airPitchSpin = 0;
    s.stuntFlips = 0;
    s.stuntDirection = 0;
    s.badLanding = false;
    s.headBoostActive = false;
    s.headBoostRemaining = 0;
    s.headBoostTarget = 0;
    s.impactSpeed = 0;
    s.onShoulder = false;
    s.braking = false;
    s.suspensionY = 0;
    s.suspensionPitch = 0;
    s.suspensionRoll = 0;
    s.suspensionVel = 0;
    s.bumpIntensity = 0;
    s.voltSurgeActive = false;
    s.voltSurgeRemaining = 0;
    s.voltSurgeDuration = 0;
    s.mineDisruptRemaining = 0;
    s.mineDisruptDuration = 0;
    s.disruptGraceRemaining = 0;
    s.launchOffset = 0;
    s.launchTime = 0;
    s.launchSpin = 0;
    s.launchVel = 0;
    s.launchSpinVel = 0;
    s.airborne = false;
    s.airHeight = 0;
    s.airVelY = 0;
    s.airPitch = 0;
    s.gravityRemaining = 0;
    s.gravityDuration = 0;
    s.gravityOffset = 0;
    s.shrinkRemaining = 0;
    s.shrinkDuration = 0;
    s.eggRemaining = 0;
    s.steerReversedRemaining = 0;
    s.steerReversedDuration = 0;
    s.gravitySpin = 0;
    s.justLaunched = false;
    s.justLanded = false;
    this.lastSurfaceY = null;
    this.prevGroundSlope = 0;
    this.disruptClock = 0;
    this.hopVelocity = 0;
    this.prevForwardSpeed = 0;
    this.prevHeading = heading;
    this.hitCooldown = 0;
    this.wallContact = false;
  }

  /**
   * HEAD BOOST kart surge: a short, bounded speed increase. It sets a target speed cap
   * rather than injecting raw velocity, so it can never run away.
   */
  triggerHeadBoost(durationSeconds: number, targetSpeed: number): void {
    const s = this.state;
    s.headBoostActive = true;
    s.headBoostRemaining = durationSeconds;
    s.headBoostTarget = targetSpeed;
  }

  /**
   * Contact with a crossing creature: a soft bump that costs a fixed share of speed
   * and kicks the suspension. The creature is unharmed; the kart is briefly slowed.
   */
  applyWildlifeBump(severity: number): void {
    const s = this.state;
    const keep = 1 - 0.38 * severity;
    s.forwardSpeed *= keep;
    s.vx *= keep;
    s.vz *= keep;
    s.suspensionVel += 1.6 * severity;
    s.impactSpeed = Math.max(s.impactSpeed, 6 * severity);
  }

  /** Kart-to-kart contact: adds a world-space impulse (sideswipe shove / shove forward). */
  addWorldImpulse(wx: number, wz: number): void {
    this.setVelocity(this.state.vx + wx, this.state.vz + wz);
  }

  /** Kart-to-kart rear-end: caps forward speed (keeps lateral slide) so the hero checks up behind a slower kart. */
  capSpeed(maxSpeed: number): void {
    const s = this.state;
    if (s.forwardSpeed <= maxSpeed) return;
    s.forwardSpeed = Math.max(0, maxSpeed);
    const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
    s.vx = s.forwardSpeed * fx + s.lateralSpeed * -fz;
    s.vz = s.forwardSpeed * fz + s.lateralSpeed * fx;
  }

  /**
   * Volt Surge: manual activation from the single power-up slot (or the rival's scripted cheat).
   * Uses a moderate, capped speed and normal steering limits.
   */
  triggerVoltSurge(durationSeconds: number = POWERUP.volt_duration, speedCap: number = POWERUP.volt_surge_speed): void {
    const s = this.state;
    s.voltSurgeActive = true;
    s.voltSurgeRemaining = durationSeconds;
    s.voltSurgeDuration = durationSeconds;
    s.voltSurgeSpeed = speedCap;
  }

  /**
   * Pulse Mine hit (unshielded): costs speed once and briefly disturbs steering.
   * Never lifts the kart off the ground and never locks it in place.
   */
  applyMineDisruption(seconds: number = POWERUP.mine_disrupt_seconds, speedKeep: number = POWERUP.mine_speed_keep): void {
    const s = this.state;
    if (s.disruptGraceRemaining > 0) return; // chain-hit protection: one stun at a time
    s.disruptGraceRemaining = 1.4;
    s.forwardSpeed = Math.max(6, s.forwardSpeed * speedKeep);
    this.setVelocity(Math.sin(s.heading) * s.forwardSpeed, Math.cos(s.heading) * s.forwardSpeed);
    s.mineDisruptRemaining = seconds;
    s.mineDisruptDuration = seconds;
    this.disruptClock = 0;
    s.suspensionVel += 1.1;
    // Exciting but brief blast launch: a low hop with a full barrel roll, never off the track.
    // Air time of a ballistic hop with instantaneous upward velocity v0 and gravity g is 2*v0/g.
    const g = 21, v0 = 7.2;
    s.launchVel = v0;
    s.launchTime = (2 * v0) / g;
    s.launchSpinVel = (s.steer >= 0 ? 1 : -1) * ((Math.PI * 2) / s.launchTime); // exactly one full barrel roll
    if (s.launchOffset < 0.01) s.launchOffset = 0.02;
  }

  /**
   * Energy Blast hit (unshielded): a sharp speed cut and brief steering wobble.
   * No launch - the blast staggers the kart rather than throwing it.
   */
  applyBlastDisruption(seconds: number = POWERUP.blast_disrupt_seconds, speedKeep: number = POWERUP.blast_speed_keep): void {
    const s = this.state;
    if (s.disruptGraceRemaining > 0) return; // chain-hit protection: one stun at a time
    s.disruptGraceRemaining = 1.4;
    s.forwardSpeed = Math.max(6, s.forwardSpeed * speedKeep);
    this.setVelocity(Math.sin(s.heading) * s.forwardSpeed, Math.cos(s.heading) * s.forwardSpeed);
    s.mineDisruptRemaining = Math.max(s.mineDisruptRemaining, seconds);
    s.mineDisruptDuration = Math.max(s.mineDisruptDuration, seconds);
    this.disruptClock = 0;
    s.suspensionVel += 1.6;
  }

  /**
   * Blue Drift Charge Strip: banks meter charge directly (works before the
   * corner drift itself starts; the tier then applies on drift/corner exit).
   */
  addStripCharge(amount: number): void {
    const s = this.state;
    if (s.nitroActive || s.nitroCooldown > 0) return;
    const prevTier = s.driftTier;
    s.driftCharge = Math.min(1, s.driftCharge + amount);
    let tier: 0 | 1 | 2 | 3 = 0;
    if (s.driftCharge >= S.drift_tier_3_threshold) tier = 3;
    else if (s.driftCharge >= S.drift_tier_2_threshold) tier = 2;
    else if (s.driftCharge >= S.drift_tier_1_threshold) tier = 1;
    s.driftTier = tier;
    if (tier > prevTier) s.driftTierUp = true;
  }

  /**
   * Double Strike rocket hit (unshielded): a hard speed cut, steering wobble and
   * a strong launch into the air with one barrel roll. Brief and recoverable -
   * never permanently immobilises the kart.
   */
  applyRocketDisruption(seconds: number = POWERUP.double_strike_disrupt_seconds, speedKeep: number = POWERUP.double_strike_speed_keep, force = false): void {
    const s = this.state;
    if (!force && s.disruptGraceRemaining > 0) return; // chain-hit protection: one stun at a time
    s.disruptGraceRemaining = 1.4;
    s.forwardSpeed = Math.max(6, s.forwardSpeed * speedKeep);
    this.setVelocity(Math.sin(s.heading) * s.forwardSpeed, Math.cos(s.heading) * s.forwardSpeed);
    s.mineDisruptRemaining = Math.max(s.mineDisruptRemaining, seconds);
    s.mineDisruptDuration = Math.max(s.mineDisruptDuration, seconds);
    this.disruptClock = 0;
    s.suspensionVel += 2.2;
    const g = 21, v0 = 10.5;
    s.launchVel = v0;
    s.launchTime = (2 * v0) / g;
    s.launchSpinVel = (s.steer >= 0 ? 1 : -1) * ((Math.PI * 2) / s.launchTime);
    if (s.launchOffset < 0.01) s.launchOffset = 0.02;
  }

  /** Gravity Flip hit: the kart rises helplessly into the air, floats, then slams down. */
  applyGravityFlip(duration: number = POWERUP.gravity_flip_seconds): void {
    const s = this.state;
    s.gravityRemaining = duration;
    s.gravityDuration = duration;
    s.gravityOffset = 0;
    s.gravitySpin = 0;
  }

  /** Shrink Ray hit: tiny (top speed capped in step) until the timer runs out. */
  applyShrink(duration: number = POWERUP.shrink_seconds): void {
    const s = this.state;
    s.shrinkRemaining = duration;
    s.shrinkDuration = duration;
  }

  /**
   * Alien Egg parasite (the player-facing version of the ability): for `duration` seconds
   * every steering input is genuinely INVERTED, left becomes right. This is a real control
   * reversal — it works identically for keyboard, gamepad and touch input because it
   * inverts the resolved input inside the physics step, not the UI. The kart also loses a
   * little speed on contact (speedKeep) so the attacker gains ground, then the creature
   * leaps off and control snaps back.
   */
  applySteerReversal(duration: number = POWERUP.alien_egg_creature_seconds, speedKeep = 0.9): void {
    const s = this.state;
    s.steerReversedRemaining = Math.max(s.steerReversedRemaining, duration);
    s.steerReversedDuration = Math.max(s.steerReversedDuration, s.steerReversedRemaining);
    s.forwardSpeed = Math.max(6, s.forwardSpeed * speedKeep);
    this.setVelocity(Math.sin(s.heading) * s.forwardSpeed, Math.cos(s.heading) * s.forwardSpeed);
    // The visual wobble still runs so the kart looks possessed while it is inverted.
    s.eggRemaining = Math.max(s.eggRemaining, duration);
    s.mineDisruptRemaining = Math.max(s.mineDisruptRemaining, Math.min(duration, 1.2));
    s.mineDisruptDuration = Math.max(s.mineDisruptDuration, Math.min(duration, 1.2));
    this.disruptClock = 0;
  }

  /** True while the egg parasite is inverting the steering. */
  get steeringReversed(): boolean { return this.state.steerReversedRemaining > 0; }

  /** Seconds of reversed steering left. */
  get steerReversedRemaining(): number { return this.state.steerReversedRemaining; }

  /** Alien Egg hatched: the creature yanks the steering (reuses the mine wobble) for a few seconds. */
  applyEggCreatureDisruption(duration: number = POWERUP.alien_egg_creature_seconds): void {
    this.applySteerReversal(duration, 0.85);
  }

  /** Reverses the steering for `seconds` only — used by rival AI disruption. */
  applyReversalOnly(seconds: number): void {
    const s = this.state;
    s.steerReversedRemaining = Math.max(s.steerReversedRemaining, seconds);
    s.steerReversedDuration = Math.max(s.steerReversedDuration, s.steerReversedRemaining);
  }

  /** Teleports the kart (Body Swap / UFO drop-back): exact placement, clean ramp state. */
  teleportTo(x: number, z: number, heading: number, forwardSpeed: number): void {
    const s = this.state;
    s.x = x;
    s.z = z;
    s.heading = heading;
    s.forwardSpeed = forwardSpeed;
    s.lateralSpeed = 0;
    this.setVelocity(Math.sin(heading) * forwardSpeed, Math.cos(heading) * forwardSpeed);
    s.airborne = false;
    s.airHeight = 0;
    s.airVelY = 0;
    s.gravityRemaining = 0;
    s.gravityOffset = 0;
    s.gravitySpin = 0;
    s.launchOffset = 0;
    s.launchTime = 0;
    s.launchSpin = 0;
    this.lastSurfaceY = null;
    this.prevGroundSlope = 0;
    this.prevHeading = heading;
    this.prevForwardSpeed = forwardSpeed;
  }

  /** Airborne getter (ramp jumps; mine launches are tracked separately). */
  get isAirborne(): boolean {
    return this.state.airborne;
  }

  /**
   * Triggers the manually activated Nitro Boost: collected canisters (player presses
   * the power button) and clean-flip stunt rewards. Strength is a top-speed fraction.
   */
  triggerManualBoost(duration: number = S.manual_boost_duration, strength: number = S.manual_boost_strength): void {
    const s = this.state;
    s.manualBoostActive = true;
    s.manualBoostRemaining = duration;
    s.manualBoostFraction = strength;
    s.manualBoostJustStarted = true;
    if (s.forwardSpeed < S.manual_boost_speed) {
      s.forwardSpeed = S.manual_boost_speed;
    }
  }

  /**
   * Advances the kart by dt seconds.
   * @param allowDriving false during countdown / recovery: the kart coasts to a stop.
   */
  step(dt: number, input: DriveInput, surface: SurfaceInfo, allowDriving: boolean): void {
    const s = this.state;
    s.nitroJustStarted = false;
    s.driftTierUp = false;
    s.driftHopJustStarted = false;
    s.manualBoostJustStarted = false;
    s.stuntFlips = 0;
    s.stuntDirection = 0;
    s.badLanding = false;
    s.impactSpeed = 0;
    s.justLaunched = false;
    s.justLanded = false;
    s.onShoulder = surface.onShoulder;
    s.braking = allowDriving && input.brake;

    // Ramp jumps: when the surface was climbing steeply and suddenly falls away
    // (a ramp lip), the kart leaves the ground on a ballistic arc and lands when
    // its height above the surface returns to zero. Steering remains possible but
    // weaker in the air, and drifting does not engage mid-flight.
    if (surface.surfaceY !== undefined) {
      const surfY = surface.surfaceY;
      // The projection snaps to discrete samples, so measure slope between sample
      // changes (over however many frames that took) instead of per-frame deltas.
      let groundSlope = this.prevGroundSlope;
      if (this.lastSurfaceY === null) {
        this.lastSurfaceY = surfY;
        this.surfaceFrames = 0;
      } else if (surfY !== this.lastSurfaceY) {
        groundSlope = (surfY - this.lastSurfaceY) / Math.max(dt * (this.surfaceFrames + 1), 1e-4);
        this.lastSurfaceY = surfY;
        this.surfaceFrames = 0;
      } else {
        this.surfaceFrames += 1;
      }
      if (!s.airborne && this.prevGroundSlope > 6 && groundSlope < -5 && s.forwardSpeed > 18) {
        s.airborne = true;
        s.airVelY = Math.min(16, Math.max(4, this.prevGroundSlope * 0.85));
        s.airHeight = 0.05;
        s.airPitch = clamp(s.airVelY * 0.04, -0.32, 0.28);
        s.airPitchSpin = 0;
        s.justLaunched = true;
      }
      if (s.airborne) {
        s.airVelY -= 21 * dt;
        s.airHeight += s.airVelY * dt;
        // Air control: holding BRAKE in the air rotates into a backflip; steering
        // still aims the landing line (yaw), with only a gentle pitch bias at full
        // lock. Otherwise a settle spring keeps the kart level for clean landings.
        const airSteer = allowDriving ? clamp(input.steer, -1, 1) : 0;
        const wrappedPitch = Math.atan2(Math.sin(s.airPitch), Math.cos(s.airPitch));
        let pitchVel = -wrappedPitch * 1.6;
        if (allowDriving && input.brake) pitchVel = 7.5 - wrappedPitch * 0.5;
        else if (Math.abs(airSteer) > 0.55) pitchVel += -airSteer * 1.6;
        s.airPitch += pitchVel * dt;
        s.airPitchSpin += pitchVel * dt;
        if (s.airHeight <= 0) {
          s.airHeight = 0;
          s.airborne = false;
          s.justLanded = true;
          s.suspensionVel += 2.4;
          // Stunt scoring: a full rotation landed near level is a clean flip;
          // touching down far from level is a rough landing.
          const landWrapped = Math.atan2(Math.sin(s.airPitch), Math.cos(s.airPitch));
          const spin = s.airPitchSpin;
          const flips = Math.abs(spin) >= 5.4 ? Math.max(1, Math.round(Math.abs(spin) / (Math.PI * 2))) : 0;
          if (flips > 0 && Math.abs(landWrapped) < 0.65) {
            s.stuntFlips = flips;
            s.stuntDirection = spin > 0 ? 1 : -1;
          } else if (Math.abs(landWrapped) > 1.25) {
            s.badLanding = true;
          }
          s.airPitchSpin = 0;
        }
      }
      if (!s.airborne) s.airPitch = 0;
      if (surfY !== undefined) this.prevGroundSlope = groundSlope;
    } else {
      s.airborne = false;
      s.airHeight = 0;
      s.airPitch = 0;
      s.airPitchSpin = 0;
    }

    let steerTarget = allowDriving ? clamp(input.steer, -1, 1) : 0;
    // Alien Egg parasite: the creature is on the wheel — every input is genuinely inverted.
    if (s.steerReversedRemaining > 0) steerTarget = -steerTarget;
    // Mine disruption: a gentle sideways wobble on steering input that eases out at the end.
    if (s.mineDisruptRemaining > 0) {
      this.disruptClock += dt;
      const fade = Math.min(1, s.mineDisruptRemaining / 0.65);
      steerTarget = clamp(steerTarget + Math.sin(this.disruptClock * 11.5) * POWERUP.mine_steer_interference * fade, -1, 1);
    }
    // Build up towards the held direction slowly; return to centre faster so corrections are easy.
    const steerRate = Math.abs(steerTarget) >= Math.abs(s.steer) ? S.steering_response : S.steering_release_response;
    s.steer += (steerTarget - s.steer) * (1 - Math.exp(-steerRate * dt));

    const wasAutoDrift = s.autoDrift;
    s.autoDrift = allowDriving && input.autoDrift;

    // Drift state with hysteresis so the slide does not flicker at the thresholds.
    const wasDrifting = s.drifting;
    const steerNeeded = wasDrifting ? S.drift_minimum_steer * 0.5 : S.drift_minimum_steer;
    const speedNeeded = wasDrifting ? S.drift_minimum_speed * 0.8 : S.drift_minimum_speed;
    const isDriftingNow =
      s.autoDrift && !s.airborne && Math.abs(s.steer) >= steerNeeded && s.forwardSpeed >= speedNeeded;

    // Mini-hop when first initiating drift
    if (!wasDrifting && isDriftingNow && s.forwardSpeed >= S.drift_minimum_speed) {
      this.hopVelocity = S.drift_hop_impulse;
      s.driftHopJustStarted = true;
    }
    s.drifting = isDriftingNow;

    // Advanced-power timers (Gravity Flip / Shrink Ray / Alien Egg creature).
    if (s.gravityRemaining > 0) {
      const before = s.gravityRemaining;
      s.gravityRemaining = Math.max(0, s.gravityRemaining - dt);
      const frac = s.gravityDuration > 0 ? 1 - s.gravityRemaining / s.gravityDuration : 1;
      s.gravityOffset = Math.abs(Math.sin(Math.PI * Math.min(1, frac))) * POWERUP.gravity_flip_height;
      s.gravitySpin += dt * 2.4;
      if (before > 0 && s.gravityRemaining === 0) {
        // Slam: suspension thump, speed cut and a brief wobble, then race on.
        s.gravityOffset = 0;
        s.gravitySpin = 0;
        s.suspensionVel += 3.2;
        s.forwardSpeed = Math.max(6, s.forwardSpeed * 0.62);
        s.mineDisruptRemaining = Math.max(s.mineDisruptRemaining, 1.2);
        s.mineDisruptDuration = Math.max(s.mineDisruptDuration, 1.2);
        this.disruptClock = 0;
      }
    } else {
      s.gravityOffset = 0;
    }
    if (s.shrinkRemaining > 0) s.shrinkRemaining = Math.max(0, s.shrinkRemaining - dt);
    if (s.eggRemaining > 0) s.eggRemaining = Math.max(0, s.eggRemaining - dt);
    // Alien Egg parasite: the reversal expires on its own and steering snaps back to normal.
    if (s.steerReversedRemaining > 0) {
      s.steerReversedRemaining = Math.max(0, s.steerReversedRemaining - dt);
      if (s.steerReversedRemaining === 0) s.steerReversedDuration = 0;
    }

    // Simulate vertical hop offset (gravity & spring return)
    // Pulse Mine launch (vertical hop and barrel roll) runs independently of driving.
    if (s.launchTime > 0) {
      s.launchTime = Math.max(0, s.launchTime - dt);
      s.launchOffset += s.launchVel * dt;
      s.launchVel -= 21 * dt;
      s.launchSpin += s.launchSpinVel * dt;
      if (s.launchOffset <= 0 || s.launchTime === 0) {
        s.launchOffset = 0;
        s.launchSpin = 0;
        s.launchVel = 0;
        s.launchSpinVel = 0;
        s.launchTime = 0;
        s.suspensionVel += 1.5;
      }
    }

    if (s.hopOffset > 0 || this.hopVelocity !== 0) {
      s.hopOffset += this.hopVelocity * dt;
      this.hopVelocity -= 22 * dt; // gravity
      if (s.hopOffset <= 0) {
        s.hopOffset = 0;
        this.hopVelocity = 0;
      }
    }

    // Nitro meter: charges while drifting (and from Drift Charge Strips), calculates tiers
    const prevTier = s.driftTier;
    if (!s.drifting && !s.nitroActive && s.driftCharge > 0) {
      // Strip charge banked on a corner approach slowly eases away if no drift follows.
      s.driftCharge = Math.max(0, s.driftCharge - 0.07 * dt);
      if (s.driftCharge < S.drift_tier_1_threshold) s.driftTier = 0;
    }
    if (s.drifting && !s.nitroActive && s.nitroCooldown <= 0) {
      s.driftCharge = Math.min(1, s.driftCharge + S.drift_charge_rate * dt);
      let newTier: 0 | 1 | 2 | 3 = 0;
      if (s.driftCharge >= S.drift_tier_3_threshold) newTier = 3;
      else if (s.driftCharge >= S.drift_tier_2_threshold) newTier = 2;
      else if (s.driftCharge >= S.drift_tier_1_threshold) newTier = 1;

      if (newTier > prevTier) {
        s.driftTierUp = true;
      }
      s.driftTier = newTier;
    } else if (!s.drifting && !s.nitroActive) {
      s.driftTier = 0;
    }

    // Corner-exit (automatic drift release) activates nitro based on the tier reached
    if (wasAutoDrift && !s.autoDrift && !s.nitroActive) {
      if (s.driftCharge >= S.drift_boost_threshold && s.nitroCooldown <= 0) {
        let tier: 1 | 2 | 3 = 1;
        let duration: number = S.nitro_tier_1_duration;
        if (s.driftCharge >= S.drift_tier_3_threshold) {
          tier = 3;
          duration = S.nitro_tier_3_duration;
        } else if (s.driftCharge >= S.drift_tier_2_threshold) {
          tier = 2;
          duration = S.nitro_tier_2_duration;
        } else {
          tier = 1;
          duration = S.nitro_tier_1_duration;
        }

        s.nitroActive = true;
        s.activeNitroTier = tier;
        s.nitroDuration = duration;
        s.nitroRemaining = duration;
        s.nitroJustStarted = true;
      }
      if (!s.nitroActive) {
        s.driftCharge = 0;
        s.driftTier = 0;
      }
    }

    // Nitro duration countdown
    if (s.nitroActive) {
      s.nitroRemaining -= dt;
      if (s.nitroRemaining <= 0) {
        s.nitroActive = false;
        s.nitroRemaining = 0;
        s.nitroCooldown = S.nitro_cooldown;
        s.driftCharge = 0;
        s.driftTier = 0;
      }
    } else if (s.nitroCooldown > 0) {
      s.nitroCooldown = Math.max(0, s.nitroCooldown - dt);
    }

    // Manual Nitro Boost duration countdown
    if (s.manualBoostActive) {
      s.manualBoostRemaining -= dt;
      if (s.manualBoostRemaining <= 0) {
        s.manualBoostActive = false;
        s.manualBoostRemaining = 0;
        s.manualBoostFraction = 0;
      }
    }

    if (s.headBoostActive) {
      s.headBoostRemaining -= dt;
      if (s.headBoostRemaining <= 0) {
        s.headBoostActive = false;
        s.headBoostRemaining = 0;
      }
    }

    if (s.voltSurgeRemaining > 0) {
      s.voltSurgeRemaining = Math.max(0, s.voltSurgeRemaining - dt);
      if (s.voltSurgeRemaining === 0) s.voltSurgeActive = false;
    }
    if (s.disruptGraceRemaining > 0) s.disruptGraceRemaining = Math.max(0, s.disruptGraceRemaining - dt);
    if (s.mineDisruptRemaining > 0) {
      s.mineDisruptRemaining = Math.max(0, s.mineDisruptRemaining - dt);
    }

    // Yaw: steering authority scales with speed and reduces at very high speed.
    const lowSpeed = clamp(Math.abs(s.forwardSpeed) / S.low_speed_steering_threshold, 0, 1);
    const boosting = s.nitroActive || s.manualBoostActive || s.headBoostActive;
    const highSpeedReduction = boosting ? S.high_speed_steering_reduction * 0.5 : S.high_speed_steering_reduction;
    const highSpeed = 1 - highSpeedReduction * clamp(Math.abs(s.forwardSpeed) / S.maximum_speed, 0, 1);
    const reverseSign = s.forwardSpeed < -0.5 ? -1 : 1;
    let yawRate = -s.steer * S.steering_strength * lowSpeed * highSpeed * reverseSign;
    if (s.drifting) yawRate *= S.drift_yaw_multiplier;
    if (s.airborne) yawRate *= 0.45; // limited air control - enough to choose a landing line
    if (s.gravityRemaining > 0) yawRate *= 0.35; // floating helplessly: barely steerable
    const yawCap = (s.drifting ? S.max_drift_yaw_rate : S.max_yaw_rate) * (boosting ? 1.3 : 1);
    yawRate = clamp(yawRate, -yawCap, yawCap);
    s.heading += yawRate * dt;

    // Nitro top speed multiplier based on tier
    let nitroTopFraction = 0;
    if (s.nitroActive) {
      if (s.activeNitroTier === 3) nitroTopFraction = S.nitro_tier_3_strength;
      else if (s.activeNitroTier === 2) nitroTopFraction = S.nitro_tier_2_strength;
      else nitroTopFraction = S.nitro_tier_1_strength;
    }
    if (s.manualBoostActive) {
      nitroTopFraction = Math.max(nitroTopFraction, s.manualBoostFraction);
    }
    if (s.headBoostActive) {
      nitroTopFraction = Math.max(nitroTopFraction, s.headBoostTarget / S.maximum_speed - 1);
    }

    const offRoadFactor = surface.onShoulder ? S.offroad_speed_multiplier : 1;
    let topSpeed = S.maximum_speed * this.topSpeedMul * (1 + nitroTopFraction) * offRoadFactor;
    if (s.voltSurgeActive) topSpeed = Math.max(topSpeed, s.voltSurgeSpeed);
    if (s.shrinkRemaining > 0) topSpeed *= POWERUP.shrink_speed_factor;
    if (s.gravityRemaining > 0) topSpeed *= 0.55;

    // Automatic acceleration, or braking while BRAKE is held
    if (allowDriving && input.brake) {
      if (s.forwardSpeed > 0.5) {
        s.forwardSpeed -= S.braking_strength * dt;
      } else if (s.forwardSpeed > -S.reverse_speed) {
        s.forwardSpeed -= S.acceleration * 0.6 * dt;
      }
    } else if (allowDriving) {
      const boostMult = s.voltSurgeActive ? POWERUP.volt_surge_accel_multiplier : s.nitroActive || s.manualBoostActive || s.headBoostActive ? S.nitro_acceleration_multiplier : 1;
      const accel0 = S.acceleration * this.accelMul * boostMult;
      const disruptFrac = s.mineDisruptRemaining > 0 && s.mineDisruptDuration > 0 ? clamp(s.mineDisruptRemaining / s.mineDisruptDuration, 0, 1) : 0;
      const accel = accel0 * (1 - 0.68 * disruptFrac);
      if (s.forwardSpeed < topSpeed) {
        s.forwardSpeed += accel * Math.max(0, 1 - s.forwardSpeed / topSpeed) * dt;
      } else {
        s.forwardSpeed -= (s.forwardSpeed - topSpeed) * (1 - Math.exp(-1.4 * dt));
      }
    }

    // Drag: rolling resistance, plus extra drag on the grass shoulder
    const drag = S.rolling_drag + (surface.onShoulder ? S.offroad_drag : 0);
    s.forwardSpeed *= Math.exp(-drag * dt);

    // Arcade lateral grip & drift powerslide:
    // When driving normally, lateral slide quickly returns to zero (planted).
    // When drifting, rear kicks outward proportional to steering and speed!
    const targetLateral = s.drifting ? -s.steer * (s.forwardSpeed * 0.32) : 0;
    const lateralResponse = s.drifting ? 4.8 : S.normal_grip;
    s.lateralSpeed += (targetLateral - s.lateralSpeed) * (1 - Math.exp(-lateralResponse * dt));

    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    const rx = -fz;
    const rz = fx;

    s.vx = s.forwardSpeed * fx + s.lateralSpeed * rx;
    s.vz = s.forwardSpeed * fz + s.lateralSpeed * rz;

    s.x += s.vx * dt;
    s.z += s.vz * dt;

    // Dynamic body pitch & roll calculation
    const targetPitch =
      allowDriving && input.brake
        ? S.body_pitch_brake * Math.min(1, s.forwardSpeed / 20)
        : allowDriving && s.forwardSpeed < topSpeed * 0.8
          ? -S.body_pitch_accel * (s.nitroActive ? 1.8 : 1)
          : 0;
    s.bodyPitch += (targetPitch - s.bodyPitch) * (1 - Math.exp(-8 * dt));

    // Suspension: a spring-damper reacts to kerbs, grass bumps and obstacles, while
    // pitch and roll follow real acceleration instead of being arbitrary rotations.
    const accel = dt > 0 ? (s.forwardSpeed - this.prevForwardSpeed) / dt : 0;
    this.prevForwardSpeed = s.forwardSpeed;
    let headingRate = (s.heading - this.prevHeading) / Math.max(dt, 1e-4);
    if (headingRate > Math.PI) headingRate -= Math.PI * 2;
    if (headingRate < -Math.PI) headingRate += Math.PI * 2;
    this.prevHeading = s.heading;
    const lateralAccel = headingRate * Math.max(0, s.forwardSpeed);

    const pitchSpring = clamp(-accel * S.suspension_pitch_gain, -0.06, 0.06);
    const rollSpring = clamp(-lateralAccel * S.suspension_roll_gain, -S.suspension_max_roll, S.suspension_max_roll);
    s.suspensionPitch += (pitchSpring - s.suspensionPitch) * (1 - Math.exp(-7 * dt));
    s.suspensionRoll += (rollSpring - s.suspensionRoll) * (1 - Math.exp(-7 * dt));

    // Bumps: kerb edges and off-road rumble push the body up through the spring.
    if (Math.abs(surface.lateral) > 8.4 && Math.abs(surface.lateral) < 10.2 && Math.abs(s.forwardSpeed) > 6) {
      if (this.kerbCooldown <= 0) {
        s.suspensionVel += S.kerb_bump_impulse * (this.wallContact ? 0.3 : 1);
        this.kerbCooldown = 0.16;
      }
    }
    if (surface.onShoulder && Math.abs(s.forwardSpeed) > 4 && Math.random() < S.offroad_bump_rate * dt) {
      s.suspensionVel += S.kerb_bump_impulse * 0.55;
    }
    this.kerbCooldown = Math.max(0, this.kerbCooldown - dt);
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    // Spring-damper integration (semi-implicit Euler)
    const springAccel = -S.suspension_stiffness * s.suspensionY - 2 * Math.sqrt(S.suspension_stiffness) * S.suspension_damping * s.suspensionVel;
    s.suspensionVel += springAccel * dt;
    s.suspensionY = Math.min(0.18, Math.max(-0.1, s.suspensionY + s.suspensionVel * dt));
    s.bumpIntensity = Math.min(1, Math.abs(s.suspensionVel));

    const rollMagnitude = s.drifting ? S.body_roll_drift : S.body_roll_steer;
    const targetRoll = s.steer * rollMagnitude * (0.4 + 0.6 * clamp(Math.abs(s.forwardSpeed) / S.maximum_speed, 0, 1));
    s.bodyRoll += (targetRoll - s.bodyRoll) * (1 - Math.exp(-9 * dt));
  }

  /** Writes a world velocity back into the nose-frame speeds that step() integrates. */
  private setVelocity(vx: number, vz: number): void {
    const s = this.state;
    s.vx = vx;
    s.vz = vz;
    const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
    s.forwardSpeed = vx * fx + vz * fz;
    s.lateralSpeed = -vx * fz + vz * fx;
  }

  /** Turns the nose towards a world direction by at most 'amount' of the difference. */
  private guideHeading(dx: number, dz: number, amount: number): void {
    let d = Math.atan2(dx, dz) - this.state.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.state.heading += d * amount;
  }

  /**
   * Pushes the kart out of a solid obstacle (a circle on the ground) and glances it off
   * to the nearer side, so a hit costs speed once and never traps the kart.
   * Returns true on the frame a new hit starts.
   */
  resolveObstacle(ox: number, oz: number, radius: number): boolean {
    const s = this.state;
    const footprint = radius + S.collision_half_width * 0.9;
    const dx = s.x - ox, dz = s.z - oz;
    const dist = Math.hypot(dx, dz);
    if (dist >= footprint) return false;
    const nx = dist > 1e-4 ? dx / dist : -Math.sin(s.heading), nz = dist > 1e-4 ? dz / dist : -Math.cos(s.heading);
    s.x += nx * (footprint - dist);
    s.z += nz * (footprint - dist);
    const vn = s.vx * nx + s.vz * nz;
    if (vn >= 0) return false;
    // Slide direction: the tangent closest to the direction of travel.
    let tx = -nz, tz = nx;
    const vt = s.vx * tx + s.vz * tz;
    if (vt < 0) { tx = -tx; tz = -tz; }
    const fresh = this.hitCooldown <= 0;
    const speed = Math.hypot(s.vx, s.vz) * (fresh ? S.obstacle_speed_retention : 1);
    if (fresh) {
      s.impactSpeed = Math.max(s.impactSpeed, -vn);
      this.hitCooldown = S.obstacle_hit_cooldown;
    }
    this.guideHeading(tx * 0.9 + nx * 0.35, tz * 0.9 + nz * 0.35, 0.3);
    this.setVelocity((tx * 0.94 + nx * 0.2) * speed, (tz * 0.94 + nz * 0.2) * speed);
    return fresh;
  }

  /**
   * Called by the world after the track projection is known. Applies barrier
   * collision against the footprint limit.
   */
  constrainToBarrier(lateral: number, rightX: number, rightZ: number, limit: number): void {
    const s = this.state;
    const touching = Math.abs(lateral) > limit;
    if (!touching) {
      this.wallContact = false;
      return;
    }
    const side = lateral > 0 ? 1 : -1;
    const overflow = Math.abs(lateral) - limit;
    s.x -= rightX * side * overflow;
    s.z -= rightZ * side * overflow;

    const outward = (s.vx * rightX + s.vz * rightZ) * side;
    if (outward > 0) {
      const bounce = 1 + (this.wallContact ? 0 : S.wall_restitution);
      const keep = this.wallContact ? 1 - S.wall_scrape_drag / 60 : 1 - Math.min(0.3, outward * S.wall_impact_loss);
      if (!this.wallContact) s.impactSpeed = Math.max(s.impactSpeed, outward);
      // The barrier guides the nose along the track, like a kart glancing off a tyre wall.
      const along = s.vx * rightZ - s.vz * rightX >= 0 ? 1 : -1;
      this.guideHeading(rightZ * along - rightX * side * 0.1, -rightX * along - rightZ * side * 0.1, S.wall_guide_rate / 60);
      this.setVelocity((s.vx - rightX * side * outward * bounce) * keep, (s.vz - rightZ * side * outward * bounce) * keep);
    }
    this.wallContact = true;
  }
}
