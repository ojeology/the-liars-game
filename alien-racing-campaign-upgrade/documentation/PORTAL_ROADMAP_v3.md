# ALIEN RACING — Portal Submission Roadmap (v3)

**Target portals:** Poki and CrazyGames
**Written:** 2026-12-29
**Build this roadmap refers to:** `main` @ `17533e0`, single-file build **3.68 MB** (gzip **1.78 MB**)
**Status:** not portal-ready yet. This document is the plan to get there, in order, with acceptance criteria.

---

## 0. Read this first: the exclusivity decision

**Poki asks for web exclusivity.** Their developer deal states they "prefer to work with developers on a Web Exclusive basis: on the open web, your game will be published only on Poki" (Steam, app stores and consoles are outside that clause).
**CrazyGames does not require exclusivity** — they only refuse to iframe games hosted on other game portals, and their Basic Launch has no such clause.

So "submit to Poki **and** CrazyGames" is only possible in one of these shapes:

| Option | What it means | Recommendation |
|---|---|---|
| **A. CrazyGames first** | Basic Launch now (no exclusivity), then Full Launch. Talk to Poki in parallel; only publish on Poki if we choose exclusivity and retire the CrazyGames build. | ✅ **Recommended.** Gives real player data in ~2–4 weeks while the Poki relationship (P4D access is a hand-reviewed closed beta) is still being negotiated. |
| **B. Poki first** | P4D access → playtests → Player Fit Test → Web Fit Test → soft release. No other web portal. | Slower (4–10 weeks of tests), but the largest organic audience and the best revenue share for direct traffic. |
| **C. Both, two SKUs** | Different title/art/level order per portal to dodge exclusivity. | ❌ Don't. It reads as the same game, risks both accounts. |

**Everything below is written so the same build can go to either portal** — the SDK layer is an adapter with two implementations. The only decision is *which one we press publish on first*, and that can wait until Phase 5.

---

## 1. Where we stand today (measured, not assumed)

| Item | Now | Portal bar | Verdict |
|---|---|---|---|
| Build size | 3.68 MB single file (1.78 MB gzip) | Poki: ~5 MB initial target, 8 MB max · CrazyGames: 50 MB initial | ✅ inside both, ⚠️ heavier than Poki would like |
| Everything bundled (no CDN/fonts) | ✅ all inlined, generated audio, no external requests | Poki blocks external requests by default | ✅ already compliant |
| Landing → gameplay | showcase → hub → **3 clicks** to race | Poki: skip splash/title for new players · CrazyGames Full: **≤1 click** | ❌ needs a portal boot path |
| SDK | none | Poki: mandatory · CrazyGames: mandatory for Full Launch | ❌ build it |
| Custom fullscreen button | we ship one | **CrazyGames: "no custom fullscreen button"** · Poki: fullscreen is the platform's | ❌ must be hidden in portal mode (keep it for our own site) |
| Save | `localStorage` wrapped in try/catch | Poki: must work in Incognito · CrazyGames Full: Data module for cloud saves | ✅ Poki · ⚠️ add SDK Data adapter for CrazyGames |
| Ads | none | SDK-only ads; rewarded must have an equal-or-larger green standard alternative, never behind an ad wall | ❌ build ad points |
| Frame rate | **never measured on real hardware** (only software-rendered headless) | Poki: min 30 fps, target 60 on mid-range phones + 4 GB Chromebooks | ❓ **the big unknown — Phase 1 is all about this** |
| Physics at 144/165 Hz | untested | CrazyGames requires identical behaviour at high refresh | ⚠️ prove it |
| Text readability | designed at ≥820 px tall | CrazyGames checks DPR1 at 907×510 and 800×450 | ⚠️ verify |
| English only | ✅ English | both require English; Poki asks for multiple languages | ⚠️ localisation is a Poki plus |
| Content rating | cartoon racing, no gore | PEGI 12 | ✅ |
| Asset licences | CC0 3D packs + own code/audio ✅ | IP review by a human | ⚠️ **pilot portrait provenance must be documented** |
| Links out of the game | our site launcher links to Biro Flick | no outgoing links in a portal build | ❌ must be stripped |

---

## 2. Requirement deltas that actually affect our code

