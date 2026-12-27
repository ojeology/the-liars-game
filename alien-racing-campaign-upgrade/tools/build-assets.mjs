#!/usr/bin/env node
/**
 * Converts selected CC0 models by Quaternius into one compact, embedded model pack.
 *
 *   git clone https://github.com/trebeljahr/quaternius-showcase   (mirror of the CC0 packs)
 *   npm i @gltf-transform/core @gltf-transform/extensions draco3dgltf meshoptimizer sharp   (any folder)
 *   node tools/build-assets.mjs <path-to-clone>/public/glb src/game/assets/modelPack.ts
 *
 * Every vertex stores a palette index instead of a colour, so the game can recolour a model.
 * Characters get a clean skeleton: in the T-pose every bone is axis-aligned, which makes
 * posing and IK simple. Heads are smoothed with one round of Loop subdivision.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import fs from 'fs';

const [, , SRC, OUT] = process.argv;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });

const mul = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mm = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const pkey = (p) => p.map((v) => Math.round(v * 2e4)).join(',');

/** Reads triangles as corners {p, m, w} in world space. filter(nodeName, materialName) selects parts. */
async function readTris(file, filter = () => true) {
  const doc = await io.read(`${SRC}/${file}`);
  const tris = []; const mats = []; let joints = null;
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const skin = node.getSkin(); let jm = null;
    if (skin) {
      const js = skin.listJoints(); const ibm = skin.getInverseBindMatrices();
      jm = js.map((j, i) => mm(j.getWorldMatrix(), ibm.getElement(i, [])));
      if (!joints) joints = js.map((j) => ({ name: j.getName(), parent: js.findIndex((k) => k.listChildren().includes(j)), pos: mul(j.getWorldMatrix(), [0, 0, 0]) }));
    }
    const world = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial(); const mname = mat?.getName() ?? 'x';
      if (!filter(node.getName(), mname)) continue;
      const P = prim.getAttribute('POSITION'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), T = prim.getAttribute('TEXCOORD_0');
      const tex = mat?.getBaseColorTexture(); let img = null;
      if (tex) img = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const idx = prim.getIndices(); const n = idx ? idx.getCount() : P.getCount();
      const corner = (k) => {
        const i = idx ? idx.getScalar(k) : k; const v = P.getElement(i, []); let p, w = null;
        if (jm) { const j = J.getElement(i, []), q = W.getElement(i, []); p = [0, 0, 0]; w = {}; q.forEach((x, a) => { if (x > 0.004) { const t = mul(jm[j[a]], v); p = p.map((c, b) => c + t[b] * x); w[j[a]] = (w[j[a]] ?? 0) + x; } }); }
        else p = mul(world, v);
        let name = mname;
        if (img) { const [u, vv] = T.getElement(i, []); const x = Math.min(img.info.width - 1, Math.floor((u - Math.floor(u)) * img.info.width)), y = Math.min(img.info.height - 1, Math.floor((vv - Math.floor(vv)) * img.info.height)); const o = (y * img.info.width + x) * 3; name = '#' + [0, 1, 2].map((c) => (Math.round(img.data[o + c] / 12) * 12).toString(16).padStart(2, '0').slice(-2)).join(''); }
        return { p, w, name };
      };
      for (let k = 0; k < n; k += 3) { const t = [corner(k), corner(k + 1), corner(k + 2)]; const name = t[0].name; let m = mats.indexOf(name); if (m < 0) { m = mats.length; mats.push(name); } tris.push({ c: t, m }); }
    }
  }
  return { tris, mats, joints };
}

/** One round of Loop subdivision (positions and skin weights), run per material so borders stay put. */
function loop(tris) {
  const out = []; const byMat = {}; for (const t of tris) (byMat[t.m] ??= []).push(t);
  for (const list of Object.values(byMat)) {
    const V = [], map = new Map(); const id = (c) => { const k = pkey(c.p); if (!map.has(k)) { map.set(k, V.length); V.push(c); } return map.get(k); };
    const F = list.map((t) => t.c.map(id)).filter((f) => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]);
    const E = new Map(); const ek = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    for (const f of F) for (let i = 0; i < 3; i++) { const a = f[i], b = f[(i + 1) % 3], k = ek(a, b); if (!E.has(k)) E.set(k, { a, b, o: [] }); E.get(k).o.push(f[(i + 2) % 3]); }
    const blend = (parts) => { const p = [0, 0, 0], w = {}; for (const [v, s] of parts) { v.p.forEach((c, i) => (p[i] += c * s)); if (v.w) for (const j in v.w) w[j] = (w[j] ?? 0) + v.w[j] * s; } return { p, w: V[0].w ? w : null }; };
    const nb = V.map(() => new Set()), bd = V.map(() => []);
    for (const e of E.values()) { nb[e.a].add(e.b); nb[e.b].add(e.a); if (e.o.length !== 2) { bd[e.a].push(e.b); bd[e.b].push(e.a); } }
    const ev = new Map(); for (const [k, e] of E) ev.set(k, e.o.length === 2 ? blend([[V[e.a], 3 / 8], [V[e.b], 3 / 8], [V[e.o[0]], 1 / 8], [V[e.o[1]], 1 / 8]]) : blend([[V[e.a], 0.5], [V[e.b], 0.5]]));
    const nv = V.map((v, i) => { if (bd[i].length) return v; const n = nb[i].size, b = n === 3 ? 3 / 16 : 3 / (8 * n); return blend([[v, 1 - n * b], ...[...nb[i]].map((j) => [V[j], b])]); });
    for (const f of F) { const [a, b, c] = f, ab = ev.get(ek(a, b)), bc = ev.get(ek(b, c)), ca = ev.get(ek(c, a)); for (const t of [[nv[a], ab, ca], [nv[b], bc, ab], [nv[c], ca, bc], [ab, bc, ca]]) out.push({ c: t, m: list[0].m }); }
  }
  return out;
}

