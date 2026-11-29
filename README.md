# BIRO FLICK 0.1

A local two-player, first-to-two tabletop biro flick game. No accounts, server, or online multiplayer. Start each round with a random coin toss for the first starter (later rounds alternate starters); the other player places their biro. Drag anywhere on the table to aim from your biro toward the pointer, adjust power, and hold and release the flick button. If neither pen exits, the turn alternates. A biro exiting any rail gap loses the round; if both exit in the same physics step, the round is replayed without a point. Pass the device between players. Best in landscape.

## Run and deploy

Serve the folder using `python3 -m http.server 8000` and visit `http://localhost:8000/`. ES modules require a web server. Push these files to a GitHub Pages publishing branch; all asset paths are relative and work at a repository subpath. Three.js and cannon-es are locally bundled in `vendor/` with their licenses. No CDN required.

## Implementation

- Three.js rendering, simple procedural biro, hand and environment; cannon-es rigid bodies with box-shaped pen collision proxies, gravity, contact friction, damping and rail collisions.
- `src/config.js`: tunable table, biro and power settings, turn-rule hook; `physics.js`: world and predictive simulation; `scene.js`: procedural visuals and hand; `match.js`: round state; `main.js`: input, loop and UI.
- The dashed line runs a separate copy of the same physics and predicts the striker centre, including contacts and banks; it omits the opponent path and can diverge slightly due to settling, simulation time limits and precision. It is guidance, not a guaranteed outcome.
- The hand is intentionally stylised, not a motion-captured hand. Its finger prepares before an impulse; sound and abilities/hazards are not implemented. No branded assets are used. Physical phones have not been tested.
- The renderer caps pixel ratio at 1.5, uses simple geometry and one shadow light. Performance still depends on device/GPU. Future playtest priorities: tune mass, power, friction and openings; refine hand animation and accessibility; add optional sound and further biro configurations.

Vendored Three.js r160 and cannon-es 0.20.0 are MIT licensed; see `vendor/`.
