# Development log

## Stage 0 — Android build validation

Minimal Godot 4.4.1 project, Compatibility renderer, landscape orientation and an Android debug export preset. The screen is intentionally limited to a touch counter: driving begins only after this stage is reviewed.

## Reserved for later — not implemented

Physical trap construction; a foot-running alien; additional species and planets; AI opponents; power-ups; championships; boss races; unlockable vehicles; character progression; and online multiplayer. These are future possibilities, not present features.

### Build and validation record

- Godot: 4.4.1.stable.official.49a5bc7b6, Compatibility renderer.
- Export: Android debug APK, prebuilt Godot template, JDK 17, Android build-tools 34.0.0; package `org.example.alienracing`, minimum Android API 21, target API 34, ARM64 and ARMv7.
- The APK was generated and its Android v1/v2/v3 signatures were verified. The package metadata and included ARM architectures were inspected.
- The scene was run headlessly, and an automated test loaded it, checked the project settings, and emitted two button-press signals. This is not a touchscreen test.
- `adb devices -l` returned no connected Android devices. Installation, opening the APK on Android, actual touchscreen behavior, screen rotation, audio, memory use and on-device performance remain untested.
- An initial export failed because the signing tool found the system's older Java runtime instead of JDK 17. Prepending the JDK 17 `bin` directory to `PATH` resolved the signing failure. The APK is signed with a locally generated **debug** key, not a production key.
- The normal Godot 4.4 documentation lists NDK and CMake in the full SDK setup. They were not installed here; the prebuilt-template export above did not require them. A custom/Gradle build may need the full setup.

### Next gate

Install and open this APK on the developer's Android phone, check landscape and the tap counter, and report the result. Only then proceed to the grey-box driving prototype after feedback.

## Stage 1 — browser grey-box driving test

At the developer's request, the next test is a Godot 4.4.1 single-threaded web export. The minimal vehicle, driving controls, track mesh and barriers are generated in code. Handling parameters are centralized in a resource. The Android Stage 0 APK remains unchanged; no Stage 1 Android APK was generated for this web-focused test.

Headless tests exercised acceleration, simulated simultaneous steering and drift, independent release, braking and fall recovery. Raycasts sampled both boundaries at 20 positions. A test-only steering heuristic completed the loop without recovery. Chromium with software WebGL was exercised at desktop and emulated landscape-mobile sizes; this is not a physical-device performance test or a judgement of handling quality. Actual Android-browser controls, 30 FPS performance, compatibility and driving feel still need the developer's feedback.

The circuit is a Stage 1 test loop only. Checkpoints, lap timing, a final alien character/kart, final scenery, nitro and audio have not been implemented. Do not proceed to the next stage without feedback.

## Stage 2 — three-lap browser circuit

The developer approved upgrading the web prototype. Kept the established handling resource and expanded the circuit with varied bends, a checkered finish and simple wayfinding markers. Added a countdown, ordered directional checkpoints, a three-lap race, current/previous/best lap and total timers, browser-local best-lap saving, a results screen and restart. Recovery teleports are explicitly excluded from checkpoint crossings. Elevation changes are deferred; the track remains flat.

Headless tests checked forward checkpoint order, reverse and skipped finish rejection, recovery teleport rejection, countdown, all three laps, best-time reload and restart. A separate test-only steering heuristic drove the entire race without recovery. Chromium automation also completed three laps, restarted from the result screen and reloaded the saved best lap; desktop and emulated mobile-viewport tests covered driving controls. These are not physical-device tests or a human evaluation of driving quality.

The earlier Stage 0 Android APK remains unchanged. This delivery is the web build; no new Android APK was generated. Final alien character and kart art, final environment, nitro, audio, opponents and on-device performance validation remain for later stages and feedback.


## Stage 3 — Pip and the alien planet

Introduced an original procedurally built alien driver, kart with animated wheels and steering, driver lean and victory pose, planet scenery, speed display and closer camera. Existing driving and three-lap race mechanics retained; nitro, opponents and sound are not included.

Six Godot headless tests and desktop/mobile-viewport browser automation passed; browser automation completed all three laps and checked restart and best-lap persistence. An Android debug APK was exported and its signature verified, but was not installed or tested on physical hardware. No physical Android FPS measurement is available. Automated Chromium software rendering ran slowly in a mobile viewport; this is not a measurement of real-phone performance. Await developer review before further stages.


## Stage 4 — character, kart and obstacles

Pip has a racing backpack and an animated wobble on impact; the kart has extra bumper, fins and tail lamps. Five animated crystals alternate across the circuit, leaving room to steer around them. A hit reduces speed and provides a visible message, with a cooldown to prevent rapid repeat hits. Existing controls and race/checkpoint rules are retained.

Seven headless tests passed including obstacle gating, slowdown, cooldown and avoidance; browser automation passed desktop controls, mobile viewport multitouch, three laps, restart and best-lap reload. These checks do not replace a physical-device test. The signed debug APK was exported and signature verified, not installed or tested on an Android phone. No physical FPS measurement. A previous concurrent web test showed intermittent best-lap persistence mismatch and remains a follow-up concern.


## Stage 5 — initial reference-inspired visuals

Inspected the user-supplied playable site and documented observed systems in `reference_adaptation.md`. Built a procedural Earth racer, colourful kart and neon circuit palette inspired by the reference, without importing its assets. This is only the first visual interpretation, not a complete adaptation. The prior three-lap race and crystal hazards remain; campaign, cinematic, two-lap tutorial, garage, rivals, boss and powers remain unimplemented.

Seven headless tests passed. Sequential desktop/mobile-viewport browser automation passed the race and controls tests after an orphaned software-rendering browser was stopped; under resource contention earlier attempts timed out. Android debug export and signature verification succeeded; no physical Android device installation, gameplay or performance test was available.
