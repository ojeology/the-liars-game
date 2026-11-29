# BIRO FLICK 0.3

A Nigerian schoolyard-style Player vs Computer biro-flicking prototype. First to two round wins. No online play or backend.

## Play

A random animated coin toss decides the first striker. When defending at the start of a round, drag your blue biro to a clear position and confirm. Drag on the table to aim (or use the fine adjustment buttons). The line estimates a shot at 75% power; contact rings show simulated rail or opponent contacts. Tap **Start power**, then tap **Stop** as the right-side marker oscillates. Only the narrow top band gives perfect power. After timing, the line is recalculated for the locked power until the flick. The computer aims and times shots too. If no pen exits, the turn alternates. Both out within the exit-resolution window is a draw.

Tap the fullscreen icon to request fullscreen and landscape lock when supported; browsers may deny either. Portrait remains playable. Mute is available in the header.

## Run / deploy

`python3 -m http.server 8000` then visit `http://localhost:8000/`. Use a web server for ES modules. Push to a GitHub Pages publishing branch; asset URLs are relative. Vendored Three.js r160 and Cannon-es 0.20.0 are MIT licensed; see `vendor/`.

## Implementation and limits

- `src/config.js`: tunable starts, pen characteristics, table, gauge and rules. `physics.js`: Cannon rigid bodies, 120 Hz substeps, rail geometry, identity and out-of-bounds. Table drag now acts opposite the biro's centre velocity; this removes the unintended sideways drift created by asymmetric contact friction, while pen and rail collisions still use contact friction and restitution.
- Prediction runs a separate copy of the same physics at the displayed power and connects the starting position and actual simulated contact points with clean straight centre-path segments. It can show up to two simulated rail contacts; a ring marks contact on the collider. It stops at a biro collision. Segment rendering is a simplified approximation of the physical path after impact: pen rotation and repeated contacts can make later motion curve. Forecasts can diverge with power, numerical state and timing; they are not a guarantee. Biros use box-shaped collision proxies.
- `src/match.js`: scoring; `gauge.js`: triangle-wave timing; `ai.js`: direct and mirrored-rail candidates simulated with the same physics, imperfect aim and timing; `scene.js`: table, camera, biro visuals and existing 2D hand illustration. The hand is a single translated and faded image, not individually articulated fingers.
- `audio.js`: original synthetic, band-filtered noise and resonant pen-contact transients in light, medium and heavy tiers. Events are triggered by physical relative contact velocity and filtered by a short cooldown; mute is supported. These are generated placeholders, not recorded pen samples.
- Camera adapts to viewport aspect; landscape allocates a separate right-hand strip for the gauge. Pixel ratio is capped at 1.5. AI/forecast simulations run on the main thread; performance and fullscreen/orientation lock need real-device testing. No branded items, special abilities or hazards are included.

Tests: `node tests/physics.mjs`, `node tests/upgrade.mjs`, and `node tests/aiming.mjs`. Aiming tests compare sampled forecast and actual simulations for direct shots and rail banks at specified conditions; they do not establish accuracy for every possible state.
