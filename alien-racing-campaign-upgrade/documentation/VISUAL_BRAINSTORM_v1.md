# Visual brainstorm — making ALIEN RACING stand out

Two separate problems, and they need different answers:

1. **Powers are invisible** (shrink ray, alien egg) — that is a *staging* bug, not an art bug.
2. **The game doesn't stand out** — that is an *identity* problem, not a detail problem.

---

## Part 1 — Why the powers read as nothing

Measured from the code, not from memory:

| Power | What the game actually draws | Duration |
| --- | --- | --- |
| Shrink Ray | 18 sparks · one sprite flash, 6 units wide · thin beam, 0.45 units radius | flash **0.30 s**, beam **0.65 s** |
| Shrink effect | target scaled to **0.45×**, pop in/out over 0.35 s | 5 s |
| Alien Egg | small prop attached to the kart | egg **1.3 s**, creature 3.4 s |
| Ranges | shrink 50 m, egg 45 m | — |

Five reasons it feels like nothing happened:

1. **Every bit of feedback lives in world space, 30–60 m away.** A 6-unit flash at that distance is
   a dozen pixels for 18 frames. Nothing happens on the player's screen.
2. **Everything is too short.** 0.3 s is under a fifth of a second — well under the ~0.5 s humans
   need to register cause and effect in fast motion.
3. **Nothing links you to the target after the beam ends.** The beam is thin and gone in 0.65 s, so
   the player never learns *who* they hit or *that* it worked.
4. **Shrinking is anti-readable.** The change happens to something already small, and it makes it
   smaller. Unless something else announces it, it cannot be seen.
5. **The camera never acknowledges the event.** No snap, no push-in, no hit-stop, no slow-mo. The
   camera is the player's entire window into the game and it is completely indifferent.

### The fix is a grammar, not more particles

Every "big" power should fire the same five beats, in this order:

| Beat | What the player sees | Cost |
| --- | --- | --- |
| 1. **Lock** | reticle snaps to the target, target gets a rim light in the power's colour | cheap |
| 2. **Cast** | 80–120 ms **hit-stop** + camera snap toward the target + screen flash at 15% | cheap |
| 3. **Connection** | thick two-tone beam (1.2 units) with travelling chevrons along it, 0.9 s | cheap |
| 4. **Impact** | three staggered shockwave rings (4 / 9 / 16 units), comic word **always** (screen-anchored, any distance), shake | cheap |
| 5. **State** | the affected kart carries an aura + icon for the whole duration; the HUD shows the timer | cheap |

That alone would make the shrink ray land. Then per-power identity on top:

### Shrink Ray — "the world gets bigger"

- Beam: hot pink core inside a white-hot centre, 1.2 units, with rings sliding down it toward the target.
- Impact: three expanding rings + a comic **ZAP!** + a 90 ms freeze.
- Target state: the kart drops to 0.45× **and** leaves a trail of oversized dust puffs behind it, so the
  scale change is read against the road rather than against the kart itself.
- **If the player is the victim**: the camera drops to 0.5 m off the deck, FOV widens to 80°, roadside
  gravel and cones tower over you, engine pitch rises. Being tiny should be *funny and obvious*.
- HUD feels smaller too: shrink the HUD scale by 15% while shrunk. Sneaky, reads instantly.

### Alien Egg — "it's on YOU"

- The egg should be **cockpit-sized**, not a prop: it wobbles, glows through fissures, then hatches.
- Crack stage: glowing seams brighten and pulse faster and faster (the classic tell).
- Hatch: a splat of neon slime across the target's canopy, the creature rides the kart for 3.4 s,
  the victim's steering wobbles.
- The victim gets a slime vignette on the screen edges so they *know* something is on them.

### Boosters — "the screen goes fast"

- Keep the FOV punch, add: radial speed lines from screen centre, a chromatic-aberration spike,
  hull rim light charging, and a launch "kick" (60 ms hit-stop then burst).
- Currently the boost is a tint; it should be a *sprint*.

---

## Part 2 — Why it doesn't stand out (and what would)

Competent but anonymous. Nothing in a screenshot says "this is ALIEN RACING". Six candidate
identities, cheapest-first:

### A. Comic impact language  ← my pick for the base layer
The game already ships WHAM / BOOM / POW / ZAP / FRIED sprites, so the direction exists but is
under-used. Commit to it: bold impact stars, halftone dot shading in the flash, black ink outline
on the *hit* moment only, freeze-frames on big hits. Reads at any resolution, costs almost nothing,
and it makes powers feel authored rather than simulated.

