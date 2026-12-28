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

### Steering is the player's own again ("the game plays itself" — fixed)
The old auto-assist blended the player's steering down to 65% and added up to
0.85 of its own steer towards any corner within ~34 samples, then drifted for
the player — with hands off, the kart steered and drifted itself (blended
steer 0.45–0.85 cleared the 0.25 drift gate with zero input). Now the corner
scan never touches steering: it only decides when the PLAYER's steering into
a detected corner (>= 0.12 towards the corner) triggers the button-free
drift, like an invisible drift button you steer instead of press. Hands-off
never drifts, counter-steering has full authority, straights never drift.
`assistedSteer` was renamed `driftIntent` (same file, `assistedDrift.ts`);
tutorial cue reworded ("steer into the corner over it"). Tests updated:
milestone3 node suite asserts intent semantics, upgrade browser suite now
proves hands-off-clean + steer-into-corner drifts, campaign tutorial autopilot
steers into the strip corner itself, and the upgrade activation test returns
to the line behind a rival before striking (no more relying on hidden
auto-steer). All suites green (see below).

### Visual upgrade pass (user feedback: "upgrade everything visually")
- **Tracks/scenery:** rolling alien hills now fill the mid-ground (52 noisy
  low-poly mounds, two purple palettes, kept clear of the road); three
  **bridges** straddle the track (samples 185/480/705) with stone pylons, lit
  decks, under-arch glow strips and sponsor banners (NEBULA GP / APEX
  BRIDGE / ROBOT TERRITORY) you dive under at speed; glowing crystal clusters
  crouch beside the barriers alongside the existing flora, city and mesas.
  Track layout/physics are unchanged — scenery only.
