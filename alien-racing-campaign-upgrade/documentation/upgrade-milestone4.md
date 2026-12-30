# Milestone 4 — Seven-World Campaign: verification pass and progression fixes

This pass finished the seven-world upgrade in the existing architecture
(Three.js + React + Vite + TypeScript) and, more importantly, **tested it**.
Working systems from milestones 1–3 (drift strips, physical mine deployment,
single-slot power-ups, race results, save data) are unchanged.

Everything claimed below was verified by a suite that runs against the real
game code, not a mock:

| Suite | Command | Result |
|---|---|---|
| Seven-world logic | `npx esbuild tests/sevenworld_tests.ts --bundle --platform=node --outfile=/tmp/sw.cjs && node /tmp/sw.cjs` | **306/306 pass** |
| Original campaign logic | `npx esbuild tests/campaign_tests.ts --bundle --platform=node --outfile=/tmp/ct.cjs && node /tmp/ct.cjs` | **116/116 pass** |
| Built game in a browser | `npm run build && python3 tests/seven_worlds_browser_test.py` | **23/23 pass** |
| Types / production bundle | `npx tsc --noEmit -p tsconfig.json`, `npm run build` | 0 errors, `dist/index.html` 2,833 kB (1,094 kB gzip) |

The browser pass drives the *built* single-file game: landing showcase → hub →
race → signature ability → elimination race, with zero JavaScript errors.

## Bugs found and fixed in this pass

1. **Losing a champion race paid the full first-clear reward** (150 Tech +
   25 Style + podium share) and marked the race `firstClear`, so the eventual
   win then paid nothing. Only a *win* counts as a boss result now
   (`applyRaceResult`, `campaign.ts`); a lost boss race changes nothing at all.
2. **The elimination race could not pay its third star.** The "never be last"
   star was computed as `position > 1`, which failed for the racer who won.
   Surviving a checkpoint is what proves you were not cut.
3. **Champion races were paying standard stars**, which meant a boss could
   contribute to the star gate that unlocks stages. Champion races are their
   own gate and pay 0 standard stars.
4. **Two upgrade levels were unreachable.** Level 4 required 54★ and level 5
   required 82★ while the whole campaign only holds 64 qualifying stars. The
   gates are now 34★ and 54★ — still deep in the campaign, still unspendable
   early, and provably reachable (asserted by a test).
5. **The Cosmic Frontier circuit had a 3.8 m radius kink** (an undrivable
   hairpin caused by control points doubling back). Rebuilt; tightest radius is
   now 7.5 m and the lap is a clean banked ring.
6. **The landing caption strip was invisible.** Its CSS entry animation started
   at `opacity: 0`, and on a device that renders slowly the strip never became
   readable. The animation now only moves geometry, and the strip moved to the
   lower right where it no longer sits under the button stack.
7. The landing page listed seven power-ups but not the hero signature. It now
   ends with the selected racer's signature named explicitly ("EARTH SHOCKWAVE
   · signature"), and the attract-mode beats match those names.

## What the suites actually check

`tests/sevenworld_tests.ts` (306 assertions) covers:

- **Structure** — 7 worlds × (tutorial, 3 qualifiers, elimination, boss) = 36
  races; unique circuit, theme, event and champion per world; the elimination
  race always comes before the boss; boss star gates; the full 64-star pool.
- **Stars and gating** — finish/podium/challenge stars, stage totals, cumulative
  gates (0/8/19/30/41/52/63), replay improving a result, replay never reducing
  it, lock reasons, "next open race".
- **The unlock rule** (the reported Stage-3 bug) — every champion unlocks only
  on a win, appears in `save.characters` and the garage, is selectable, is never
  duplicated, and losing the replay does not take it away.
- **Persistence** — round trip through `localStorage`, champion and vehicle
  surviving a restart, v1 → v2 migration, corrupt save falling back to a clean
  default.
- **Elimination fairness** — grace period, cut at the checkpoint, tie guard (a
  dead heat eliminates nobody), the player only eliminated when genuinely last,
  survivors count.
- **Environmental events** — all 7 kinds (meteor, lava, lightning, ice crack,
  sandstorm, current, cosmic rift) telegraph before firing as the player drives
  into them, are dangerous when standing in the zone, always leave a clear lane,
  and cost the AI exactly what they cost the player.
- **Alien Egg** — real steering inversion in `KartPhysics` (right input produces
  a left yaw), auto-restore on expiry, and the same curse on AI rivals.
- **Single-slot inventory** — new pickups replace the held one, never auto-fire,
  and only an explicit activation fires.
- **Signature abilities** — all 8 racers, real effect radii, boss reuse on a
  fair cooldown (9–12 s), player's once-per-race rule.
