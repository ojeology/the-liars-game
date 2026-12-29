import { TrackData, wrapIndex } from '../track/trackData';
import { OBSTACLE_SPECS, type ObstacleSpec } from '../track/obstacleSpecs';
import { createKartState, KartState } from '../vehicle/kartPhysics';
import { RIVAL_SETTINGS as R } from '../config/raceSettings';
import { VEHICLE_SETTINGS as V } from '../config/vehicleSettings';
import { PlayerPowerUp, POWERUP } from '../powerups/powerupTypes';

/**
 * The alien rival (ZARNOK).
 *  - He wanders between racing lines and brakes for corners.
 *  - He notices most rocks and crates and steers round them, but he misses some.
 *    Collisions are real: they use the same positions and sizes as the player's.
 *  - He accelerates on the player's own curve and never exceeds his top speed.
 *  - He eases off when he is far ahead, so a mistake never ends the race for the player.
 *
 * He rides on the track rather than running full kart physics, which keeps him cheap on mobile.
 */
export interface RivalConfig {
  startIndex: number;
  /** Starting lateral position (positive = track-right). */
  racingLine: number;
  random?: () => number;
  /** Per-racer stats. Unset values fall back to RIVAL_SETTINGS (Zarnok's boss tuning). */
  topSpeed?: number;
  cornerGrip?: number;
  obstacleAwareness?: number;
  maxClean?: number;
  easeOffFrom?: number;
  easeOffFull?: number;
  easeOffStrength?: number;
  /** Forward acceleration in u/s^2 (defaults to the player's own curve). */
  accel?: number;
  /** Obstacle set for this circuit (defaults to the ridge layout's). */
  obstacles?: readonly ObstacleSpec[];
}

/** Another racer on the road; used so the AI can steer around traffic and overtake. */
export interface OtherRacer {
  x: number;
  z: number;
  speed: number;
}


const CURVE_WINDOW = 8;
const BRAKE = 40;
const RIDE_HEIGHT = 0.4;
/** Half-width of the rival's kart for collisions. */
const HALF_WIDTH = 1.0;
const SIDE_SPEED = 5.5;

export class RivalRacer {
  readonly state: KartState = createKartState();
  /** Lateral offset from the centreline (positive = track-right). */
  lateral = 0;
  /** Crashes in this race, and whether one started on the last update. */
  crashes = 0;
  justCrashed = false;
  /** Scripted race-opening Volt Surge timers. */
  cheatRemaining = 0;
  cheatDuration = 0;
  /** Volt Surge energy trail duration on the rival (used for visuals). */
  voltVisualRemaining = 0;
  /** Mine deployment progress: -1 when seated normally, 0..1 during the 1s sequence. */
  mineDeployT = -1;
  /** One-frame flag: Zarnok's hand touched the road and the mine should be placed now. */
  justPlantedMine = false;
  /** True during the mining sequence's normal-driving limit check. */
  deployingMine = false;
  deploysStarted = 0;
  deploysCompleted = 0;
  /** Beginner power-up currently held in this racer's single slot (AI collection/activation). */
  heldPowerUp: PlayerPowerUp | null = null;
  /** Plasma Shield seconds remaining (0 = unshielded). */
  shieldRemaining = 0;
  /** Volt Surge seconds remaining from a collected power-up activation. */
  voltRemaining = 0;
  /** Manually banked Nitro Boost (canister) remaining seconds. */
  nitroBoostRemaining = 0;
  /** Seconds until this racer may activate another power-up (AI fairness cooldown). */
  aiCooldown = 0;
  /** Double Strike sequence progress in seconds (-1 idle); weapon is up while running. */
  strikeElapsed = -1;
  /** Racer id this racer's Double Strike is locked onto ('' when idle). */
  strikeTargetId = '';
  /** Shots fired so far in the current Double Strike sequence. */
  strikeShotsFired = 0;
  /** One-frame flag: 1 or 2 when a rocket leaves the weapon this update, else 0. */
  justFiredShot = 0;
  /** Set by GameWorld each frame: this racer is over a Blue Drift Charge Strip. */
  onDriftStrip = false;
  /** Drift-strip meter charge banked by this racer (0..1). */
  stripCharge = 0;
  /** Seconds of strip-charge boost remaining. */
  stripBoostRemaining = 0;
  private stripWasOn = false;
  /** Ramp-jump vertical offset above the surface (world units). */
  jumpOffset = 0;
  /** Gravity Flip: seconds left floating (the jump offset is driven by this, then slams). */
  gravityRemaining = 0;
  gravityDuration = 0;
  /** Shrink Ray: seconds left tiny (slower, smaller). */
  shrinkRemaining = 0;
  shrinkDuration = 0;
  /** Alien Egg creature: seconds of steering wobble after hatching. */
  eggRemaining = 0;
  /** Full duration of the current egg curse (HUD gauges / creature animation). */
  eggDuration = 0;
  /** Elapsed race clock for wobble phases. */
  effectClock = 0;
  private jumpVel = 0;
  private prevSlope = 0;
  private minePlantedInRun = false;
  private readonly corner: Float32Array;
  private readonly random: () => number;
  private s = 0;
  private speed = 0;
  private side = 0;
  private line = 0;
  private lineTimer = 0;
  private spin = 0;
  private readonly seen = new Map<number, boolean>();
  private clean = 0;