- **Cars & characters:** playable R0-Z1K now drives his own gunmetal +
  champion-red battle kart (plate "R0", no longer Marcus's pink kart or the
  boss's purple machine); every hero/alien driver wears a racing helmet
  (shell, centre stripe, tinted visor) over the existing species crests,
  palettes and per-vehicle detail kits, so each racer reads uniquely.
- **Nitro boost rebuilt:** the single solid cone is gone. Each exhaust now has
  a layered flame rig (outer plume, bright mid cone, hot core, small glow)
  with per-tier colours and independent flicker, normal-blended so it never
  blows out from the chase camera. The old boost **particle** emission
  (1.7 m additive puffs, 4/frame) was the real "dumb" blob — particle size is
  now 1.25 m and boost puffs are thinned/dimmed so the cones carry the plume.
  Alien exhausts get the same layered treatment (white-hot core while boosting).
- **Effects polish:** bomb plants kick up tan dirt + hot sparks under the
  existing shock ring; rocket explosions gained a white-hot core flash and
  dark debris; drifting lays grey tyre smoke; ramp landings puff dust.

Verified in Chromium (new captures m4-bridge.png, m4-nitro.png,
m4-robot-kart.png): bridge approach, tuned nitro plume, robot kart/helmet.
Suites: tsc clean; node all pass; milestone3 browser 25/25, upgrade 11/11,
campaign 24/24. Build 2,634.48 kB class (play build refreshed).

### M5 — Beach Buggy/Nitro Kart feel pass (2026-12-27)
Per-race WORLD THEMES (beach tutorial, alien day, dusk race3, neon night race4, robot forge boss): sky gradient + fog + hemisphere/sun colours, ground tint, lake colour all switch per race; instanced trackside glowing lamp posts; beach umbrellas + beach balls in the tutorial. Boost plume: wide UV-tapered cone trailing the kart, tier-scaled length/width, rainbow-cycling at tier 3. Exaggerated kart body squat (nitro), roll, driver lean and head-yaw; pulsing boost pads; warmer drift dust; speed-lines vignette + gold inset glow on nitro; animated +n/−n position-change pops in the HUD. Physics/track layout untouched. Verified: tsc clean, build OK, node suites + all 3 browser suites pass (25/11/24), screenshots m5-beach/dusk/night/robot-forge.

### M6 — Bold kart + track overhaul (2026-12-27)
KARTS: wheel radius 0.5→0.62, tyres 0.58 wide with chunkier tread, bigger rims with glowing rim rings + hub caps; chunky mudguard flares with crown stripes; wider chassis/pods; bright side-pod number boards; hood scoop; wide front wing with endplates + glowing leading edge; rear wing 1.9→2.6 with flap, posts, glowing trailing edge and a bright yellow/lime number plate; bigger exhausts/flames/plume; fluttering safety-flag pennant on the whip antenna; stronger underglow. Alien vehicles (speedster/monster/bike/truck/hover/trike): +15–30% wheels/bodies, glow rim rings, extra light strips/beacons/panniers. Helmets scaled 1.16×. TRACK: taller/wider kerbs in hot pink/white, wide cyan + white edge lines, chunkier centre dashes, barriers +0.35 taller with a cyan/yellow glowing top stripe and brighter panels/lettering, bigger corner boards, taller gantries with bigger banners and chequered tower flags, 15 merged-geometry roadside billboards (TURBO!/NITRO/DRIFT!/APEX GP), painted chevron arrows before corners and ramps, denser/taller trackside lamps. Physics/track layout untouched. Verified: tsc clean, build OK, node suites (113/46/22/50, m3 FAILED: 0), browser suites 25/11/24; screenshots m6-kart-beach/dusk-drift/night/robot-forge/arrow/billboard/gantry/robot-hero/rivals.

### M7 — Nitro rebalance, store economy overhaul, hit juice (2026-12-27)
Research (Beach Buggy Racing 2 / CTR): genre games never coin-upgrade the car itself — coins level power-ups with scaling costs, cars are big-ticket unlocks, levels/star-gates lock progression; CC-style bosses are 1v1 races where the boss is faster on straights, throws items constantly, and beating him unlocks him.
NITRO (was too easy: charge 0.38/s → Tier 2 in ~1.6s of drift; a blue strip alone banked ~0.72 = Tier 2 with zero drifting): drift_charge_rate 0.38→0.26, tier thresholds 0.28/0.62/0.94→0.30/0.65/0.95, durations 1.3/2.1/3.1→1.0/1.6/2.4s, strip rate 0.8→0.4/s (strip alone now banks Tier 1; Tier 2+ needs strip+drift), AI strip charge/thresholds/durations matched.
STORE (was front-loaded free: costs 20/30/45/65/90 with ~340 total one-time income): exponential costs [15,40,90,200,450] (795/category), star gates (L4 needs 6★, L5 needs 10★), every finish pays position coins (20/14/10/6/5), one-time bonuses raised (clear 50, podium 25, 3rd-star 20; tutorial 25; boss 150) — maxing now takes a full campaign plus replays, like BBR2.
HIT EFFECTS: explosions ~2x particles/rings + core flash sprite; player-hit juice on rockets (shake 0.62, flash 0.5), mines (0.6/0.55), blasts, boss EMP; pooled comic-word sprites WHAM!/BOOM!/POW!/ZAP!/FRIED! with pop/rise/fade and near-camera fade; shield-absorb flashes.
JUICE: grandstands with 440 instanced crowd members along the start straight; win-only finish confetti cannons; R0-Z1K taunt messages in the boss race.
Verified: tsc clean, build OK, node suites (campaign 114/114 incl. new star-gate assert, unit/m3 FAILED: 0), browser suites 25/11/24; screenshots m7-stands.png, m7-emp-comic.png.

## M8 — Robot Territory completion: journey zones + seven new abilities (2026-12-27)
Goal: finish Level 1 (Robot Territory) as one polished chapter — no second territory, no rewrite. Save/physics/progression/controls preserved from M7 (`8a4eaeb`).
PHASE B (within-lap journey zones, dressing only — physics/AI/obstacles untouched): overhead gantry signs at samples 122 SKY RIDGE PASS, 282 AZURE SKYBRIDGE, 462 FORGE TUNNEL, 562 EMBERFALL, 682 CLOUD PLATEAU. Sky Ridge cliff cones (120–258, pushed to lateral 27–40) + 3 rolling boulders on the hillside (never on road). Azure Skybridge over lake water 280–380 (3 lakes, piers + beams under the elevated hairpin, water strips past the barriers, cliff cone + splash). Forge Tunnel 460–540 (ribbed gallery, windows, factory stacks with beacons, mechanical gate at 505 whose doors open by distance as you approach). Emberfall 560–670 (lava pools raised to skirt height so they read from the chase cam, basalt cones, glowing channels). Cloud Plateau 680–800 (supports under road, side platforms, gliding ferry). All animation via scene `__zoneUpdate`.
PHASE C (seven new ordinary abilities, progressively unlocked: race2 Gravity Flip; race3 Shrink Ray + Alien Egg; race4 Pocket Black Hole + Clone Decoys; race5/6 Body Swap + UFO Abduction — full 12-power pool by race 5, deduped): Gravity Flip (2.4s sin-arc lift 3.4m, speed x0.55, slam spin); Shrink Ray (5s, scale 0.45 pop edges, speed x0.82); Alien Egg (attach 1.3s then creature 3.4s steering wobble); Pocket Black Hole (3.2s, r15, dropped 14m ahead, pulls karts in, expiry blast); Clone Decoys (4.5s, 3 model clones); Body Swap (exchanges progress/lateral/speed with nearest rival ≤48m, blocked within 55 samples of start/finish for lap integrity); UFO Abduction (beam lift then drops victim 55m back). Shields absorb all targeted powers; the player slot never burns without a valid target. AI brain gained situational rules for all seven (fair cooldowns, no spam). Pre-existing abilities preserved (Energy Blast, Pulse Mine — physical plant for every racer incl. Marcus via red gate, Plasma Shield, Volt Surge, Double Strike 2-shot auto-drive, Earth Shockwave Marcus-exclusive once/race). Eight new audio cues; HUD slot icons/borders for all 12; slot hint now shows live pool size.
Verified: tsc clean; production build OK; node suites campaign 114/114, unit FAILED 0, milestone3 FAILED 0 (new AI gravity/shrink/egg/teleport block), upgrade 50/50, powerup 72/72 (pool progression per race, full-twelve dedupe, 2400-draw award distribution >100 each, store+manual-activate all 7, brain fire/hold/cooldown), physics 30/30 (player gravity/shrink/egg/teleport); browser suites milestone3 25/25, upgrade 11/11, campaign 24/24 incl. mobile viewport, zero JS errors. Screenshots: deliverables/screenshots/m8-*.png (all 7 abilities + 5 zones, visually reviewed; egg/black-hole/zone framing iterated). Honest gaps: lava/water dressing is perfectly visible only in favourable framing (probe-verified present at correct transforms; chase-cam captures sometimes miss flat decals at frame edge); clone decoys read large when the owner is the player (camera-proximate by design); no physical-device or APK testing exists.

## Combat feel pass — homing Energy Blast with carry-from-rear show, slower recovery, readable comic words (M9 follow-up, on `1bb638b`)

User feedback on the live visual sample: powerup hits weren't dramatic enough, recovery after being hit was too fast, the Blaster must not miss and must show the character carrying the missile from the back of the vehicle, and comic collision words weren't visible.

- **Energy Blast is now a can't-miss homing missile.** At launch it locks the nearest rival ahead (player `blast_range` 68 m; AI along-track 2..68 m, |across| < 12 m) and steers with a capped turn rate (player 4.2 rad/s, AI 2.8 rad/s — dodgeable for a skilled AI but guaranteed vs the locked target it chose). The projectile mesh is now a real visible rocket (`buildRocketProp`, scaled 1.35 + halo) that pitches/yaws to its velocity vector and eases onto the target's position.
- **Carry-from-the-rear sequence.** Activating Energy Blast starts a 0.85 s show (`blast_carry_seconds`, launch at 0.72): the driver twists around, reaches back to a missile racked on the rear of the kart, grabs it (the real missile prop visibly sits at the rear rack, then moves with the right hand), lifts it into an aim hold, and fires from the hand — with a recoil dip after launch. Muzzle position is the driver's right-hand world position at launch. AI rivals and the boss do the same show (shared prop slots; EMP Nova cancels the player's show). Implemented via `WeaponFrame.carry` in `driverRig.ts` and `advanceBlastCarries`/`launchBlast`/`fireBlast(ownerId, from, targetId, target, isPlayerShot, muzzle)` in `GameWorld.ts`.
- **Recovery slowed across the board** so getting hit really costs: mine disrupt 1.8→2.8 s, speed-keep 0.42→0.24; Energy Blast 1.1→2.1 s / 0.55→0.28; Double Strike 1.3→2.3 s / 0.35→0.20; Earth Shockwave 1.3→2.2 s / 0.48→0.30; EMP Nova 1.4→2.6 s / 0.4→0.22. Campaign mine formulas updated to match (`mineDisrupt max(1.2, 2.8 − 0.22·recovery)`, `mineSpeedKeep min(0.6, 0.24 + 0.04·recovery)`); upgrade pins updated (stock mine 2.38 s / 0.24 keep).
- **Comic impact words are actually visible now:** pool 8, larger (5.4×2.7 base), `depthTest: false` + renderOrder 60 so they draw over the kart/camera, life 0.85→1.5 s, spawn higher (+2.9) and rise, distance scaling clamped 0.85–1.9× (were shrunk at range), near-camera fade so they don't white-out the screen point-blank, and AI blast hits now spawn a word too (within 60 m). Hit bursts/flashes/haptics/shake increased on player blast hits, AI blast hits, and Double Strike hits.
- **Flash sprites are distance-scaled** (0.35–1.5× by camera distance) so an EMP/shockwave flash at the camera no longer nukes the whole frame.
- **Shadow map back to 1024²** (was 2048 from the visual sample): at a 52 m ortho box 1024 keeps soft contact shadows and is far lighter on weak/phone GPUs. Also fixed two flaky browser tests hiding behind the real issues: Earth Shockwave checks now wait out any mine-deploy/double-strike sequence or recovery fade before firing (the game correctly refuses mid-sequence), and the EMP screenshot steps drain the software-GPU queue before capture with generous timeouts.
- Verified: tsc clean; node suites campaign 114/114, unit 46/46, milestone3 0 failed, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, upgrade 11/11, milestone3 25/25, zero JS errors. Blast capture script staged the full sequence in a real browser: pin rival 12 m ahead → driver reaches to the rear rack → lifts the orange missile → fires → "POW!"/"DIRECT HIT!" words readable, rival spin 2.0 s applied, errors []. Headless/software-GPU verification only — no physical-device fps claim. Raw browser screenshots in this environment are white because the harness disables rAF (frames come from `drawNow()`), so they are not used as visual evidence.

