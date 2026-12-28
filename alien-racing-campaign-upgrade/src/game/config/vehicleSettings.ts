/**
 * ALIEN RACING - centralised handling configuration.
 *
 * Every major handling value of the first kart lives here so it can be tuned
 * without searching through the physics code. Units are "world units" (roughly
 * metres) and seconds. Each value is documented in documentation/vehicle_settings.md.
 */
export const VEHICLE_SETTINGS = {
  /** Top forward speed on normal road, world units / second (~208 km/h). */
  maximum_speed: 58,
  /** Automatic forward acceleration at standstill (eases off towards top speed). */
  acceleration: 28,
  /** Deceleration applied while BRAKE is held. */
  braking_strength: 52,
  /** Top speed while reversing (only reached by holding BRAKE from a stop). */
  reverse_speed: 12,
  /** Passive rolling drag (fraction of speed lost per second). */
  rolling_drag: 0.08,

  /** Maximum yaw rate in radians / second at full steering lock. */
  steering_strength: 3.1,
  /** How quickly steering builds up towards the held direction (1/second). Lower = smoother, less twitchy. */
  steering_response: 8.0,
  /** How quickly steering returns to centre when the finger is lifted (1/second). Higher = easier correction. */
  steering_release_response: 10,
  /** Hard cap on turn rate in rad/s, applied to normal driving and drifting alike. */
  max_yaw_rate: 2.05,
  /** Turn-rate cap while drifting: tight corners reward a drift, but it never becomes a spin. */
  max_drift_yaw_rate: 2.85,
  /** Default steering sensitivity multiplier (player can change it in Settings, range 0.5 - 1.5). */
  steering_sensitivity_default: 1.0,
  /** Speed below which steering authority ramps down to zero (prevents spinning on the spot). */
  low_speed_steering_threshold: 10,
  /** Fraction of steering authority lost at maximum speed (0 = none, 0.35 = 35 % less). */
  high_speed_steering_reduction: 0.15,

  /** Lateral grip while driving normally (higher = kart goes where it points). */
  normal_grip: 10.5,
  /** Lateral grip while drifting (lower = the rear slides outward). */
  drift_grip: 1.35,
  /** Extra yaw multiplier applied while drifting so the kart rotates into the slide. */
  drift_yaw_multiplier: 1.05,
  /** Minimum forward speed before a drift can start. */
  drift_minimum_speed: 16,
  /** Minimum steering input magnitude (0..1) required to start a drift. */
  drift_minimum_steer: 0.25,
  /** Nitro meter gained per second while drifting (1.0 = full meter). */
  drift_charge_rate: 0.17,
  /** Nitro meter fraction that must be reached before exiting the automatic drift triggers a boost. */
  drift_boost_threshold: 0.3,

  /** Multi-stage drift boost thresholds (Tier 1 Mini, Tier 2 Super, Tier 3 Hyper). */
  drift_tier_1_threshold: 0.3,
  drift_tier_2_threshold: 0.65,
  drift_tier_3_threshold: 0.95,

  /** Nitro boost strengths per tier (fraction above top speed). */
  nitro_tier_1_strength: 0.22,
  nitro_tier_2_strength: 0.34,
  nitro_tier_3_strength: 0.48,

  /** Nitro boost durations per tier in seconds. */
  nitro_tier_1_duration: 1.0,
  nitro_tier_2_duration: 1.4,
  nitro_tier_3_duration: 2.0,

  /** Legacy / base nitro strength (for calculations expecting base value). */
  nitro_strength: 0.44,
  /** Acceleration multiplier while nitro is active. */
  nitro_acceleration_multiplier: 2.0,
  /** Length of a full-meter nitro boost in seconds. */
  nitro_duration: 2.4,
  /** Seconds after a boost ends before the drift meter starts charging again. */
  nitro_cooldown: 0.65,

  /** Micro-hop vertical impulse when initiating drift (CTR/Mario Kart hop feel). */
  drift_hop_impulse: 1.8,

  /** Manual nitro activation forward-speed kick (world units / s). Moderate to keep steering controllable. */
  manual_boost_speed: 62,
  /** Boost pad top-speed bonus as a fraction of the kart's own top speed (relative, so pads stay fair at every pace tier). */
  manual_boost_strength: 0.3,
  /** Duration of a default manual nitro surge in seconds. */
  manual_boost_duration: 1.7,

  /** Suspension tilt and roll coefficients. */
  body_pitch_accel: 0.0035,
  body_pitch_brake: 0.007,
  body_roll_steer: 0.12,
  body_roll_drift: 0.18,

  /**
   * RESERVED. Steering/rotation authority while airborne. The first level has no
   * jumps or ramps yet, so this value is currently unused. Kept for future levels.
   */
  air_control: 0,

  /** Speed multiplier while the kart is on the grass shoulder beyond the road. */
  offroad_speed_multiplier: 0.68,
  /** Extra drag (per second) while on the grass shoulder. */
  offroad_drag: 0.65,

  /** Bounciness when the kart hits a barrier (0 = dead stop, 1 = perfect bounce). */
  wall_restitution: 0.04,
  /** Speed lost on first contact with a barrier, per unit of impact speed (capped at 30 %). */
  wall_impact_loss: 0.008,
  /** Extra drag per second while leaning on a barrier. */
  wall_scrape_drag: 0.35,
  /** How quickly a barrier turns the kart's nose along the track (1/second). */
  wall_guide_rate: 4.2,
  /** Impact speed above which a collision sound is played. */
  collision_sound_speed: 7.5,

  /** Suspension: spring stiffness (1/s^2). Higher = the body settles faster after a bump. */
  suspension_stiffness: 140,
  /** Suspension: damping ratio (0..1+). Higher = fewer oscillations after a bump. */
  suspension_damping: 0.62,
  /** Vertical impulse given to the body when crossing a kerb or hitting a bump (world units/s). */
  kerb_bump_impulse: 0.85,
  /** Vertical noise impulse per second while driving on the grass shoulder. */
  offroad_bump_rate: 2.6,
  /** Body pitch per unit of forward acceleration (radians per unit/s^2). */
  suspension_pitch_gain: 0.0042,
  /** Body roll per unit of lateral acceleration (radians per unit/s^2). */
  suspension_roll_gain: 0.0018,
  /** Largest body roll from cornering (radians, about 5 degrees). */
  suspension_max_roll: 0.085,
  /** Seconds before the same crash can cost speed again (a hit is one penalty, not one per frame). */
  obstacle_hit_cooldown: 0.6,
  /** Share of speed kept after hitting an obstacle head-on (lower = harder penalty). */
  obstacle_speed_retention: 0.7,
  /** Half-width of the kart's collision footprint, used to keep it off barriers. */
  collision_half_width: 1.1,
  /** Height offset of the kart body above the track surface. */
  ride_height: 0.4,
} as const;

export type VehicleSettings = typeof VEHICLE_SETTINGS;