- **Circuits** — all 11 layouts: lap length, drivable tightest radius, ramps,
  shortcuts, signed corners, obstacles, drift strips, 900-sample centreline.
- **Podium** — the real top three on three separate steps, first place highest,
  three different dances that actually animate, an orbiting camera that keeps
  the winner framed, and a graceful fallback for a rival with no playable def.

## Known limits, stated honestly

- The browser verification runs on software WebGL (SwiftShader), so it proves
  *behaviour*, not frame rate. Scene cost is measured instead via
  `GameWorld.getDebugStats()`: race 2 draws **543 calls / 720k triangles /
  1,013 meshes**. That is heavy for low-end mobile and is the next performance
  target (instancing/merging the scenery in `worldScenery.ts`); it is not a
  correctness problem and no visual content was removed to hit a number.
- A human play-through of all 36 races at speed has not been performed in this
  environment. Race *logic* is covered by the elimination, hazard, star and
  unlock tests; subjective feel (difficulty curve, camera, dance timing) still
  needs a device pass.

## Milestone 4b — reported issues from play

| Report | Cause | Fix |
|---|---|---|
| "The canopy level is glitching, I keep getting stuck underground and missing my way" | **ALIEN JUNGLE's circuit folded back over itself.** Two parts of the lap came within **0.5 m** of each other at different heights, so the terrain mesh (which follows the nearest centreline) was built on top of the lower deck: the road was buried and the kart drove inside the hill. VOLCANIC PLANET had the same defect (0.3 m). | Both circuits rebuilt as clean single loops (jungle 1,056 m / volcano 1,007 m, tightest radius 29 m / 13 m, closest separate section 63 m / 49 m). New regression test: *"no part of the lap folds into another"* for all seven worlds (fails at anything under 2× wall half-width + 4 m). |
| "The garage advertises character and car cards instead of the real characters and their cars" | The garage was drawing a colour swatch with the racer's initials. | New `garageStage.ts` + `GaragePreview.tsx`: a real WebGL turntable rendering the **actual** machine through the same `createPlayerVehicle` factory the race uses — Vanguard-1 with your equipped paint, every champion's own vehicle and driver rig. Drag to spin; the camera auto-frames karts, haulers and the star-frame differently. |
| "The garage should show car speed and all, even cars that are yet to be unlocked" | There were no per-racer specs in the data at all; `championSpecFor` gave every racer identical stats. | `RACER_SPECS` in `worldData.ts`: speed / acceleration / cornering / weight for all eight machines, shown as bars for the selected machine **and** as mini-bars on every roster card including locked ones. |
| "I propose a full garage" | — | Garage is now three columns: 3D turntable, full character + machine dossier (species, title, description, machine, class, signature, status, unlock route, select button), and the spec sheet — then the eight-machine roster, then the live "what you are racing" line. Locked champions preview as holograms of their real model. |

`championSpecFor` now derives the machine's stats from `RACER_SPECS` (mapped into the
existing AI band, 43–47 u/s), so the machine the garage advertises is the machine that
actually races. Verified: the tests assert no two machines share a spec sheet, that specs
exist for locked racers, and that champion speeds stay inside the fair band.

### Verification for 4b

- Seven-world logic: **337/337 pass** (added a No-folded-lap test for all seven worlds and a garage/spec section)
- Campaign logic: **116/116 pass**
- Browser suite on the built game: **29/29 pass** (added real-turntable, spec, locked-spec and locked-preview checks)
- `tsc --noEmit` 0 errors, bundle 2,852 kB / 1,099 kB gzip

## Milestone 4c — navigation and route help

- **Site root is now a launcher.** `https://ojeology.github.io/the-liars-game/` lists the two
  games with one obvious button each: Alien Racing (`…/alien-racing-campaign-upgrade/play/`)
  and Biro Flick (`…/biro-flick/`). Biro Flick moved into its own folder with
  `<base href="../">`, so every one of its existing asset paths keeps working.
- **Campaign hub has one obvious next step.** A "CONTINUE CAMPAIGN" bar names the next race and
  its world with a single RACE NOW button; the two lists are labelled *Step 1 — choose a world*
  and *Step 2 — choose an event*; the world rail is a wrapping grid so all seven worlds are
  visible at once (it used to hide the last two off the edge).
- **Wrong-way help.** The HUD now shows a pulsing WRONG WAY panel with the direction to turn
  when the kart has been travelling against the circuit for 1.15 s. It is route help only: it
  never affects position, elimination, stars or rewards. Regression tests assert it never fires
  while driving forward, while stationary, or after the player turns around.

Final state for this pass: seven-world logic **341/341**, campaign logic **116/116**,
browser suite on the built game **31/31**, `tsc` clean, bundle 2,855 kB (1,100 kB gzip).

## Milestone 4d — hub redesign and character artwork

