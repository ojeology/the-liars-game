# BIRO FLICK — Level 1

Nigerian schoolyard-inspired biro flicking, played on a pool-style table. Static single-player game, first to two rounds. No accounts or leaderboard. A human round/match win or successful daily challenge has a short celebration, with reduced-motion support.

## How to play

A coin toss chooses the first striker. At the start of every round, drag your blue biro to a safe position, rotate it with the slider before confirming. You can place the straight biro against the inner edge of the barriers; leave enough room between the two biros. On your turn, the existing direction is ready immediately and the power gauge moves automatically. You may shoot as-is, or touch and hold on the table, drag toward a desired point, and lift to keep the adjusted aim; tap **SHOOT** at your preferred strength. Releasing or cancelling a table drag never fires. You can inspect or change power while the 20-second decision clock runs. In **VIEW**, drag to orbit or pinch / use + and − to zoom. Return to **AIM** before shooting. The camera, not the physics table, moves.

The mint reticle follows your intended table point. Begin a drag near the reticle for finer adjustment; elsewhere, drag directly to aim. The white guide leads to the predicted first contact; the red guide follows the opponent’s predicted movement after contact, with a red-and-white ring showing its estimated final position; orange marks a possible exit at the table edge. When there is no predicted movement yet, a short red dash beside the opponent identifies it rather than pretending it will move. The guides use simplified, bounded physics paths to remove visual jitter, not to change physics. White rings indicate biro contacts, amber rings rails, teal rings possible final positions, and orange rings possible exits. The path is labelled direction-only or partial during calculation. Forecasts run in a reusable isolated physics worker when supported, and fall back to batched simulation on the main thread. A new aim replaces the old path immediately; incomplete paths are labelled while calculating. During a drag the guide uses the selected reference power (75% by default). After release the guide remains fixed at its selected reference power (50%, 75%, or 100%), so the moving gauge does not make the red path jump. Tap GUIDE to change it intentionally. Tap SHOOT to lock the actual power and direction; the original guide stays in place rather than jumping to another forecast. If power differs from the guide, the actual landing can differ. Aim for the gold mark on the gauge to match the selected guide power. Power is shown in 5% steps, with the top of the gauge selecting full power. Human shots introduce no extra angular bias. Results are **estimates**, especially for glancing collisions. The cue/forecast always uses the reversed direction if OFF GUARD, even though the reticle still represents the place you are trying to aim.

## Headmaster's Hypnose

The Headmaster maintains a marked purple HM zone in the centre of the table. When a shot finishes and either biro comes to rest fully inside the outer ring (all physical shape corners must be inside), that biro becomes **OFF GUARD**: its shots go in exactly the opposite direction. The forecast shows that reversal. The ring is wide enough to contain the full biro. It lasts **eight seconds of that biro's own decision time**, paused during movement, animations and the other side's decision; it is locked in when a shot is fired. Crossing the ring or moving out before the shot settles never activates it. Leaving and landing inside again can trigger it again; standing in it does not repeatedly refresh it. Both players are subject to the same rule. The UI shows who is affected and the remaining time. Round reset clears the effect.

The older visual-only player focus treatment remains: hold a cap/tip aim still for 1.2 seconds and a simulated contact can show a quiet focus ring. It does not aim or change physics. This presentation effect is separate from the Headmaster's real Hypnose hazard. Stability is not health or an active shield: it affects rotational damping. There was no existing shield/defence ability in the available repository/history; the OFF GUARD reversal implements the user's clarified rule rather than pretending to disable a nonexistent ability.

## Rules and progress

Full power uses a stronger impulse (27.78 game units/second initial test velocity versus 17.22 previously), while powers up to 75% retain their previous calibration. The human has exactly **20 seconds** for a decision; the CPU retains 15. The five-second warning and existing timeout penalty remain: the other player gets two consecutive moves. The clock is paused during shot animation and physical movement. A continuous drag does not pause the deadline or fire before release. AI still samples possible shots and uses its existing power timing.

Local progression records real matches, wins, direct/bank/precision hits, player-caused eliminations, one-flick eliminations, comebacks, streaks and best wins. Ranks and achievements use actual verified results. Daily is a deterministic UTC single-round initial setup with optional player placement: eliminate the CPU with your own hit within three human flicks. Replay and personal records are local only. The same Headmaster rule applies to daily play. Storage failures leave play available in memory; corrupt records are backed up where possible and future versions are not overwritten. Clearing browser storage loses local records.

## Implementation checklist

- **Complete:** 3D elongated biro rigid bodies, rails/openings, friction/spin, pen/rail sounds, impact and exit feedback; original illustrated flicking hand.
- **Complete:** touch-drag aiming plus automatic oscillating power gauge and separate SHOOT, persistent reticle, isolated two-biro simulation forecast with simplified pool-style guides, orbit/zoom/reset, human 20s and CPU 15s, existing timeout/turn/scoring rules.
- **Complete:** Headmaster mark, OFF GUARD warning, eight-second reversed shots for either side, forecast reversal, round reset and re-entry handling.
- **Complete:** local rank, achievements, match summary/rematch and deterministic local daily records.
- **Clarification:** no prior active shield/defence or Headmaster boss encounter exists in the available code/history; this is a Headmaster-controlled table hazard, not a newly invented shield or full boss fight. Real physics collisions and strategic shots remain the attack mechanics.
- **Limitations:** AI plans in a worker where supported, with a lightweight direct-shot fallback; optional target search can still cost time on slower devices. The preview is computed in batches and can temporarily be partial; high-spin glancing outcomes can diverge. Background music and effects are synthesized, with separate MUSIC and SFX toggles plus master mute; the hand is a single illustration, not a finger rig. Physical Android/iOS testing has not been performed.

