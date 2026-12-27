# Upgrade milestone 2 — gameplay, power-ups, drifting, track evolution

This builds on `upgrade-milestone1.md` (the earlier RaceView remount fix, which is preserved:
App keys RaceView by race ID only). It implements the full gameplay/power-up/track upgrade
spec on top of the existing game — an upgrade to the working systems, not a rebuild.
Steering, acceleration, models, animations, campaign and save format were preserved;
the save only gained one additive field with automatic migration.

## 1. Duplicate race playback — audit & hardening

Root cause of the originally reported bug (fixed in milestone 1): `RaceView` was keyed by
race ID **and completion status**; committing the first result changed the key, React disposed
the finished world and created a second one for the same race, so the race replayed from the
intro and the results screen was replaced.

This milestone re-audited the whole flow and hardened what remained:

- `App.tsx` — RaceView key is the race ID only (stable while the race screen is open).
- `GameWorld.start()` — now consumed exactly once per mounted world (`startConsumed` guard);
  duplicate start calls are ignored. `restart()` remains the only explicit way to re-run.
- `RaceSession.finish()/completeLap()` — already single-fire (phase-guarded); verified.
- `RaceView` — result commit is applied once per finish (`appliedRef`), then re-armed only
  by an explicit retry.

Verified in Chromium (`tests/upgrade_browser_test.py`): `__worldStarts == 1` after load;
crossing the finish twice and driving on afterwards leaves phase `finished` with still one
world start. No visual workaround was used.

## 2. Four beginner power-ups (modular pool)

`powerupTypes.ts` now defines the beginner collection as a data-driven pool
(`BEGINNER_POWER_UPS`): **Energy Blast, Pulse Mine, Plasma Shield, Volt Surge**, plus names
and a full tuning table. Earth Shockwave is deliberately *not* in the pool.

- **Energy Blast** — manual fire; straight-line projectile with lead prediction and a glowing
  trail; moving/jinking rivals can dodge (AI aims with honest error). Unshielded hit: speed
  cut to 55% + 1.1s steering wobble, sparks, shockwave ring, sound, camera shake.
- **Pulse Mine** — planted behind the kart, stays visible/armed for 32s; unshielded hit keeps
  the approved launch-and-barrel-roll disruption. **The boss Robot Champion keeps his physical
  jump-out/plant/jump-back animation** (`placeMineAtHand`, hand prop, deploy side logic untouched).
- **Plasma Shield** — visible bubble with activation/absorb/expire feedback; absorbs Pulse
  Mines and Energy Blasts (and Earth Shockwave), then discharges.
- **Volt Surge** — capped 68 u/s burst with electric trail; steering stays fully functional.

Collection rules unchanged in spirit: green PowerGates, **one held item**, a full slot is
never overwritten (pass-through + "Slot full" hint), manual activation only (button/E/Q),
shared 5s gate cooldown. New: HUD icons/labels for all four.

## 3. Unlock rule & save migration

- Completing Race 1 (First Contact) sets `beginnerPowerUpsUnlocked` in the campaign save and
  reports it in the reward lines. During Race 1 itself the gate pool is the starter pair
  (Shield/Volt) via `STARTER_POWER_UPS`; afterwards the pool is all four.
- `loadCampaign()` migrates existing saves: a save whose `race1.completed` is true receives
  the unlock automatically. Nothing else changes — tech parts, upgrades, cosmetics,
  characters and race records are preserved (proven by unit + browser tests).

## 4. AI power-ups (same rules as the player)

Every AI racer (qualifier field + boss) now collects from green gates into its own single
slot. Decisions are made by a pure, testable brain (`aiPowerUpBrain.ts`) evaluated from the
live situation — nearest rival ahead/behind, incoming projectiles, shield/volt state,
gap to the player, straight vs corner, deployment state — with a 2.5s activation cooldown:

| Situation | AI response |
|---|---|
| Rival ahead in range | Energy Blast (lead-aimed, missable) |
| Rival chasing close behind | Pulse Mine (boss: physical animation) |
| Being targeted / rival closing | Plasma Shield |
| Falling behind / overtaking on a straight / escaping | Volt Surge |

AI effects are visible (shield bubbles, volt trails/sparks, blast projectiles, planted
mines) and audible near the player. Mines and blasts check **every** racer now.

## 5. Earth Shockwave (human hero exclusive)

Separate gold HUD button (and `R` key) under the slot — never touches the ordinary slot,
never awarded by any gate, never given to AI. Once per race; the button then shows
"USED THIS RACE" until the next race. Radius 24m: rivals inside lose speed (×0.48) and
stability for 1.3s with a double expanding ring, sparks, deep sub-bass sound and haptics;
shields absorb it and discharge. Available to Marcus Vale from Race 1; the robot character
sees it locked ("MARCUS ONLY").

## 6. Assisted (hold-to-drift) drifting

