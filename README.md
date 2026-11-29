# BIRO FLICK 0.2

A Nigerian schoolyard-style Player vs Computer biro-flicking prototype. First to two round wins. No online play or backend.

## Play

A random animated coin toss decides the first striker: heads is you, tails is the computer. When defending at the start of a round, drag your blue biro to a clear position and confirm. Drag on the table to aim (or use the fine adjustment buttons). Tap **Start power**, then tap **Stop** as the vertical marker oscillates. Only the narrow top band gives perfect power. The locked value controls the impulse; an illustrated hand approaches and flicks. The computer aims and times shots too. If no pen exits, the turn alternates. Each round starts with alternating strikers. Both out within the exit-resolution window is a draw and the round is replayed.

Tap the fullscreen icon to request fullscreen and landscape lock when supported; browsers may deny either. Portrait remains playable. Mute is available in the header.

## Run / deploy

`python3 -m http.server 8000` then visit `http://localhost:8000/`. Use a web server for ES modules. Push to a GitHub Pages publishing branch; asset URLs are relative. Vendored Three.js r160 and Cannon-es 0.20.0 are MIT licensed; see `vendor/`.

## Implementation and limits

- `src/config.js`: adjustable diagonal starts, pen characteristics, table, gauge and rules. `physics.js`: rigid bodies, rails, substeps, identity, exit checks and forecast. Visual and physical pen axes match. An exit requires the entire rotated collider to pass an edge, or a fall below the table. A short window permits near-simultaneous exits.
- `src/match.js`: match/score state; `gauge.js`: triangle-wave timing and narrow perfect zone; `ai.js`: direct and mirrored-rail shot candidates simulated with the same physics, imperfect aim, and timed gauge. AI simulations assume an estimated power and are not exhaustive.
- `src/scene.js`: table, camera, 3D pens and an original AI-generated transparent 2D hand illustration. The hand is a single image translated and faded during the flick, not individually articulated fingers. `audio.js` uses original synthesized placeholder tones, gated by collision speed. `main.js` controls input and flow.
- The guideline predicts the striker centre at an estimated power, not the full silhouette or opponent trajectory; actual timing and contacts can differ. The physics pen is a box proxy, not an exact cylinder. No sound samples, special abilities, branded items, purchases or hazards are included. No physical Android test is claimed.
- Camera pixel ratio is capped at 1.5. AI simulations run on the main thread and may cause a brief pause on slower devices. Future work: independently animated hand frames, richer licensed/original audio, physical-device profiling and more opponent playtesting.

Tests: `node tests/physics.mjs` and `node tests/upgrade.mjs`.
