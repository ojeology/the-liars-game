# Milestone 3 — Combat Animation, Universal Bomb Deployment & Drift Redesign

Continuation of the Alien Racing campaign beta in the existing architecture
(Three.js + React + Vite + TypeScript). Racing physics lineage, AI, vehicles,
campaign progression, Earth Shockwave rules, race results and save data are
preserved except where this milestone explicitly changes them. The duplicate
race-start guard and the single-slot power-up rule remain intact.

## 1. Universal physical Pulse Mine deployment

Every character now physically plants a Pulse Mine: the vehicle holds a safe,
speed-capped trajectory (26 u/s, and it slows to a crawl over ramps instead of
launching), the driver rises/jumps out to the side, plants the bomb on the road
behind with the right hand at the plant point (0.44 of the sequence), and jumps
back in. The Robot Champion's approved kart animation is the reference and is
preserved exactly for karts (default geometry). Exit geometry is per vehicle
category (`DEPLOY_GEOMETRIES` in `driverRig.ts`): karts jump out, the
monster-truck driver climbs down beside the big wheels, the bike rider
dismounts, the hover pilot lowers out of the hover, the truck driver leaps from
the high cab, the speedster/trike use their own arcs. Marcus takes 1.3 s;
AI racers (boss included) use the 1.0 s `RivalRacer` state machine that already
existed for the boss, now driven for the whole field. Each racer carries a
hand-mine prop in the right hand while deploying; the mine is placed at the
planting hand's world position (with the existing never-on-the-player guard).

## 2. Red-gate beta bomb testing

Red attack gates now award Marcus a Pulse Mine into the ordinary single slot
(same full-slot and gate-cooldown rules, never overwriting, Earth Shockwave
never awarded). He must still activate it manually and the full jump-out
animation plays. AI racers do not draw from red gates (unchanged).

## 3. Drift system redesign — no DRIFT button

The DRIFT touch button (and Space/Shift mapping) is removed entirely; there is
no drift control on the mobile HUD. Instead:

- **Blue Drift Charge Strips** (`driftStrips.ts`, glowing chevron ribbons in
  `trackMeshes.ts`) sit across the racing line on the approaches to the
  long sweeper, the hairpin, the chicane, the elevated western climb and the
  western turn. Driving over one banks drift-meter charge (0.8/s) with a sound,
  blue energy particles flowing into the kart and a visible HUD meter rise.
- The game **auto-detects corners** (`cornerAhead` + `assistedSteer`): on a
  real corner it blends steering assist and signals an automatic drift; player
  steering still influences the line. Straights never drift. Corner exit
  releases the existing nitro tiers exactly as before (charge thresholds and
  durations unchanged). Strip charge decays gently if no drift follows.
- AI racers collect strips under the same rules: banked charge converts to a
  bounded boost on strip exit.
- The tutorial cue now teaches the strip system.

## 4. Double Strike (new ordinary power-up)

A fifth slot power-up (`doubleStrike`), in the beginner pool after Race 1,
never overwriting a held item, manual activation only:

