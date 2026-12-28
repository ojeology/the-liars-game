/**
 * ALIEN RACING - beginner power-up rules & tuning (pure data, shared by gameplay, UI and tests).
 *
 * The beginner collection has five ordinary power-ups that live in the single inventory slot:
 * Energy Blast, Pulse Mine, Plasma Shield, Volt Surge and Double Strike. Names, effects and models stay
 * modular so the collection can grow later. Earth Shockwave is NOT an ordinary power-up:
 * it is the human hero's exclusive once-per-race ability and never comes from a PowerGate.
 */

/** Ordinary (slot) power-ups a racer can collect from a green PowerGate. */
export type PlayerPowerUp =
  | 'energyBlast' | 'pulseMine' | 'plasmaShield' | 'voltSurge' | 'doubleStrike' | 'nitro'
  | 'gravityFlip' | 'shrinkRay' | 'alienEgg' | 'pocketBlackHole' | 'cloneDecoys' | 'bodySwap' | 'ufoAbduction';

/** All four beginner power-ups, unlocked for the player after Race 1 (First Contact). */
export const BEGINNER_POWER_UPS: readonly PlayerPowerUp[] = ['energyBlast', 'pulseMine', 'plasmaShield', 'voltSurge', 'doubleStrike'];

/** The starter pool used during Race 1 itself, before the beginner collection unlocks. */
export const STARTER_POWER_UPS: readonly PlayerPowerUp[] = ['plasmaShield', 'voltSurge'];

/** Human-readable names for HUD labels, pickups and test diagnostics. */
export const POWERUP_NAMES: Record<PlayerPowerUp, string> = {
  energyBlast: 'Energy Blast',
  pulseMine: 'Pulse Mine',
  plasmaShield: 'Plasma Shield',
  voltSurge: 'Volt Surge',
  doubleStrike: 'Double Strike',
  nitro: 'Nitro Boost',
  gravityFlip: 'Gravity Flip',
  shrinkRay: 'Shrink Ray',
  alienEgg: 'Alien Egg',
  pocketBlackHole: 'Pocket Black Hole',
  cloneDecoys: 'Clone Decoys',
  bodySwap: 'Body Swap',
  ufoAbduction: 'UFO Abduction',
};

/** Full ordinary collection: the five beginner powers plus the seven advanced abilities. */
export const ALL_ORDINARY_POWER_UPS: readonly PlayerPowerUp[] = [
  'energyBlast', 'pulseMine', 'plasmaShield', 'voltSurge', 'doubleStrike', 'nitro',
  'gravityFlip', 'shrinkRay', 'alienEgg', 'pocketBlackHole', 'cloneDecoys', 'bodySwap', 'ufoAbduction',
];

/**
 * Progressive introduction through Robot Territory (the tutorial's starter pair is separate):
 * Race 2 adds Gravity Flip; Race 3 adds Shrink Ray + Alien Egg; Race 4 adds Pocket Black
 * Hole + Clone Decoys; Race 5 and the boss race add Body Swap + UFO Abduction.
 */
export const ADVANCED_UNLOCKS_BY_RACE: Record<string, readonly PlayerPowerUp[]> = {
  race2: ['gravityFlip'],
  race3: ['shrinkRay', 'alienEgg'],
  race4: ['pocketBlackHole', 'cloneDecoys'],
  race5: ['bodySwap', 'ufoAbduction'],
  race6: ['bodySwap', 'ufoAbduction'],
};

/** Green-gate reward pool for a campaign race: starter pair in Race 1, then cumulative unlocks. */
export function powerPoolForRace(raceId: string): readonly PlayerPowerUp[] {
  if (raceId === 'training') return [...BEGINNER_POWER_UPS, 'gravityFlip', 'shrinkRay', 'alienEgg', 'pocketBlackHole', 'cloneDecoys', 'bodySwap', 'ufoAbduction'];
  if (raceId === 'race1') return STARTER_POWER_UPS;
  const pool: PlayerPowerUp[] = [...BEGINNER_POWER_UPS];
  for (const [fromRace, adds] of Object.entries(ADVANCED_UNLOCKS_BY_RACE)) {
    if (raceId >= fromRace) for (const add of adds) if (!pool.includes(add)) pool.push(add);
  }
  return pool;
}

