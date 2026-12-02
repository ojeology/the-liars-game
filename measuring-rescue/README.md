# Measuring Rescue — Level 1

A static, portrait-first puzzle prototype. Open `index.html` from an HTTP server (for example `python3 -m http.server` from the parent project and visit `/measuring-rescue/`). GitHub Pages serves this folder beneath the existing Biro Flick project without replacing the existing game. The game imports the existing parent `vendor/three.js`, `vendor/GLTFLoader.js` and `assets/schoolyard-player.glb`, so deploy the entire repository, not this directory alone.

## Objective and controls
The reservoir starts at **50 kg**. Tap empty jugs to fill from it; tap any nonempty jug to empty it back into the reservoir. Put exactly **30 kg in the 30 kg jug**, **20 kg in the 20 kg jug**, and **0 kg in the 10 kg jug**: 30 + 20 + 0 = 50 kg. A transfer fills as far as supply and capacity allow. Inputs are locked during the brief pour animation; the exact quantities update once, with conservation guaranteed. BFS verification is in `test-logic.mjs`.

The 60-second duration is set in `logic.js`. The introduction runs separately and can be skipped; no gameplay time is consumed before play. Elapsed time is measured using monotonic frame timestamps, not a frame counter. Backgrounding pauses the clock until the page is visible again. Winning and losing stop the clock; retry resets the state. Continue returns to the title since Level 2 does not exist. Gameplay requires no persistent storage or server.

## Animation and sound
The character is the existing Quaternius Casual Male GLB already used by Biro Flick, with its `Walk`, `Idle`, `RecieveHit`, `Jump`, `Defeat`, `Death` and `Victory` clips reused as approximate narrative states. The source asset does not provide bespoke drowning, swimming, fear facial expressions, opening a door or rescue animations. The room, rising water, door and simple sound cues are custom CSS/Web Audio, not character-specific animation or recorded water foley. Character loading failure leaves the puzzle usable, but without the animated character. The same asset's attribution and CC0 source are in the repository's main README.

## Tests
`node measuring-rescue/test-logic.mjs` explores reachable jug states. Browser tests require Playwright and run with `NODE_PATH=/path/to/node_modules node measuring-rescue/test-browser.cjs` with the server running. They include a full real-duration failure and retry. Screens are emulated; real iOS/Android hardware is not yet tested.

## Visual update
The chamber background is an original AI-generated illustration, with animated door, water and the original skinned character rendered over it. The jug water, flowing transfer path, distress expression, and escape movement are visual feedback; the measuring logic is unchanged. The backdrop is illustrative, not a fully 3D room, and the escape and facial expression are stylized additions rather than bespoke skeletal rescue animation.
