# Alien Racing — Stage 2 web circuit test

The three-lap web test builds on the Stage 1 handling. It includes a closed grey-box circuit with varied bends, track barriers and markers, a start/finish line, a countdown, ordered directional checkpoints, lap timing, a locally saved best lap, automatic recovery and restart. The kart and scenery are still placeholders; the original alien character, final art, nitro, opponents and sound are not implemented yet.

## Play

Open the published `web/` folder using an HTTP(S) server and a WebGL 2-capable browser. Turn a phone sideways. The first load downloads approximately 42 MiB of WebAssembly.

- Tap **TAP TO DRIVE**. A three-second countdown starts the race, and acceleration is automatic.
- Hold **LEFT** or **RIGHT** to steer; hold **DRIFT** with a steering button to slide. Hold **BRAKE** to slow down.
- **RECOVER** returns to a nearby safe position. **RESTART** begins the three-lap race again; your best lap remains saved locally in the browser.
- Desktop: Enter starts; arrows or A/D steer; Down or S brakes; Shift or Space drifts; R recovers; T restarts.

Best times are stored on the current browser/device only and may be lost if browser data is cleared. A fresh browser or private browsing session has separate storage.

## Source and web export

Use Godot **4.4.1 stable** with matching export templates. The web build uses the Compatibility renderer, no engine threads and no GDExtensions. Import the project, export, then apply the version-specific pack filename to prevent an older cached game pack from loading:

```sh
godot --headless --path . --editor --quit
godot --headless --path . --export-release "Web" web/index.html
python3 tools/finalize_web_export.py
```

Serve the resulting files over HTTP; opening `index.html` directly from disk is not supported. For local testing use `python3 -m http.server --directory web 8000`. The source archive excludes the compiled web output and earlier APK.

## Android Stage 0

`releases/alien-racing-stage0-debug.apk` remains the earlier **build-validation screen**, not this driving prototype. Its installation and touch behavior have not been verified on a physical device. The current delivery is web-first; no Stage 2 Android APK was generated.

The Android debug preset is retained. It requires OpenJDK 17, Android SDK build-tools 34.0.0, platform 34, platform-tools, Godot's matching Android export templates and a local debug keystore. Put `$JAVA_HOME/bin` first on `PATH`. Never commit signing keys. The package ID `org.example.alienracing` is a placeholder. A new signing key may require uninstalling an older debug build.

## Tests and limitations

Headless tests exercise controls, sampled barriers, directional checkpoint ordering, reverse/skip/recovery rejection, three laps, best-lap persistence and restart. Browser automation drives three laps with a test-only steering heuristic and verifies best-lap reload; Playwright is test-only, not a game dependency. Browser mobile-viewport testing is not a physical Android test. Phone FPS, long-session stability and human handling feedback remain unverified.

Further character, visual and nitro work is gated on developer feedback; see `documentation/development_log.md`.