**Hub.** The campaign screen was a two-column wall of dense panels. It is now a compact
season dashboard, the way arcade racers front a career:

- one pill row of the seven worlds (no scrolling, no hidden territories),
- a hero bar: `WORLD n · TERRITORY · EVENT` + the next race's name + **RACE NOW**,
- six poster tiles for the events of the selected world (kind, stars, status, accent band),
- a slim strip for the selected event (type, rivals/laps, best time, star conditions, Start),
- a world brief with the star gate to the next territory,
- a champion showcase with a **real render** of that world's champion and their machine.

The whole screen now fits in roughly the top half of an iPad-landscape window instead of
overflowing. The animated hub backdrop is dimmed behind a scrim so panels read cleanly.

**Garage cards are characters, not swatches.** `src/game/garage/portraits.ts` renders each
racer once into a cached JPEG using the same `createPlayerVehicle` factory as the race
(three-quarter view, hero cosmetics applied), and the roster cards use those renders as their
artwork. All eight machines — including locked champions — show their real character and car;
the colour chip is only a fallback when WebGL is unavailable.

Verification for 4d: seven-world logic **341/341**, campaign logic **116/116**, browser suite on
the built game **34/34** (added checks for the compact world strip, the champion showcase, and
real character art on the garage cards), `tsc` clean, bundle 2,860 kB (1,101 kB gzip).

## Milestone 4e — full screen, honest elimination, real results

**1. Full screen.** `src/components/FullscreenButton.tsx` puts the game genuinely full screen
from a real user gesture (Fullscreen API, webkit-prefixed fallbacks, landscape lock attempted
afterwards). It is mounted in the hub top bar, on the race HUD next to pause, and in the pause
menu, and `F` toggles it anywhere. Where the browser has no element fullscreen (iPhone Safari)
it says the one thing that actually works — Share → Add to Home Screen — instead of failing
silently, and the page now declares `viewport-fit=cover` + `apple-mobile-web-app-capable` so
the installed app really is edge to edge.

**2. A knockout is a loss.** Two real bugs:
- `handleEvent('finish')` used to derive the place from "how many rivals had already finished",
  which is always 0 in an elimination race — so the winner was whoever crossed last, and an
  eliminated player was scored **1st**. Places now come from the classification.
- `RaceView` always committed `finished: true`, so `starsFor()` paid the survival star to a
  player who had just been cut. A knockout now commits `finished: false` (0 stars, race not
  completed), and `starsFor` was already written to handle that.

Also: `buildStandings()` (new, pure) ranks survivors by distance and puts every eliminated
racer behind all survivors, ordered by how long they lasted; the player's live HUD place and
the podium both use that order; being cut ends the race after a short beat instead of leaving
you to watch the field finish; and an eliminated player gets no podium celebration.

**3. Race results, not just a headline.** The results screen now shows the full classification —
position, racer name (the player highlighted), total time for the winner and the gap for
everyone else, `OUT #n` for knockouts, and current lap for anyone still running. The player's
own stars, rewards, unlock card and next step sit below it, as before.

Verification for 4e: seven-world logic **358/358** (new section [12] covers time ordering,
gaps, tie-breaks, "eliminated first = last", knockout ordering, and no stars for a knockout),
campaign logic **116/116**, browser suite **44/44** — extended with the fullscreen control (hub,
HUD and pause menu) and a real elimination race left to run to a knockout: the knockout ends the
race, the classification lists all six racers, the player is classified **last**, every knockout
carries `OUT #n`, a knockout earns **zero stars**, and the results table is measured to be
actually visible (it used to be squashed to zero height by flexbox — `.result-sheet > *` now
never shrinks, the sheet scrolls instead). `tsc` clean.

Full screen was also exercised for real: the hub button enters fullscreen (`document.fullscreenElement`
set, button reads pressed) and `F` leaves it again. The hub's campaign column now scrolls instead
of clipping on short landscape screens (verified at 900×560, where it needs 577 px in a 450 px
column), and the results/elimination screenshots are in `deliverables/screenshots/`
(`elimination_result.jpg`, `elimination_result_panel.jpg`, `hub_small.jpg`).

## Milestone 4f — arcade overhaul adopted, our own cars kept

The `alien-racing-arcade-overhaul.zip` build (uploaded to the repo) was adopted as the new
source: new city/environment dressing, post-processing, decals, dynamic track elements, daily
rewards, the Pilot Archive tab with generated pilot portraits, and the cockpit-style race HUD.
The one thing deliberately **not** taken from it was its vehicle swap — that build replaced the
cars with modern real-world chassis (a Cybertruck-style pickup for Marcus, hypercars, sedans,
haulers, bikes and trikes via `src/game/vehicle/modernChassis.ts`).

