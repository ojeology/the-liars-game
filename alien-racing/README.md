# Alien Racing — Stage 0

This is an Android build and touch-validation project, **not a playable racing game**. Stage 1 has not begun. The test screen should open in landscape and has one tap counter.

## Download and test

Download the APK separately (the source archive does not include it). Install `releases/alien-racing-stage0-debug.apk` on an Android phone, allowing your browser or file manager to install this APK if Android prompts you. Open **Alien Racing Build Check**. Check that it opens in landscape, the entire screen is visible, and the counter increases when tapped. Report your phone model, Android version, and any installation or display problems. This debug APK is not a Play Store release.

## Rebuild

Use Godot **4.4.1 stable** with matching Android export templates, OpenJDK **17**, and the Android SDK. For Godot 4.4's documented setup, install platform-tools, build-tools 34.0.0, Android platform 34, and Android command-line tools; the documented full SDK setup also includes CMake 3.10.2.4988404 and NDK 23.2.8568313. The supplied preset uses the prebuilt APK template rather than a Gradle/custom build. In Godot Editor Settings set the Java SDK path, Android SDK path, and a local Android debug keystore. Do not commit keystores. Import the project once, then:

```sh
export JAVA_HOME=/path/to/jdk-17
export PATH="$JAVA_HOME/bin:$PATH"
godot --headless --path . --editor --quit
godot --headless --path . --export-debug "Android Debug" releases/alien-racing-stage0-debug.apk
```

The package ID `org.example.alienracing` is a placeholder and must be chosen permanently before a public release. A locally generated debug signing key is used; if the key changes, Android may require uninstalling an older build before installing the new one. Keep a development signing key outside version control if repeat updates are needed.

## Gate status

APK generation and device test status are recorded in `documentation/development_log.md`. Stage 1 requires Android export to work and developer feedback on the Stage 0 build. No physical device, frame-rate, or gameplay claim should be inferred from an APK export alone.
