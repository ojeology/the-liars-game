# Alien Racing — Stage 1 web driving test

This is an early **grey-box prototype**, not the finished racing game. It has a placeholder kart on a wide closed test course, automatic acceleration, steering, braking, controlled drift, barriers, a following camera and recovery. There are no laps, alien character, final art, nitro, opponents or sound yet. Those belong to later development gates.

## Play in a browser

Open the published `web/` folder using an HTTP(S) server in a WebGL 2-capable browser. On a phone, turn it sideways. The first download includes approximately 42 MiB of WebAssembly. Tap **TAP TO DRIVE**; hold **LEFT** or **RIGHT** to steer, **DRIFT** with a steering button to slide, and **BRAKE** to slow down. **RECOVER** returns the kart to a nearby safe section; recovery also occurs automatically if stuck or below the track.

On desktop: left/right arrows or A/D steer, down arrow or S brakes, Shift or Space drifts, and R recovers. Press Enter to start. The browser build is single-threaded and uses Godot's Compatibility renderer; no cross-origin isolation service worker is needed.

## Android Stage 0

`releases/alien-racing-stage0-debug.apk` remains the earlier **build-validation screen**, not this driving prototype. Its installation and touch behavior have not been verified on a physical device. The Stage 1 request was for a web build; no Stage 1 APK is included.

## Source and export

Use Godot **4.4.1 stable** with matching export templates. Import the project first. To export the web build:

```sh
godot --headless --path . --editor --quit
godot --headless --path . --export-release "Web" web/index.html
```

Serve the files over HTTP; opening `index.html` directly from disk is not supported. A test build can be served with `python3 -m http.server --directory web 8000`. The full source archive is distributed separately from the web output and the Stage 0 APK.

The Android debug preset is retained. It requires OpenJDK 17, Android SDK build-tools 34.0.0, platform 34, platform-tools, Godot's matching Android export templates and a local debug keystore. Put `$JAVA_HOME/bin` first on `PATH`. Never commit signing keys. The package ID `org.example.alienracing` is a placeholder. A new signing key may require uninstalling an older debug build.

## Tests and limitations

`tests/test_driving.gd` checks the start gate, acceleration, multi-touch steering/drift, braking and recovery using synthetic inputs. `tests/test_track.gd` samples barrier collisions, and `tests/test_route.gd` drives a test-only steering heuristic around the loop. `tests/test_web.cjs` uses Playwright for browser testing; Playwright is not a game dependency. These do not substitute for a physical Android phone or a human handling review. On-device FPS, touch feel, battery and long-session stability remain unverified.

The next step is your feedback on how this prototype steers and drifts. Later development remains gated; see `documentation/development_log.md`.