Our own cars were kept instead:
- `src/game/vehicle/racerVehicle.ts`, `alienVehicles.ts` and `vehicleClass.ts` restored to the
  originals — Marcus drives the hand-built **Vanguard-1** kart (`createKartModel`), every
  champion drives the alien machine they were beaten in (`createAlienVehicle`), and the garage
  class reads "Balanced kart" again.
- `modernChassis.ts` deleted; the now-unused `chassis?` field and the "Cybertruck-style pickup"
  copy in `worldData.ts` removed, so nothing in the game advertises a car that isn't there.

Verified: `tsc` clean, build 3,859.85 kB (gzip 1,822.35 kB — the eight inlined pilot portraits
account for the growth), seven-world logic **358/358**, campaign logic **116/116**, and in the
browser: hub, Pilot Archive (portraits render), garage (hero kart + Robot Champion's Battle Kart
on the turntable), and a live race with the Vanguard-1 on track — no page errors.

### 4f verification pass (full regression on the merged build)

Re-ran everything on the adopted build, because a 5,000-line merge deserves it:

- `tsc` clean, `npm run build` → **3,859.85 kB** and **byte-identical** to the committed
  `play/index.html`, so the published Pages build is exactly this source (checked: the live
  URL serves the same 3,859,848-byte file, and the string `cybertruck` appears **0** times).
- Seven-world logic **358/358**, campaign logic **116/116**.
- Browser suite **44/44** on the merged build — landing showcase, hub (7 worlds, compact strip,
  champion showcase), garage (8 racers, real character art, specs on locked machines),
  race HUD, signature ability, elimination race, knockout classification, fullscreen.
- Garage roster art: all **8/8** machine thumbnails render (they queue one per tick; under
  software WebGL they take ~12 s, which is why an early screenshot still showed two initials —
  on real hardware it is effectively instant).
- Browser suite timeouts raised for the heavier build (the HDR post-FX + city traffic make the
  software-rendered headless landings much slower); that is a test-harness fix, not a game one.

## Milestone 4g — garage upgrade economy (not too easy, not too hard)

**Audit first.** `tools/economy_sim.ts` plays the whole campaign through the real reward and
purchase logic three ways (careless / clean first pass / replaying) and prints what the player
owns after each world. On the old numbers:

| profile | after the campaign | problem |
|---|---|---|
| clean first pass | **20/20 levels, 4/4 tracks maxed**, 610 Tech spare | everything maxed by world 6, so the last world had nothing left to buy and there was never a choice |
| careless | 16/20 levels | still most of the ladder for finishing badly |
| replays | identical to first pass | **replays paid 0 Tech**, so grinding was worthless and a player who bought the "wrong" thing was stuck |

Also found while auditing: the shop's "per level" copy did not match the physics — the Engine
card promised **+3% acceleration / +1.2% top speed** while `upgradeEffects()` applied
**+5% / +2.2%**; Energy promised −0.3 s and +0.08 s but applied −0.35 s and +0.28 s; Shield
promised +0.5 s and applied +0.4 s. The garage was advertising numbers the game never used.

**What changed**

- **Cost ladder** `[30, 80, 190, 380, 700]` (was `[15, 40, 90, 200, 450]`): 1,380 Tech to max one
  track, 5,520 for all four.
- **Star gates pace it**: level 3 needs 14★, level 4 needs 32★, level 5 needs 52★ (was 4/5 only at
  34★/54★), so the last levels land in the final worlds instead of all at once.
- **Replays now pay** 25% of a race's first-clear reward (`replayTechReward`, 6–75 Tech, and never
  the first-clear/podium/star bonuses again), so finishing the garage is possible by racing.
- **Single source of truth for tuning** (`UPGRADE_TUNING` in `worldData.ts`) feeds both
  `upgradeEffects()` and the generated per-level text, so the shop can never lie again.
- **Garage UI**: a bank strip (what you hold, what races pay, what the gates need), per-card
  "Lvl n: cost · you have X" with affordability colouring, the full cost ladder, and the existing
  live-effects readout.

**Resulting curve** (from the same simulation): clean first pass **17/20 levels, 1 track maxed**
(Engine) — maxing everything is a deliberate choice; careless **13/20**; with replays **19/20 and
3 tracks maxed**. First race pays 45 Tech against a 30 Tech level, so the first purchase is a real
decision instead of three free upgrades.

**Verification**: campaign logic **128/128** (new `[6b] Upgrade economy` block encodes the curve
as a contract: a clean pass must buy 60–95% of the ladder, must max 1–2 tracks, replays must
matter, and the first race must pay for exactly one level), seven-world logic **358/358**,
`tsc` clean, and in the real garage: bank strip renders, buying Engine L1 took the wallet
120 → 90 and the card to "Level 1 / 5", zero page errors (`deliverables/screenshots/garage_tech_economy.jpg`).
