/**
 * ALIEN RACING - Level 1 PowerGate and power-up rules & tuning.
 * Pure data and types, imported by gameplay logic, UI and tests alike.
 */

/** Power-ups the human player can store in the single Level 1 slot. */
export type PlayerPowerUp = 'plasmaShield' | 'voltSurge';
/** PowerGate categories. The Mystery Gate is reserved for future levels and does not exist here. */
export type GateCategory = 'green' | 'red';

export const POWERUP = {
  /** Seconds a used green gate takes to recharge. Cooldown belongs to the gate. */
  gate_cooldown: 5,
  /** Plasma Shield active duration in seconds. */
  shield_duration: 4,
  /** Volt Surge active duration in seconds. */
  volt_duration: 2,
  /**
   * Volt Surge top speed in world units / second. Normal cruising tops out around 48-50 u/s,
   * so this is a noticeable ~25 % boost that keeps steering predictable.
   */
  volt_surge_speed: 68,
  /** Extra acceleration applied during Volt Surge (multiplier on normal acceleration). */
  volt_surge_accel_multiplier: 2.3,
  /** Seconds after activation before Volt Surge boost strength begins easing out (fraction of duration). */
  volt_smooth_end_fraction: 0.2,

  /** Total length of the rival's jump-out, plant, jump-back sequence (seconds). */
  mine_deploy_seconds: 1.0,
  /** Point in the sequence (0..1) at which Zarnok places the mine on the road. */
  mine_plant_point: 0.44,
  /** Minimum gap between deployments (seconds). */
  mine_min_gap_seconds: 14,
  /** How long an untriggered Pulse Mine remains armed on the track (seconds). */
  mine_lifetime: 32,
  /** Maximum number of live mines on the track at once (keeps effects bounded on mobile). */
  mine_max_live: 8,
  /** Ground distance (m) at which a kart touches a mine. */
  mine_hit_radius: 2.55,
  /** Vertical tolerance (m) for touching a mine (never airborne in Level 1). */
  mine_height_tolerance: 3,
  /** Seconds of disruption after an unshielded mine hit. */
  mine_disrupt_seconds: 1.8,
  /** Share of forward speed kept immediately after an unshielded mine hit. */
  mine_speed_keep: 0.42,
  /** Amplitude (input units, -1..1) of the gentle steering interference during disruption. */
  mine_steer_interference: 0.42,

  /** When in the countdown the rival's scripted Volt Surge starts (countdown seconds remaining). */
  cheat_at_remaining: 1.8,
} as const;

/** Returns true only for power-ups the human can store from the green gate. */
export function isGreenPowerUp(value: unknown): value is PlayerPowerUp {
  return value === 'plasmaShield' || value === 'voltSurge';
}
