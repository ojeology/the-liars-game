# ALIEN RACING — Level 1: Velora Springs Circuit

An original arcade kart racer: one alien driver (**Zib**), one kart (**Velora Mk.I**), one closed circuit on
planet Velora, three laps, drifting, nitro and touchscreen controls.

## What this repository contains — and what it does not

This repository is a **browser prototype** (React + TypeScript + Three.js). It is the playable reference for the
Level 1 driving feel, circuit layout, drift/nitro rules and control layout.

It is **not** the Godot project and it contains **no Android APK**.

| Brief stage | Required deliverable | Status |
| --- | --- | --- |
| 0 — Project and Android build validation | Godot project, empty test APK, build notes | **Not done.** The environment used for this delivery has no Godot editor, no JDK and no Android SDK (checked, see `documentation/development_log.md`). It has to be run on the developer's machine — steps are listed below. |
| 1 — Grey-box driving prototype | Driving feel, camera, touch, recovery | Implemented here as a full-visual web build; **awaits developer review** |
| 2 — Complete racing circuit | Circuit, checkpoints, 3 laps, timing, restart | Implemented here; **awaits developer review** |
| 3 — Character and visual identity | Alien character, kart, environment | Implemented here (procedural, primitive-based models); **awaits developer review** |
| 4 — Nitro, effects and audio polish | Drift/nitro effects, sounds, camera response | Implemented here; sound is synthesized but **has not been listened to** |
| 5 — Android performance and final APK | Device-tested APK | **Not done.** No APK exists and nothing has been tested on an Android device. |

Stages were implemented together in this prototype because the Godot stage gates could not be run in this
environment. Each gate still needs the developer's feedback before the work is ported to Godot.

## Run it

```bash
npm install
npm run dev        # local dev server
npm run build      # produces a single self-contained file: dist/index.html
```

Open `dist/index.html` in a browser. For a phone test, serve the folder over HTTP
(`npx vite preview`), open the URL in Chrome on the phone and hold it in landscape.

## Test it

```bash
# 1. Headless logic simulation (track geometry, bot races, lap validation, stuck recovery)
npx esbuild scripts/sim-test.ts --bundle --platform=node --format=cjs --outfile=/tmp/sim-test.cjs && node /tmp/sim-test.cjs

# 2. Headless browser smoke test with screenshots (needs Chromium; see the header of the script)
npm run build && NODE_PATH=/tmp/pw/node_modules node scripts/browser-check.cjs .shots
```

Both scripts exit with a non-zero code if a check fails. Latest results are recorded in
`documentation/development_log.md`.

## Project layout

```
src/
  game/            simulation and presentation (no React)
    vehicleSettings.ts   all handling values in one object
    track.ts             circuit spline, road/barrier meshes, checkpoints, surface queries
    physics.ts           arcade kart controller (acceleration, grip, drift, nitro, walls, air)
    race.ts              3-lap race state machine with checkpoint-ordered lap validation
    input.ts             keyboard + multi-touch input
    camera.ts            third-person chase camera
    kartModel.ts         kart and alien driver (procedural) and their animation
    environment.ts       planet Velora: sky, terrain, vegetation, landmarks
    effects.ts           drift sparks, nitro trail, dust
    audio.ts             synthesized engine / drift / nitro / impact / UI sounds
    Game.ts              owns the renderer, the loop and the race flow
  components/      React UI: HUD, touch controls, screens, error boundary
scripts/           the two test scripts described above
documentation/     development log, controls, vehicle settings, asset licences
```

## Godot Stage 0 — to be run on the developer's machine

These steps were **not executed here**. They are the sequence to follow; confirm details against the
"Exporting for Android" page of the Godot documentation for the version you install.

1. Install the current Godot 4 stable editor from godotengine.org/download and check `godot --version`.
   Which build is "current stable" was not confirmed during this work.
2. Create the project: renderer **Compatibility**; Display → Window → Handheld → Orientation
   `sensor_landscape`; create the folder structure from the brief; `git init` and make the first commit
   (`chore: initialize Alien Racing Godot project`).
3. Install the export templates for that exact editor version (Editor → Manage Export Templates).
4. Android requirements, per the Godot documentation: OpenJDK 17 (recommended) and an Android SDK with
   platform-tools, build-tools, a platform package, command-line tools, NDK and CMake — the documentation
   lists the exact versions per Godot release. Newer editors can also download the SDKs for you
   (Project → Setup Android Build…).
5. In Editor → Editor Settings → Export → Android set the Java SDK path and the Android SDK path
   (the folder that contains `platform-tools/adb`).
6. Add an Android export preset (Project → Export), then build and install the empty test app:
   ```bash
   godot --headless --export-debug "Android" alien-racing-stage0.apk
   adb install -r alien-racing-stage0.apk
   adb shell am start -n <your.package.name>/com.godot.game.GodotApp
   adb logcat -s godot
   ```
7. Record what actually happened — installed or not, launched or not, frame rate on the phone — and commit
   (`build: validate Android APK export`). Stage 1 starts only after this works.

## Porting notes

The handling values in `src/game/vehicleSettings.ts` map one-to-one onto the `VehicleSettings` resource
described in the brief (see `documentation/vehicle_settings.md`). The circuit control points are the
`CONTROL_POINTS` list in `src/game/track.ts`; the lap validation rules are in `src/game/race.ts`.

## Reserved for later — not implemented

Physical trap construction, the foot-running alien racer, further alien species, additional planets,
AI opponents, power-ups, championships, boss races, unlockables, progression and online multiplayer.
