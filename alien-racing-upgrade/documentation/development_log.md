# Alien Racing — Development Log

## Entry 0 — Stage 0: environment inspection and Android build validation

Measured in the environment used for this delivery:

| Item | Result |
| --- | --- |
| Node / npm | v20.20.2 / 10.8.2 — available |
| Git | 2.39.5 — available |
| Godot editor | **not installed** (no `godot` binary) |
| Java (JDK) | **not installed** (`java: command not found`) |
| Android SDK | **not installed** (`ANDROID_HOME` unset; no `adb`, `sdkmanager`, `apksigner`) |
| Machine | Linux x86_64, 2 cores, about 2 GB RAM |

**Outcome.** No Godot project could be created or opened and no APK could be built, installed or run.

Stage 0 deliverables:

- Project files (Godot): **not produced.**
- Test APK: **not produced.**
- Build instructions: written in `README.md` under "Godot Stage 0". They were **not executed**.
- Known problems: the toolchain above is absent in this environment.

The Android export requirements (OpenJDK 17, Android SDK components, export templates, editor paths) were
read from the Godot documentation page "Exporting for Android"; they were not confirmed by running an export.
The current stable Godot version was not confirmed either.

## Entry 1 — Level 1 web driving prototype

**Decision.** With no Godot toolchain available, the Level 1 driving specification was built as a browser
prototype so that driving feel, circuit layout, race rules and control layout can be evaluated on a phone in
Chrome while the Godot toolchain is being set up. It is a reference for the port, not a replacement for it.

### Implemented

- **Arcade kart controller** (`src/game/physics.ts`): automatic acceleration, eased steering, braking with
  slow reverse, grip with momentum-preserving cornering, drifting, nitro charge and boost, wall impacts,
  small crest jumps with reduced air control. All handling values are in `src/game/vehicleSettings.ts`.
- **Circuit** (`src/game/track.ts`): closed 1253 u loop — start straight, long sweeping right, S-curves,
  climb, tight hairpin with a crest, downhill, long left sweeper, final esses. 14 u wide road, cream/orange
  rumble strips, continuous barriers, checkered start/finish line under a start gate, three ring arches.
- **Race system** (`src/game/race.ts`): 3-second countdown, three laps, current/previous/best/total times,
  checkpoint-ordered lap validation, best lap saved in `localStorage`, restart and menu.
- **Recovery**: stationary for more than 3 seconds while racing returns the kart to the centre of the nearest
  track point, facing along the track, with a short screen flash.
- **Character and kart** (`src/game/kartModel.ts`): alien driver "Zib" (tall head, antennae, large eyes,
  goggles, scarf) in the "Velora Mk.I" kart. Steering, body lean, drift lean, wheel spin and steering,
  victory pose, exhaust flames.
- **Environment** (`src/game/environment.ts`): planet Velora — teal sky, gas giant and moon, four visually
  distinct track sections (Crystal Gardens, Fungal Vale, Rust Spires, Skybound Reach) using instanced meshes.
- **Camera** (`src/game/camera.ts`): smoothed third-person chase camera that widens with speed and nitro,
  stays above the road surface, swoops in during the countdown and orbits on the menu and results.
- **Touch controls** (`src/components/TouchControls.tsx`): LEFT, RIGHT, DRIFT, BRAKE, plus NITRO; multi-touch.
- **HUD and screens**: lap counter, timers, speed, nitro meter, toasts, wrong-way warning, start screen,
  results screen, rotate notice, error panel.
- **Audio** (`src/game/audio.ts`): synthesized engine (pitch follows speed), drift, nitro, wall impact,
  UI clicks, countdown and lap cues. Mute toggle.

### Tests actually run

**1. Production build** — `npm run build` passes. Output is one file, `dist/index.html` (816 kB, 221 kB gzipped).

**2. Headless logic simulation** — `scripts/sim-test.ts`, Node, fixed 60 Hz step, using the real track,
kart and race code. Result: **33 checks, 33 passed, 0 failed.**

- Circuit: length 1253 u; steepest slope 22.1%; closest non-adjacent sections 68 u apart.
  Sharpest corners: final turn (radius about 19 u), hairpin (about 24 u), S-curves (about 26 u).