### B. Alien broadcast
Treat the whole race as a live alien sports feed: "ON AIR" stamp, scrolling ticker after overtakes,
a replay wipe when you take a hit, scanline and chromatic grain. This pairs naturally with the neon
city look and would give the HUD a personality it currently lacks.

### C. Bioluminescent world
Everything reacts to the racers: flora brightens as you pass, roadside lamps pulse to engine RPM,
the road edge lights chase the leader. Adds spectacle to *empty* stretches of track, which is where
the current build is quietest. Cheap if it is additive glow on existing instanced meshes.

### D. The pilots come to the track
You already have eight AI portraits the owner loves, and they are currently only visible in the hub.
Put them in the race: a rival's portrait pops in when they overtake you, when you hit them, when you
take their champion down. Instantly gives the game a cast, which almost no arcade racer at this size
has. **Cheapest identity win on this list.**

### E. Signature camera
Low, wide, heavy banking, speed tunnel at nitro. Makes footage look like no other kart game.

### F. Toy diorama (tilt-shift)
Genuinely distinctive but it fights readability at speed. Not recommended.

## Recommended shape

- **Layer A + D as the identity** (comic impact + pilots on track). Those two together are the
  "this is a game with a voice" change, and they cost animation and logic time, not artist time.
- **B as the HUD direction**, because it explains why comic impacts and neon rings belong together.
- **C as spectacle** for the flat sections of track, once A/B/D are in.
- **E** is a tuning pass on the existing camera, not a project.

## Order of work

| Phase | Contents | Why first |
| --- | --- | --- |
| 1 | Cast grammar + shrink ray + alien egg + boost | the complaint that is actually felt during play |
| 2 | Comic impact layer (A) + pilot pop-ups (D) | identity, and cheap |
| 3 | Broadcast HUD (B) + world reaction (C) | polish once the core reads |
| 4 | Camera signature (E), then a store-art shoot | footage and covers need phase 2–3 to exist first |

Each phase is independently shippable and independently verifiable in-game, which is the only way
this stays honest.

---

## Phase 1 status — shipped

| Beat | State |
| --- | --- |
| Cast grammar (hit-stop, screen flash, thick beam, shockwaves, always-on comic word, victim plume) | **in game** — `documentation/visuals/power_cast_shrink.jpg` |
| Shrink ray staging | **in game** — ZAP! word, pink wash, white-hot beam column, dome shockwave |
| Being shrunk (freak-out) | **in game** — FOV +16°, pink pulsing vignette, HUD scaled to 0.86, toast (`power_cast_shrunk_full.jpg`) |
| Alien egg | **in game** — cockpit-sized (scale 2.0), wobbles, fissure ring pulses faster as the hatch nears, hatch now fires a 34-spark burst + flash + dome |
| Boost | **in game** — 50 ms world kick, cyan screen wash, two stacked mach rings, radial speed streaks (`boost_speed_lines.jpg`) |
| Comic impact layer, pilots on track, broadcast HUD | **next** (phase 2/3) |

Tuning knobs if it reads as too much or too little: `powerFlashPeak` per cast (0.42 boost, 0.55 default,
0.6 shrink), `.speed-lines` alpha/opacity in `index.css`, `.shrink-vignette` / `.egg-vignette` shadow
strength, and `castFreeze` duration (0.05 boost, 0.1 powers).

## Phase 2 status — shipped

| Item | State |
| --- | --- |
| Rival callouts (identity direction D) | **in game** — a rival's face or initials chip plus one line of attitude, 3.2 s, triggered when you shrink/egg them and when you pass them (`documentation/visuals/rival_callout.jpg`) |
| Shared portrait map | **in game** — `src/game/campaign/pilotPortraits.ts`; the eight AI portraits are now referenced from one module and resolvable by stage id, champion racer id, and the hero |
| Comic impact frame | **in game** — halftone punch frame (`.comic-impact`) on every staged power cast |
| Comic stars / ink outline / freeze-frame on the biggest hits | **next** |
| Broadcast HUD (B) | **next** |

Notes:
- Mid-grid rivals (ZIPPIT, SKITTER, BLOOP, TRI-JAX) have no portrait artwork — they get a comic
  initials chip instead of a blank circle. Champions resolve to their painted portrait, because the
  callout now carries the *spec* id rather than the internal `boss` / `opp-n` id.
- Failure mode found while wiring this: in-race racer ids are `player` / `boss` / `opp-<index>`, not
  the spec ids. Passing a spec id to a power silently no-ops (`resolveRacer` returns null). Worth
  remembering for every future power.

## Phase 2/3 status — shipped after the callouts

