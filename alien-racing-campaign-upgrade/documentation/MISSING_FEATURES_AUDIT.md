# ALIEN RACING — Repository Audit, Design Document Discovery & Missing Features Audit

**Date:** 2026-12-29  
**Repository Inspected:** `https://github.com/ojeology/the-liars-game`  
**Authoritative Playable Build:** `alien-racing-campaign-upgrade` (latest commit `c1d37ac4ec67d57f0472cc1ee8d9e273d0207fab`)  
**Archived Visual Overhaul Discovered:** `alien-racing-visual-overhaul.zip` (added in PR #3 commit `2400d5ce`)

---

## 1. Original Design Document Discovery Report

### Locations Searched
Every file in the cloned repository and both root zip archives were inspected:
- Root: `README.md`, `index.html`, `style.css`
- `alien-racing/README.md`, `alien-racing/documentation/*` (`asset_licenses.md`, `controls.md`, `development_log.md`, `handling.md`, `reference_adaptation.md`)
- `alien-racing/releases/*.zip` (stage 0 through stage 5 source archives)
- `alien-racing-game-development 2.zip`
- `alien-racing-upgrade/README.md`, `alien-racing-upgrade/documentation/*` (`upgrade-audit.md`, `controls.md`, `development_log.md`, `vehicle_settings.md`)
- `alien-racing-campaign-upgrade/README.md`, `alien-racing-campaign-upgrade/documentation/*` (`campaign_stage1.md`, `upgrade-milestone1.md`, `upgrade-milestone2.md`, `upgrade-milestone3.md`, `upgrade-milestone4.md`)
- `alien-racing-visual-overhaul.zip` (extracted and searched completely!)
- Git commit history (`git log -n 15 --stat`)

### Result
No standalone PDF/Word/text feature-blueprint document existed inside the repository root or `documentation/` folders. **HOWEVER**, searching `alien-racing-visual-overhaul.zip` uncovered the **exact lost Daily Spin & Visual Overhaul branch** that was absent from `alien-racing-campaign-upgrade`:
- `src/components/RewardsView.tsx` (**Daily Spin prize wheel & Consumable Perks**)
- `src/game/campaign/campaignData.ts` (`SPIN_WHEEL`, `EXTRA_SPIN_COST`, `PERK_DEFS`, `PERK_BY_ID`)
- `src/game/campaign/campaign.ts` (`todayKey`, `freeSpinAvailable`, `spinWheel`, `buyPerk`, `armPerk`)
- `src/game/effects/cinematicVfx.ts` (3D geodesic domes, jagged lightning arcs, plasma beams, wormhole portals, Mach-cone boost rings, anti-grav vortices, tumbling debris)
- `src/game/render/postfx.ts` (HDR `EffectComposer`, `UnrealBloomPass`, `OutputPass`, `CinematicGradeShader` with speed-driven chromatic aberration, vignette & warm boost heat)
- `src/game/render/materials.ts` (automotive clearcoat lacquer, chrome, brushed alloy, carbon fibre, matte rubber, iridescent glass, sky+neon PMREM environment map)
- `src/game/render/decals.ts` (procedural racing livery atlas)
- `src/game/track/dynamicTrack.ts` (shifting plasma lanes, updrafts, laser gates, hydraulic crushers, magma boulders, orbital meteor strikes)

*(Note: User clarified at start of task: **"Daily spin not sprint"** — confirming the feature is **Daily Spin**, matching the recovered `RewardsView.tsx` prize wheel!)*

---

## 2. Missing Features Audit

| Feature | In Overhaul Zip | In Latest `c1d37ac` | Status After This Upgrade |
|---|---|---|---|
| **Daily Spin prize wheel** (8 segments, 1 free/day, extra 20 Style Tokens, Jackpot) | Complete (`RewardsView.tsx`) | **MISSING** (dropped on branch) | **RECOVERED & INTEGRATED** (`dailyRewards.ts` + `RewardsView.tsx` + Hub tab with live free-spin dot) |
| **Daily Spin 7-Day Streak Rewards** | Not present | **MISSING** | **ADDED** (Day 1 → Day 7 progressive Tech/Style/Perk rewards) |
| **Consumable Race Perks** (6 perks: Turbo Start, Shield Wall, Coin Magnet, Grip King, Overcharge, Guardian) | Complete (`PERK_DEFS`) | **MISSING** | **RECOVERED & WIRED** into `GameWorld.ts` (`turboStart`, `shieldWall`, `gripKing`, `overcharge`, `guardian`) + `RaceView.tsx` (`coinMagnet` +60% Tech bonus) |
| **Daily Missions (real race-verified)** | Not present | **MISSING** | **ADDED** (`Track Time`, `Podium Hunter`, `Power Tactician` — tracked only from actual race telemetry) |
| **Pilot Archive (separate from Vehicle Garage)** | Initials swatch list | Initials swatch list | **REBUILT** (`PilotArchive.tsx` with drag-to-spin 3D turntable, cached real renders, bios, ability ranges/cooldowns, spec bars for locked pilots) |
| **HDR Bloom + Speed Post-FX Stack** | Complete (`postfx.ts`) | **MISSING** | **RECOVERED & WIRED** into `GameWorld.ts` with dynamic speed chromatic aberration, warm boost tint, FOV punch & safe software-WebGL fallback |
| **Clearcoat PBR Automotive Materials + PMREM Studio** | Complete (`materials.ts`) | Bare `RoomEnvironment` | **RECOVERED & WIRED** (`createRacingEnvironment`, `pbrUpgrade`, `boostEmissiveMaterials`) on player, boss & AI racers |
| **Cinematic Power-Up VFX (Mach rings, geodesic domes, lightning, portals, debris)** | Module existed (`cinematicVfx.ts`) | **MISSING** | **RECOVERED & WIRED** to Nitro Boost, Volt Surge, Plasma Shield, Pulse Mine, Earth Shockwave, EMP Nova, Gravity Flip, Shrink Ray & Body Swap |
| **Alive Modern City Skyline & Moving Multi-Lane Traffic** | Not present | Static buildings only | **ADDED** (`cityTraffic.ts` — skyscrapers, neon roof trim, glowing billboards, and moving sedans/sports cars/taxis/BRT buses/vans/motorcycles with rotating wheels, headlights & tail lights) |
| **Sculpted Birds / Environmental Wildlife** | Crude cone/plane | Crude cone/plane | **REBUILT** (`wildlife.ts` — extruded streamlined avian torso, beak, fanned notched tail, swept primary-feathered arched wings, banking & organic glide-flap cadence) |
| **Bigger Vehicle Scale & Camera Readability** | Default 1.0x | Default 1.0x | **UPGRADED** (Player `1.16x`, Boss `1.22x`, AI `1.15x` chassis scale + dynamic boost FOV punch) |
| **Full-Field Race Introduction Sweep** | Nearest rival only | Nearest rival only | **REBUILT** (Camera sweeps sequentially past EVERY actual participating racer + boss + player, with full live participant HUD strip!) |
| **7 Distinct Worlds + Non-Folding Tracks + Elimination + Standings + Fullscreen + 3D Podium** | Stage 1–3 only | **Complete** (`c1d37ac`) | **PRESERVED 100%** (untouched working physics, tracks, elimination fairness, `standings.ts`, `podium.ts`, `FullscreenButton.tsx`) |

---

## 3. Systems Protected & Preserved
- All 7 worlds (`robot`, `jungle`, `volcano`, `ice`, `desert`, `ocean`, `cosmic`) and 36 campaign races from `c1d37ac`.
- Non-folding rebuilt circuits (`jungle`, `volcano`, `cosmic`).
- Elimination race knockout logic (`elimination.ts`) and honest race standings (`standings.ts`).
- Garage 3D turntable (`garageStage.ts`, `GaragePreview.tsx`) & real portrait generator (`portraits.ts`).
- Fullscreen API toggle (`FullscreenButton.tsx`) and wrong-way warning.
- Existing `alienRacing.campaign.v1` localStorage format (Daily Spin, Streaks, Perks & Missions use a dedicated `alienRacing.daily.v1` key so zero existing player saves break).
- Live 3D attract-mode landing page (`LandingPage.tsx`) — automatically elevated by every new shader, bloom, traffic, and VFX upgrade!
