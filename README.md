# BIRO FLICK 0.4

A Nigerian schoolyard-inspired Player vs Computer game. First to two rounds wins. No accounts, multiplayer service, shop or backend.

## Play

The coin toss decides who starts. A human defender may drag the blue biro to a legal starting place. Aim by dragging on the table or using the fine angle buttons. Pick CAP, BODY or TIP, or touch a point along the opponent's biro to choose a finer target. The target ring represents the requested location; the other ring represents the simulated contact. Target selection searches a small set of angles at 75% power, but does not guarantee a hit. You can still aim freely and attempt banks.

Tap **Start power** and then **Stop** as the side gauge moves. The full 0–100% range scales physical impulse; the tiny top zone gives perfect 100%. Above 80%, a non-perfect stop adds a small deterministic angular bias (up to 0.012 radians), whose sign depends on whether the gauge is rising or falling. A perfect stop has no bias. The final displayed path and actual flick use exactly the same adjusted angle. The initial forecast assumes 75%; after stopping it uses the selected power. High power also creates physical danger from rebounds and exits, never automatic punishment.

Stability is not health: nothing happens at zero except increased vulnerability to rotation. Hard contacts and sustained spin reduce it; after 0.7 seconds genuinely settled, it recovers at 5 percentage points per second. It resets each round. It changes angular damping from 0.55 at 100% to 0.22 at 0%, not mass or arbitrary movement. The CPU uses the same bodies, damping, power gauge, rules and impulse. Its Normal AI simulates direct shots at three body regions and mirrored-rail candidates at three powers, weighs target movement and proximity to exits against self-elimination, and adds modest timing/aim error.

Tap the fullscreen icon to request fullscreen and landscape lock when supported; browsers may refuse. Portrait remains playable; mute is in the header.

## Engineering / limitations

- `src/physics.js`: Cannon-es rigid bodies with three aligned box colliders approximating the slimmer barrel, cap and tapered front. Centre of mass is at the centre of the symmetric compound approximation; Cannon calculates inertia from the compound bounding box, not a measured real-world pen. Contact-point impulses and angular momentum are engine-calculated. Friction against the tabletop is modelled as centre-applied drag to keep the initial path straight. Pen/rail contact friction remains active.
- Forecasts use separate physics worlds and copy position, velocity, rotation and angular damping. Centre paths are drawn through simulated contact points with rings on contact surfaces, and stop at a biro or second rail contact. Curved motion after an impact is simplified into straight segments. Dynamic stability changes after a predicted collision are not fully simulated, so later legs are estimates, not guarantees.
- `stability.js` is independent per biro; `tricks.js` recognises Bank Master, Double Rail (different rail sides), Precision Strike, Tip Spin, Chain Reaction, Power Shot and Perfect Control from contacts, impact location, spin and power. There is no extra score. Consecutive contact equations are debounced. Recognition uses the first contact in a collision and may miss some borderline or multi-point impacts.
- `targeting.js`, `ai.js` and `gauge.js` are independent modules. A future offline challenge can supply fixed pen states and use shot logs, but no daily challenge, leaderboard, sharing or replay has been implemented.
- `audio.js` produces original synthetic collision transients based on contact velocity, with a cooldown and mute. The existing AI-generated hand illustration is moved as a single image, not individually articulated.
- Camera preserves the large landscape view and separate power strip. Prediction/AI search run on the main thread and may pause on slower phones. Fullscreen and orientation-lock support varies. Real Android device performance and touch have not been verified.

## Run / deploy

`python3 -m http.server 8000` then open `http://localhost:8000/`. All paths are relative for GitHub Pages. Three.js r160 and Cannon-es 0.20.0 are bundled and MIT licensed; see `vendor/`.

Tests: `node tests/physics.mjs`, `node tests/aiming.mjs`, `node tests/upgrade.mjs`, `node tests/master.mjs`. Controlled comparisons do not establish perfect prediction in every possible state.
