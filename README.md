# BIRO FLICK — Level 1

A Nigerian schoolyard-inspired Player vs Computer game. Normal matches are first to two rounds. No account, online leaderboard, monetisation or backend.

## Play

A coin toss chooses the first striker. Drag the table to aim: the mint reticle follows the actual touched table point, including empty space and rails. Drag directly over the opposing biro to choose a region, use fine-angle buttons, or choose CAP/BODY/TIP. The last valid point is retained if a ray temporarily misses the table plane. Tap **VIEW**, then drag to orbit or pinch / use + and − to zoom; **↺** resets and **AIM** returns to shot control. Only the camera moves. Tap the oscillating power gauge to start and again to commit the flick.

The light line is the striker's simulated centre path; the mint ring is the independently controlled aim point; the coral line is the opponent after contact. White rings mark pen contacts, amber rings mark rail contacts, and teal rings mark the forecast end. Red-orange rings indicate a possible exit. While recalculating, a direction-only cue or a partial path is clearly labelled and never presented as a complete forecast. Holding the finger still allows the full simulation to complete before release. Before locking power the forecast assumes 75%; after timing it uses the actual selected power and aim bias. **It is an estimate**, not a guarantee: small changes in contact and round state can change glancing outcomes. Paths are based on a reusable isolated Cannon-es world, processed over animation frames; previewing never steps the real world.

Each decision has 15 seconds and the five-second warning from 0.5. A timeout cancels the action and gives the opponent two complete consecutive moves. The clock does not run during flick and movement animations. Stability is not health: impacts and spin lower it, rest restores it; it changes rotational damping only. The existing elimination and scoring rules are unchanged.

## Hypnotic Zone

The zone is presentation only, with no change to physics or aim. It activates when the player holds a cap or tip target steady for at least 1.2 seconds **and** the completed 75% isolated forecast reports pen contact. A quiet outer ring marks focus; moving aim or losing the forecast immediately ends it. If the eventual real collision matches the intended region, the actual precision feedback includes ZONE PRECISION. Timing bias and actual physics can still cause a miss.

## Level 1 progression

The progress panel records completed normal matches, wins, opponent eliminations, direct and bank hits, precision, one-flick eliminations, comebacks, win streak and fewest shots in a skill-based win. Mastery points come from verified hits, bank shots, precision and player-caused eliminations; simply starting a match gives none. Ranks are Beginner, Class Rep, Prefect, Senior Prefect and School Champion. Achievements are unlocked from actual physical contacts and results.

The daily challenge is a separate **single-round** fixed setup chosen deterministically by UTC date. You start; eliminate the computer with your own physical hit within three human flicks. The computer still takes normal turns. A self-elimination by the computer does not count as your success. Complete or fail, then replay as often as you wish. Daily completion and best flick count are stored locally, not globally verified. There is no leaderboard. The 15-second rule remains active in this mode.

A versioned `localStorage` record is used for progress. Storage failures leave the game playable in memory; corrupt JSON is backed up before a new save when possible, and newer-version records are not overwritten. Clearing browser data or switching devices removes access to that local progress. No server backup exists.

## Engineering / known limitations

- `physics.js` retains the compound Cannon-es bodies, physical rails, 1/240 s step and nonlinear impulse. `createForecaster` runs an independent reusable world, follows both biros past contact, applies a copy of stability and checks exits. It draws sampled, simplified centre paths; later motion is sensitive to small numerical differences and is not a promise. The isolated predictor is budgeted in small chunks per frame. Target searches and AI still run synchronously and may pause on slower devices.
- `scene.js` retains orbit/pinch and the original single-image hand, with a brighter table, opening markings, two-colour forecast and small collision sparks. The hand is not independently finger-animated. No continuous page or camera shake is used. Sound effects are original synthesized placeholders.
- `progress.js` holds the local store, daily setup, match event tracker and ranks. `tricks.js` recognises physical events; some multi-point collisions may be classified from the first contact only. `main.js` connects match and challenge events to UI.
- Landscape is preferred; portrait has a fitted fallback. Fullscreen/orientation support varies by browser. The upgrade has not been tested on a physical Android phone, and smoothness there cannot be guaranteed.

## Run / deploy / tests

Run `python3 -m http.server 8000` and open `http://localhost:8000/`. Relative paths are GitHub Pages compatible. Three.js r160 and Cannon-es 0.20.0 are bundled with MIT licenses under `vendor/`.

Run `node tests/physics.mjs`, `node tests/aiming.mjs`, `node tests/upgrade.mjs`, `node tests/master.mjs`, `node tests/turns.mjs`, `node tests/danger.mjs`, `node tests/forecast.mjs`, `node tests/progress.mjs`, and `node tests/aim-preview.mjs`. `tests/browser-aim-preview.cjs` exercises continuous emulated touch, forecast, orbit and zone in Chromium; it requires Playwright and a running local server, with optional `BIRO_TEST_URL`. `tests/calibrate.mjs` is a developer-only power measurement; its output is also recorded in `tests/calibration-results.txt`.