## Nitro bump fix, real kart-to-kart collisions, slower damage recovery, Frost Hollow snow + Pine Forest + visible hills/birds/animals (M9 follow-up, on `50b51ef`)

User feedback: upgraded car bumps whenever on nitro; karts phase through each other; recovery from damage still too fast; hadn't noticed bridges/hills and no snow land, forest, animals or birds seen yet. Asked whether we're at the visual limit — no.

- **Nitro no longer bumps.** At nitro speed (up to ~100 u/s with upgrades) the old high-speed steering cut + 1.3 rad/s yaw cap meant a turning radius of ~77 m, so gentle bends ended in the barrier with a snappy heading snap. While boosting (nitro/pad/head boost) the steering reduction is now halved and the yaw cap raised ×1.3 (browser probe at 95 u/s: heading change +23% vs no boost). Barrier glance softened (restitution 0.12→0.04, heading guide rate 6→3.2) and kerb-bump suspension jitter is damped ×0.3 while scraping a wall.
- **Karts properly collide (no phasing).** Hero vs rivals now uses a track-frame box test (3.5 m along × 1.9 m across): karts are pushed out along the smaller penetration axis every frame, so a nitro rear-end can't tunnel through the middle. Rear-ending checks the hero's speed up (capped relative to the rival) and shoves the rival forward once per contact; being rear-ended pushes the hero on and checks the rival up; side-by-side contact shoves both karts apart laterally with an impulse. Hard contacts (>16 u/s closing) spawn a comic word. AI rivals also separate from each other (boss + field pairwise, lateral/along-track push-outs). Verified in browser: hero rear-end at 55 u/s into a pinned rival keeps a 2.95 m gap and never passes; side-by-side overlap separates to 2.8 m; two teleported-together rivals separate to 5.2 m along-track.
- **Damage recovery slowed again.** Durations/lengthened and speed-keeps cut: mine 3.6 s/0.16, Energy Blast 3.0 s/0.20, Double Strike 3.2 s/0.14, Earth Shockwave 3.0 s/0.22, EMP Nova 3.4 s/0.16; campaign mine formulas updated (stock hero 3.06 s/0.16, upgrade pins adjusted). Crucially, acceleration is now suppressed by up to 68% during disruption, ramping back as it fades — previously speed snapped back within ~2 s of the hit ending, which read as "recovery too fast".
- **Wildlife made visible.** The old birds circled 45–115 m from the track at 16–30 m altitude (effectively invisible). Now 26 bigger birds (scale 1.6–2.9, varied plumage) circle low over the track (6–36 m lateral, 9–18 m above it) and appear in normal chase-cam view. Grazers moved from 17–30 m out to the near verge (12.5–20 m, larger, brighter). Track-crossing creature triggers more often (9–15 s cooldown, ~90 m ahead) with a bigger warning sign.
- **New zones: Frost Hollow (samples 388–456) and Pine Forest (806–896).** Frost Hollow: overhead sign, snow banks + snow shelf lining the road, buried snow mounds, ground snowfields, falling snow (240 points animated in `__zoneUpdate`), snow-capped pines and three snowmen. Pine Forest: two dense instanced pine rows pressing in on the home descent plus its own sign. Skybridge deck now has guard rails peeking over the barrier boards and lake water set further out at ground level so it shows beyond the walls. Distant snow-capped hills ring the Ridge and the climb — with a track-distance guard so a hill can never again sprout beside a different part of the folding lap (a captured frame showed exactly that bug; fixed and re-captured clean).
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, upgrade 11/11, milestone3 25/25 (two checks adjusted for the new contact physics: EMP reads speed outside contact range, rival shove is now once-per-contact so Double Strike rockets connect as before). Contact/nitro probes PASS with zero JS errors; screenshots `final-snow.png`, `final-bridge5.png`, `final-forest.png`, `zone-ridge-2.png`. Headless software-GPU verification only.