  private readonly topSpeed: number;
  private readonly cornerGrip: number;
  private readonly awareness: number;
  private readonly maxClean: number;
  private readonly easeFrom: number;
  private readonly easeFull: number;
  private readonly easeStrength: number;
  private readonly accel: number;
  private readonly obstacles: readonly ObstacleSpec[];

  constructor(private readonly track: TrackData, private readonly cfg: RivalConfig) {
    this.random = cfg.random ?? Math.random;
    this.topSpeed = cfg.topSpeed ?? R.top_speed;
    this.cornerGrip = cfg.cornerGrip ?? R.corner_grip;
    this.awareness = cfg.obstacleAwareness ?? R.obstacle_awareness;
    this.maxClean = cfg.maxClean ?? R.max_clean_obstacles;
    this.easeFrom = cfg.easeOffFrom ?? R.ease_off_from;
    this.easeFull = cfg.easeOffFull ?? R.ease_off_full;
    this.easeStrength = cfg.easeOffStrength ?? R.ease_off_strength;
    this.accel = cfg.accel ?? V.acceleration;
    this.obstacles = cfg.obstacles ?? OBSTACLE_SPECS;
    this.corner = this.buildCornerSpeeds();
    this.reset(cfg.startIndex);
  }

  reset(startIndex: number): void {
    this.s = wrapIndex(startIndex, this.track.count);
    this.speed = 0;
    this.side = 0;
    this.lateral = this.line = this.cfg.racingLine;
    this.lineTimer = 3;
    this.spin = 0;
    this.crashes = 0;
    this.justCrashed = false;
    this.cheatRemaining = 0;
    this.cheatDuration = 0;
    this.voltVisualRemaining = 0;
    this.mineDeployT = -1;
    this.deployingMine = false;
    this.justPlantedMine = false;
    this.deploysStarted = 0;
    this.deploysCompleted = 0;
    this.heldPowerUp = null;
    this.shieldRemaining = 0;
    this.voltRemaining = 0;
    this.nitroBoostRemaining = 0;
    this.aiCooldown = 0;
    this.strikeElapsed = -1;
    this.strikeTargetId = '';
    this.strikeShotsFired = 0;
    this.justFiredShot = 0;
    this.onDriftStrip = false;
    this.stripCharge = 0;
    this.stripBoostRemaining = 0;
    this.stripWasOn = false;
    this.jumpOffset = 0;
    this.jumpVel = 0;
    this.prevSlope = 0;
    this.gravityRemaining = 0;
    this.gravityDuration = 0;
    this.shrinkRemaining = 0;
    this.shrinkDuration = 0;
    this.eggRemaining = 0;
    this.effectClock = 0;
    this.minePlantedInRun = false;
    this.seen.clear();
    this.clean = 0;
    this.applyState();
  }