| Item | State |
| --- | --- |
| Comic impact stars | **in game** — pooled spiked-burst sprites with an ink outline and white-hot core, drawn above the beam (`renderOrder 200`), pop-then-spin decay |
| Proactive taunts | **in game** — a rival within a few kart lengths *behind* you speaks first, random line from a small table, 14 s cooldown, never over an active callout |
| Broadcast badge | **in game** — ● LIVE pill, top centre, pulsing dot (`documentation/visuals/racing_hud_broadcast.jpg`) |
| Replay wipe | **in game** — scanline + red sweep when the *player* takes a hit (`hud.replayWipe` increments per hit) |
| Ticker feed, ink outline pass | **next** |
| Store covers / previews | **next, and blocking for the CrazyGames submission** |

Bug fixed while wiring the taunts: the overtake window compared progress in *laps* against a
metre-sized threshold (6), so "the racer you just passed" was effectively any racer behind you.
Both windows now use 0.02 of a lap, which is a few kart lengths.

## Phase 3 — broadcast ticker (shipped)

The feed is the race commentating on itself: a scrolling strap under the ● LIVE badge, in the
gap between the standings and the race map (bottom edge between the steer buttons in portrait).

| Line | Fires from | Tone |
| --- | --- | --- |
| `LEAD CHANGE — VALE TO P1` / `… TAKES P1` | `updateStandings` place 1 ↔ not-1 | up / down |
| `YOU TAKE P2 — ZIPPIT PASSED` | player gains a place (loser named by progress gap < 0.02 lap) | up |
| `ZIPPIT PASSES YOU — P3` | player loses a place | down |
| `BLOOP ZAPPED` / `SHRINK RAY — YOU ARE HIT` | `stagePowerCast` via `opts.label` | up / down |
| `SKITTER ELIMINATED — OUT OF THE RACE` | `applyElimination` | flat |
| `LAP 2 — 0:41.25 · FASTEST` | `handleEvent` `lap` | flat |

Rules that keep it readable: newest first, cap 8, identical consecutive lines dropped, place-change
lines rate-limited to one per 1.2 s (`tickerCooldown`), and `pushTicker` ignores every phase but
`racing` so the countdown and results screens stay quiet. The strap loops by translating exactly
one copy of the content (`--ticker-shift`), and thin feeds render 4 copies so the seam never gaps.

### Two bugs found while wiring it
- **Eliminations were credited as overtakes.** Losing a rival to a knockout raises your place, and
  `updateStandings` counted that as a pass (inflating `hud.overtakes` and firing a pass line).
  `applyElimination` now sets `suppressPlaceCredit`, which resyncs the place without credit.
- **A hit you take yourself blinded the screen.** `spawnStar` used a fixed world size, so a star
  landing at your own kart ~11 m from the chase camera covered the whole viewport (measured
  screen fraction ≈ 1.65). The star is now capped by camera distance (`min(size, camDist * 0.34)`):
  the same self-hit measures 0.19 of screen height, while distant rival hits keep full size.

## Phase 3 — bioluminescent world, first slice (shipped)

Empty stretches of track were the quietest thing in the build. The road edge is now alive:

- **Living verge.** Both kerbs carry an additive shader band (`livingEdgeMat`) with two
  travelling waves at different speeds plus a breathing base, so light runs along the circuit
  instead of lying still. The band is bright at the racing edge and fades to 8% by the outside
  of the kerb (`aSide`), so it reads as glow, not a painted stripe.
- **It responds to you.** `trackVisuals.update(time, charge)` takes a 0..1 charge derived from
  `forwardSpeed / 42`, cut to 0.72x unless nitro or volt surge is running: pushing hard makes the
  verge burn brighter, boosting makes it flare.
- **Per-world colour.** The accent is `WORLD_THEMES[theme].lake` — the vivid colour in each
  palette, not the warm `lamp` white — so the verge is teal in the ocean world, violet in orbit,
  lava-orange at the caldera.
- **Glow motes.** One `THREE.Points` cloud, 150 spores seeded along both shoulders, drifting and
  twinkling entirely in the vertex shader. Point size is clamped to 9 px and faded inside 9 m, so
  a mote passing the lens is a spark, not a blob.

Cost: **+2 draw calls and +1 points draw for the whole circuit**, zero per-frame CPU (all motion is
in the shaders). Nothing here touches lights, shadows or the post chain, so it holds on Low.

### Also in this pass
`PilotArchive.tsx` now imports `pilotPortrait()` and its local `PORTRAITS` map plus eight duplicate
`?inline` image imports are gone — `pilotPortraits.ts` is the only module that touches the artwork.