### Poki
- 16:9 canvas that scales to **640×360 / 836×470 / 1031×580**, full-bleed on mobile, **mobile controls forced on tablets**.
- `PokiSDK.init()` → `gameLoadingFinished()` → `gameplayStart()` **on the player's first input**, `gameplayStop()` on pause/menu/level end. Events must never fire twice in a row; **no SDK events during an ad**.
- `commercialBreak()` only when leaving a pause/menu **back into gameplay**; `rewardedBreak()` with the strict button hierarchy (green standard button, equal-or-larger, 🎬 icon on the reward button, no double rewards, no "ad blocked" message).
- Mute game audio during an ad; never build our own ad timers.
- No splash screens, no outgoing links, no other ads, no purchase UI, works with ad blockers.
- Esc / space must pause-resume and fire the right SDK events.
- Cutscenes and intro sequences **skippable**.
- Both a static **and animated thumbnail**; covers 1920×1080, 800×1200, 800×800; 15–20 s preview video in 1080p landscape **and** portrait; thumbnail must be text-free and match real gameplay.
- Accessibility/language polish counts toward the human review.

### CrazyGames
- Initial download ≤50 MB (**≤20 MB for the mobile homepage**), ≤250 MB total, ≤1500 files, **relative paths only**.
- SDK: `loadingStart()` / `loadingStop()`, `game.gameplayStart()` at first playable frame, `gameplayStop()` on pause/menu, **Data module** for saves (1 MB), **User module** for accounts.
- Full Launch: **new players land in gameplay after ≤1 click**; progress linked to the CrazyGames account; pause + mute during ads; continue on ad error; ad-block users play normally.
- Chrome + Edge required; must be smooth on a **4 GB RAM Chromebook**; Safari disabled if it misbehaves.
- Desktop landscape; touch where mobile is supported; device detection should use their system info, not `ontouchstart`.
- Text readable at DPR1 in a 16:9 iframe (907×510 desktop, 800×450 mobile); physics identical at 144 Hz and 165 Hz.
- No cross-promotion beyond community/series links; **no custom fullscreen button**.
- PEGI 12; English; QA plays the game; clones/asset flips rejected.

---

## 3. The eight workstreams

### W1 — Measure the lag before we fix it (3 days)
- Add a dev-only perf overlay (`?perf=1`): frame-time histogram, P50/P95/P99, draw calls, triangles, JS heap, GPU tier guess.
- Add an automated *frame budget report*: run the intro + a race for 60 s on the headless machine (relative numbers only) **and** capture real numbers on: iPad (Safari), mid-range Android (Chrome), 4 GB Chromebook, mid Windows laptop.
- Record a baseline table per world (7 worlds are not equally expensive: jungle foliage, city traffic, post-FX bloom).
- **Acceptance:** we have P95 frame time per device class per world, and a written budget (e.g. ≤16.6 ms P95 on reference mobile at 720p-equivalent).

### W2 — Hit the frame budget (1–2 weeks) ← *this is the "won't lag" work*
- **Quality tiers** (Low / Medium / High, auto-selected, user-overridable): post-FX bloom on/off, shadow map size, traffic density, wildlife count, particle caps, view distance, texture filtering.
- **Adaptive resolution**: render scale 0.6–1.0 driven by a rolling frame-time average (drop fast, recover slowly, never oscillate).
- **Culling**: hard distance/angle cull for city traffic, crowd/props, and off-screen FX; LOD for the 7 alien machines.
- **Load diet**: portrait JPEGs (689 KB → target <150 KB WebP), audio compressed, and a **two-stage load** — boot with only the landing/first world, stream the rest while the player is already racing.
- **Cheap wins first**: measure, then delete what nobody sees (did the overhaul leave dead meshes/lights?).
- **Acceptance:** ≥60 fps average and ≥30 fps P95 on the mid-range reference devices; <10 s to first playable on throttled 3G; iOS Safari does not reload mid-race (memory).

### W3 — Portal boot path + shell (1 week)
- New `?portal=poki|crazy` boot mode:
  - skip the landing showcase and the hub for first-time players → **straight into the next campaign race** (or a single PLAY tap), hub reachable from pause/results,
  - hide the custom fullscreen button, hide the site launcher link and the Biro Flick link,
  - hide anything that looks like a dev tool, remove `setDebug` style flags,
  - fit the canvas to 16:9 letterboxed with safe-area insets; force touch controls on tablets.
- Orientation + `viewport-fit` + iOS safe areas verified in an 800×450 and 907×510 iframe.
- **Acceptance:** from a cold load in a portal iframe, one tap gets you racing; no outgoing network requests (checked in DevTools); nothing clipped at 800×450.