  get index(): number {
    return Math.floor(this.s) % this.track.count;
  }

  get isSpinning(): boolean {
    return this.spin > 0;
  }

  /** Starts Zarnok's scripted race-opening Volt Surge (ignores his normal top speed briefly). */
  startCheatSurge(): void {
    this.cheatDuration = R.cheat_seconds;
    this.cheatRemaining = R.cheat_seconds;
    this.voltVisualRemaining = R.cheat_seconds + 0.6;
  }

  /** Starts the 1-second jump-out, plant, jump-back animation. Returns false if busy. */
  startMineDeploy(): boolean {
    if (this.mineDeployT >= 0) return false;
    this.mineDeployT = 0;
    this.deployingMine = true;
    this.minePlantedInRun = false;
    this.deploysStarted += 1;
    return true;
  }

  get isDeployingMine(): boolean {
    return this.mineDeployT >= 0;
  }

  /** 0..1 sequence progress, or 1 when idle. */
  get deployProgress(): number {
    return this.mineDeployT >= 0 ? this.mineDeployT : 1;
  }

  /** True when his Volt Surge is visually active (start cheat or collected activation). */
  get voltActive(): boolean {
    return this.voltVisualRemaining > 0 || this.voltRemaining > 0;
  }

  /** True while a Plasma Shield is up. */
  get shielded(): boolean {
    return this.shieldRemaining > 0;
  }

  /** Raises this racer's Plasma Shield for the given duration. */
  activateShield(duration: number = POWERUP.shield_duration): void {
    this.shieldRemaining = duration;
  }

  /**
   * Starts this racer's Double Strike weapon sequence locked onto `targetId`.
   * The vehicle auto-drives at a capped speed (slowing for ramps) while the
   * character raises the weapon and fires two rockets. Returns false if busy.
   */
  startDoubleStrike(targetId: string): boolean {
    if (this.strikeElapsed >= 0 || this.isDeployingMine || !targetId) return false;
    this.strikeElapsed = 0;
    this.strikeTargetId = targetId;
    this.strikeShotsFired = 0;
    this.justFiredShot = 0;
    return true;
  }

  /** True while the Double Strike weapon sequence is running. */
  get isStriking(): boolean {
    return this.strikeElapsed >= 0;
  }

  /** 0..1 Double Strike sequence progress (1 when idle). */
  get strikeProgress(): number {
    return this.strikeElapsed >= 0 ? Math.min(1, this.strikeElapsed / POWERUP.double_strike_seconds) : 1;
  }

  /** Double Strike rocket hit: big speed cut, brief spin and a strong upward launch. */
  applyRocketHit(): void {
    this.speed *= POWERUP.double_strike_speed_keep;
    this.spin = Math.max(this.spin, POWERUP.double_strike_disrupt_seconds);
    this.jumpVel = 10;
    this.jumpOffset = Math.max(this.jumpOffset, 0.15);
  }

  /** Gravity Flip hit: float helplessly, then slam down with a spin and speed cut. */
  applyGravityFlip(duration: number = POWERUP.gravity_flip_seconds): void {
    this.gravityRemaining = duration;
    this.gravityDuration = duration;
    this.jumpVel = 0;
  }

  get gravityActive(): boolean { return this.gravityRemaining > 0; }
  get shrunk(): boolean { return this.shrinkRemaining > 0; }
  get eggActive(): boolean { return this.eggRemaining > 0; }

  /** Shrink Ray hit: tiny and slow for a few seconds. */
  applyShrink(duration: number = POWERUP.shrink_seconds): void {
    this.shrinkRemaining = duration;
    this.shrinkDuration = duration;
  }

