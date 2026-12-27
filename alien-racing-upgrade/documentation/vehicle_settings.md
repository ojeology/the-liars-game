# Vehicle settings

All handling values live in `src/game/vehicleSettings.ts` (`VEHICLE_SETTINGS`). Units: distance in world units
(1 unit is about 1 metre), time in seconds, angles in radians. Change a value there and nothing else needs
editing. These names map directly onto the `VehicleSettings` resource described in the brief.

| Setting | Value | What it controls |
| --- | --- | --- |
| `maximum_speed` | 42 | Top speed on a straight, units per second. |
| `acceleration` | 26 | Forward acceleration from rest; tapers to zero as top speed is approached. |
| `braking_strength` | 48 | Deceleration while braking. |
| `steering_strength` | 1.55 | Maximum yaw rate at full speed with full steering. |
| `steering_response` | 7 | How quickly steering eases toward the pressed direction. Lower feels smoother, higher feels sharper. |
| `normal_grip` | 12 | How strongly sideways slide is removed in normal driving. Higher is grippier. |
| `drift_grip` | 4.5 | Sideways grip while drifting. Lower gives a wider slide. |
| `normal_scrub` | 0.03 | Fraction of cornering slide that becomes speed loss in normal driving. |
| `drift_scrub` | 0.05 | Fraction of slide that becomes speed loss while drifting. Raise it to make drifts cost more speed. |
| `drift_charge_rate` | 0.5 | Nitro meter fill per second at full steering and speed. |
| `drift_minimum_speed` | 14 | Minimum forward speed to start a drift. |
| `nitro_strength` | 1.45 | Multiplier on top speed while boosting (42 × 1.45 = about 61). |
| `nitro_duration` | 1.8 | Boost length in seconds when the meter is completely full. A partly filled meter gives a shorter boost. |
| `nitro_cooldown` | 0.5 | Seconds after a boost ends before nitro can be fired again. |
| `nitro_min_charge` | 0.3 | Minimum meter charge needed to fire nitro. |
| `air_control` | 0.35 | Steering authority while airborne (1 = full). |
| `drift_steer_multiplier` | 1.45 | Extra yaw authority while drifting. |
| `drift_entry_kick` | 5 | Sideways nudge when a drift starts, so the rear steps out immediately. |
| `reverse_speed` | 11 | Reverse speed while the brake is held at a standstill. |
| `boost_decay` | 1.1 | How quickly speed above normal top speed falls back after a boost. |
| `wall_friction` | 0.8 | Speed kept on the hardest wall impact (lighter touches lose less). |
| `wall_restitution` | 0.25 | Bounce off a wall on first contact (0 = sticky, 1 = elastic). |

## Values measured with these settings

From the headless simulation (`scripts/sim-test.ts`):

- Top speed 42.0 u/s without nitro, 57 u/s observed under nitro.
- A full drifting lap is about 5 seconds faster than a lap without drifting (31.6 s against 36.9 s for the test drivers).
- The tightest corners that can be driven without touching a barrier are the final turn (radius about 19 u)
  and the hairpin (about 24 u).

## Tuning notes

- To make drifting easier, lower `drift_minimum_speed` or raise `drift_grip`.
- To make drifts more spectacular, lower `drift_grip` or raise `drift_steer_multiplier`; check that the kart
  still recovers when the drift button is released.
- To make nitro feel stronger, raise `nitro_strength` or `nitro_duration`.