### W4 — SDK adapter (1 week)
- `src/game/portal/` with one interface and two implementations:
  - `PokiPortal` (script tag + `init`, `gameLoadingFinished`, `gameplayStart/Stop`, `commercialBreak`, `rewardedBreak`, `measure`),
  - `CrazyPortal` (`init`, `loadingStart/Stop`, `game.gameplayStart/Stop`, `data` for saves, `user` for name/avatar, `ad.requestAd`, banner optional),
  - `LocalPortal` (no-op, used by our own site and offline).
- Event discipline: gameplayStart on first input only, Stop on pause/menu/results/podium, nothing during ads; a tiny state machine so double-fires are impossible (unit-tested).
- Ad placements (both portals): **after results / before "next race"**, **on return from pause**, and one **rewarded** option only where it is genuinely optional — e.g. "double the Tech from this race" with an equal-size green standard "Continue" button beside it.
- Rewarded ads under our own rules: never gate progression, never required to beat a world, audio muted, game paused, reward granted only on success.
- Save: keep `localStorage` as the local truth, add the CrazyGames Data module as a mirror when available; migrate cleanly between the two.
- **Acceptance:** SDK event log in the Poki Inspector (and CrazyGames preview) shows the exact required sequence for: start race, pause, unpause, finish race, replay, quit to hub.

### W5 — QA hardening (1 week, overlaps W2)
- **Full human play-through** of all 36 races + all 7 bosses on the actual portal build (this has never been done end to end).
- Save/reset matrix: fresh profile, existing v2 save, corrupted save, Incognito (storage blocked), storage quota exceeded.
- Ad-blocker run, offline-after-load run, and a **refresh mid-race** run (progress must not be lost).
- **144 Hz / 165 Hz physics parity test** — automate it: same inputs at 60/144/165 Hz must produce lap times within a tight tolerance.
- Input matrix: keyboard, touch, and **tablet forced to touch**; Esc/space pause with correct SDK events.
- Accessibility pass: colourblind-safe HUD option, reduced motion (already partially there), minimum 44 px touch targets at 800×450, readable text at DPR1.
- Localisation: ship EN first; add at least ES, PT-BR, FR, DE, ID, HI (Poki asks for multiple languages; strings are already centralised in a few data files — measure how many strings that is before promising it).
- **Acceptance:** zero known crash/freeze, zero console errors, the QA checklist signed off, and a recorded bug list with everything closed.

