# Asset licences

## 3D models (CC0 1.0, public domain: free for commercial use, no credit required)

All models are by **Quaternius** (https://quaternius.com). They were taken from the mirror
https://github.com/trebeljahr/quaternius-showcase (commit `e47a86cdc6a7c57ea8c8e515602953da2e24c50e`),
converted, recoloured, smoothed and simplified by `tools/build-assets.mjs`.

| Pack | Used for |
| --- | --- |
| Ultimate Modular Men | Marcus Vale (space suit body + suit head), Zarnok (king armour and crown), citizens |
| Ultimate Buildings Pack, Buildings pack | Townhouses in the opening city |
| Streets pack | Street lamps, traffic lights |
| Nature pack | City trees |
| Ultimate Space Kit | Rocks, mesas, alien plants, crates, domes |

Eyes, eyelids, brows, mouths, ears, cape, karts, cars, office towers, spaceships, barriers, signs,
gantries and every texture are made by this project's own code. So are all sounds and music.

## Software

Three.js, React, Vite and Tailwind CSS are used under the MIT licence.

## 2D character portraits (Pilot Archive)

Eight character portraits ship in `src/assets/pilots/` and are shown in the Pilot Archive:

| File | Character |
|---|---|
| `marcus.jpg` | Marcus Vale |
| `r0z1k.jpg` | R0-Z1K |
| `vesperbloom.jpg` | Vesper Bloom |
| `magmara.jpg` | Magmara |
| `frostmaw.jpg` | Frostmaw Krell |
| `duneka.jpg` | Duneka Rai |
| `nerida.jpg` | Nerida Abyss |
| `astravorn.jpg` | Astra Vorn |

**Provenance (declared by the project owner):** generated with ChatGPT's image generation
(OpenAI) on **2026-12-28**, from prompts written for this game's own characters. They are
original character designs for ALIEN RACING — no third-party character, franchise, logo, brand
or identifiable living person was referenced, and no image was traced, edited or derived from
an existing artwork.

**Usage:** OpenAI's terms grant the user commercial use of generated outputs; the project owner
holds the prompts and originals as evidence of generation. These portraits are used only as
in-game character art, never as store covers, thumbnails or preview videos — those are captured
from live gameplay instead.

**Fallback:** `VITE_PORTRAIT_SOURCE=render` swaps the eight files for portraits rendered from the
game's own 3D driver rigs, in case a platform reviewer ever asks for art with a purely internal
chain of title.
