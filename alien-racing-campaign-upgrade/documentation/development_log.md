# ALIEN RACING - Development Log

## Environment finding (Stage 0)
- Requested stack: Godot 4 (GDScript), Android APK export.
- Found in this workspace: Node 20, npm 10, git 2.39. **Not found:** Godot, Java/JDK, Android SDK, adb, any Android device.
- Consequence: **no APK was built or installed.** Godot/APK work is blocked by the environment, not by a code issue.
- Delivered instead: a playable web build (React + Vite + Tailwind + Three.js) that runs in the Android Chrome browser. It implements the Level 1 gameplay spec (kart controller, drift/nitro, track, laps, recovery, HUD, touch controls, audio) with the same modular responsibilities.
- Path to a real APK (recommended next step): wrap `dist/index.html` with Capacitor or a TWA, or port to Godot 4 once the Android SDK is available.

## Stage status
| Stage | Status |
|---|---|
| 0 Android build validation | Not done - no Android SDK/JDK/device in this environment |
| 1 Grey-box driving | Implemented in web build (kart, drift, nitro, camera, touch, recovery) |
| 2 Circuit, laps, restart | Implemented (3 laps, checkpoints, best lap in localStorage, restart) |
| 3 Character & visuals | Partially: procedural alien driver and kart, decor and landmarks |
| 4 Effects & audio polish | Partially: particles, synthesized engine/drift/nitro/impact sounds |
| 5 Optimisation & final | Not done - needs real-device profiling |

## Testing performed
- `npm run build`: passes (single-file `dist/index.html`, about 780 kB, 211 kB gzip).
- `tsc --noEmit`: passes with strict mode.
- `tests/browser_smoke_test.py` (headless Chromium, software WebGL, phone-landscape viewport):
  - PASS: menu visible, countdown starts, race starts and lap timer runs, RESTART works without reload, no JavaScript console errors.
  - INCONCLUSIVE: drift/nitro checks. The race had only just reached GO when the drift was applied; the kart was at 26 km/h, below the 65 km/h drift threshold. Test timing needs polling, not fixed sleeps.
  - Software-GL frame rate about 11 FPS. This is **not** representative of an Android phone.
- Lap detection, physics and recovery have **not** yet been verified by automated tests. Only manual reasoning and code review so far.

## Observations
- The simulation runs at a fixed 60 Hz. The frame-time clamp was raised to 0.1 s with up to 6 substeps, so a slow device runs closer to real time instead of slow motion. This change has not been re-tested.
- Headless screenshot shows the track, alien-decor landmarks, kart and HUD rendering correctly.
- Emoji glyphs (mute button) may not render on some systems; a text label is safer.

## Known problems
- No Android APK has been produced or installed.
- Drift/nitro in-browser behaviour is not yet confirmed by an automated test.
- Track elevation over the grass shoulder can show a gap underneath on raised sections (visual only).
- The air-control value is reserved; there are no jumps yet.
- The overturned-recovery check exists but cannot trigger yet, because the kart is kinematic on the track.

## Next steps
1. Fix the drift test with polling until speed > 80 km/h.
2. Add a pure-logic test for `LapTracker` (forward laps count, backward crossing does not, skipping a checkpoint does not).
3. Build the Android wrapper and test on a real device.
4. Stage 1 review with the developer before proceeding.

## Update: kart, driver and obstacles
- Kart rebuilt with rounded hull, cyan nose and headlights, fenders, cockpit rim and glass bubble, rear wing with endplates, spoked wheels and a gem crest.
- Alien driver rebuilt: egg-shaped head, large eyes whose pupils follow the turn, goggles, antennae with glowing tips, a grin, gloved hands and boots. Torso leans into turns and drifts; the head turns into corners; victory pose unchanged.
- Obstacles added (`src/game/track/obstacles.ts`): 11 solid alien boulders and crystal pillars at lateral offsets of at most 6 units, so a clear racing line always exists. Hits push the kart out, bounce it and cost speed (`obstacle_restitution`, `obstacle_speed_retention` in `vehicleSettings.ts`). These are bumpers, not traps.
- Tests: 30/30 unit tests pass. The browser smoke test could not be run in this session because the Chromium system libraries could not be downloaded, so the new visuals have NOT been checked in a browser or on a phone.

## Update: characters, city, race map, fair rival
- Characters: rigged CC0 bodies with IK driving, blinking, gaze, brows and mouth. Used in the race, menu and opening film.
- City: townhouse avenue, glass towers, traffic, trees and people. A skyline also stands behind the track.
- Race map: circuit, both racers, rocks and crates, boost pads, finish line, HEAD BOOST trap.
- Rival: uses the player's acceleration curve, really collides with rocks and crates, eases off when level or ahead, never exceeds his top speed.
- Collisions: barriers and rocks now glance the kart off. Before, touching a barrier removed 8 % of the speed every frame.
- Rocks, barriers, kerbs, road, signs, gantries and plants replaced.
- Balance simulation (40 races each, no nitro or HEAD BOOST tactics): beginner wins 10, average 35, good 40.
- Not tested: any real phone, sound by ear, long sessions.


## Update: Stage 1 campaign (Robot Territory)
- Six playable races: solo 2-lap tutorial, four qualifiers with 4-5 distinct AI aliens each, and the R0-Z1K boss race.
- 8 unique opponents, 7 vehicle categories (procedural models in src/game/vehicle/alienVehicles.ts), per-opponent stats.
- Campaign hub: race map with lock/clear/stars, garage (Tech upgrades + cosmetic shop), pilots, settings.
- Save in localStorage; upgrades and cosmetics alter real gameplay / visuals.
- Mine hits now launch the kart into one full barrel roll with sparks; shield still blocks them.
- Tests: campaign logic 113/113, PowerGate rules 43/43, physics/powerup 22/22, legacy unit 46/46, campaign browser 24/24, all with 0 JS errors in headless Chromium (software GL).
- Not tested: real Android device, real touch feel for new hub screens, frame rate on phone.
- No Android APK was built: this environment has no Godot/JDK/Android SDK.