/** PowerGate categories. The Mystery Gate is reserved for future levels and does not exist here. */
export type GateCategory = 'green' | 'red';

export const POWERUP = {
  /** Seconds a used green gate takes to recharge. Cooldown belongs to the gate. */
  gate_cooldown: 5,
  /** Plasma Shield active duration in seconds. */
  shield_duration: 4,
  /** Volt Surge active duration in seconds. */
  volt_duration: 2.4,
  /**
   * Volt Surge top speed in world units / second. Normal cruising tops out around 48-50 u/s,
   * so this is a noticeable ~25 % boost that keeps steering predictable.
   */
  volt_surge_speed: 72,
  /**
   * Nitro Boost: collected from track canisters (never from gates), activated manually
   * with the power button. Replaces the old drive-over boost pads entirely.
   */
  nitro_duration: 2.2,
  /** Top-speed fraction added while Nitro Boost fires. */
  nitro_boost_strength: 0.38,
  /** Ground distance (m) at which a kart collects a nitro canister. */
  nitro_pickup_radius: 2.7,
  /** Seconds before a collected canister respawns. */
  nitro_respawn_seconds: 12,
  /** Extra acceleration applied during Volt Surge (multiplier on normal acceleration). */
  volt_surge_accel_multiplier: 2.3,
  /** Seconds after activation before Volt Surge boost strength begins easing out (fraction of duration). */
  volt_smooth_end_fraction: 0.2,

  /** Player Pulse Mine deployment length in seconds (the full jump-out / plant / return show). */
  player_mine_deploy_seconds: 1.3,
  /** Total length of the rival's jump-out, plant, jump-back sequence (seconds). */
  mine_deploy_seconds: 1.0,
  /** Point in the sequence (0..1) at which Zarnok places the mine on the road. */
  mine_plant_point: 0.44,
  /** Minimum gap between deployments (seconds). */
  mine_min_gap_seconds: 18,
  /** How long an untriggered Pulse Mine remains armed on the track (seconds). */
  mine_lifetime: 32,
  /** Maximum number of live mines on the track at once (keeps effects bounded on mobile). */
  mine_max_live: 8,
  /** Ground distance (m) at which a kart touches a mine. */
  mine_hit_radius: 2.55,
  /** Vertical tolerance (m) for touching a mine. Jumps clear a mine only when well airborne. */
  mine_height_tolerance: 3,
  /** Seconds of disruption after an unshielded mine hit. */
  mine_disrupt_seconds: 2.6,
  /** Share of forward speed kept immediately after an unshielded mine hit. */
  mine_speed_keep: 0.32,
  /** Amplitude (input units, -1..1) of the gentle steering interference during disruption. */
  mine_steer_interference: 0.28,

  /** Energy Blast projectile speed (world units / second). */
  blast_speed: 95,
  /** Energy Blast lifetime in seconds before it fades out. */
  blast_lifetime: 3.4,
  /** Distance (m) at which a blast projectile touches a kart. */
  blast_hit_radius: 2.6,
  /** Vertical tolerance (m) for a blast hit. */
  blast_height_tolerance: 3.2,
  /** Share of speed kept after an unshielded Energy Blast hit. */
  blast_speed_keep: 0.36,
  /** Seconds of steering disruption after an unshielded Energy Blast hit. */
  blast_disrupt_seconds: 2.2,
  /** Energy Blast only considers rivals within this distance ahead. */
  blast_range: 68,
  /** Energy Blast carry show: driver grabs the missile from the rear rack, lifts and fires. */
  blast_carry_seconds: 0.85,
  /** Sequence progress at which the missile leaves his hands. */
  blast_launch_point: 0.72,
  /** Homing turn rate of the player's blast (rad/s) — a locked target cannot be missed. */
  blast_turn_player: 4.2,
  /** Homing turn rate of AI blasts (rad/s) — strong but a hard juke can still shake it. */
  blast_turn_ai: 2.8,

  /** Double Strike: total auto-drive + weapon sequence length (seconds). */
  double_strike_seconds: 2.6,
  /** Double Strike: elapsed seconds when shot 1 leaves the weapon. */
  double_strike_shot_1: 0.95,
  /** Double Strike: elapsed seconds when shot 2 leaves the weapon (~0.7s after shot 1). */
  double_strike_shot_2: 1.65,
  /** Double Strike: furthest valid rival ahead (m). */
  double_strike_range_ahead: 56,
  /** Double Strike: furthest valid rival behind (m). */
  double_strike_range_behind: 38,
  /** Double Strike: capped cruising speed while the weapon sequence plays (auto-drive). */
  double_strike_auto_speed: 30,
  /** Double Strike rocket speed (world units / second), gently homing so both hits read clearly. */
  rocket_speed: 150,
  /** Double Strike rocket lifetime before it fades out. */
  rocket_lifetime: 2.6,
  /** Distance (m) at which a rocket touches a kart. */
  rocket_hit_radius: 3.0,
  /** Seconds of disruption after an unshielded rocket hit. */
  double_strike_disrupt_seconds: 2.4,
  /** Share of speed kept after an unshielded rocket hit. */
  double_strike_speed_keep: 0.3,
  /** AI cooldown after using Double Strike (fair availability, seconds). */
  ai_double_strike_cooldown: 9,

  /** Earth Shockwave radius (m) - only racers inside it are affected. */
  shockwave_radius: 24,
  /** Share of speed kept by racers caught in Earth Shockwave. */
  shockwave_speed_keep: 0.22,
  /** Seconds of disruption inflicted by Earth Shockwave. */
  shockwave_disrupt_seconds: 3.0,

  /** EMP Nova radius (m) — R0-Z1K's robot-exclusive signature (once per race). */
  emp_radius: 30,
  /** Share of speed kept by a racer whose systems were fried by EMP Nova. */
  emp_speed_keep: 0.16,
  /** Seconds of disruption inflicted by EMP Nova. */
  emp_disrupt_seconds: 3.4,
  /** Boss R0-Z1K fires his EMP Nova when the hero is within this range (m). */
  emp_boss_trigger_range: 26,

  /** Gravity Flip: seconds the victim floats helplessly before slamming back down. */
  gravity_flip_seconds: 2.4,
  gravity_flip_height: 3.4,
  /** Furthest rival ahead a Gravity Flip can reach (m). */
  gravity_flip_range: 55,
  /** Shrink Ray: seconds at reduced size (and reduced top speed) before regrowing. */
  shrink_seconds: 5,
  shrink_scale: 0.45,
  shrink_speed_factor: 0.82,
  shrink_range: 50,
  /** Alien Egg: seconds attached before hatching, then creature steering chaos. */
  alien_egg_attach_seconds: 1.3,
  alien_egg_creature_seconds: 3.4,
  alien_egg_range: 45,
  /** Pocket Black Hole: seconds it hangs over the road pulling nearby karts in. */
  black_hole_seconds: 3.2,
  black_hole_radius: 15,
  /** Clone Decoys: seconds the three copies race alongside the real kart. */
  clone_seconds: 4.5,
  /** Body Swap: furthest rival ahead whose track position can be exchanged (m). */
  body_swap_range: 48,
  /** UFO Abduction: metres the victim is dropped back along the track. */
  ufo_drop_back_m: 55,
  ufo_range: 60,

  /** AI re-evaluates its held power-up at most this often (seconds). */
  ai_think_seconds: 0.35,
  /** Minimum gap between two AI activations of the same racer (seconds). */
  ai_activation_cooldown: 4.0,

  /** When in the countdown the rival's scripted Volt Surge starts (countdown seconds remaining). */
  cheat_at_remaining: 1.8,
} as const;

/** Returns true for any of the twelve ordinary power-ups the green gate can award. */
export function isGreenPowerUp(value: unknown): value is PlayerPowerUp {
  return typeof value === 'string' && (ALL_ORDINARY_POWER_UPS as readonly string[]).includes(value);
}

/** Display name helper (keeps callers free of long lookup chains). */
export function powerUpName(kind: PlayerPowerUp): string {
  return POWERUP_NAMES[kind];
}
