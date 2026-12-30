import * as THREE from 'three';

/**
 * Physically based material library & procedural reflection studio for Alien Racing.
 *
 * Gives every surface an authentic physical light response:
 * - Automotive metallic clearcoat lacquer for karts & racers
 * - High-contrast mirror chrome & directional brushed titanium
 * - Woven clearcoated carbon fibre
 * - Deep matte vulcanised rubber with fine micro-grain
 * - Iridescent tinted cockpit glass
 * - Stratified matte stone & terrain
 * - Custom sky + neon-strip PMREM environment map so curved bodywork gleams like a real 3D arcade racer
 */

export type Finish =
  | 'paint' // automotive metallic clearcoat lacquer
  | 'chrome' // mirror polished metal
  | 'brushed' // machined alloy / titanium with directional streaks
  | 'carbon' // woven carbon fibre with satin clearcoat
  | 'rubber' // tyres, seals, grips: deep matte, micro-bumpy
  | 'glass' // canopies, visors, windscreens: glossy translucent clearcoat
  | 'rock' // stone, cliffs, boulders: rough with high-frequency grain
  | 'fabric' // suits, cloth, banners
  | 'skin' // organic surfaces
  | 'armour' // satin metallic armour plate
  | 'plastic' // moulded trim
  | 'lit'; // legacy batched default

interface FinishSpec {
  roughness: number;
  metalness: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  envMapIntensity?: number;
  roughnessTex?: TextureKey;
  bumpTex?: TextureKey;
  bumpScale?: number;
  mapTex?: TextureKey;
  opacity?: number;
  transparent?: boolean;
}

type TextureKey = 'grain' | 'brushed' | 'carbon' | 'speckle';

export const FINISHES: Record<Finish, FinishSpec> = {
  // Mobile-friendly MeshStandardMaterial finishes tuned for our high-contrast PMREM studio map:
  // delivers rich glossy metallic lacquer without the heavy MeshPhysicalMaterial clearcoat shader pass.
  paint: {
    roughness: 0.2,
    metalness: 0.32,
    envMapIntensity: 1.3,
  },
  chrome: {
    roughness: 0.09,
    metalness: 1.0,
    envMapIntensity: 1.9,
  },
  brushed: {
    roughness: 0.32,
    metalness: 0.88,
    roughnessTex: 'brushed',
    envMapIntensity: 1.3,
  },
  carbon: {
    roughness: 0.28,
    metalness: 0.26,
    mapTex: 'carbon',
    bumpTex: 'carbon',
    bumpScale: 0.35,
    envMapIntensity: 1.15,
  },
  rubber: {
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.2,
  },
  glass: {
    roughness: 0.05,
    metalness: 0.25,
    opacity: 0.54,
    transparent: true,
    envMapIntensity: 2.0,
  },
  rock: {
    roughness: 0.93,
    metalness: 0.0,
    roughnessTex: 'speckle',
    envMapIntensity: 0.28,
  },
  fabric: {
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.26,
  },
  skin: {
    roughness: 0.54,
    metalness: 0.0,
    envMapIntensity: 0.55,
  },
  armour: {
    roughness: 0.22,
    metalness: 0.82,
    roughnessTex: 'brushed',
    envMapIntensity: 1.55,
  },
  plastic: {
    roughness: 0.56,
    metalness: 0.04,
    envMapIntensity: 0.42,
  },
  lit: {
    roughness: 0.34,
    metalness: 0.25,
    envMapIntensity: 0.95,
  },
};

// ---- Procedural textures ---------------------------------------------------

const texCache = new Map<TextureKey, THREE.CanvasTexture>();

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noiseField(size: number, seed: number, smooth: number): Float32Array {
  const rand = rng(seed);
  const raw = new Float32Array(size * size);
  for (let i = 0; i < raw.length; i++) raw[i] = rand();
  let src = raw;
  for (let pass = 0; pass < smooth; pass++) {
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = (x + dx + size) % size;
            const yy = (y + dy + size) % size;
            sum += src[yy * size + xx];
          }
        }
        out[y * size + x] = sum / 9;
      }
    }
    src = out;
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of src) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const span = hi - lo || 1;
  for (let i = 0; i < src.length; i++) src[i] = (src[i] - lo) / span;
  return src;
}