- On activation a valid rival is locked (nearest ahead preferred, nearby rival
  behind allowed, via pure `pickDoubleStrikeTarget`; never fires with no
  target — Marcus's slot is not even consumed without one).
- For ~2.6 s the kart auto-drives a safe capped line (centreline follow,
  obstacle avoidance, ramp slow-down, never stops) while the character rises
  with a vehicle-matched weapon (Marcus: bazooka; heavy machines: cannon;
  others: blaster) and aims (weapon pose in `driverRig.ts`, lock-on reticle
  over the target, brief wider show camera that eases back to chase view).
- Two distinct homing rockets fire at 0.95 s and 1.65 s with muzzle flash,
  launch/impact audio, explosions, and the target launched into the air with a
  speed cut and brief spin — recoverable, never immobilising. Plasma Shield
  absorbs a rocket and discharges, as with other attacks.
- AI racers collect and use it through the same situational brain (target in
  range ahead/behind, cooldown, no firing while striking/deploying), with
  their own weapon animations and a 6 s post-use cooldown. Their strike state
  machine lives in `RivalRacer` (`startDoubleStrike`, shot events consumed by
  GameWorld exactly like mine planting).

Earth Shockwave is unchanged: hero-only, separate button, once per race,
never gate-awarded, never used by AI.

## Verification (actual gameplay in Chromium, not just compilation)

- Node: unit FAILED: 0 · campaign 113/113 · powerup 46/46 · physics 22/22 ·
  upgrade 50/50 · milestone3 (new) FAILED: 0 · balance sim all-finish.
- Browser (harness, rAF disabled, deterministic stepping):
  `milestone3_browser_test.py` 18/18 — red-gate collect + Marcus jump-out
  deploy (hip excursion, hand prop, plant, kart keeps rolling); all five
  Race-5 AI vehicle kinds physically deploy and complete; boss deployment
  preserved; strip charge + automatic drift + nitro release, no straight-line
  drift; Double Strike ahead (2 rockets, 2 hits), behind (airborne target
  engaged), no-target refusal, AI Double Strike; Shockwave once-only; mobile
  844×390 HUD with no DRIFT button; zero JS errors.
  `upgrade_browser_test.py` 11/11 · `campaign_browser_test.py` 24/24
  (incl. boss deploying 3 mines in a full race, tutorial cues updated).
- Screenshots: `deliverables/screenshots/m3-*.png` (git-ignored evidence):
  player deploy, AI deploy, boss deploy, drift strip approach, Double Strike
  lock-on/muzzle flash, AI Double Strike, mobile HUD.

## Honest limitations

- Testing is browser simulation (desktop Chromium + mobile-size viewport);
  no physical-device testing is claimed.
- AI Double Strike targeting reuses the locked target chosen at activation;
  rockets home gently, so a shielding target absorbs rather than dodges.
- Ramps span the full road width, so auto-drive "avoidance" is a slow roll
  over the ramp rather than a lane change.
- The game remains a browser build (single-file HTML); there is no Android
  project in the repository to produce an APK from.

## Post-release fixes (user feedback)

### Overlapping HUD buttons — fixed
Root cause (measured in Chromium): the power-up stack was anchored from the
top with vh-based offsets, while the left steer button is vh-sized from the
bottom. At phone landscape sizes the signature button overlapped the steer
button by 11–32 px (844×390, 667×375, 740×360, 568×320), stealing steering
taps; in portrait the standings panel overlapped the pause button and the
speedo overlapped both steer buttons. Fix: the stack is now bottom-anchored
directly above the left steer button using the same clamp (88px/26vh/150px)
plus a 16 px gap, so overlap is structurally impossible at any height;
compact panel sizes kick in at ≤440 px height, the top corners shrink at
≤640 px width, and the speedo moves to top-centre in portrait. Verified by
rectangle-intersection checks at 1280×720, 844×390, 667×375, 568×320 and
390×844 — zero intersections.

### R0-Z1K unique power: EMP Nova
The playable Robot Champion previously only borrowed Marcus's starting
Plasma Shield and showed a locked "MARCUS ONLY" button. He now has his own
signature ability, **EMP Nova**, in the same button slot (exactly one
signature button is shown per character: Earth Shockwave for Marcus, EMP
Nova for R0-Z1K; R key works for both):
- Player-robot: once per race, rivals within 30 m have their shields, held
  powers, Volt Surge and strip charge wiped, any deployment/Double Strike
  cancelled, and are spun for 1.4 s keeping 40% speed. Shields do not absorb
  it. He keeps the Champion Core free-Shield start as well.
- Boss R0-Z1K (AI) fires his own EMP Nova once per race when the hero gets
  within 26 m: the hero's held power, shield and Volt Surge are wiped,
  deployment/strike sequences are cancelled, and the kart is disrupted the
  same way. Separate charge from the player-robot's.

Verification: node milestone3 suite extended (FAILED: 0); browser suite now
25/25 (5 overlap sizes, boss EMP once-only + held-power wipe, playable-robot
EMP button/absence of Earth Shockwave/effects/once-only); upgrade browser
11/11; campaign browser 24/24; build 2,634.48 kB (gzip 1,033.26 kB).
Screenshots: `m4-robot-emp.png`, `m4-boss-emp.png`, refreshed `m3-mobile.png`.

### Drift no longer plays the game (player-led assist)
Complaint: holding only the accelerator steered and drifted the kart through
every corner by itself. Cause: the corner assist injected 0.45–0.85 of steering
towards any corner ahead even with ZERO player input (the old unit test even
said "without touching steering"), which passes the 0.25 drift threshold, so
the autopilot drove the whole track. Fix in assistedDrift.ts: the assist is
now intent-gated — it engages only while the player steers INTO the corner
(deadzone 0.12, full nudge at 0.5 input) and it AMPLIFIES that steering
(+0.18..+0.48 towards the corner, clamped) instead of replacing it. Zero,
light or counter steering drives exactly as the player asks: no auto-steer,
no drift, no nitro charge from drifting. Button-free corner drifting is still
there — press into a corner (or across a blue strip) and the kart drifts
automatically; the tutorial cue now teaches this. Tests updated to the new
contract: unit suites (hands-off corners never drift; steer-in amplifies and
drifts; counter-steer never overridden; airborne gate unchanged), plus a new
browser regression: 27/27 milestone3, 11/11 upgrade, 24/24 campaign, zero JS
errors; balance sim profiles unchanged (beginner 0/40 … good+drift 40/40 wins,
allFinish) because the sims supply real steering.
