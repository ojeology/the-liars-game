> **Upgrade working copy:** first-completion replay bug fixed; see `documentation/upgrade-milestone1.md`. Later requested features are not yet complete.

# Alien Racing: Stage 1 - Robot Territory (web build)

This is a browser game (Three.js + React) with a six-race Stage 1 campaign: a solo tutorial, four qualifying races against 8 distinct alien racers in 7 vehicle types, and a Robot Showdown boss race that unlocks R0-Z1K as a playable character. Campaign details: documentation/campaign_stage1.md. It is not a Godot project and there is no Android APK.

    npm install
    npm run dev       # local development
    npm run build     # one self-contained file: dist/index.html

Checks:

    npx esbuild tests/unit_tests.ts  --bundle --platform=node --outfile=/tmp/ut.cjs  && node /tmp/ut.cjs
    npx esbuild tests/balance_sim.ts --bundle --platform=node --outfile=/tmp/bal.cjs && node /tmp/bal.cjs run
    python3 tests/campaign_browser_test.py   # Stage 1 campaign acceptance in Chromium (needs Playwright)

## Where to tune things

- Races, opponents, vehicles, stars, rewards, upgrades, cosmetics: `src/game/campaign/campaignData.ts`.
- Progression rules: `src/game/campaign/campaign.ts` (run `tests/campaign_tests.ts`).
- Difficulty: `RIVAL_SETTINGS` and per-opponent `stats` in the roster, then run the balance simulation.
- Handling: `src/game/config/vehicleSettings.ts`.
- Rocks and crates: `src/game/track/obstacleSpecs.ts` (used by graphics, physics, rival and map).
- Models: `tools/build-assets.mjs` rebuilds `src/game/assets/modelPack.ts`.