### W6 — Store assets + metadata (4 days)
- Covers: **1920×1080**, **800×1200**, **800×800** (both portals).
- Thumbnail: square ≥628×628, no text, full-bleed, main character in default skin (Poki) + **animated thumbnail** (Poki global release).
- Preview videos: 15–20 s, 1080p landscape **and** 1080p portrait, no sound, no "Play Now".
- Copy: one-line hook, 150-char short description, long description, controls list, tags (`racing`, `kart`, `3d`, `singleplayer`, `upgrades`, `aliens`).
- **In-game Privacy Policy** page + a hosted policy URL (required if anything links out or any analytics beyond the portal SDK exists).
- **Asset licence manifest** — extend `documentation/asset_licenses.md`: CC0 3D packs (already documented), own code/audio, and **explicit provenance for the eight pilot portrait images** (this is the one asset class whose origin isn't written down; a human IP reviewer will ask).
- **Acceptance:** all files in spec, manifest complete, policy live.

### W7 — Submission + measurement loop (2–6 weeks, mostly waiting)
- **CrazyGames:** submit → QA (bug pass + PEGI 12 check) → **Basic Launch** (7–21 days, 500+ plays, no ads) → metrics review → Full Launch build (SDK, Data/User modules, ≤1 click to gameplay) → second QA.
- **Poki:** apply for P4D access → **playtests** (10 recordings, hours) → **Player Fit Test** (~500 players; need avg playtime >3 min and ≥25% of plays over 3 min) → **Web Fit Test** (~10k players on category pages; CTR, time on page, conversion) → final review → soft release (2–3 weeks) → global.
- Instrument what the portals actually grade: `measure()` events for tutorial steps, first race, first upgrade, first champion beaten, world 2 reached.
- **Acceptance:** we know our three numbers (conversion to play, average playtime, D1 return) and have a fix list from the recordings.

### W8 — Post-launch (ongoing)
- Weekly bug triage (portals expect fixes within a month, sooner if asked).
- Live-ops: seasonal event, "weekly challenge" (deterministic, offline), new cars/liveries.
- Localisation expansion based on the traffic mix the portal reports.

---

## 4. Timeline (assuming one focused workstream at a time)

| Week | Focus | Gate to pass |
|---|---|---|
| **W0** (2 days) | W1 instrumentation, device baseline | Write down the real frame times; decide the target hardware |
| **W1–W2** | W2 performance (quality tiers, adaptive res, culling, load diet) | 60 fps avg / 30 fps P95 on reference devices, <10 s to playable on 3G |
| **W3** | W3 portal boot path + shell | One tap from cold load to racing in an 800×450 iframe |
| **W4** | W4 SDK adapter + ad points + save module | Inspector/event log shows the required sequence |
| **W5** | W5 QA hardening, 144 Hz parity, accessibility, EN copy | Full 36-race playthrough with zero blockers |
| **W6** | W6 covers, thumbnails, videos, metadata, privacy policy, licences | Asset pack complete |
| **W7** | Submit **CrazyGames** Basic Launch + apply to **Poki P4D** | Accepted into Basic Launch / playtests |
| **W8–W11** | Basic Launch data → Full Launch build; Poki fit tests | Full Launch accepted / through Web Fit Test |
| **W12+** | Soft release → global release, live-ops | Live |

**Realistic first submission: ~4 weeks from now** (CrazyGames Basic Launch, no ads, no exclusivity). **Poki-ready build: ~6 weeks**, and the Poki *tests* add several weeks of calendar time, not work time.

---

## 5. Risk register

| Risk | Likelihood | Mitigation |
|---|---|---|
| **Mobile frame rate is the blocker** (post-FX bloom + traffic + 7 themed worlds on a mid-range Android) | High | W2 first, before anything else; ship quality tiers and adaptive resolution; prefer visual honesty over cinematic FX on low tier |
| Bundle too heavy for a fast first play (Poki wants ~5 MB and <10 s) | Medium | Two-stage load, WebP portraits, drop unused assets, gzip/brotli confirmed on the host |
| Poki exclusivity conflicts with CrazyGames | **Certain by policy** | Decide at W7; CrazyGames first is reversible, Poki exclusivity is not |
| Physics differs at 144/165 Hz → CrazyGames gameplay rule | Medium | Automated parity test in W5 |
| Custom fullscreen button / outgoing links in the portal build | Certain if forgotten | Portal boot mode strips them; add a build-time check |
| Pilot portrait IP provenance questioned | Medium | Document it in the licence manifest before submitting |
| Poki Player Fit Test fails on the 3-minute retention bar | Medium | Portal boot mode (land in a race, not a menu), a 20-second tutorial that teaches drift + boost, and a "next race" loop that never dead-ends |
| QA finds save-loss on refresh mid-race | Low | Save is written on every finish and on quit; add a write on race start |

---

## 6. What "done" looks like (definition of portal-ready)

1. Cold load in a 16:9 iframe at 800×450 and 907×510 → **one tap → racing in under 10 s on 3G**.
2. **60 fps average, ≥30 fps P95** on a 3-year-old mid-range Android phone and a 4 GB Chromebook, verified by numbers we captured ourselves.
3. All required SDK events fire exactly once, in order, for start/pause/resume/finish/replay/quit — verified in the portal's own inspector.
4. Rewarded ad placement with the compliant button hierarchy; standard green path always available; ad-block users unaffected.
5. Saves survive refresh, Incognito, corrupted storage, and (CrazyGames) sync through the Data module.
6. Full 36-race + 7-boss playthrough with zero blocking bugs; 144/165 Hz physics parity proven.
7. English copy reviewed, text readable at DPR1, touch targets ≥44 px, reduced-motion and colourblind options present.
8. Covers, thumbnails (static + animated), two preview videos, metadata, privacy policy and licence manifest complete.

---

## 7. Open decisions for the owner

1. **Which portal first?** (recommended: CrazyGames Basic Launch → Full Launch; Poki in parallel for access, exclusive only if we choose it.)
2. **How far do we go on localisation** before the first submission? (minimum: EN; recommended: ES + PT-BR + ID, the three biggest cheap wins on these portals.)
3. **Do we keep our own site build** (the launcher at `ojeology.github.io/the-liars-game`) live with the custom fullscreen button and outgoing links? (My answer: yes — that is our own build, the portal build is a separate artefact from the same source.)
4. **Pilot portrait provenance** — where did the eight images come from, so we can document the licence honestly?

---

# v3.1 — decisions and a dated sprint (written 2026-12-29)

## A. Pilot portraits are AI-generated → they stay (owner's call), with a documented chain

**Owner decision (29 Dec): the portraits stay.** They are the character of the Pilot Archive and
they are loved, so they are not being deleted.

What we do instead, so a reviewer can tick the IP box:

1. **Document provenance honestly** in `documentation/asset_licenses.md`: the tool used, the date
   range, the prompt intent (original characters designed for this game), and the explicit statement
   that no third-party character, logo or living person was referenced. AI art is not banned by
   either portal — *clones and asset flips* are — but an undocumented generated image is the thing
   that gets questioned.
2. **Recompress, don't redraw**: the eight JPEGs are 689 KB inlined; as WebP at the same visual
   quality they are ~150 KB. Same art, −540 KB of load time.
3. **Keep the engine-render fallback behind a build flag** (`VITE_PORTRAIT_SOURCE=ai|render`). If a
   reviewer objects, or if we ever want a store thumbnail that is guaranteed to match gameplay, one
   command swaps in portraits rendered from our own driver rigs. Nothing is lost either way.
4. Portraits stay **inside the game** (Pilot Archive only). Store covers, the square thumbnail and
   the preview videos are still captured from **running gameplay**, which is both what Poki asks for
   ("visuals closely match real gameplay") and avoids leaning on generated art for the storefront.

## B. Which portal gives us a better chance — with CrazyGames closed until 10 January

Calendar (today is 29 Dec, CrazyGames reopens **10 Jan**):

| | Poki | CrazyGames |
|---|---|---|
| Submissions | open now (P4D is a hand-reviewed closed beta — access is not guaranteed and can take days to weeks) | **closed until 10 Jan** |
| Gate to being live | playtests → Player Fit Test (~500 players, **avg playtime > 3 min, ≥25% of plays > 3 min**) → Web Fit Test (~10k players) → final review → soft release 2–3 weeks | QA play → **Basic Launch** (7–21 days, ≥500 plays, ads off) → metrics review → Full Launch |
| Exclusivity | **yes, web exclusive** | no |
| Audience fit for a 3D single-player kart racer | strong (huge mobile reach, arcade/racing categories) | good, more desktop-leaning, but far larger tolerance for a mid-size 3D game |
| Revenue | 100% on direct traffic, 50/50 on Poki traffic | ad revenue share through the SDK |
| Risk to us | the 3-minute retention bar is the exact thing we are weakest at today (3 clicks to racing) | lower bar to get live, and the data arrives 1–3 weeks sooner |

**Recommendation: CrazyGames is our better first shot, and Poki is the bigger but riskier prize.**

Reasoning, honestly:
1. **Exclusivity is one-way.** CrazyGames Basic Launch does not block Poki later; taking Poki first
   blocks CrazyGames forever on the open web. Doing the reversible one first is strictly better
   information-gathering.
2. **Their gate is about the game being finished, not about retention.** CrazyGames' Basic Launch
   bar is QA + 500 plays; Poki's Player Fit Test is a hard retention threshold we have never been
   measured against. We should not spend our first attempt on the test we are least prepared for.
3. **CrazyGames reopens the day our build will be ready.** Poki access may not even be granted by
   then (closed beta, hand-reviewed).
4. **Poki is still worth pursuing in parallel — up to the point of signing.** Applying for P4D and
   running their playtests (10 recordings, results in hours) gives us the retention data we need
   regardless of which portal we launch on. We only accept exclusivity **after** we see: Poki
   Player Fit numbers, and CrazyGames Basic Launch numbers. Decision point, not a default.

So: **submit to CrazyGames on 10 January; apply to Poki now and use their playtests as free user
research; make the exclusivity call in February with both numbers in hand.**

## C. Dated sprint, 29 Dec → 10 Jan (11 working days, one workstream at a time)

| Date | Workstream | Ship criteria for that day |
|---|---|---|
| **29–30 Dec** | Keep the portraits, recompress to WebP, document provenance; add the render fallback flag; purge unused assets | Same art, bundle drops ~540 KB, licence manifest answers the AI question in one paragraph |
| **30–31 Dec** | W1 perf instrumentation: `?perf=1` overlay + frame-time baseline per world | Numbers for P50/P95/P99 per world on this machine; a written mobile budget |
| **31 Dec–3 Jan** | W2 performance: quality tiers (Low/Med/High), adaptive resolution, culling for traffic/props/FX, WebP + two-stage load | 60 fps avg / ≥30 fps P95 on our reference devices; first playable <10 s throttled 3G |
| **3–4 Jan** | W3 portal boot path: `?portal=`, straight into the next race, hide fullscreen button + outgoing links, 16:9 letterbox, touch forced on tablets | Cold load in an 800×450 iframe → one tap → racing |
| **4–6 Jan** | W4 SDK adapter (Poki + CrazyGames + local), event state machine, ad placements with the compliant button hierarchy, CrazyGames Data module for saves | Event log correct for start / pause / resume / finish / replay / quit |
| **6–7 Jan** | W5 QA: full 36-race + 7-boss playthrough on the portal build, save/incognito/adblock matrix, 144/165 Hz physics parity, DPR1 readability at 907×510 and 800×450 | Zero blocking bugs, parity test green |
| **7–8 Jan** | W6 assets: covers 1920×1080 / 800×1200 / 800×800 captured in-engine, square text-free thumbnail, animated thumbnail, two 15–20 s preview videos, metadata, in-game privacy policy, licence manifest | Asset pack complete, policy URL live |
| **9 Jan** | Submit to Poki P4D (access request + first playtest request), dry-run the CrazyGames preview tool locally | P4D application in; build accepted by the preview tool |
| **10 Jan** | **CrazyGames submission** as soon as they reopen | Submitted for QA |

Slack: if W2 slips (it is the least predictable), W3–W4 still fit, and the CrazyGames date moves to
12–13 Jan rather than shipping a build that stutters on a mid-range phone.

## D. Updated open decisions

1. ~~Which portal first?~~ **Decided: CrazyGames on 10 Jan; Poki in parallel up to exclusivity.**
2. ~~Pilot portrait provenance?~~ **Answered: AI-generated, and the owner wants them kept → they stay,
   documented, recompressed to WebP, with an engine-render fallback behind a build flag.**
3. Localisation before first submission: EN only for CrazyGames (they require English); add ES,
   PT-BR and ID before the Poki Web Fit Test, where the audience mix pays for it.
4. Keep our own site build (launcher, custom fullscreen button, links to Biro Flick): yes — the
   portal build is a separate artefact from the same source.

## E. W2 performance — what shipped and what it measures

Shipped in the codebase (build 3,871.74 kB / 1,825.61 kB gzip):

- `src/game/config/quality.ts` — three presets, device tier detection, `AdaptiveResolution`.
  Low = no post-FX, no shadows, DPR ≤ 1, render scale floor 0.6, particle budget 0.45,
  prop/wildlife density 0.35, 120 m cull. Medium = bloom 0.3, 1024 shadows, DPR 1.25, MSAA 2.
  High = bloom 0.4, 2048 shadows, DPR 1.5, MSAA 4, full density, 320 m cull.
- Player-facing **Settings → Graphics**: Auto / Low / Medium / High, persisted in the save file;
  `?quality=low|medium|high` overrides it for a single boot (QA / portal embed testing).
- Adaptive resolution inside the frame loop: one 0.1 step down after a sustained >1.25× frame
  budget (instant on a >2.6× panic frame), one 0.05 step up only after 4× longer under 0.92×,
  clamped 0.6–1.0 and quantised to 0.05 — verified non-oscillating in `tests/quality_tests.ts`.
- Density scaling for background clutter (`cityTraffic.ts` buildings + traffic, `wildlife.ts`
  birds/grazers) driven by the active preset.
- `?perf=1` overlay: FPS, P50/P95/P99 frame time, renderer draw calls and triangles for the whole
  frame (post-FX passes included — `renderer.info.autoReset` is off and reset per frame),
  render scale, and which effects are active. This is the artefact to hand a portal QA reviewer.

Measured in-engine on the current build (same race, same camera, `?perf=1`, mid-race):

| Build | Preset | Draw calls | Triangles | Post-FX |
| --- | --- | --- | --- | --- |
| before geometry diet | Low | 363 | 457k | off |
| before geometry diet | High | 412 | 561k | bloom + shadow |
| **after geometry diet** | **Medium** | **185** | **471k** | **bloom + shadow** |

The geometry diet cut the hero kart from 81.2k to 49.8k triangles and the rival from 82.0k to
50.6k (−39%) by trimming lathe/sphere/capsule/rounded-box tessellation on small parts — the
karts were 162k of the 615k-triangle scene for two objects. Scene total fell 615.7k → 565.5k with
no visible change (screenshot: `deliverables/screenshots/perf_medium.jpg`).

Draw calls now sit at ~185 at Medium on this track, down from ~412 at High before the change.
Low is −12% draw calls and −19% triangles against High once density scaling is included; the
delta is biggest on prop-heavy city worlds and smallest once 7 vehicles are on screen.

**Still open for W2:** real hardware FPS (Chromebook + mid-range Android) — software-GL numbers
here are shape-of-the-scene evidence only and must never be quoted as frame rates; two-stage
loading; and further draw-call batching on the static track props (~160 of the remaining ~185
calls are per-prop meshes that could be merged or instanced per material).

## F. W3 portal boot path — shipped

`src/game/config/portal.ts` reads `?portal=` and decides the whole embed shape:

| Query | Boot screen | Custom fullscreen | Outgoing links | Letterbox |
| --- | --- | --- | --- | --- |
| *(none)* — our site | landing page | yes | yes | no |
| `?portal=crazygames` | straight into the next unraced campaign race | **no** | **no** | 16:9 |
| `?portal=poki` | same as CrazyGames | **no** | **no** | 16:9 |
| `?portal=local` | same, run against a local file for QA | **no** | **no** | 16:9 |
| `?portal=…&autostart=0` | the campaign hub (deep links / QA) | **no** | **no** | 16:9 |

Verified in-engine (Playwright, software GL, `tests/portal_tests.ts` 23/23):

- 800×600 viewport → stage 800×450 (ratio 1.778), booted directly into the tutorial race with the
  HUD on lap 1/2 and zero clicks (`deliverables/screenshots/portal_boot_800x600.jpg`).
- 800×450 at DPR1 is exactly one of CrazyGames' readability sizes, and the hub is legible there
  (`deliverables/screenshots/portal_hub_800x600.jpg`).
- Fullscreen buttons in the portal build: **0**; in the site build's hub: **1** (unchanged).
- Unknown or misspelled `?portal=` values fall back to the site build instead of a black screen;
  query keys are matched case-insensitively.

Still open for a portal submission: the SDK event/ad layer (W4), the QA matrix (W5), store assets
(W6) and real-hardware FPS.

## CrazyGames SDK v3 bridge — shipped (`src/game/portal/crazySdk.ts`)

The submission blocker below the store assets. A single module owns every portal call, and the
whole thing degrades to a no-op so our own site build, offline play and a blocked CDN all run.

| Call | When |
| --- | --- |
| `game.loadingStart()` | before `SDK.init()` on a `?portal=crazygames` boot |
| `game.loadingStop()` | the first time gameplay actually starts (not on boot) |
| `game.gameplayStart()` | entering the race screen |
| `game.gameplayStop()` | leaving the race screen |
| `game.happytime()` | race won (or eliminated-race survived), once per finish |
| `ad.requestAd('midgame')` | returning to the hub **after a completed race**, max 1 per 3 min |
| `ad.requestAd('rewarded')` | available via `requestAd('rewarded')`, not yet wired to a reward |

**Late-init ordering.** The boot race (portal auto-start) mounts before the SDK script resolves, so
`gameplayStart()` was being dropped on the floor. The bridge now remembers the intent
(`wantGameplay`) and replays it the moment `SDK.init()` resolves — verified: boot order is
`loadingStart → init → gameplayStart`.

**Verification without the portal.** `?sdkstub=1` installs a fake SDK that records calls into
`window.__cgCalls`, and the bridge is exposed as `window.__arSdk` whenever that flag or
`__AR_DEBUG` is set. Browser run on the real build:

```
boot calls: ["loadingStart","init","gameplayStart"]      status: ready
ads: first -> "finished"   second -> "skipped"   calls: [...,"ad:midgame"]
```

Degradation runs, both with zero page errors:
- own build (`no ?portal=`) → `not a crazygames build`, no SDK script injected.
- `?portal=crazygames` with the CDN unreachable → `sdk unavailable: …`, game still boots.

**Still open on the SDK gate:** `SDK.data` (saves currently live in `localStorage`, which works but
does not follow the player across devices), rewarded-video placement for a real reward, and
`inviteLink` for the multiplayer invites — none of which block a submission on their own.
