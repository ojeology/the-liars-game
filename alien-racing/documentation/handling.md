# Stage 1 vehicle tuning

All primary handling values live in `resources/vehicle_settings/default.tres`, with exported definitions in `scripts/vehicle/vehicle_settings.gd`.

| Setting | Default | Meaning |
|---|---:|---|
| maximum_speed | 22 | Target forward speed in metres per second. |
| acceleration | 8 | Rate at which the target speed increases. |
| braking_strength | 21 | Rate at which braking reduces target speed. |
| steering_strength | 1.8 | Maximum angular steering rate in radians per second. |
| steering_response | 7 | How rapidly steering reaches the requested input. |
| normal_grip | 8 | How rapidly horizontal velocity aligns with the kart's heading. |
| drift_grip | 2.3 | Lower alignment rate while drifting, allowing a controlled slide. |
| drift_minimum_speed | 5 | Minimum target speed for drifting, in metres per second. |
| air_control | 0.25 | Fraction of ground steering while airborne. |
| stuck_seconds | 4 | Duration of unintended near-stationary movement before recovery. |

These are starting values for playtesting, not final handling. Nitro settings are deliberately deferred to the later nitro stage.