  /**
   * Alien Egg hatched on this rival: the creature grabs the wheel, so the AI's own steering
   * corrections are inverted for the duration. The AI keeps driving (it is not frozen or
   * scripted into a wall) — it simply goes the wrong way when it panics, which is exactly
   * the disadvantage the player is buying.
   */
  applyEggCreature(duration: number = POWERUP.alien_egg_creature_seconds): void {
    this.eggRemaining = Math.max(this.eggRemaining, duration);
    this.eggDuration = Math.max(this.eggDuration, duration);
    this.speed *= 0.9;
  }

  /** Seconds of reversed steering left (drives the visible creature + the HUD callouts). */
  get eggCreatureRemaining(): number { return this.eggRemaining; }

  /**
   * Environmental hazard speed factor (1 = clear road). World events set this every step
   * for the AI too, so a meteor strike or a lava surge costs them the same speed it costs
   * the player — no silent AI advantage.
   */
  hazardSpeedFactor = 1;

  /** Current fractional centreline progress in samples (for Body Swap / UFO placement). */
  get progressFloat(): number { return this.s; }

  /** Sets cruise speed directly (teleports from swaps/abductions). */
  setCruiseSpeed(v: number): void { this.speed = Math.max(0, v); }

  /** Teleports this racer to a centreline progress + lateral (Body Swap / UFO drop-back). */
  teleportTo(samplesFloat: number, lateral: number): void {
    const n = this.track.count;
    this.s = ((samplesFloat % n) + n) % n;
    this.lateral = Math.max(-8, Math.min(8, lateral));
    this.line = this.lateral;
    this.lineTimer = 2;
    this.side = 0;
    this.gravityRemaining = 0;
    this.jumpOffset = 0;
    this.jumpVel = 0;
    this.applyState();
  }

  /** Gravity pull from a Pocket Black Hole: nudge along-track and sideways. */
  pullAlong(deltaSamples: number, lateralDelta: number): void {
    const n = this.track.count;
    this.s = (((this.s + deltaSamples) % n) + n) % n;
    this.lateral = Math.max(-8, Math.min(8, this.lateral + lateralDelta));
    this.applyState();
  }

  /** EMP Nova hit (R0-Z1K signature): systems fried — shield, held power, Volt Surge and strip charge wiped, any deployment/strike cancelled, plus spin + speed cut. Shields do not absorb it. */
  applyEmpHit(): void {
    this.shieldRemaining = 0;
    this.voltRemaining = 0;
    this.nitroBoostRemaining = 0;
    this.voltVisualRemaining = 0;
    this.heldPowerUp = null;
    this.stripCharge = 0;
    if (this.strikeElapsed >= 0) { this.strikeElapsed = -1; this.strikeTargetId = ''; this.strikeShotsFired = 0; this.justFiredShot = 0; }
    if (this.deployingMine) { this.deployingMine = false; this.mineDeployT = -1; this.justPlantedMine = false; }
    this.aiCooldown = Math.max(this.aiCooldown, 1.5);
    this.gravityRemaining = 0;
    this.shrinkRemaining = 0;
    this.eggRemaining = 0;
    this.applyImpact(POWERUP.emp_disrupt_seconds, POWERUP.emp_speed_keep);
  }

  /** Samples until the next jump ramp starts (Infinity when none is near). */
  private rampAheadSamples(): number {
    let best = Infinity;
    for (const ramp of this.track.ramps) {
      const ahead = wrapIndex(ramp.startSample - this.index, this.track.count);
      if (ahead < best) best = ahead;
    }
    return best;
  }

  /** Fires a collected Volt Surge: a bounded speed boost above his normal top speed. */
  triggerAiVolt(duration: number = POWERUP.volt_duration): void {
    this.voltRemaining = duration;
  }

  /** Fires a banked Nitro Boost (collected canister, activated by the AI brain). */
  triggerNitroBoost(duration: number): void {
    this.nitroBoostRemaining = duration;
  }

  /** Plasma Shield intercepts one enemy attack and discharges. Returns true if absorbed. */
  absorbShield(): boolean {
    if (!this.shielded) return false;
    this.shieldRemaining = 0;
    return true;
  }