## Run and test

Run `python3 -m http.server 8000` and visit `http://localhost:8000/`. Paths are relative for GitHub Pages. Three.js r160 and Cannon-es 0.20.0 are bundled with MIT licenses.

Run `node tests/physics.mjs`, `node tests/aiming.mjs`, `node tests/upgrade.mjs`, `node tests/master.mjs`, `node tests/turns.mjs`, `node tests/danger.mjs`, `node tests/forecast.mjs`, `node tests/progress.mjs`, `node tests/aim-preview.mjs`, and `node tests/hypnose.mjs`, and `node tests/power-hard.mjs`. `tests/browser-input.cjs`, `browser-zone.cjs`, `browser-match.cjs`, `browser-cancel-timeout.cjs`, `browser-layout.cjs`, `browser-camera.cjs`, `browser-landing.cjs`, `browser-win.cjs`, `browser-worker-fallback.cjs` and `browser-daily.cjs`, `browser-fine-aim.cjs` and `browser-forecast-accuracy.cjs` require Playwright and a local server; set `BIRO_TEST_URL` to test another deployment. `tests/browser-aim-preview.cjs` runs the same held-drag and oscillating-gauge regression as browser-input. `browser-mobile-release.cjs` checks that releasing only sets aim, followed by a separate shot, at multiple screen sizes. `tests/calibrate.mjs` measures power.

## Animated schoolyard player

A small non-interactive 3D portrait uses the same Quaternius skinned character and authored animations from the earlier Summer/Street Games prototype. Two separate characters represent you (blue, left) and Tom (red, right). They pace between turns, react briefly to real pen contact, and use celebratory or sad animation when the score puts them ahead or behind. Their reactions are cosmetic and do not control physics. It is cosmetic, does not intercept table gestures, and does not replace the existing hand or physics. Reduced-motion settings use an idle pose. If the optional character fails to load, the game remains playable.

The character model is Casual Male from Quaternius' Ultimate Animated Character Pack, CC0 1.0: https://quaternius.com/packs/ultimatedanimatedcharacter.html . `vendor/GLTFLoader.js` and `vendor/utils/BufferGeometryUtils.js` are from Three.js r160 (MIT; see vendor license).

Fine aim: start a drag near the reticle for smaller adjustments. The white and red paths and Tom’s landing marker use the selected simulated guide power while aiming; selected shooting power and glancing collisions can change the actual result. The path recalculates as the aim changes; partial paths do not claim a final landing.

When a match or daily challenge ends, the real winner and loser appear in a full-screen result scene, with a 3D biro attached to the winner’s animated hand and a broken biro and tears for the loser. Round results continue to use the compact celebration.

Character actions reuse the locally hosted Quaternius authored Walk, Victory, Defeat, PickUp and RecieveHit clips. Animation transitions blend, and the reduced-motion setting suppresses looping motion.

## Match finale
After each human round or match win, the result plays a short, skippable 3D classroom scene with uniformed characters and a small animated audience: the winner takes the losing biro, breaks it, throws its pieces, then dances with a mighty biro while the loser sits and cries over the pieces. This is decorative and never alters match physics. The result card follows; reduced-motion preferences skip the sequence.

## Pen Vault
Open CUSTOMIZE MY BIRO from the main menu. Classroom Classic is available immediately; win a match to unlock Power Striker (+8% shot impulse) and complete a daily challenge to unlock Quiet Scholar (−6% shot impulse for a gentler touch). Select an unlocked pen and choose a barrel colour; the vault is saved locally on this device. A pen’s multiplier is included in the trajectory guide as well as the actual shot. Custom colours are cosmetic. Pen collection and progress are device-local, not an account or PvP inventory.

## Primary One prototype
The main menu now opens a locally saved four-opponent sequence: Lousy Boy, Wise Kid, Classroom Rival and Class Captain. A real match win advances one opponent; a loss does not. The same simulation-based AI uses progressively smaller aim error, not four fully distinct AI systems. After four wins the menu marks Primary One complete and states Primary Two is coming soon. There is no playable Primary Two yet.

The skippable introductory classroom uses the existing Quaternius character and authored walking/idle clips. It is a first iteration: pupils stand by desks rather than performing full seated interactions, and post-victory movement between desks is not yet continuous. The existing winner-only pen-snap finale remains separate. The first visit guides players to customization, which saves nickname, colour, body transparency, tip colour, grip colour and stripe style. These choices are applied to the actual tabletop pen.

Progress and cosmetics are stored only in this browser, not in an account. Replays, multi-pen matches, boss-specific defensive mechanics, Primary Two preview and later classes are not implemented. The existing Headmaster Zone reverses shots after a whole pen settles in it, for eight seconds of the affected player's decision time; no separate defensive system exists.

The home screen has a classroom illustration and shows the currently equipped biro and colour. The introduction recolours the existing character skin and turns classmates toward the camera; classroom props include books, desks, windows and a chalkboard. These improvements do not complete the planned continuous classroom story.

## Classroom hub and spectators
The home hub displays the player's actual saved Primary One progress and equipped pen, with direct access to Play, the pen vault, daily challenge, records and sound controls. Its classroom background is an original AI-generated visual asset; it is decorative and is not a playable scene. During real matches, six lightweight 3D classmates watch from behind the table. They sway idly and react to real strong pen contacts and human wins; short synthesized applause respects the effects and master mute settings. Spectators and classroom props are visual only and do not affect collision geometry or shot forecasts.