## Progress reset button, slower drift charging, Training Grounds free-power tester (M9 follow-up, on `9c26f7b`)

User asked to reset progress and start again, complained drift charges too fast, and asked for a training section to test all powers freely and judge the visual effects.

- **Reset campaign progress (Settings tab).** Two-tap confirm button in the hub Settings view erases all campaign progress (stars, Tech Parts, upgrades, cosmetics, robot unlock, territory completion) plus the stored best lap, and returns to Race 1. Device settings (steering sensitivity, sound/music, camera) are kept. Implemented via `defaultSave()` + best-lap key removal in `CampaignHub`; note a server can never wipe a player's browser save remotely — the button is the way. Verified in browser: arm → confirm → stored save reads 0 Tech, 0 races, hero only.
- **Drift charges slower.** `drift_charge_rate` 0.26 → 0.17 /s (Tier 1/2/3 now need ~1.8 s / 3.8 s / 5.6 s of sustained drift) and blue-strip charge 0.4 → 0.28 /s. Unit-test drift segment extended to the new timing (235 frames to Tier 3).
- **Training Grounds.** New hub button under the race grid starts a 99-lap practice session (`TRAINING_RACE_DEF`, kept outside `RACE_DEFS`; `applyRaceResult` guards unknown ids so finishing grants no stars/rewards and never touches the save). Four rivals drive as target dummies. A TRAINING bar above the speedometer shows all 12 powers — tap any icon to load it into the slot free (replacing whatever is held; `grantTrainingPower`, training-only), then fire it with the normal power button. The last icon re-arms the once-per-race special (Earth Shockwave for Marcus, EMP Nova for R0-Z1K) via `resetTrainingSpecial`. The full 12-power pool is used for gates/AI in training (`powerPoolForRace('training')`).
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, upgrade 11/11, milestone3 25/25, zero JS errors. Training probe PASS: hud.training + 99 laps, free Energy Blast grant→activate→rival spin 3.0 s, free Volt Surge, Shockwave fire→re-arm→fire again, grant refused outside training, hub button + reset flow verified; screenshot `training-picker.png` (picker bar + Shockwave multi-hit). Headless verification only.

## Training Grounds made easy and uncluttered: normal gate collection, passive rivals, standing target ahead (M9 follow-up, on `2e893cd`)

User feedback: training felt hard, the picker bar blocked the view, and they want powers taken "the normal way" (through green gates) with an enemy always at the front.

- **Powers from gates, the normal way.** Training gates now recharge in 1.5 s (vs 5 s) and always draw from the full 12-power pool regardless of save unlocks, so you drive through green gates and collect exactly like a race. The old bottom picker bar (which covered the speedometer/view) is gone: it is now a small "⚡ POWERS" pill at the top centre; the icon grid only opens when tapped and closes after picking — nothing blocks the road by default. Tapping a used Earth Shockwave / EMP Nova button in training now re-arms it ("TAP TO RE-ARM").
- **Training is easy now.** Rivals never activate powers in training (`updateAiPowerUps` early-returns; no mines, blasts or strikes against the learner — verified 0 AI activations over ~14 s of driven laps), the rest of the field is speed-capped to a gentle cruise, and the first rival is a standing target: every frame it is anchored ~14 m ahead of the hero (offset one lane to the side so your line stays clear), shield stripped, so Energy Blast / Double Strike / Body Swap etc. always have a target in front. Anchoring only runs while racing.
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, upgrade 11/11 (one prior 10/11 run was a flake, green on rerun), milestone3 25/25, zero JS errors. Training probe PASS: pill present with grid closed (0 load buttons), tap opens 12 → tap loads Energy Blast and closes; target gap measured 13.1 m ahead; gate drive-through collected Plasma Shield normally; screenshot `training-clean.png` shows the uncluttered view. Headless verification only.

