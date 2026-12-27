/**
 * ALIEN RACING - race, recovery, track features and camera tuning.
 * Kept separate from the handling values in vehicleSettings.ts.
 */
export const RACE_SETTINGS = {
  /** Number of laps in the first race. */
  total_laps: 3,
  /** Seconds of countdown before GO. */
  countdown_seconds: 3,
  /** Sample index offset behind the finish line used for the starting grid. */
  grid_offset_samples: 15,
  /** localStorage key used to persist the best lap time. */
  best_lap_storage_key: 'alienRacing.level1.bestLapMs',
} as const;

/**
 * The alien rival. He uses the player's own acceleration curve and a lower top speed, and he
 * can only slow down for the player (ease_off), never speed up beyond his own limits.
 */
export const RIVAL_SETTINGS = {
  /** Scripted start cheat: seconds of Volt Surge and target surge speed. */
  cheat_seconds: 2.15,
  cheat_speed: 42,
  /** Top speed in world units / second. The player's natural top speed is about 50. */
  top_speed: 44.5,
  /** Sideways grip budget for corner speeds (world units / s^2). */
  corner_grip: 50,
  /** Chance of spotting a rock or crate ahead and steering around it. */
  obstacle_awareness: 0.92,
  /** After this many clean obstacles he has one lapse and misses the next rock or crate. */
  max_clean_obstacles: 13,
  /** Share of speed he keeps when he crashes, and how long he spins. */
  crash_speed_kept: 0.25,
  crash_seconds: 1.1,
  /**
   * His lead (world units, negative = behind the player) where he starts to ease off, and
   * where he eases fully. Starting slightly behind keeps ordinary races close and winnable.
   */
  ease_off_from: -12,
  ease_off_full: 34,
  /** Speed multiplier at full ease-off. */
  ease_off_strength: 0.75,
} as const;

export const RECOVERY_SETTINGS = {
  /** Speed (units/s) below which the kart counts as "stuck" while driving. */
  stuck_speed: 1.5,
  /** Seconds stuck (while not braking) before automatic recovery. */
  stuck_time: 2.5,
  /** Seconds the kart may stay upside-down before automatic recovery. */
  overturned_time: 0.9,
  /** Recovery points are taken from at least this many seconds in the past. */
  recovery_history_delay: 1.2,
  /** How often (seconds) a healthy recovery point is recorded. */
  recovery_sample_interval: 0.4,
  /** Duration of the fade to black used during a recovery (each half). */
  fade_duration: 0.25,
} as const;

export type CameraMode = 'normal' | 'close' | 'far';

export const CAMERA_MODES: Record<CameraMode, { distance: number; height: number; fov: number }> = {
  close: { distance: 4.4, height: 2.3, fov: 64 },
  normal: { distance: 5.6, height: 2.7, fov: 60 },
  far: { distance: 8.4, height: 3.7, fov: 58 },
};

export const CAMERA_SETTINGS = {
  /** Default distance behind the kart at standstill. */
  follow_distance: 5.8,
  /** Extra distance added at top speed. */
  follow_distance_speed_bonus: 0.9,
  /** Extra distance added while nitro is active. */
  follow_distance_nitro_bonus: 1.0,
  /** Camera height above the kart's ground position. */
  height: 2.4,
  /** How far ahead of the kart the camera looks. */
  look_ahead: 4,
  /** Position smoothing (higher = tighter follow). */
  position_response: 9,
  /** Rotation smoothing while driving normally. */
  rotation_response: 5.5,
  /** Rotation smoothing while drifting (camera lags for a more cinematic slide). */
  drift_rotation_response: 2.8,
  /** Field of view at standstill (degrees). */
  base_fov: 62,
  /** Extra FOV at top speed. */
  speed_fov: 6,
  /** Extra FOV while nitro is active. */
  nitro_fov: 11,
  /** Minimum distance the camera keeps from the barrier line. */
  barrier_margin: 0.6,
} as const;

/** Sample indices where hyper-drive speed boost pads are placed on the track. */
export const BOOST_PAD_SAMPLES: readonly number[] = [220, 530, 760];

/** Sharp corners where animated holographic neon chevron arrows are placed. */
export const CHEVRON_CORNER_SAMPLES: ReadonlyArray<{ sample: number; side: 'left' | 'right'; count: number }> = [
  { sample: 240, side: 'left', count: 3 }, // Long sweeper mid-apex
  { sample: 440, side: 'left', count: 4 }, // Tight hairpin apex
  { sample: 615, side: 'right', count: 3 }, // Infield chicane
  { sample: 820, side: 'left', count: 3 }, // Western turn back to grid
];