  /**
   * Offensive impact (Energy Blast / Earth Shockwave / Pulse Mine): costs speed once and
   * spins the racer briefly. Optionally launched into a small jump (mine hits).
   */
  applyImpact(seconds: number, speedKeep: number, launch = false): void {
    this.speed *= speedKeep;
    this.spin = Math.max(this.spin, seconds);
    if (launch) {
      this.jumpVel = 6.5;
      this.jumpOffset = Math.max(this.jumpOffset, 0.12);
    }
  }

  /** Shoves the rival sideways (kart-to-kart contact). */
  nudge(amount: number): void {
    this.lateral = Math.max(-8, Math.min(8, this.lateral + amount));
  }

  /** Kart-to-kart contact: instant speed change (shoved forward when rammed, checked up when he runs into someone). */
  bumpSpeed(delta: number): void {
    this.speed = Math.max(0, this.speed + delta);
  }

  /**
   * @param active false before the GO signal
   * @param speedMultiplier below 1 while the HEAD BOOST trap slows him
   * @param lead how far he is ahead of the player, in world units (negative = behind)
   */
  update(dt: number, active: boolean, speedMultiplier = 1, lead = 0, others: OtherRacer[] = []): void {
    const n = this.track.count, i = this.index, step = this.track.spacing;
    this.justCrashed = false;
    this.justPlantedMine = false;
    this.justFiredShot = 0;

    // Advance the 1-second mine deployment state machine.
    if (this.mineDeployT >= 0) {
      const prev = this.mineDeployT;
      this.mineDeployT = Math.min(1, this.mineDeployT + dt / POWERUP.mine_deploy_seconds);
      if (!this.minePlantedInRun && prev < POWERUP.mine_plant_point && this.mineDeployT >= POWERUP.mine_plant_point) {
        this.minePlantedInRun = true;
        this.justPlantedMine = true;
      }
      if (this.mineDeployT >= 1) {
        this.mineDeployT = -1;
        this.deployingMine = false;
        this.deploysCompleted += 1;
      }
    }
    // Advance the Double Strike weapon sequence (two shots at fixed times).
    if (this.strikeElapsed >= 0) {
      this.strikeElapsed += dt;
      if (this.strikeShotsFired === 0 && this.strikeElapsed >= POWERUP.double_strike_shot_1) {
        this.strikeShotsFired = 1;
        this.justFiredShot = 1;
      } else if (this.strikeShotsFired === 1 && this.strikeElapsed >= POWERUP.double_strike_shot_2) {
        this.strikeShotsFired = 2;
        this.justFiredShot = 2;
      }
      if (this.strikeElapsed >= POWERUP.double_strike_seconds) {
        this.strikeElapsed = -1;
        this.strikeTargetId = '';
        this.strikeShotsFired = 0;
      }
    }
    // Drift Charge Strip: bank charge while on a strip, convert to a boost on exit.
    if (active && this.onDriftStrip) {
      this.stripCharge = Math.min(1, this.stripCharge + 0.4 * dt);
      this.stripWasOn = true;
    } else if (this.stripWasOn) {
      this.stripWasOn = false;
      const tier = this.stripCharge >= 0.95 ? 3 : this.stripCharge >= 0.65 ? 2 : this.stripCharge >= 0.3 ? 1 : 0;
      if (tier > 0) this.stripBoostRemaining = Math.max(this.stripBoostRemaining, [0, 0.7, 1.1, 1.6][tier]);
      this.stripCharge = 0;
    }
    if (this.stripBoostRemaining > 0) this.stripBoostRemaining = Math.max(0, this.stripBoostRemaining - dt);
    if (this.cheatRemaining > 0) this.cheatRemaining = Math.max(0, this.cheatRemaining - dt);
    if (this.voltVisualRemaining > 0) this.voltVisualRemaining = Math.max(0, this.voltVisualRemaining - dt);
    if (this.shieldRemaining > 0) this.shieldRemaining = Math.max(0, this.shieldRemaining - dt);
    if (this.voltRemaining > 0) this.voltRemaining = Math.max(0, this.voltRemaining - dt);
    if (this.nitroBoostRemaining > 0) this.nitroBoostRemaining = Math.max(0, this.nitroBoostRemaining - dt);
    if (this.aiCooldown > 0) this.aiCooldown = Math.max(0, this.aiCooldown - dt);
    this.effectClock += dt;
    if (this.gravityRemaining > 0) {
      const before = this.gravityRemaining;
      this.gravityRemaining = Math.max(0, this.gravityRemaining - dt);
      if (before > 0 && this.gravityRemaining === 0) {
        // Slam back down: shocked spin and a solid speed cut, then race on.
        this.speed *= 0.62;
        this.spin = Math.max(this.spin, 0.55);
        this.jumpOffset = 0;
      }
    }
    if (this.shrinkRemaining > 0) this.shrinkRemaining = Math.max(0, this.shrinkRemaining - dt);
    if (this.eggRemaining > 0) this.eggRemaining = Math.max(0, this.eggRemaining - dt);

    // Gravity Flip: suspended in the air on a smooth rise-hold-slam arc (no ballistic ramp logic).
    if (this.gravityRemaining > 0 && this.gravityDuration > 0) {
      const frac = 1 - this.gravityRemaining / this.gravityDuration;
      this.jumpOffset = Math.abs(Math.sin(Math.PI * Math.min(1, frac))) * POWERUP.gravity_flip_height;
      this.jumpVel = 0;
    } else if (this.gravityRemaining <= 0) {
    // Ramp jumps for AI too: launch off steep crests, land ballistically.
    {
      const i0 = this.index, i1 = (i0 + 1) % n, im1 = (i0 - 1 + n) % n;
      const slopeNow = (this.track.points[i1].y - this.track.points[im1].y) / Math.max(0.001, 2 * step);
      if (this.jumpOffset <= 0 && this.prevSlope > 0.2 && slopeNow < -0.16 && this.speed > 18) {
        this.jumpVel = Math.min(9.5, Math.max(3, this.prevSlope * this.speed * 0.42));
        this.jumpOffset = 0.05;
      }
      if (this.jumpOffset > 0 || this.jumpVel !== 0) {
        this.jumpVel -= 21 * dt;
        this.jumpOffset += this.jumpVel * dt;
        if (this.jumpOffset <= 0) { this.jumpOffset = 0; this.jumpVel = 0; }
      }
      this.prevSlope = slopeNow;
    }
    }

    // Pick a new racing line now and then, like a driver hunting for the best route.
    this.lineTimer -= dt;
    if (this.lineTimer <= 0) {
      this.lineTimer = 2.5 + this.random() * 3;
      this.line = -5 + this.random() * 10;
    }

    let want = this.cheatRemaining > 0 ? -1.5 : this.line;
    const upcoming: Array<{ lateral: number; radius: number }> = [];
    for (const ob of this.obstacles) {
      const ahead = wrapIndex(ob.sample - i, n) * step;
      if (ahead > 58 || ahead <= 0) { this.seen.delete(ob.sample); continue; }
      if (!this.seen.has(ob.sample)) {
        const lapse = this.cheatRemaining > 0 ? false : ++this.clean > this.maxClean;
        this.seen.set(ob.sample, !lapse && this.random() < this.awareness);
        if (lapse) { this.clean = 0; }
      }
      // A lapse (or deliberately overlooked obstacle) means he simply misses it.
      if (this.seen.get(ob.sample)) upcoming.push(ob);
    }
    if (upcoming.length) {
      // Pick the safest lane among a few realistic road lanes, preferring his current line.
      const lanes = [-5.8, -3.0, 0, 3.0, 5.8];
      let best = want, bestScore = Infinity;
      for (const lane of lanes) {
        let score = Math.abs(lane - want) * 0.35 + Math.abs(lane - this.lateral) * 0.12;
        for (const ob of upcoming) {
          const clear = ob.radius + HALF_WIDTH + 0.8;
          if (Math.abs(ob.lateral - lane) < clear) score += 100;
        }
        if (score < bestScore) { bestScore = score; best = lane; }
      }
      want = best;
    }
    // Traffic awareness: if another racer is right ahead in our lane, swing out to pass.
    let blocked = 0;
    if (others.length) {
      const tx = this.track.tangentX[i], tz = this.track.tangentZ[i], rx = this.track.rightX[i], rz = this.track.rightZ[i];
      for (const o of others) {
        const dx = o.x - this.state.x, dz = o.z - this.state.z;
        const along = dx * tx + dz * tz, across = dx * rx + dz * rz;
        if (along > 0.6 && along < 7.5 && Math.abs(across) < 2.5 && o.speed < this.speed + 2) blocked += across >= 0 ? -1 : 1;
      }
    }
    if (blocked !== 0) want = Math.max(-6, Math.min(6, this.lateral + Math.sign(blocked) * 2.6));
    // Alien Egg creature: the passenger grabs the wheel and yanks it side to side.
    if (this.eggRemaining > 0) want = Math.max(-7, Math.min(7, want + Math.sin(this.effectClock * 6.5) * 2.1));
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt);
    const ease = this.cheatRemaining > 0 ? 0 : Math.max(0, Math.min(1, (lead - this.easeFrom) / (this.easeFull - this.easeFrom)));
    let limit = active ? this.corner[i] * speedMultiplier * (1 - ease * (1 - this.easeStrength)) : 0;
    // Keep believable forward movement while he is planting a mine behind him.
    if (this.isDeployingMine && active) limit = Math.min(this.corner[i], 26);
    // Double Strike auto-drive: capped cruise, and crawl over ramps instead of launching.
    if (this.isStriking && active) limit = Math.min(limit, POWERUP.double_strike_auto_speed);
    if ((this.isStriking || this.isDeployingMine) && active && this.rampAheadSamples() < 30) limit = Math.min(limit, 17);