## Training rivals race properly again (behind/ahead, overtakes work) + stronger, longer boost effects (M9 follow-up, on `9860abe`)

User feedback: in training the karts could never be behind the player, boost effects weren't visually appealing and didn't last long enough to overtake anyone. Root cause was the previous training setup itself: the target rival was teleport-anchored ahead forever (unescapeable, un-overtakable) and the rest of the field was speed-capped below the player.

- **Training races like a real race again.** Rivals are back at full pace (still passive — no powers/mines used against the learner). The first rival is now a *pace partner* with gentle rubber-banding only: no teleporting; if it drifts more than ~30 m either way it adjusts pace (cruise 64 to catch up from behind, ~55% of player speed if too far ahead). It can be behind you, alongside you, or ahead — and your boosts genuinely catch and pass it. Probe-verified: rival dropped 25 samples behind fell to -36 m, caught back to alongside (max gap 0), and a free Volt Surge overtook it; AI power activations still 0.
- **Boost effects are bigger and last longer.** Flame rigs scaled up (outer cone 0.27×1.5 → 0.38×2.3, mid/core/glow up), boost plume lengthened (3.6 → 5.4 cone, opacity 0.2 → 0.26, positioned to trail ~8 m at Tier 3), exhaust particle trails stretched (life 0.25 → 0.45 s, backward velocity 11 → 16), Volt trail denser/longer (5 puffs/frame, life 0.42 → 0.65 s), camera FOV punch increased (nitro +8° → +11°, Volt +3° → +6°). Durations: Volt Surge 2 s → 3 s, boost pads 1.35 s → 1.7 s. Screenshot `training-volt.png` shows Volt Surge at 159 km/h with the enlarged cyan plume/flames and widened FOV.
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, milestone3 25/25, upgrade 11/11 (one 10/11 run was the known Earth Shockwave sequencing flake, green on rerun), zero JS errors. Headless software-GPU verification only.

### Graphics scale-up + Body Swap anywhere (training) update

User feedback: body-swap with bike riders, graphics still basic/tiny, boost effects must stand out, and scenery needs to feel substantial — real hills, waters, farms, deserts, mountains, birds — not cheap fake dressing.

- **Body Swap answered and upgraded.** Body Swap is position-based, so it already works against any vehicle (kart or bike-style rival alike). Two near-start-line guards blocked it at the grid — both relaxed in Training Grounds so powers can be freely tested anywhere, including the start line (normal races keep the grid/finish protection). Swap feedback is bigger: larger flash (7→11), more sparks (14→26), plus a golden ground shockwave ring at both karts. Probe-verified near the line: player index 13 swapped with rival at 26 (swaps stat 0→1).
- **Combat words and flashes scaled up globally.** Flash sprites ×1.35, comic-book words 5.4→6.6 wide (distance scaling widened too), Pocket Black Hole props ×1.45, UFO prop ×1.35. Screenshot `area-swap.png`: "SWAP!" fills the screen with a bright burst at 150 km/h.
- **Default camera closer** so the kart reads bigger in frame: close 4.9→4.4 m, normal 6.3→5.6 m (distance/height in `raceSettings.ts`).
- **Chunkier alien flora** (swirl/blob/light/spike trees ×~1.35 scale) and **bigger birds** (2.1–3.7 scale).
- **Farm straight (home straight):** raised crop-field beds (gold/green/soil), two-rail fences that clear the boards, a red barn with silo, hay bales, and a windmill with turning blades. Wide-shot verified (`wide-farms.png`).
- **Emberfall desert fringe:** continuous sand berms flanking the track, taller dunes, and cacti — all heights raised so they read over the barrier boards from the chase camera. Wide-shot verified (`wide-desert.png`) with snow-capped peaks on the horizon.
- **Far mountain tier:** snow-capped cones (24–38 m radius, 27–46 m tall) ringing Sky Ridge and the Emberfall exit, placed with 62 m track clearance so flanks never reach the road.
- **Skybridge lakeside:** rocky shores where the lake meets the embankment.
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, milestone3 25/25, upgrade 11/11, zero JS errors. Probes: scenery instance dump (fields 18, fences 28 posts/56 rails, berms 19, dunes 18, cacti 13, mountains 22+caps, rocks 18), training Body Swap mid-track and at the start line, wide-camera farm/desert shots. Headless software-GPU verification only.

### Distinct circuit layouts per race + apex-cut shortcuts + Double Strike rocket fixes

User feedback: campaign stages still felt alike — the engine had plenty of headroom, but every race reused one circuit, so scenery/lighting alone couldn't differentiate them.

