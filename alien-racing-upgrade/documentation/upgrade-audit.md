# Upgrade audit — separate working copy

This folder began as the source from `alien-racing-game-development 2.zip` (except reference screenshots and installed dependencies). The original ZIP and other projects are unchanged.

## What this source includes
One solo circuit with Zib, three laps, drift/nitro, recovery, and a best-lap save (`alienRacing.bestLap.v1`). It has no campaign, First Contact, AI opponents, PowerGates, robot animation, human hero, or campaign save. The linked deployed game has those campaign systems; its maintainable source is needed to investigate that version safely.

## Race audit
Three consecutive explicit starts of this ZIP's solo race produce one GO and one finish each; repeated updates after finish leave the result stable. Best-lap storage survives a new RaceManager. This does not reproduce or diagnose the reported campaign duplicate-race bug; no fix for that issue is claimed. The solo flow uses explicit Start Race / Race Again actions.

## Touch-release test investigation
The original browser check reported a drift-release failure after waiting 300 ms. In a targeted test, both pointer-up events fired and steering/drift inputs returned to neutral. The software-rendered game can take longer than 300 ms per simulation frame; the test now waits for input release and the game state. The full browser suite subsequently passed 18/18. This is a test reliability correction, not a claimed fix to a physical-device touch bug.

## Verification
- Original logic simulation: 33/33 checks passed on the extracted ZIP.
- Added `scripts/race-flow-test.ts`: 12 assertions passed across three solo races.
- Browser checks: 18/18 passed after test timing correction, with 0 console/page errors, in headless Chromium.
- No real phone, Android APK, audio listening or physical-device FPS test.

## Next dependency
Obtain the maintainable source for the current linked Marcus / Robot Territory campaign to preserve and upgrade its real AI, save data, PowerGates and robot mine deployment. Its reported duplicate-race bug cannot be accurately diagnosed from this earlier ZIP.