    if (this.cheatRemaining > 0) {
      limit = R.cheat_speed; // Volt Surge during the countdown!
    }
    if (this.stripBoostRemaining > 0 && active) {
      // Drift-strip charge converts to a fair, bounded boost (same family as Volt Surge).
      limit = Math.max(limit, Math.min(this.topSpeed * 1.22, this.corner[i] * 1.12 + 5));
    }
    if (this.voltRemaining > 0 && active) {
      // Collected Volt Surge: bounded boost, still respectful of corner safety.
      limit = Math.max(limit, Math.min(this.topSpeed * 1.22, this.corner[i] * 1.12 + 5));
    }
    if (this.nitroBoostRemaining > 0 && active) {
      // Banked Nitro Boost: the strongest AI boost, still corner-respecting.
      limit = Math.max(limit, Math.min(this.topSpeed * 1.3, this.corner[i] * 1.15 + 5));
    }
    // World hazards (meteors, lava, storms, currents...) cost the AI exactly what they cost the player.
    if (this.hazardSpeedFactor < 1) limit *= this.hazardSpeedFactor;
    if (this.gravityRemaining > 0) limit *= 0.55;
    if (this.shrinkRemaining > 0) limit *= POWERUP.shrink_speed_factor;
    if (this.cheatRemaining > 0) {
      this.speed = Math.min(limit, this.speed + 44 * dt);
    } else if (this.speed > limit) this.speed = Math.max(limit, this.speed - BRAKE * dt);
    else if (this.spin <= 0) this.speed = Math.min(limit, this.speed + (this.accel * (1 - this.speed / V.maximum_speed) - V.rolling_drag * this.speed) * dt);