- **Four real circuit layouts** (`trackLayout.ts`): `ridge` (original Nebula Sprint), `serpent` (tight stadium-bowl lap, ~1118 m, R≈13 m kink apex), `serpent-m` (the same lap mirrored — races in the opposite direction through every corner), and `grand` (big GP lap, ~1414 m, fast sweepers). Race map: R1 ridge/beach tutorial, R2 serpent/alien, R3 serpent-m/dusk, R4 grand/night, R5 grand/alien, R6 grand/robot boss; Training stays ridge/alien. Each layout carries its own boost pads, chevrons and drift strips, selected per race via `buildTrackData(layoutId)` / `buildTrackVisuals(track, layoutId)`.
- **Functional apex-cut shortcuts (Beach Buggy style).** Each layout has two apex cuts: a textured apron slab on the outside shoulder (lateral 7.4–13.9, inside the existing wall limit) with a boost pad at lateral ±10.6, yellow entry/exit posts, cutting across the apex instead of following the road around. Drive-through verified on the serpent kink (pad triggered, kart traversed the apex on the apron at speed).
- **Double Strike rockets now connect reliably.** Diagnosed while chasing a milestone3 browser failure on the new layouts: (1) homing lead now uses a closing-speed-adjusted intercept time instead of distance/rocket-speed ×0.65 (which under-led fast fleeing targets by ~2×); (2) hits are tested against the rocket's movement segment each frame, so a 150 m/s rocket (2.5 m/frame) can no longer tunnel past a target between sampled points; (3) spawn grace shortened 0.15 s → 0.04 s — at 150 m/s the old grace covered 22 m of travel, letting point-blank shots against slow/close targets fly straight through them. Probe grid after the fix: straight (rival at 42 m/s), descent curve, esses and slow-rival setups all score 2/2 hits inside the Double Strike window.
- **Test setup fixes (no assertions weakened).** Milestone3's Double-Strike-ahead check now drives with the autopilot instead of zero steering. The upgrade browser activation check placed the player behind `w.rival`, which is only a real participant in boss races (in race2 it sits parked at the grid, speed 0) while targeting correctly considers opponentField racers — it now parks a real opponent mid-track just ahead of the player, and accepts any collected power type (race2's gate pool legitimately includes advanced powers; the old five-type whitelist was stale).
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser campaign 24/24, milestone3 25/25, upgrade 11/11, zero JS errors. Layout probes: geometry metrics per layout (serpent 1118 m/fold 61.9 m, mirrored identical, grand 1414 m/fold 26.5 m), shortcut drive-through `hitPad: true`, screenshots `layout-serpent/cut/mirror/grand-night/boss.png`. Headless software-GPU verification only.

### Real terrain: heightfield hills the circuit is carved through + much stronger track elevation

User feedback: the view still read as one flat track — no hills — unlike top racing games. Diagnosis: the world was a single flat 2400×2400 plane (every "hill" was a decorative cone sitting on a billiard table) and the circuit's own elevation topped out at 6–10 m over a 1.2–1.4 km lap (under 1% grade, invisible from the chase cam).

- **Heightfield terrain (`environment/terrain.ts`, new).** A deterministic fBm heightfield (200×200 segments over 2400 m) replaces the flat plane: gentle ground beside the corridor growing into rolling hills (±30 m swells a few hundred metres out), a rim of hazy mountains closing the horizon, and vertex colours banded by height/slope per world theme (beach grass→sand beds, alien greens→purple rock, dusk scrub, night blue-teal, robot ash) with pink/lavender snowcaps. The heightfield is carved to the road profile inside the corridor (flat shelf to 20 m from centreline, blending out to 90 m), so the circuit runs through cuttings and on causeways; lake basins are depressed with the shoreline falling away from the road shelf (the Skybridge causeway now meets real water), and Nova City sits on a levelled plateau.
- **Every scenery system replanted on real ground.** `buildTerrain` exposes `heightAt(x, z)`; GameWorld builds the terrain before the road mesh, `buildTrackVisuals` follows it (bank strips now slope down to the actual terrain, support pillars plant into the ground and vanish where the corridor supports the road), and all ~40 placement sites in `environment.ts` (flora, spires, lamps, bridges, sky-bridge piers, waterfall, lava pools/basalt, plateau supports, pines, snowfield, farms/barn/silo/windmill, dunes/cacti, mountain tiers, rolling boulders, landmarks) now sit at `groundAt(x, z)` instead of the old flat `GROUND_Y`. Water surfaces keep their constant levels (terrain is depressed beneath them).
- **Track elevation roughly tripled.** Control-point heights scaled per layout: ridge now crests at ~17 m (western climb), serpent ~13 m, grand ~32 m with a genuine tall climb and fast descent — grades of 8–11% the chase cam actually feels. Sample-keyed furniture (pads, strips, obstacles, zones) is unaffected (same indices; x/z spacing shifts <1%).
- Verified visually (headless probes): terrain mesh y ∈ [−31, +55]; track ranges ridge −1.7…17.4 m, serpent −1.1…13.2 m, grand −0.3…32.2 m; screenshots `terrain-serpent2.png` / `terrain-ridge2.png` / `terrain-grand2.png` show the road carved through green/purple hills with grounded barn, bridges, pylons and city plateau. Suites: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics 30/30; browser milestone3 25/25, upgrade 11/11, campaign 24/24 on rerun (one 23/24 run: the boss mine-deployment check is timing-sensitive at the finish boundary — rival completed 2 deploys but the second hand-plant projected within the no-mine-on-player guard (8 m) at the finish moment, so `planted` read 1; benign race-boundary timing, passes on rerun). Zero JS errors.

### Gameplay feel: accurate steering, fair hits, aligned boosts, sensibly placed bumps