const chunks = []; let offset = 0; const manifest = {};
const push = (arr) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (b.length % 4)) % 4; const at = offset; chunks.push(b, Buffer.alloc(pad)); offset += b.length + pad; return at; };

/** Welds, optionally smooths and simplifies, quantises and stores one model. */
function store(name, { tris, mats, joints }, { crease = 0, target = 0, error = 0.02, base = false } = {}) {
  const used = [...new Set(tris.map((t) => t.m))]; const names = used.map((m) => mats[m]); tris = tris.map((t) => ({ ...t, m: used.indexOf(t.m) }));
  if (base) { const y0 = Math.min(...tris.flatMap((t) => t.c.map((c) => c.p[1]))); const xs = tris.flatMap((t) => t.c.map((c) => c.p[0])), zs = tris.flatMap((t) => t.c.map((c) => c.p[2])); const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2; tris = tris.map((t) => ({ ...t, c: t.c.map((c) => ({ ...c, p: [c.p[0] - cx, c.p[1] - y0, c.p[2] - cz] })) })); }
  const fn = tris.map((t) => cross(sub(t.c[1].p, t.c[0].p), sub(t.c[2].p, t.c[0].p))); const at = new Map();
  if (crease) tris.forEach((t, i) => t.c.forEach((c) => { const k = pkey(c.p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); }));
  const cos = Math.cos((crease * Math.PI) / 180); const V = [], map = new Map(); let I = [];
  tris.forEach((t, i) => { const me = norm(fn[i]); t.c.forEach((c) => { let n = null, k = pkey(c.p) + '|' + t.m; if (crease) { let s = [0, 0, 0]; for (const j of at.get(pkey(c.p))) if (dot(norm(fn[j]), me) > cos) s = s.map((x, a) => x + fn[j][a]); n = norm(s); k += '|' + n.map((x) => Math.round(x * 24)); } if (!map.has(k)) { map.set(k, V.length); V.push({ ...c, n, m: t.m }); } I.push(map.get(k)); }); });
  if (target && I.length / 3 > target) { const P = new Float32Array(V.flatMap((v) => v.p)); [I] = MeshoptSimplifier.simplify(new Uint32Array(I), P, 3, target * 3, error, []); I = [...I]; const re = new Map(), V2 = []; I = I.map((i) => { if (!re.has(i)) { re.set(i, V2.length); V2.push(V[i]); } return re.get(i); }); V.length = 0; V.push(...V2); }
  if (V.length > 65535) throw new Error(name + ' too large');
  const min = [0, 1, 2].map((a) => Math.min(...V.map((v) => v.p[a]))), max = [0, 1, 2].map((a) => Math.max(...V.map((v) => v.p[a])));
  const e = { v: V.length, i: I.length, min: min.map((x) => +x.toFixed(5)), size: max.map((x, a) => +(x - min[a]).toFixed(5)), mats: names };
  e.p = push(new Uint16Array(V.flatMap((v) => v.p.map((x, a) => Math.round(((x - min[a]) / (max[a] - min[a] || 1)) * 65535)))));
  e.m = push(new Uint8Array(V.map((v) => v.m))); e.x = push(new Uint16Array(I));
  if (crease) e.n = push(new Int8Array(V.flatMap((v) => v.n.map((x) => Math.round(x * 127)))));
  if (joints) {
    const jj = [], ww = []; for (const v of V) { const s = Object.entries(v.w).sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = s.reduce((a, b) => a + b[1], 0); for (let a = 0; a < 4; a++) { jj.push(s[a] ? +s[a][0] : 0); ww.push(s[a] ? Math.round((s[a][1] / sum) * 255) : 0); } }
    e.j = push(new Uint8Array(jj)); e.w = push(new Uint8Array(ww)); e.bones = joints.map((b) => [b.name, b.parent, ...b.pos.map((x) => +x.toFixed(4))]);
  }
  manifest[name] = e; console.log(name.padEnd(16), `tris ${I.length / 3}`.padEnd(12), `verts ${V.length}`.padEnd(13), 'size', e.size.map((x) => x.toFixed(2)).join('x'), names.join(','));
}
const merge = (parts) => { const mats = [], tris = []; for (const s of parts) for (const t of s.tris) { let m = mats.indexOf(s.mats[t.m]); if (m < 0) { m = mats.length; mats.push(s.mats[t.m]); } tris.push({ c: t.c, m }); } return { tris, mats, joints: parts[0].joints }; };
const rename = (s, f) => ({ ...s, mats: s.mats.map(f) });
const bbox = (tris) => [0, 1, 2].map((a) => { const v = tris.flatMap((t) => t.c.map((c) => c.p[a])); return [Math.min(...v).toFixed(3), Math.max(...v).toFixed(3)].join('..'); }).join('  ');