    this.s = (this.s + (this.speed * dt) / step) % n;
    // Sideways movement needs forward speed and eases in and out.
    const maxSide = SIDE_SPEED * Math.min(1, this.speed / 20);
    // Alien Egg parasite: the AI's steering input is genuinely inverted.
    const steerWant = this.eggRemaining > 0 ? this.lateral * 2 - want : want;
    const target = Math.max(-maxSide, Math.min(maxSide, (steerWant - this.lateral) * 2.2));
    this.side += (target - this.side) * Math.min(1, dt * 5);
    this.lateral = Math.max(-8, Math.min(8, this.lateral + this.side * dt));

    this.collide();
    this.applyState();
  }

  /** Real contact with rocks and crates. */
  private collide(): void {
    const n = this.track.count;
    for (const ob of this.obstacles) {
      let along = (ob.sample - this.s) * this.track.spacing;
      if (along < (-n * this.track.spacing) / 2) along += n * this.track.spacing;
      const across = ob.lateral - this.lateral;
      const r = ob.radius + HALF_WIDTH * 0.9;
      if (along < -0.5 || Math.hypot(along, across) >= r) continue;
      if (this.spin <= 0) {
        this.crashes += 1;
        this.clean = 0;
        this.justCrashed = true;
        this.spin = R.crash_seconds;
        this.speed *= R.crash_speed_kept;
      }
      // Thrown to the roomier side of the obstacle: a quick sideways shove, not a teleport.
      const dir = across > 0 ? -1 : 1;
      this.lateral = Math.max(-8, Math.min(8, this.lateral + dir * 0.25));
      this.side = dir * 5.2;
      this.line = Math.max(-6, Math.min(6, ob.lateral + dir * r));
      this.lineTimer = 1.6;
    }
  }

  private applyState(): void {
    const st = this.state, t = this.track, i0 = this.index, i1 = (i0 + 1) % t.count;
    const k = this.s - Math.floor(this.s), a = t.points[i0], b = t.points[i1];
    st.x = a.x + (b.x - a.x) * k + t.rightX[i0] * this.lateral;
    st.z = a.z + (b.z - a.z) * k + t.rightZ[i0] * this.lateral;
    st.y = a.y + (b.y - a.y) * k + RIDE_HEIGHT + this.jumpOffset;
    st.airborne = this.jumpOffset > 0.01;
    st.airHeight = this.jumpOffset;
    st.voltSurgeActive = this.voltRemaining > 0;
    let turn = t.headings[wrapIndex(i0 + 6, t.count)] - t.headings[i0];
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    let dh = t.headings[i1] - t.headings[i0];
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    // Track-right is a decreasing heading, so moving right turns the nose that way.
    const crab = this.speed > 1 ? Math.atan2(this.side, Math.max(12, this.speed)) : 0;
    const spun = this.spin > 0 ? Math.PI * 2 * (this.spin / R.crash_seconds) ** 2 : 0;
    st.heading = t.headings[i0] + dh * k - crab + spun;
    st.steer = Math.max(-1, Math.min(1, -turn * 2.2 + this.side * 0.12));
    st.forwardSpeed = this.speed;
    st.vx = Math.sin(st.heading) * this.speed;
    st.vz = Math.cos(st.heading) * this.speed;
    st.bodyRoll = st.steer * 0.05;
    st.drifting = Math.abs(turn) > 0.24 && this.speed > 22;
    st.braking = this.speed > this.corner[i0] + 1;
  }

  /** Highest speed at every sample that still allows braking in time for the corners ahead. */
  private buildCornerSpeeds(): Float32Array {
    const { count, headings, spacing } = this.track;
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      let dh = headings[wrapIndex(i + CURVE_WINDOW, count)] - headings[wrapIndex(i - CURVE_WINDOW, count)];
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const curvature = Math.abs(dh) / (2 * CURVE_WINDOW * spacing);
      out[i] = Math.min(this.topSpeed, Math.sqrt(this.cornerGrip / Math.max(curvature, 0.004)));
    }
    // Sweep backwards twice around the loop so braking zones wrap across the finish line.
    for (let j = count * 2 - 1; j >= 0; j--) {
      const i = j % count, next = out[(i + 1) % count];
      out[i] = Math.min(out[i], Math.sqrt(next * next + 2 * BRAKE * 0.7 * spacing));
    }
    return out;
  }
}