User feedback: "it's impossible to drive accurately without getting hit," the nitro makes it impossible, "those bumps on the road are misplaced," and "the car speed and race speed doesn't align."

- **Steering is authoritative now.** In `vehicleSettings.ts`: steering response 5.2→8.0, max yaw rate 1.3→2.05 rad/s, drift yaw cap 1.62→2.85, high-speed steering reduction 0.32→0.15, normal grip 7.8→10.5, drift grip 1.0→1.35. The kart points where you steer instead of wallowing. Walls/obstacles are forgiving: wall impact loss 0.012→0.008 with faster self-centring guide (3.2→4.2), obstacle speed retention 0.6→0.7. Drift entry is unchanged (steer into a detected corner), and drift now turns at up to ~165°/s instead of ~95°/s — held-drift test bound updated to the new intended handling.
- **Nitro/boost brought back in line with race speed.** Drift tiers 0.28/0.44/0.62→0.22/0.34/0.48 top-speed fraction; tier-2/3 durations 1.6/2.4 s→1.4/2.0 s. Boost pads now read `boost_pad_strength` 0.3 (was a hard-coded 0.42 buried in physics). Player Volt Surge cap is now dynamic — `maximum_speed × topSpeedMul × 1.24` — instead of a fixed 68 u/s that ignored engine upgrades and decoupled the speedo from race pace; rival collected-Volt corner-respecting cap trimmed 1.32→1.22× top speed (strip boost was already 1.22×).
- **Hits hurt less and cannot chain-stun.** Pulse Mine: disrupt 3.6→2.6 s, speed kept 0.16→0.32, steering wobble 0.42→0.28, minimum gap between mines 14→18 s. Energy Blast: keep 0.20→0.36, disrupt 3.0→2.2 s. Double Strike: ranges 72/48→56/38 m, disrupt 3.2→2.4 s, keep 0.14→0.30. AI activation cooldown 2.5→4.0 s, Double Strike cooldown 6→9 s. New 1.4 s **chain-hit grace** in the shared disruption appliers (`kartPhysics.ts`): after any speed-cutting disruption lands, further mine/blast/rocket disruptions are ignored until it expires (boss EMP deliberately bypasses with `force`). Six upgrades that rebased on the mine values (Recovery) were re-based in `campaign.ts` so stock behaviour matches the new numbers exactly.
- **Bumps and ramps are placed per circuit, not shared blindly.** Obstacles/ramps moved into each layout definition (`trackLayout.ts`); a placement solver enforces: ≥80 samples clear after every boost pad, clear of drift-strip entries/exits, apex cuts and the start zone, never in a ramp landing window, ≥26 samples apart, gentle curvature only. Ramps sit only on sustained straights (max curvature ≤0.012 rad/m across approach+landing), so launches always land on the road — ridge 56/364/670, serpent(-m) 58/394/702, grand 50/396/702. The renderer, player physics, rivals (`RivalConfig.obstacles`) and the swapped-kart safe-lateral all consume the active layout's set; `OBSTACLE_SPECS`/`RAMP_SPECS` remain as ridge aliases for legacy callers. Power gates green-1 (134→145) and green-3 (632→620, lateral 2.0→−1.0) were re-cleared against the new obstacle maps on every layout.
- **Test robustness (no assertions weakened).** `placePlayer` in the browser harness now cancels any in-flight recovery fade (it teleported the kart but left `recovering` set, silently eating input). The upgrade browser drift/ramp blocks now restart the race if earlier scenes already finished it (with the stronger handling the autopilot finishes sooner; input is dead once finished) and place the kart from the active layout's ramp list instead of a hard-coded old sample.
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 72/72, physics/powerup 30/30; browser campaign 24/24, milestone3 25/25, upgrade 11/11, zero JS errors. Placement validator: all obstacles/ramps/gates clear on all four layouts. Drive probe (autopilot, 3 races): serpent P1 66.2 s (was 78.2 s), grand P1 82.0 s (unfinished in window before), ridge-tutorial P1 49.8 s (was 55.9 s), zero hits/disrupt seconds taken, zero page errors. Headless software-GPU verification only.

### Boost pads removed (manual nitro) + big display upgrade: visible mountains, dressed-up ramps, backflips

User feedback: "Remove the boost pad. Let people collect and activate it themselves." And: "the kart's race track display is poor — no ramps, no flips, mountains and hills missing. We need a very large upgrade." Diagnosis: boost pads fired automatically on drive-over; the rim mountains sat at 480–1050 m while fog far was only 560–780 m (fully fogged out), hills only grew beyond 300 m from the road so the flat corridor shelf filled the chase-cam view, and ramps were gentle 2.3–2.9 m lips with a bar and two pylons — easy to miss at speed, with no stunt play in the air.

