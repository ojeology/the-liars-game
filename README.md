# BIRO FLICK — Level 1

Nigerian schoolyard-inspired biro flicking, played on a pool-style table. Static single-player game, first to two rounds. No accounts or leaderboard.

## How to play

A coin toss chooses the first striker. If you defend, drag the blue biro into position and confirm. When you strike, touch and hold on the table, drag toward the desired point, and lift your finger to keep that aim. Set **FLICK POWER** with the gauge and tap **SHOOT** to flick. Releasing or cancelling a table drag never fires. You can inspect or change power while the 20-second decision clock runs. In **VIEW**, drag to orbit or pinch / use + and − to zoom. Return to **AIM** before shooting. The camera, not the physics table, moves.

The mint reticle follows your intended table point. The white line is your biro's simulated centre path; the red line is the opponent after a predicted contact. When there is no predicted movement yet, the short red dash identifies the opponent rather than pretending it will move. White rings indicate biro contacts, amber rings rails, teal rings possible final positions, and orange rings possible exits. The path is labelled direction-only or partial during calculation. It simulates the currently selected power; unlike the previous power-timing system, a human shots introduce no extra angular bias. The actual shot and forecast use the same direction and power. Results are **estimates**, especially for glancing collisions. The cue/forecast always uses the reversed direction if OFF GUARD, even though the reticle still represents the place you are trying to aim.

## Headmaster's Hypnose

The Headmaster maintains a marked purple HM zone in the centre of the table. When either entire biro fits inside the outer ring (all physical shape corners must be inside), that biro becomes **OFF GUARD**: its shots go in exactly the opposite direction. The forecast shows that reversal. The ring is wide enough to contain the full biro. It lasts **eight seconds of that biro's own decision time**, paused during movement, animations and the other side's decision; it is locked in when a shot is fired. Leaving and re-entering the zone can trigger it again; standing in it does not repeatedly refresh it. Both players are subject to the same rule. The UI shows who is affected and the remaining time. Round reset clears the effect.

The older visual-only player focus treatment remains: hold a cap/tip aim still for 1.2 seconds and a simulated contact can show a quiet focus ring. It does not aim or change physics. This presentation effect is separate from the Headmaster's real Hypnose hazard. Stability is not health or an active shield: it affects rotational damping. There was no existing shield/defence ability in the available repository/history; the OFF GUARD reversal implements the user's clarified rule rather than pretending to disable a nonexistent ability.

## Rules and progress

The human has exactly **20 seconds** for a decision; the CPU retains 15. The five-second warning and existing timeout penalty remain: the other player gets two consecutive moves. The clock is paused during shot animation and physical movement. A continuous drag does not pause the deadline or fire before release. AI still samples possible shots and uses its existing power timing.

Local progression records real matches, wins, direct/bank/precision hits, player-caused eliminations, one-flick eliminations, comebacks, streaks and best wins. Ranks and achievements use actual verified results. Daily is a deterministic UTC single-round fixed setup: eliminate the CPU with your own hit within three human flicks. Replay and personal records are local only. The same Headmaster rule applies to daily play. Storage failures leave play available in memory; corrupt records are backed up where possible and future versions are not overwritten. Clearing browser storage loses local records.

## Implementation checklist

- **Complete:** 3D elongated biro rigid bodies, rails/openings, friction/spin, pen/rail sounds, impact and exit feedback; original illustrated flicking hand.
- **Complete:** touch drag to aim plus separate power and SHOOT, persistent reticle, isolated two-biro simulation forecast, orbit/zoom/reset, human 20s and CPU 15s, existing timeout/turn/scoring rules.
- **Complete:** Headmaster mark, OFF GUARD warning, eight-second reversed shots for either side, forecast reversal, round reset and re-entry handling.
- **Complete:** local rank, achievements, match summary/rematch and deterministic local daily records.
- **Clarification:** no prior active shield/defence or Headmaster boss encounter exists in the available code/history; this is a Headmaster-controlled table hazard, not a newly invented shield or full boss fight. Real physics collisions and strategic shots remain the attack mechanics.
- **Limitations:** AI and optional target search can synchronously cost time on slower devices. The preview is computed in batches and can temporarily be partial; high-spin glancing outcomes can diverge. Sound is procedural; the hand is a single illustration, not a finger rig. Physical Android/iOS testing has not been performed.

## Run and test

Run `python3 -m http.server 8000` and visit `http://localhost:8000/`. Paths are relative for GitHub Pages. Three.js r160 and Cannon-es 0.20.0 are bundled with MIT licenses.

Run `node tests/physics.mjs`, `node tests/aiming.mjs`, `node tests/upgrade.mjs`, `node tests/master.mjs`, `node tests/turns.mjs`, `node tests/danger.mjs`, `node tests/forecast.mjs`, `node tests/progress.mjs`, `node tests/aim-preview.mjs`, and `node tests/hypnose.mjs`. `tests/browser-input.cjs`, `browser-zone.cjs`, `browser-match.cjs`, `browser-cancel-timeout.cjs`, `browser-layout.cjs`, `browser-camera.cjs` and `browser-daily.cjs` require Playwright and a local server; set `BIRO_TEST_URL` to test another deployment. `tests/browser-aim-preview.cjs` runs the same held-drag regression as browser-input. `browser-mobile-release.cjs` checks that releasing only sets aim, followed by a separate shot, at multiple screen sizes. `tests/calibrate.mjs` measures power.
