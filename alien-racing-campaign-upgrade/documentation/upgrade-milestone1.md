# Upgrade milestone 1 — campaign race replay bug

This working copy comes from `alien-racing-game-development 5.zip` on the `ojeology-patch-2` branch. The original ZIP and prior projects are unchanged.

## Root cause and fix

`RaceView` in `src/App.tsx` was keyed by race ID, save completion status and selected character. On first completion, committing the result changed `completed` from false to true. React treated the changed key as a new component, disposed the finished world and created a second world for the same race. The result screen was replaced by a fresh intro. In the real App this was reproduced: first completion changed the world-start count from one to two and returned to intro.

The key is now the race ID, stable while that race screen is open. Leaving still unmounts it; choosing another race creates its own world. Save schema, character selection, race balance, controls, animation and award logic were not intentionally changed.

## Verification

- `npm run build` and `npx tsc --noEmit`: passed.
- `tests/campaign-remount-test.cjs` tests the full App using synthetic finish events (not full manual driving). Three consecutive races required selection and each kept one results screen. A seeded save retained upgrades, currency and an equipped cosmetic. The first-completion test reproduced the error before the fix.
- Existing logic suites: `unit_tests` 46/46, `campaign_tests` 113/113, `powerup_tests` 43/43, `physics_powerup_tests` 22/22.
- Existing campaign browser harness: 24/24, including simulated tutorial, qualifier, boss, physical robot mine deployment and save reload. This harness tests RaceView/Hub separately; the new regression covers the App remount issue.
- No physical Android installation, mobile hardware gameplay/FPS or audio listening. This source is a browser app, not an Android project; no new APK was generated.

## Scope remaining

This is the first milestone only. The requested expanded power-ups and AI use, Earth Shockwave, assisted drifting, track evolution and visual upgrades remain to be implemented and tested. Existing powerups and campaign are not claimed to satisfy the new requirements. The preview runs on a separate origin and cannot automatically access another site's localStorage save.

## Re-run App regression

After `npm ci` and `npm run build`, install Playwright separately and run `node tests/campaign-remount-test.cjs` with Playwright available on NODE_PATH and its Chromium browser installed. The test builds and serves a test-only harness on localhost with an isolated browser context.