- Grip-driving bot: laps 38.77 / 36.87 / 36.87 s, 0 wall contacts, 0 recoveries, top speed 42.0 u/s.
- Drift-and-nitro bot: laps 34.38 / 31.67 / 31.58 s, **6 wall contacts over 3 laps**, 0 recoveries,
  top speed 57.0 u/s under boost. Drifting is faster than gripping, which is the intended reward.
- Lap validation: reversing across the line never counts a lap; skipping a checkpoint and then crossing
  does not count; a full in-order lap counts exactly once; the best lap is stored.
- Stuck recovery: nose-first against a barrier the kart is held inside the wall, the stationary timer passes
  3 seconds, and recovery puts the kart on the centre line, at rest, facing along the track, on the surface.

**3. Headless browser smoke test** — `scripts/browser-check.cjs`, Chromium with software WebGL, running the
real production build. Result: **18 checks, 18 passed, 0 failed, 0 console errors, 0 page errors.**

- Flow exercised: menu → countdown → racing → drift → nitro → finish (3 laps) → race again → second race → main menu.
- Best lap persisted to `localStorage` (36.85 s in that run) and appears on the start screen afterwards.
- Drift-and-nitro bot inside the browser build: meter reached 1.00, 6 boosts, 57.0 u/s under boost,
  peak slide 8.5 u/s.
- Two-finger touch (RIGHT + DRIFT) on a phone-sized landscape viewport; releasing ends the drift;
  no page overflow; a portrait viewport shows the rotate notice.
- The last rendered chase-view frame measured **68 draw calls and 38,144 triangles**.

### Bugs found by these tests and fixed

1. Speed could inflate far beyond the nitro top speed during a large slide (the slide-to-forward
   redirect divided by forward speed). Replaced with the exact momentum-preserving form.
2. Wall contact removed speed every frame, so a shallow brush ground the kart to a halt. The penalty now
   applies once on impact; continued contact adds only light drag.
3. The stationary timer counted the countdown, which would have "recovered" the kart at the moment of "GO".
4. The road, shoulders and barriers were invisible: the triangle winding pointed their front faces down.
5. The first chicane was sharper than the intended tight corner and forced even a careful driver into the wall.
   It was redrawn as flowing esses.
6. The floating stones were never drawn (instance count stayed at zero).
7. Drift sparks used a fixed road height and were underground on the elevated section.

### Not tested — known limitations

- **No Android device, no APK, no Godot.** Frame rate on a real phone is unknown. The headless software
  renderer ran at about 1–4 fps at 1280×720, which says nothing about real GPU performance.
- **Sound has not been listened to.** It ran without errors in the headless browser, that is all.
- **Drift feel has not been evaluated by a person.** It was tuned against bots. The drifting bot still
  touches a barrier about twice per lap (inside wall of the S-curves, outside wall of the hairpin).
- **Touch was exercised with synthetic touch events**, not real fingers. Button size and comfort on real
  phones are unverified.
- **Visuals were checked on 16 headless screenshots** (desktop and phone-sized landscape), not on a device.
- Memory use over long sessions was not measured.
- Barriers are continuous, so the kart cannot leave the road, and this physics model has no rollover.
  The only recovery trigger in practice is "stationary for 3 seconds".
- The grid sits 19 u before the line, so lap 1's time includes that short run. Lap 1 is slower because
  the kart starts from rest.

### Not implemented in this prototype

Godot project and Android APK (Stage 0 and 5 deliverables); everything in the reserved list below.

### Reserved for future development — recorded, not implemented

- **A. Physical trap construction** — a leading racer sacrifices speed to place a hidden tripwire.
- **B. Foot-running alien racer** — competes without a kart using running speed, jumps and special moves.
- **C. Other alien species** with different movement styles, abilities and vehicles.
- **D. Additional planets** — alien jungles, volcanic, frozen, alien cities, floating islands, underwater.
- **E. Additional racing systems** — AI opponents, power-ups, championships, boss races, unlockable
  vehicles, character progression, online multiplayer.

## What is required before Stage 1 in Godot

1. Run Stage 0 on a machine with Godot 4, OpenJDK 17 and the Android SDK (see `README.md`).
2. Confirm the empty test APK installs and opens on the developer's phone and note the frame rate.
3. Review this prototype on the phone: is the kart enjoyable to drive, is the circuit readable, are the
   buttons comfortable? Feed that back before the controller is ported.
