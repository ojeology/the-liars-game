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