function toTexture(size: number, grey: (x: number, y: number) => number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = Math.max(0, Math.min(255, Math.round(grey(x, y) * 255)));
        const i = (y * size + x) * 4;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    tex.needsUpdate = true;
  }
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function surfaceTexture(key: TextureKey): THREE.CanvasTexture {
  const hit = texCache.get(key);
  if (hit) return hit;
  let tex: THREE.CanvasTexture;
  if (key === 'grain') {
    const n = noiseField(128, 11, 0);
    tex = toTexture(128, (x, y) => 0.35 + 0.65 * n[y * 128 + x]);
  } else if (key === 'speckle') {
    const n = noiseField(256, 23, 1);
    const f = noiseField(256, 41, 3);
    tex = toTexture(256, (x, y) => 0.5 + 0.35 * (n[y * 256 + x] - 0.5) + 0.25 * (f[y * 256 + x] - 0.5));
  } else if (key === 'brushed') {
    const rows = noiseField(128, 7, 0);
    const grain = noiseField(128, 8, 0);
    tex = toTexture(128, (x, y) => 0.5 + 0.3 * (rows[y * 128] - 0.5) + 0.15 * (grain[y * 128 + x] - 0.5));
  } else {
    // Diagonal 2x2 twill carbon weave
    const n = noiseField(128, 3, 0);
    tex = toTexture(128, (x, y) => {
      const cell = 12;
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      const warp = ((cx + cy) % 2) === 0;
      const fx = (x % cell) / cell;
      const fy = (y % cell) / cell;
      const ridge = warp ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
      return 0.36 + 0.44 * ridge + 0.08 * (n[y * 128 + x] - 0.5);
    });
    tex.repeat.set(3, 3);
  }
  tex.colorSpace = THREE.NoColorSpace;
  texCache.set(key, tex);
  return tex;
}

// ---- Procedural Racing Studio / Sky PMREM Reflection Environment -----------

interface EnvThemeColors {
  zenith: number;
  horizon: number;
  ground: number;
  sun: number;
  accentA: number;
  accentB: number;
}

const ENV_THEMES: Record<string, EnvThemeColors> = {
  beach: { zenith: 0x1a75e8, horizon: 0xffe4b8, ground: 0x2c4b3f, sun: 0xfff8e6, accentA: 0x5ce8ff, accentB: 0xffc86b },
  alien: { zenith: 0x2b1068, horizon: 0xff9ec4, ground: 0x1c3a3c, sun: 0xfff2d6, accentA: 0x2de2e6, accentB: 0xff4fd8 },
  dusk: { zenith: 0x38145c, horizon: 0xff9947, ground: 0x33202a, sun: 0xffc478, accentA: 0xff6b3d, accentB: 0xd96bff },
  night: { zenith: 0x08041c, horizon: 0x422682, ground: 0x101829, sun: 0xbce2ff, accentA: 0x2de2e6, accentB: 0xff3ea5 },
  robot: { zenith: 0x1d060a, horizon: 0xd6462e, ground: 0x241416, sun: 0xffa66b, accentA: 0xff4054, accentB: 0xffb830 },
  crystal: { zenith: 0x14114a, horizon: 0x7fd8ff, ground: 0x1a1d44, sun: 0xeaf8ff, accentA: 0x7af5ff, accentB: 0xc86bff },
  jungle: { zenith: 0x05261d, horizon: 0x9ef06a, ground: 0x102a1c, sun: 0xeaffb0, accentA: 0xb6ff3b, accentB: 0x2de2e6 },
};

/**
 * Generates a high-contrast sky + studio light-strip reflection map via PMREM.
 * Real automotive games rely on sharp overhead softboxes and bright horizon bands
 * in the reflection cubemap so curved car paint & chrome pop immediately.
 */