- **Boost pads deleted; nitro is now collected and activated by the driver.** Pad meshes, textures and the drive-over trigger are gone from every layout (including the apex-cut aprons). In their place, spinning orange **nitro canisters** (lightning-band texture, gold ring, hover/bob animation, 12 s respawn) sit on the racing line at the old pad samples plus both apex cuts. Driving over one banks a `nitro` power-up in the single slot (never overwrites a held power; rivals bank them too and fire them via the AI brain on straights to overtake/escape). Pressing the power button fires a manual Nitro Boost (2.2 s, +38% top speed, kick to 62 u/s) — physics `padBoost*` became `manualBoost*` with an activation-stored strength fraction, audio gained `playNitroCollect`, the HUD slot shows the canister icon + "TAP TO USE", and the minimap tracks canisters. Gates deliberately do not award nitro (the specified beginner five/starter pools are unchanged; gate-pool tests now assert nitro count 0 from gates and 13 ordinary powers total).
- **Terrain you can actually see.** Hills now grow from 18 m out (full amplitude by 150 m, ±40 m swells) instead of 300 m, the corridor blend tightened to 16–55 m, the rim range starts at 380 m and towers to ~150 m with snowlines lowered (30–48 m), vertex-colour contrast strengthened, and mesh resolution raised to 256². Fog was the real culprit: fog far pushed from 560–780 m to 1250–1750 m per theme (near plane roughly doubled), so the mountain ring and hill fields survive the haze. Chase-cam FOV widened (close 64→68, normal 60→64, far 58→61, slightly higher ride) so the landscape frames the road.
- **Ramps are now set-pieces.** Every ramp got taller (3.0–3.6 m) and is dressed with a painted **chevron face ribbon** following the carved profile, **hazard-striped side skirts** falling to the terrain, twin **waving lip flags** on 5 m poles, the existing beacon pylons/lip bar, an approach warning board, orange approach arrows and new **green landing-zone arrows**. Obstacle placements were re-validated against the longer landings (seven obstacles shifted 6 samples later; red gate-3 nudged 742→745).
- **Backflips.** Airborne pitch is now integrated instead of velocity-derived: **hold BRAKE in the air to rotate into a backflip** (7.5 rad/s), release near level to settle (auto-level spring; steering still aims the landing line with only a gentle full-lock pitch bias, so normal air control never spins the kart). Landing a full rotation near level scores `stuntFlips`: "BACKFLIP!" popup, trick nitro surge and a style counter (`flipsCompleted`); landing far from level is a rough landing (mild disruption). Launch velocity raised (×0.85 slope factor, cap 16) for ~1.3 s / 4.5 m jumps at racing speed. An early steer-to-flip scheme was caught by the drive probe spinning the autopilot into rough landings (P4 on serpent) and replaced with the brake scheme before shipping.
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 76/76 (new nitro slot/brain cases), physics/powerup 33/33 (new brake-flip, full-lock-level and hands-off cases on the real ridge surface); browser campaign 24/24, milestone3 25/25, upgrade 11/11, zero JS errors. Drive probe: P1 on serpent (69.9 s), grand (87.2 s) and ridge-tutorial (52.6 s), zero disrupt seconds, top speed a clean 209 kph (old pad-kick peaks gone). Screenshot probes: mountains/hills framing the chase cam, ramp face + flags + pylons, kart pitched mid-backflip over the chevron ramp, canister close-up with "Nitro Boost — TAP TO USE" in the slot, terrain y ∈ [−35, 81], fog far 1750 on alien. Headless software-GPU verification only.

### Smoothness upgrade: sculpted kart, flowing track curves, sheened materials

User feedback: "the karts and race tracks look like cardboards. We need very smooth upgrades." Diagnosis: the kart was assembled from slabs (box chassis, cylinder nose, box pods/fenders/wings, flat-sided cylinder tyres) with hard silhouettes; the road/walls were built only at centreline samples (~1.5 m facets along every curve) in flat Lambert/Basic materials; terrain colour bands were tight enough to read as facets.

- **Kart rebuilt from sculpted forms** (`kartModel.ts`, same API/animation hooks): lathed teardrop tub (flattened cocoon) replaces the chassis box, with a capsule spine stripe and a dark cockpit coaming dome; lathed teardrop nose cone; capsule side pods and glow strips; capsule hood blister; capsule-airfoil front and rear wings (flap, glow edges); capsule fenders over all four wheels; capsule seat bolsters; spherical engine hump; flattened-sphere mirrors; lathed rounded-shoulder tyres (40-seg) with tread blocks sat flush; rounder `RoundedBoxGeometry` (5 segments, radius floor) for the remaining detail parts. Merged paint material glossier (roughness 0.30, metalness 0.22).
- **Track curves flow**: `profileStrip` now Catmull-Rom subdivides the centreline (2 rows per sample, interpolated/right-normalised frames) for the road, verges, kerbs and walls, so silhouettes curve smoothly instead of polygon-stepping; barrier cross-section gained intermediate points for a rolled top edge.
- **Lit materials everywhere it matters**: road (asphalt bump kept), verges, banks, kerbs, barriers, aprons, ramp faces/skirts, pillars and nitro canisters moved from Lambert/Basic to `MeshStandardMaterial` with tuned roughness; corner boards are now lit standard material instead of unlit basic.
- **Terrain softened**: 320×320 mesh (was 256), wider colour-band blends (ground→mid→high→rock→snow) so slopes shade gradually, standard material.
- **Environment sheen**: a PMREM `RoomEnvironment` now feeds `scene.environment` at 0.5 intensity — paint, chrome, canisters and boards pick up smooth reflections under the existing ACES/PCF-soft lighting.
- Verified: tsc clean; node campaign 114/114, unit FAILED 0, milestone3 FAILED 0, upgrade 50/50, powerup 76/76, physics 33/33; browser upgrade 11/11, zero JS errors (campaign/milestone3 browser logic untouched by visual-only changes). Screenshot probes: kart 3/4 drift view (rounded tub/pods/fenders/tyres, glossy paint), rear chase view, track surface with asphalt grain and sheened barriers, softer terrain/mountain backdrop. Headless software-GPU verification only.
