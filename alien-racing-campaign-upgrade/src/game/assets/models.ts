import * as THREE from 'three';
import { MODEL_DATA, MODEL_MANIFEST } from './modelPack';

/**
 * Loader for the embedded CC0 model pack (see tools/build-assets.mjs).
 * Decoding is synchronous and cached; each vertex holds a palette index, so one model
 * can be recoloured by passing different colours for its named materials.
 */
export type ModelName = keyof typeof MODEL_MANIFEST;
export type Palette = Record<string, number>;

interface Entry {
  v: number; i: number; min: readonly number[]; size: readonly number[]; mats: readonly string[];
  p: number; m: number; x: number; n?: number; j?: number; w?: number;
  bones?: ReadonlyArray<readonly [string, number, number, number, number]>;
}

let bytes: Uint8Array | null = null;
function data(): Uint8Array {
  if (!bytes) {
    const s = atob(MODEL_DATA);
    bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  }
  return bytes;
}

const entry = (name: ModelName): Entry => MODEL_MANIFEST[name] as unknown as Entry;

/** Default colours by source material name. Anything missing falls back to grey. */
const DEFAULTS: Palette = {
  DarkRed: 0xa8412f, Brown: 0x6d4a33, Beige: 0xe6d7b4, Grey: 0x9a9ca3, White: 0xf4f0e6, LightYellow: 0xf3e3b8, DarkGrey: 0x4a4d57,
  LightBlue: 0xa9c4d2, GreyBlue: 0x76909f, WhiteBlue: 0xdde8ee, BrickRed: 0xb5573f, LightGrey: 0xc9cbd0,
  Windows: 0xf2eee2, Glass: 0x4f7f9f, Dark: 0x4b4f5e, Bricks: 0xc58563, Main: 0xb87454, Black: 0x22242c, Wood: 0x7b4c30, DarkWood: 0x55331f, Light: 0xe9dcae,
  'Green.002': 0x2c4a3c, 'Glass.002': 0xfff0b8, 'Light.002': 0xfff3c4, 'Green.003': 0x35d07f, 'Yellow.001': 0xffd23f, 'Red.002': 0xff4a4a,
  Green: 0x4f9a45, DarkGreen: 0x3b7d3b,
};

const cache = new Map<string, THREE.BufferGeometry>();

/** Geometry with baked vertex colours. Shared and cached: do not dispose individually. */
export function modelGeometry(name: ModelName, palette: Palette = {}): THREE.BufferGeometry {
  const key = name + JSON.stringify(palette);
  const hit = cache.get(key);
  if (hit) return hit;
  const e = entry(name);
  const buf = data().buffer as ArrayBuffer;
  const q = new Uint16Array(buf, e.p, e.v * 3);
  const mat = new Uint8Array(buf, e.m, e.v);
  const pos = new Float32Array(e.v * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = e.min[i % 3] + (q[i] / 65535) * e.size[i % 3];
  const colors = e.mats.map((m) => new THREE.Color(palette[m] ?? DEFAULTS[m] ?? (m.startsWith('#') ? parseInt(m.slice(1), 16) : 0x999999)));
  const col = new Float32Array(e.v * 3);
  for (let i = 0; i < e.v; i++) colors[mat[i]].toArray(col, i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, e.x, e.i), 1));
  if (e.n !== undefined) g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, e.n, e.v * 3), 3, true));
  if (e.j !== undefined && e.w !== undefined) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, e.j, e.v * 4), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, e.w, e.v * 4), 4, true));
  }
  cache.set(key, g);
  return g;
}

export const modelHeight = (name: ModelName): number => entry(name).size[1];
export const modelBones = (name: ModelName) => entry(name).bones ?? [];

/** Hard-edged models (buildings, rocks) store no normals: flat shading keeps them tiny. */
export const flatMaterial = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const smoothMaterial = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true });

export interface Placement { x: number; y: number; z: number; rot: number; scale: number; sy?: number; tilt?: number }

/** One draw call for many copies of a model. */
export function instanced(name: ModelName, places: Placement[], palette?: Palette, material?: THREE.Material): THREE.InstancedMesh {
  const g = modelGeometry(name, palette);
  const mesh = new THREE.InstancedMesh(g, material ?? (g.getAttribute('normal') ? smoothMaterial() : flatMaterial()), places.length);
  const o = new THREE.Object3D();
  places.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z);
    o.rotation.set(p.tilt ?? 0, p.rot, 0);
    o.scale.set(p.scale, p.scale * (p.sy ?? 1), p.scale);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}
