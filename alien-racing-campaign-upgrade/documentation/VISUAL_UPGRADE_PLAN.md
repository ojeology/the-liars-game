# ALIEN RACING — total visual upgrade plan

Goal: lift every visual the player sees to the same bar as the hero kart and the bikes, without
breaking the "won't lag" requirement or missing the **10 January CrazyGames submission**.

Written 29 Dec, after the performance pass (185 draw calls / 471k tris at Medium, mid-race).

---

## Where the visuals actually stand

Judged from in-engine captures, not from the code:

| Area | State | Why it reads as weak |
| --- | --- | --- |
| Hero kart | **good** | sculpted lathe body, layered glow, readable silhouette |
| Champion / alien cars | **weak** | stacked un-beveled primitives; nearest parts merge into one mass at racing distance |
| Drivers | **mixed** | rigged correctly and animated well, but built from the same primitives — heads read as spheres |
| Track surface, kerbs, barriers | **good** | the road, kerbs and sponsor panels are the strongest environment art in the game |
| Track props (canisters, boards, gantries) | **ok** | fine up close, repetitive at speed |
| Environment / skyline / flora | **ok** | instanced flora is good; the city blocks are flat-shaded boxes |
| Power-up FX | **weak** | the boost is a tint plus a few sparks; it does not sell speed (your original complaint) |
| HUD | **ok** | legible, but flat; no depth or motion |
| Landing page / hub | **good** | this is the part people already respond to |
| Store / cover art | **missing** | required by CrazyGames: 1920×1080, 800×1200, 800×800 + two 15–20 s videos |

## The pipeline change that makes this affordable

Blender runs headless in this workspace (`tools/blender_setup.sh`), modelled by script, rendered
with Cycles at ~10 s per view. That gives a real iteration loop: model → render three views → look →
adjust. `tools/blender/alien_car_v2.py` is the first output.

Two hard-won lessons are baked into the tooling:

1. **Cubes cannot make a car.** v1 (beveled, subdivided scaled cubes) rendered as a pink loaf
   (`documentation/visuals/alien_car_v1_front34.png`). v2 lofts the hull and pods from
   cross-sections and immediately reads as a machine (`documentation/visuals/alien_car_v2_front34.png`).
2. **The export contract matters more than the model.** Every part carries `paint` / `trim` / `glow`
   material slots in the same order, so one model recolours per racer at runtime and the join
   survives. That is what keeps seven visually distinct cars out of seven separate GLB files.

## Workstreams, in the order I would run them

### V1 — Vehicles (highest impact, ship before 10 Jan)
- Rebuild the alien car as a small family of **lofted body kits** (wedge, hauler, needle, brute),
  not one model recoloured seven times: silhouette is what makes opponents recognisable at speed.
- Each kit: ~2.5–3.5k tris, 3 material slots, wheels as separate named objects so the existing
  spin/steer rig keeps working.
- Hero kart: keep the model, re-cut its materials so it matches the new lighting.
- **Size cost:** ~130 kB GLB per kit, inlined base64. Four kits ≈ 700 kB → build goes 3.87 MB → ~4.6 MB,
  still inside Poki's <8 MB initial-download target.

### V2 — Drivers (ship before 10 Jan, smaller job)
- Same treatment at lower cost: loft a head crest and shoulders, keep the existing rig and
  animations untouched. This is where "all the aliens look the same" gets fixed.

### V3 — Power-up FX (ship before 10 Jan — your other open complaint)
- Boost: speed-lines that spawn from the camera, a hull-charged rim light, screen-space radial
  blur, and a launch kick on activation instead of a constant tint.
- Pickups: readable colour language (green = charge, red = hazard, cyan = shield) with an arrival
  pulse so the player knows what they grabbed without reading the HUD.
- Budget: ≤6 ms of extra frame time on Low; all of it gated by the existing particle budget.

### V4 — Environment (post-submission unless it stays cheap)
- Flat-shaded city blocks → instanced façade variants with window emission.
- Gantry and board art refresh; sky gradient and cloud layering.
- Risk: this is the biggest triangle-budget consumer. Any of it must be paid for by V1's billboard
  and culling work, not added on top.

### V5 — HUD / UI (post-submission)
- Depth, motion and material on the HUD frames; animated combo and position changes.

### V6 — Store art (must ship before 10 Jan regardless of everything else)
- Three covers + two preview videos, captured in-engine. CrazyGames will not accept the submission
  without them, so this cannot be traded away for prettier cars.

## What is realistic before 10 January

| Workstream | Before 10 Jan | Notes |
| --- | --- | --- |
| V1 vehicles | 2 of 4 kits, in game | risk: retargeting the existing wheel/spin rig |
| V2 drivers | yes, if V1 lands clean | same pipeline |
| V3 power-up FX | yes | no asset pipeline needed |
| V4 environment | no | too expensive to do safely |
| V5 HUD | no | |
| V6 store art | yes, mandatory | gates the submission itself |

Anything that slips goes into the first post-launch patch. A submission that looks 80% upgraded is
worth far more than a missed window.

## Decisions to make

1. **Ship GLB or re-implement the final shape in JS?** GLB is faster to iterate and cheaper on
   engineering time; re-implementing keeps the build asset-free and palettes fully procedural.
   Recommendation: GLB for the vehicles (payload is affordable), JS for anything small.
2. **How much of V4 do we want before February?** Environment is where the remaining triangle budget
   lives, so it needs its own performance pass.
3. **Do we replace the hero kart too?** Recommendation: no. It is the one vehicle that already
   clears the bar; match everything else to it.
