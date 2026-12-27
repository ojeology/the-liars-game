# Alien Racing — Stage 5 reference-inspired visual prototype

This is an initial Godot interpretation of the supplied Alien Racing reference, not a complete port. It has a procedural Earth racer and colourful kart inspired by Marcus and Vanguard-1, a neon-accented circuit and five crystal hazards. The existing three-lap race and touch controls remain. The reference's cinematic, two-lap tutorial, campaign, garage, rivals, boss, powers, upgrades and settings are not yet implemented. The original source and assets were not provided or imported; see `documentation/reference_adaptation.md`.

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

## Android builds

`releases/alien-racing-stage0-debug.apk` remains the earlier **build-validation screen**, not this driving prototype. Its installation and touch behavior have not been verified on a physical device. `releases/alien-racing-stage5-debug.apk` is the current prototype, debug signed and export-verified, but not installed or played on a physical device. Stage 3 and Stage 4 APKs remain available. No Stage 1 or Stage 2 APK was generated.

The Android debug preset is retained. It requires OpenJDK 17, Android SDK build-tools 34.0.0, platform 34, platform-tools, Godot's matching Android export templates and a local debug keystore. Put `$JAVA_HOME/bin` first on `PATH`. Never commit signing keys. The package ID `org.example.alienracing` is a placeholder. A new signing key may require uninstalling an older debug build.

## Tests and limitations

Headless tests exercise obstacle hit, slowdown and cooldown, controls, sampled barriers, directional checkpoint ordering, reverse/skip/recovery rejection, three laps, best-lap persistence and restart. Browser automation drives three laps with a test-only steering heuristic and verifies best-lap reload; Playwright is test-only, not a game dependency. Browser mobile-viewport testing is not a physical Android test. Phone FPS, long-session stability and human handling feedback remain unverified.

Further gameplay and polish work is gated on developer feedback; see `documentation/development_log.md`.
