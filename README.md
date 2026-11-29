# BIRO FLICK 0.5

A Nigerian schoolyard-inspired Player vs Computer game, first to two rounds. No backend, paid features or online multiplayer.

## Controls

Toss for the first striker. The human defender may position their blue pen. Drag the table to aim, use fine-angle arrows, or select CAP/BODY/TIP. Press **VIEW** and drag to orbit and tilt; pinch or tap +/− to zoom, ↺ resets the view, and **AIM** returns the canvas to targeting. The table and world-space shot angle do not rotate with the camera. The guideline uses the same rigid-body simulation at an estimated 75% until power is selected.

Start the oscillating power gauge and tap again to commit the shot. The marker is not draggable. Full power produces a much larger impulse; near-maximum non-perfect timing produces a small deterministic aim deviation, displayed in the final prediction. Perfect timing has no deviation. Rail gaps and corner openings are larger than 0.4; exit still requires the full collider to leave the table, or the biro to fall below it.

Each active decision has 15 seconds, including CPU thinking and gauge selection. A five-second warning appears. Confirming a position completes the defender's placement action; stopping the power gauge commits the flick. Animation and physics resolution do not use the timer. Expiry cancels the uncommitted action and awards the other side two consecutive complete shots; after both, normal alternating turns resume. A round ending cancels any remaining bonus. If a bonus player also times out, the other side receives a fresh two-shot penalty. At the start of a round, an idle human defender times out to the current striker; their last legal placement is retained. Opening the menu ends the match, not pauses it.

Tap the fullscreen icon to request fullscreen and landscape lock where supported; browsers may refuse. Mute is in the header. Stability is not health: impacts and spin lower it, rest restores it, and its effect is limited to rotational damping. Round starts reset stability. Existing audio, hand animation and trick-shot notifications remain.

## Physics and calibration

Power is `3.1 * (0.35*p + 0.65*p*p)` impulse in world units for `p` in [0,1]; pen mass is 0.18. 50% produces initial speed 5.81 and 100% 17.22 world units/s. The high-speed 3D engine step is now 1/240 second to reduce tunnelling; damping, centred table drag, compound pen collisions and rail restitution remain physical. Higher power does not guarantee an elimination. Three aligned box shapes approximate the pens, rather than exact cylindrical surface geometry.

Prediction clones the physical state and uses the same power curve, rails and substep. It draws simplified segments through simulated contacts, up to two rail contacts or a pen contact. Later movement and changes to stability damping may differ. AI compares target regions, bank shots and four power levels, using the same physics, with imperfect aim and timing. On slow devices synchronous predictive searches may cause noticeable pauses.

The rendered hand is still a single translated illustrated image, not independently animated fingers. Collision sounds are original synthesized placeholders. Fullscreen, orientation lock, pinch gestures and performance have not been verified on a physical Android device.

## Run, deploy and tests

Serve with `python3 -m http.server 8000`, then visit `http://localhost:8000/`. The site uses relative asset paths and is suitable for GitHub Pages. Three.js r160 and Cannon-es 0.20.0 are bundled under MIT licenses in `vendor/`.

Run `node tests/physics.mjs`, `node tests/aiming.mjs`, `node tests/upgrade.mjs`, `node tests/master.mjs`, `node tests/turns.mjs`, `node tests/danger.mjs`, and `node tests/calibrate.mjs`. The calibration prints measured velocities, distances, spin, rail contacts, exits and settling for repeatable shots; it is developer-only and not accessible through the game UI. World units are game units, not measured real-world metres.
