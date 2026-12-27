/**
 * ALIEN RACING - centralized arcade handling configuration.
 *
 * Every handling value lives in this one object. No other file contains
 * handling numbers, so tuning never requires searching through scripts.
 *
 * Units: distance = world units (1 unit ~ 1 metre), time = seconds, angles = radians.
 * Each value is documented in documentation/vehicle_settings.md.
 */
export interface VehicleSettings {
  /** Top speed on a straight, in units per second. */
  maximum_speed: number;
  /** Forward acceleration from rest (tapers to 0 as maximum_speed is approached). */
  acceleration: number;
  /** Deceleration while the brake is held, in units per second squared. */
  braking_strength: number;
  /** Maximum yaw rate (rad/s) at full speed when steering fully. */
  steering_strength: number;
  /** How quickly the steering value eases toward the pressed direction (per second). */
  steering_response: number;
  /** How strongly lateral slide is removed while driving normally (per second). Higher = grippier. */
  normal_grip: number;
  /** Lateral grip while drifting. Lower = wider, more spectacular slide. */
  drift_grip: number;
  /** Fraction of the slide that becomes speed loss while driving normally. */
  normal_scrub: number;
  /** Fraction of the slide that becomes speed loss while drifting (drifts cost some speed). */
  drift_scrub: number;
  /** Nitro meter fill per second while drifting at full steering and speed. */
  drift_charge_rate: number;
  /** Minimum forward speed required to start a drift. */
  drift_minimum_speed: number;
  /** Multiplier on maximum_speed while nitro is active. */
  nitro_strength: number;
  /** Boost length in seconds when the nitro meter is completely full. */
  nitro_duration: number;
  /** Seconds after a boost ends before nitro can be triggered again. */
  nitro_cooldown: number;
  /** Minimum meter charge (0..1) needed to trigger a boost. */
  nitro_min_charge: number;
  /** Steering authority while airborne (0 = none, 1 = full). */
  air_control: number;
  /** Extra yaw authority while drifting. */
  drift_steer_multiplier: number;
  /** Lateral nudge applied when a drift starts, to kick the rear out. */
  drift_entry_kick: number;
  /** Reverse speed while the brake is held at a standstill. */
  reverse_speed: number;
  /** How quickly speed above maximum_speed bleeds away after a boost (per second). */
  boost_decay: number;
  /** Speed kept on a hard wall impact (1 = none lost). */
  wall_friction: number;
  /** Bounce amount when hitting a wall (0 = sticky, 1 = elastic). */
  wall_restitution: number;
}

export const VEHICLE_SETTINGS: VehicleSettings = {
  maximum_speed: 42,
  acceleration: 26,
  braking_strength: 48,
  steering_strength: 1.55,
  steering_response: 7,
  normal_grip: 12,
  drift_grip: 4.5,
  normal_scrub: 0.03,
  drift_scrub: 0.05,
  drift_charge_rate: 0.5,
  drift_minimum_speed: 14,
  nitro_strength: 1.45,
  nitro_duration: 1.8,
  nitro_cooldown: 0.5,
  nitro_min_charge: 0.3,
  air_control: 0.35,
  drift_steer_multiplier: 1.45,
  drift_entry_kick: 5,
  reverse_speed: 11,
  boost_decay: 1.1,
  wall_friction: 0.8,
  wall_restitution: 0.25,
};