Hold DRIFT: the game scans the centreline ahead (`assistedDrift.ts`). Real corners blend a
gentle steering assist toward the corner (player steering keeps a 0.65 weight, so the line
still responds); straights and wall-side driving get **zero** assist. Drift only engages at
speed through the existing physics thresholds, charges the existing nitro tiers, and ends
smoothly on release. Verified left **and** right corners with neutral steering in unit and
browser tests. The DRIFT button position is unchanged (right thumb, clear of steering).

## 7. Track evolution

- **Ramps/jumps**: three launch ramps (samples 148 / 452 / 690) carved into the sampled
  elevation profile — steep climb, lip drop — with glowing lip bars, beacon pylons and
  warning boards. Kart physics detects the lip (ground-slope over sample changes), launches
  ballistically (peak ≈1.4m at speed in browser test), keeps momentum and limited air
  steering (×0.45 yaw), lands with suspension thud, sound, sparks and camera shake.
  AI racers jump too. Landing zones are obstacle-free by construction (tested).
- **Elevation**: raised sweeper banking and western climb (control-point Y up to 6),
  support pillars + cross-beams under high sections.
- **Environment**: holographic rings you race through, industrial spires with beacons,
  on top of the existing city, flora, monoliths and landmarks.
- **Fair obstacles**: every rock/crate now hugs a side leaving ≥9u (measured ≥12.7u) clear
  road, none in landing zones or just after boost pads. Challenge kept, ambushes removed.

## 8. Vehicle visuals & camera

Distinct categories already existed (kart/speedster/monster/bike/truck/hover/trike/boss —
not recolours). Added detail kits: hero/boss kart gets front canards, side skirts with glow
edges, wheel-arch trim, roof fin + antenna, twin exhaust stacks with glow rings, dashboard
holo screen and soft underglow; alien vehicles get per-type extras (monster spare tyre +
light bar, bike windscreen + headlight, truck cargo barrels + beacon, hover thruster skirt
disc, speedster canopy stripe + stacks, trike wing + pipes). Wheels already spin/steer;
front wheels now droop while airborne. Camera pulls back/rises and widens FOV in the air
and under Volt Surge, keeps its drift lag, and stays inside the barriers.

## 9. HUD / mobile

Power-up slot shows all four icons with "TAP TO USE"; full-slot and gate-recharge notes kept.
Earth Shockwave is its own button directly beneath, clearly "ONCE PER RACE". At 844×390
all controls fit: steering 101px, DRIFT/BRAKE 66px, slot/shockwave left column — verified
by bounding-box measurement + screenshot (`deliverables/screenshots/upgrade-mobile.png`).

## 10. Verification (all run this milestone)

- `npx tsc --noEmit` — clean. `npm run build` — clean (single-file dist, 2.60MB).
- Node suites: unit_tests (0 failed), campaign_tests **113/113**, powerup_tests **46/46**
  (3 expectations updated to the new four-power-up pool, incl. starter-pool restriction),
  physics_powerup_tests **22/22**, new upgrade_tests **50/50** (migration, AI brain table,
  assisted drift L/R/straight, ramp physics, blast/AI state, fairness).
- Balance sim: all four skill bands still finish every race (sim's abstract player only
  auto-uses Shield/Volt, so its volt counts dropped when the pool widened — expected).
- Browser (real WebGL, software GL): campaign_browser_test **24/24** (unchanged harness),
  new upgrade_browser_test **11/11** — single world start, migration, gate
  collect+activate, shockwave once-only, AI activations (7–8 in a driven minute),
  assisted drift engagement, ramp airtime+landing, finish-once, zero JS errors.
- Screenshots: `deliverables/screenshots/upgrade-*.png` (git-ignored working evidence).

## 11. Known limitations

- Non-boss AI plant Pulse Mines instantly behind the kart; only the Robot Champion plays
  the physical deployment animation (as specified — preserved where used).
- Earth Shockwave is Marcus-only by design; selecting R0-Z1K shows it locked.
- Blast aim uses lead prediction; at very close range a target can still be missed by
  design (no homing). AI jump pitch is vertical-only (no nose-up rotation).
- Software-GL browser runs only: no physical Android device, real GPU or audio listening
  test this milestone. Mobile verified at a real 844×390 touch viewport instead.
- **No Android APK**: this is a browser project (Three.js/React/Vite, single-file build);
  there is no Android/Gradle/Capacitor project in the repo to build one from. The fresh
  single-file build was copied to `alien-racing-campaign-play/index.html`. An APK would
  need a Capacitor/TWA wrapper project — recommended as the next step if a real-device
  installable build is required.

## 12. Re-run

```
npm ci && npm run build
npx esbuild tests/upgrade_tests.ts --bundle --platform=node --outfile=/tmp/ut.cjs && node /tmp/ut.cjs
python3 tests/upgrade_browser_test.py    # needs: python3 -m playwright install chromium
python3 tests/campaign_browser_test.py
```