// ---- People -------------------------------------------------------------------------
const suit = await readTris('modular_men/Suit.glb', (n, m) => /Head/.test(n) && /Skin|Hair/.test(m));
const face = suit.tris.filter((t) => suit.mats[t.m] === 'Skin'); const hair = suit.tris.filter((t) => suit.mats[t.m] === 'Hair');
console.log('eyes  ', bbox((await readTris('modular_men/Suit.glb', (n, m) => /Head/.test(n) && m === 'Eye')).tris));
console.log('brows ', bbox((await readTris('modular_men/Suit.glb', (n, m) => /Head/.test(n) && m === 'Eyebrows')).tris)); console.log('face  ', bbox(face));
const smoothFace = { ...suit, tris: loop(loop(face)) };
const armour = await readTris('modular_men/Spacesuit.glb', (n) => !/Head/.test(n));
const d = Math.max(...armour.joints.map((j, i) => Math.hypot(...sub(j.pos, suit.joints[i].pos)))); console.log('skeleton mismatch', d.toFixed(5));
store('hero', merge([armour, smoothFace, { ...suit, tris: hair }]), { crease: 48 });
const king = await readTris('modular_men/King.glb', (n) => !/Head/.test(n)); const crown = await readTris('modular_men/King.glb', (n, m) => /Head/.test(n) && !/Skin|Hair|Eye|Beard|White/.test(m)); console.log('king mats', king.mats, crown.mats);
store('zarnok', merge([rename(king, (m) => 'K_' + m), { ...rename(crown, (m) => 'C_' + m), tris: crown.tris.map((t) => ({ ...t, c: t.c.map((c) => ({ ...c, p: [c.p[0] * 0.97, c.p[1] - 0.036, c.p[2] * 0.97 - 0.004] })) })) }, smoothFace]), { crease: 42 });
const casual = await readTris('modular_men/Casual2.glb', (n, m) => !/Eye$/.test(m)); store('citizen', casual, { crease: 50, target: 2600, error: 0.01 });

// ---- City ---------------------------------------------------------------------------
for (const [n, f, t] of [['house_red', 'buildings_pack_2/Building1_Small.glb', 3800], ['house_gable', 'buildings_pack_2/Building2_Small.glb', 3000], ['brick_wide', 'buildings_pack_2/Building3_Big.glb', 3800], ['brick_slim', 'buildings_pack_2/Building3_Small.glb', 3000], ['stucco', 'buildings_pack_2/Building4.glb', 4200], ['flats', 'buildings_pack_3/4Story_Mat.glb', 3800], ['flats_wide', 'buildings_pack_3/4Story_Wide_2Doors_Roof_Mat.glb', 5200], ['tower_flats', 'buildings_pack_3/6Story_Stack_Mat.glb', 3600], ['lamp', 'street_pack/Streetlight_Double.glb', 420], ['traffic_light', 'street_pack/TrafficLight.glb', 0], ['oak', 'nature_pack/CommonTree_1.glb', 900], ['oak2', 'nature_pack/CommonTree_3.glb', 900]]) store(n, await readTris(f), { target: t, error: 0.03, base: true });

// ---- Alien planet -------------------------------------------------------------------
const S = 'ultimate_space_pack/', X = '-transformed.glb';
for (const [n, f, t, c] of [['rock1', 'Rock_1', 0], ['rock2', 'Rock_2', 0], ['rock3', 'Rock_3', 0], ['rock4', 'Rock_4', 0], ['cliff1', 'Rock_Large_1', 0], ['cliff2', 'Rock_Large_2', 0], ['cliff3', 'Rock_Large_3', 0], ['blobtree', 'Tree_Blob_2', 800, 60], ['lighttree', 'Tree_Light_1', 560, 60], ['swirltree', 'Tree_Swirl_1', 760, 60], ['spiketree', 'Tree_Spikes_1', 700, 60], ['coral', 'Bush_1', 420, 60], ['bulbs', 'Plant_1', 340, 60], ['grass', 'Grass_1', 0], ['crate', 'Pickup_Crate', 0], ['dome', 'GeodesicDome', 0]]) store(n, await readTris(S + f + X), { target: t, error: 0.08, crease: c ?? 0, base: true });

const bin = Buffer.concat(chunks);
fs.writeFileSync(OUT, `/* eslint-disable */\n// GENERATED by tools/build-assets.mjs - do not edit.\n// Models by Quaternius (https://quaternius.com), CC0 1.0. See documentation/asset_licenses.md.\nexport const MODEL_MANIFEST = ${JSON.stringify(manifest)} as const;\nexport const MODEL_DATA = '${bin.toString('base64')}';\n`);
console.log('pack', (bin.length / 1024).toFixed(0), 'KB binary');