export function createRacingEnvironment(renderer: THREE.WebGLRenderer, theme = 'alien'): THREE.Texture {
  const cols = ENV_THEMES[theme] ?? ENV_THEMES.alien;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Gradient dome (zenith -> crisp horizon band -> dark ground bounce)
  const domeGeo = new THREE.SphereGeometry(50, 24, 16);
  const pos = domeGeo.attributes.position;
  const colArr = new Float32Array(pos.count * 3);
  const cZenith = new THREE.Color(cols.zenith);
  const cHorizon = new THREE.Color(cols.horizon);
  const cGround = new THREE.Color(cols.ground);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / 50;
    if (ny >= 0) {
      const t = Math.pow(ny, 0.55);
      c.copy(cHorizon).lerp(cZenith, t);
    } else {
      const t = Math.min(1, Math.pow(-ny, 0.45));
      c.copy(cHorizon).multiplyScalar(0.65).lerp(cGround, t);
    }
    colArr[i * 3] = c.r;
    colArr[i * 3 + 1] = c.g;
    colArr[i * 3 + 2] = c.b;
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  envScene.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  // Bright sun disc & specular softbox strips for sleek automotive highlight streaks
  const addPanel = (w: number, h: number, color: number, intensity: number, x: number, y: number, z: number) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  // Primary sun key highlight (kept below blowout level now that the frame is bloomed)
  addPanel(16, 16, cols.sun, 3.0, -24, 28, 16);
  // Overhead racing studio light ribbons (gives crisp longitudinal sheen along car roofs & hoods)
  addPanel(42, 4.5, 0xffffff, 1.7, 0, 36, 0);
  addPanel(32, 3.2, cols.accentA, 2.4, 26, 14, -18);
  addPanel(32, 3.2, cols.accentB, 2.0, -26, 12, -20);
  // Horizon rim reflection strip
  addPanel(50, 3.0, cols.horizon, 1.8, 0, 5, 34);

  const tex = pmrem.fromScene(envScene, 0.025).texture;
  envScene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) (m.material as THREE.Material).dispose();
  });
  pmrem.dispose();
  return tex;
}

// ---- Material factories ----------------------------------------------------

export function createFinishMaterial(finish: Finish, color: THREE.ColorRepresentation = 0xffffff, vertexColors = false): THREE.Material {
  const s = FINISHES[finish];
  const common = {
    color,
    vertexColors,
    roughness: s.roughness,
    metalness: s.metalness,
    envMapIntensity: s.envMapIntensity ?? 1,
  };
  const mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial =
    s.clearcoat !== undefined
      ? new THREE.MeshPhysicalMaterial({ ...common, clearcoat: s.clearcoat, clearcoatRoughness: s.clearcoatRoughness ?? 0.12 })
      : new THREE.MeshStandardMaterial(common);
  if (s.roughnessTex) mat.roughnessMap = surfaceTexture(s.roughnessTex);
  if (s.bumpTex) {
    mat.bumpMap = surfaceTexture(s.bumpTex);
    mat.bumpScale = s.bumpScale ?? 1;
  }
  if (s.mapTex) mat.map = surfaceTexture(s.mapTex);
  if (s.transparent) {
    mat.transparent = true;
    mat.opacity = s.opacity ?? 1;
    mat.depthWrite = false;
  }
  mat.userData.finish = finish;
  return mat;
}

const sharedCache = new Map<string, THREE.Material>();

export function sharedFinishMaterial(finish: Finish): THREE.Material {
  const key = `${finish}|vc`;
  let mat = sharedCache.get(key);
  if (!mat) {
    mat = createFinishMaterial(finish, 0xffffff, true);
    sharedCache.set(key, mat);
  }
  return mat;
}

export function tagFinish<T extends THREE.Material>(mat: T, finish: Finish): T {
  mat.userData.finish = finish;
  return mat;
}

// ---- Scene-wide upgrade ----------------------------------------------------

const converted = new Map<THREE.Material, THREE.Material>();

function guessFinish(m: THREE.MeshLambertMaterial): Finish {
  const tag = m.userData.finish as Finish | undefined;
  if (tag) return tag;
  if (m.transparent) return 'glass';
  if (m.flatShading) return 'rock';
  if (m.map) return 'fabric';
  const c = m.color;
  const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  if (lum < 0.09) return 'rubber';
  if (m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) return 'plastic';
  if (m.vertexColors) return 'rock';
  return 'plastic';
}

function convertMaterial(m: THREE.Material): THREE.Material {
  if (!(m instanceof THREE.MeshLambertMaterial)) return m;
  const hit = converted.get(m);
  if (hit) return hit;
  const finish = guessFinish(m);
  const next = createFinishMaterial(finish, m.color, m.vertexColors);
  const std = next as THREE.MeshStandardMaterial;
  if (m.map) std.map = m.map;
  std.emissive.copy(m.emissive);
  std.emissiveIntensity = m.emissiveIntensity;
  std.flatShading = m.flatShading;
  std.side = m.side;
  if (!FINISHES[finish].transparent) {
    std.transparent = m.transparent;
    std.opacity = m.opacity;
  }
  std.depthWrite = m.depthWrite;
  std.name = m.name;
  converted.set(m, std);
  return std;
}

export function pbrUpgrade(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material;
    mesh.material = Array.isArray(src) ? src.map(convertMaterial) : convertMaterial(src);
  });
}
