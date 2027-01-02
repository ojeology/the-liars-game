import * as THREE from 'three';
import { TrackData } from './trackData';
import { colorOf } from '../render/palette';
import { makeCheckerTexture, makeRampChevronTexture, makeHazardStripeTexture, makeNitroCanisterTexture, makeCanvasTexture } from '../render/textures';
import { POWERUP } from '../powerups/powerupTypes';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TRACK_LAYOUTS, type TrackLayoutId } from './trackLayout';

type Vec3 = [number, number, number];
type PointFn = (i: number) => Vec3;
type ColorFn = (i: number) => THREE.Color;

/** Ground height used as the bottom of barrier walls. */
export const GROUND_Y = -0.6;

/** A collectible nitro canister: drive over it to bank a manual Nitro Boost. */
export interface NitroPickupInfo {
  index: number;
  /** Road point the canister hovers over (collection tests use x/z). */
  position: THREE.Vector3;
  radius: number;
  mesh: THREE.Group;
  active: boolean;
  takenAt: number;
  phase: number;
}

export interface TrackVisuals {
  group: THREE.Group;
  nitroPickups: NitroPickupInfo[];
  /** time in seconds; charge 0..1 is how hard the player is currently pushing (speed + boost). */
  update(time: number, charge?: number): void;
}

/**
 * Builds a strip of quads between two lines that run along the centreline.
 * Each sample i contributes vertices 2i (line A) and 2i+1 (line B).
 */
function buildStrip(
  track: TrackData,
  lineA: PointFn,
  lineB: PointFn,
  colorAt: ColorFn,
  include: (i: number) => boolean = () => true,
): THREE.BufferGeometry {
  const n = track.count;
  const positions = new Float32Array(n * 2 * 3);
  const colors = new Float32Array(n * 2 * 3);

  for (let i = 0; i < n; i++) {
    const a = lineA(i);
    const b = lineB(i);
    const c = colorAt(i);
    const va = i * 6;
    const vb = va + 3;
    positions[va] = a[0];
    positions[va + 1] = a[1];
    positions[va + 2] = a[2];
    positions[vb] = b[0];
    positions[vb + 1] = b[1];
    positions[vb + 2] = b[2];
    colors[va] = colors[vb] = c.r;
    colors[va + 1] = colors[vb + 1] = c.g;
    colors[va + 2] = colors[vb + 2] = c.b;
  }

  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!include(i)) continue;
    const j = (i + 1) % n;
    const a = 2 * i;
    const b = 2 * i + 1;
    const c = 2 * j;
    const d = 2 * j + 1;
    indices.push(a, c, b, c, d, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds an `aAlong` attribute (0..1 around the lap) to a strip built by buildStrip, which
 * emits two vertices per sample. The living-edge shader uses it to run a pulse along the road
 * on the GPU, so animating the verge costs nothing per frame on the CPU.
 */
function withAlong(geo: THREE.BufferGeometry, count: number): THREE.BufferGeometry {
  const verts = geo.getAttribute('position').count;
  const along = new Float32Array(verts);
  const side = new Float32Array(verts);
  for (let v = 0; v < verts; v++) {
    along[v] = Math.floor(v / 2) / count;
    side[v] = v % 2;
  }
  geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  return geo;
}

/** Ribbon lying on the track surface between two lateral offsets. */
function surfaceBand(
  track: TrackData,
  fromOffset: number,
  toOffset: number,
  lift: number,
  colorAt: ColorFn,
  include?: (i: number) => boolean,
): THREE.BufferGeometry {
  const at = (off: number): PointFn => (i) => {
    const p = track.points[i];
    return [
      p.x + track.rightX[i] * off,
      p.y + lift,
      p.z + track.rightZ[i] * off,
    ];
  };
  return buildStrip(track, at(fromOffset), at(toOffset), colorAt, include);
}

/**
 * Sweeps a cross-section along the circuit with proper texture coordinates. Each profile
 * point is [lateral offset, height above the road (null = ground level), texture V].
 * 'metres' is the track length covered by one texture repeat.
 */
function profileStrip(track: TrackData, profile: Array<[number, number | null, number]>, metres: number, mirror = false, groundAt?: (x: number, z: number) => number): THREE.BufferGeometry {
  const n = track.count, k = profile.length, repeats = Math.round(track.length / metres);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  // Centreline rows are Catmull-Rom subdivided (2 rows per sample) so the road
  // curves flow instead of faceting between samples. Adjacent profile segments
  // do not share vertices, so every fold in the cross-section stays crisp.
  const P = (i: number) => track.points[((i % n) + n) % n];
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const SUB = 2;
  for (let s = 0; s < k - 1; s++) {
    const base = pos.length / 3;
    const rows = n * SUB;
    for (let rI = 0; rI <= rows; rI++) {
      const fi = rI / SUB, i0 = Math.floor(fi), t = fi - i0;
      const p0 = P(i0 - 1), p1 = P(i0), p2 = P(i0 + 1), p3 = P(i0 + 2);
      const cx = cr(p0.x, p1.x, p2.x, p3.x, t), cy = cr(p0.y, p1.y, p2.y, p3.y, t), cz = cr(p0.z, p1.z, p2.z, p3.z, t);
      const j0 = ((i0 % n) + n) % n, j1 = (j0 + 1) % n;
      let rx = track.rightX[j0] + (track.rightX[j1] - track.rightX[j0]) * t;
      let rz = track.rightZ[j0] + (track.rightZ[j1] - track.rightZ[j0]) * t;
      const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
      for (const [off, y, v] of [profile[s], profile[s + 1]]) {
        const wx = cx + rx * off, wz = cz + rz * off;
        pos.push(wx, y === null ? (groundAt ? groundAt(wx, wz) : GROUND_Y) : cy + y, wz);
        uv.push((mirror ? -1 : 1) * (rI / rows) * repeats, v);
      }
    }
    for (let i = 0; i < rows; i++) {
      const a = base + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Light surfaces from above regardless of winding (they are drawn double-sided).
  return g;
}

function repeating(t: THREE.CanvasTexture): THREE.CanvasTexture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

let grain = 1;
const rand = () => (grain = (grain * 16807) % 2147483647) / 2147483647;

function asphaltTexture(): THREE.CanvasTexture {
  return repeating(makeCanvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#3a3c42';
    c.fillRect(0, 0, w, h);
    // Large tonal patches: repairs and oil stains break up the flat base.
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? 'rgba(20,20,24,0.22)' : 'rgba(150,150,156,0.10)';
      c.beginPath(); c.ellipse(rand() * w, rand() * h, 40 + rand() * 130, 24 + rand() * 80, rand() * 3, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 16000; i++) { const v = rand(); c.fillStyle = v < 0.5 ? `rgba(14,14,18,${0.16 + v * 0.38})` : `rgba(200,200,205,${(v - 0.5) * 0.5})`; c.fillRect(rand() * w, rand() * h, 1.7, 1.7); }
    // Hairline cracks wandering across the surface.
    c.strokeStyle = 'rgba(10,10,12,0.5)'; c.lineWidth = 1.4;
    for (let i = 0; i < 9; i++) {
      c.beginPath(); let x = rand() * w, y = rand() * h; c.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rand() - 0.5) * 130; y += (rand() - 0.5) * 90; c.lineTo(x, y); }
      c.stroke();
    }
    // Rubbered-in wheel lines (the texture's V axis runs across the road)
    for (const y of [0.3, 0.4, 0.6, 0.7]) { const g = c.createLinearGradient(0, h * (y - 0.05), 0, h * (y + 0.05)); g.addColorStop(0, 'rgba(18,14,32,0)'); g.addColorStop(0.5, 'rgba(18,14,32,0.42)'); g.addColorStop(1, 'rgba(18,14,32,0)'); c.fillStyle = g; c.fillRect(0, h * (y - 0.05), w, h * 0.1); }
    c.strokeStyle = 'rgba(16,12,28,0.6)'; c.lineWidth = 2;
    c.strokeRect(-4, h * 0.12, w * 0.55, h * 0.2);
    c.beginPath(); c.moveTo(w * 0.8, 0); c.lineTo(w * 0.8, h); c.stroke();
  }));
}

export function vergeTexture(): THREE.CanvasTexture {
  return repeating(makeCanvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#34c47e'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(22,120,78,0.5)'; c.fillRect(0, 0, w / 2, h);
    for (let i = 0; i < 2600; i++) { const x = rand() * w, y = rand() * h; c.strokeStyle = ['rgba(120,240,170,0.5)', 'rgba(18,100,66,0.5)', 'rgba(70,205,140,0.5)'][i % 3]; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rand() - 0.5) * 5, y - 3 - rand() * 6); c.stroke(); }
  }));
}

export function kerbTexture(): THREE.CanvasTexture {
  return repeating(makeCanvasTexture(128, 64, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff2e88'; c.fillRect(0, 0, w / 2, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = 'rgba(40,20,60,0.12)'; c.fillRect(rand() * w, rand() * h, 3, 2); }
    c.fillStyle = 'rgba(30,14,50,0.35)'; c.fillRect(0, 0, 2, h); c.fillRect(w / 2 - 1, 0, 2, h);
  }));
}

/** 12 units of barrier: four panels with seams, bolts, chevrons and scuffed concrete below. */
export function barrierTexture(): THREE.CanvasTexture {
  return repeating(makeCanvasTexture(1024, 128, (c, w, h) => {
    const Y = (v: number) => h * (1 - v);
    c.fillStyle = '#8d90a6'; c.fillRect(0, Y(0.24), w, h * 0.24);
    for (let i = 0; i < 900; i++) { c.fillStyle = i % 2 ? 'rgba(40,40,60,0.16)' : 'rgba(255,255,255,0.12)'; c.fillRect(rand() * w, Y(0.24) + rand() * h * 0.24, 4, 2); }
    const top = Y(0.86), ph = Y(0.24) - top;
    const fills = ['#ffffff', '#1c2a6b', '#ffffff', '#ff2e88'];
    fills.forEach((f, i) => {
      const x = (i * w) / 4, pw = w / 4;
      c.fillStyle = f; c.fillRect(x, top, pw, ph);
      c.save(); c.beginPath(); c.rect(x + 8, top + 8, pw - 16, ph - 16); c.clip();
      if (i === 0) { c.fillStyle = '#2b1a55'; c.font = 'italic 900 46px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ALIEN RACING', x + pw / 2, top + ph / 2 + 2, pw - 30); }
      if (i === 2) { c.fillStyle = '#e8297f'; c.font = 'italic 900 46px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('NEBULA', x + pw / 2, top + ph / 2 + 2, pw - 30); }
      if (i % 2) { c.fillStyle = i === 1 ? '#2de2e6' : '#ffd23f'; for (let k = -1; k < 7; k++) { const a = x + k * 44; c.beginPath(); c.moveTo(a, top); c.lineTo(a + 18, top); c.lineTo(a + 40, top + ph / 2); c.lineTo(a + 18, top + ph); c.lineTo(a, top + ph); c.lineTo(a + 22, top + ph / 2); c.fill(); } }
      c.restore();
      c.fillStyle = 'rgba(20,14,40,0.75)'; c.fillRect(x, top, 3, ph); c.fillRect(x, top + ph - 3, pw, 3);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(x + 3, top, pw - 3, 3);
      for (const [bx, by] of [[12, 12], [pw - 12, 12], [12, ph - 12], [pw - 12, ph - 12]]) { c.fillStyle = '#4c5070'; c.beginPath(); c.arc(x + bx, top + by, 4.5, 0, 6.3); c.fill(); c.fillStyle = '#d8dcec'; c.beginPath(); c.arc(x + bx - 1, top + by - 1, 2.4, 0, 6.3); c.fill(); }
    });
    const g = c.createLinearGradient(0, 0, 0, top); g.addColorStop(0, '#9aa0bd'); g.addColorStop(0.5, '#eef1fb'); g.addColorStop(1, '#7d83a3');
    c.fillStyle = g; c.fillRect(0, 0, w, top);
    c.fillStyle = '#2de2e6'; c.fillRect(0, 0, w, 9);
    c.fillStyle = '#ffd23f'; c.fillRect(0, 9, w, 5);
  }));
}

function frameAt(track: TrackData, i: number): { right: THREE.Vector3; up: THREE.Vector3; forward: THREE.Vector3; centre: THREE.Vector3 } {
  const right = new THREE.Vector3(track.rightX[i], 0, track.rightZ[i]);
  const forward = new THREE.Vector3(track.tangentX[i], 0, track.tangentZ[i]);
  const up = new THREE.Vector3(0, 1, 0);
  const centre = track.points[i].clone();
  return { right, up, forward, centre };
}

export function buildTrackVisuals(track: TrackData, layoutId: TrackLayoutId = 'ridge', groundAt?: (x: number, z: number) => number, accentHex = 0x2de2e6): TrackVisuals {
  const layout = TRACK_LAYOUTS[layoutId];
  const group = new THREE.Group();
  group.name = 'track';

  const road = track.roadHalfWidth;
  const shoulder = track.shoulderHalfWidth;

  // Asphalt: fine grain, patched seams and darker wheel lines
  const roadTex = asphaltTexture();
  group.add(new THREE.Mesh(profileStrip(track, [[-road, 0.02, 0], [road, 0.02, 1]], 10), new THREE.MeshStandardMaterial({ map: roadTex, bumpMap: roadTex, bumpScale: 0.4, roughness: 0.94, metalness: 0, side: THREE.DoubleSide })));

  // Grass verges that fall away to the plain
  const verge = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  for (const s of [-1, 1]) group.add(new THREE.Mesh(profileStrip(track, [[s * road, 0.015, 0], [s * (shoulder + 0.8), 0.01, 1]], 10), verge));
  const bank = new THREE.MeshStandardMaterial({ color: 0x5d5f66, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  for (const s of [-1, 1]) group.add(new THREE.Mesh(profileStrip(track, [[s * (track.wallHalfWidth + 0.9), 0.0, 0], [s * (track.wallHalfWidth + 5), null, 1]], 10, false, groundAt), bank));

  // Raised kerbs with crisp painted blocks
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xc4c2b8, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  for (const s of [-1, 1]) group.add(new THREE.Mesh(profileStrip(track, [[s * road, 0.03, 0], [s * (road + 0.6), 0.17, 0.4], [s * (road + 1.7), 0.03, 1]], 5), kerbMat));

  // Glowing cyan edge lines inside the road and dashed centre line
  const cyan = colorOf(0xf4f4ef);
  const edgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(surfaceBand(track, road - 0.95, road - 0.25, 0.04, () => cyan), edgeMat));
  group.add(new THREE.Mesh(surfaceBand(track, -road + 0.25, -road + 0.95, 0.04, () => cyan), edgeMat));
  const whiteLine = colorOf(0xffffff);
  group.add(new THREE.Mesh(surfaceBand(track, road - 0.25, road - 0.05, 0.042, () => whiteLine), edgeMat));
  group.add(new THREE.Mesh(surfaceBand(track, -road + 0.05, -road + 0.25, 0.042, () => whiteLine), edgeMat));

  const dashColor = colorOf(0xf2c230);
  group.add(
    new THREE.Mesh(
      surfaceBand(track, -0.42, 0.42, 0.045, () => dashColor, (i) => i % 16 < 8),
      edgeMat,
    ),
  );

  // ---------------------------------------------------------------- bioluminescent world
  // The verge itself is alive: a travelling pulse runs along both road edges, so empty
  // stretches of track still carry light. Pure GPU work — one shader per band, one draw call.
  const accent = new THREE.Color(accentHex);
  const livingEdgeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uColor: { value: accent.clone() },
      uCore: { value: accent.clone().lerp(new THREE.Color(0xffffff), 0.55) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute float aAlong;
      attribute float aSide;
      varying float vAlong;
      varying float vSide;
      void main() {
        vAlong = aAlong;
        vSide = aSide;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCharge;
      uniform vec3 uColor;
      uniform vec3 uCore;
      varying float vAlong;
      varying float vSide;
      void main() {
        // Two waves at different speeds read as light flowing along the verge.
        float w1 = sin((vAlong * 9.0 - uTime * 0.42) * 6.2831853);
        float w2 = sin((vAlong * 23.0 - uTime * 0.9) * 6.2831853);
        float pulse = pow(max(w1, 0.0), 3.0) + 0.45 * pow(max(w2, 0.0), 6.0);
        float breathe = 0.34 + 0.10 * sin(uTime * 1.6 + vAlong * 40.0);
        float k = clamp(pulse + uCharge, 0.0, 1.25);
        vec3 col = mix(uColor, uCore, clamp(k * 0.45, 0.0, 1.0));
        // Bright at the racing edge, gone by the outside of the kerb: a glow, not a stripe.
        float edge = mix(1.0, 0.08, vSide);
        float a = clamp(breathe + k * 0.8, 0.0, 1.0) * edge;
        gl_FragColor = vec4(col * (0.5 + 0.8 * k), a);
      }
    `,
  });
  // The band sits on top of the kerb, where a real circuit puts its chase lights: the glow
  // traces the shape of the corner instead of hiding on the asphalt.
  for (const s of [-1, 1]) {
    const band = withAlong(
      surfaceBand(track, s * (road - 0.08), s * (road + 0.78), 0.186, () => accent),
      track.count,
    );
    group.add(new THREE.Mesh(band, livingEdgeMat));
  }

  // Glow motes: one Points cloud for the whole circuit, drifting and twinkling on the GPU.
  const MOTES = 150;
  const motePos = new Float32Array(MOTES * 3);
  const moteSeed = new Float32Array(MOTES);
  const moteSize = new Float32Array(MOTES);
  for (let m = 0; m < MOTES; m++) {
    const i = Math.floor((m / MOTES) * track.count + (m * 7) % 11) % track.count;
    const p = track.points[i];
    const side = m % 2 ? 1 : -1;
    const off = side * (road + 0.6 + ((m * 37) % 100) / 100 * (shoulder - road + 2.4));
    motePos[m * 3] = p.x + track.rightX[i] * off;
    motePos[m * 3 + 1] = p.y + 0.5 + ((m * 53) % 100) / 100 * 5.5;
    motePos[m * 3 + 2] = p.z + track.rightZ[i] * off;
    moteSeed[m] = ((m * 61) % 100) / 100;
    moteSize[m] = 0.35 + ((m * 29) % 100) / 100 * 0.65;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));
  moteGeo.setAttribute('aSize', new THREE.BufferAttribute(moteSize, 1));
  const moteMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: accent.clone() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      attribute float aSize;
      uniform float uTime;
      varying float vTwinkle;
      void main() {
        vTwinkle = 0.45 + 0.55 * sin(uTime * (0.8 + aSeed * 1.7) + aSeed * 31.4);
        vec3 p = position;
        // Slow upward drift with a lazy sideways sway: spores in still air.
        float t = uTime * (0.10 + aSeed * 0.16);
        p.y += sin(t * 2.2 + aSeed * 12.0) * 1.5;
        p.x += sin(t * 1.3 + aSeed * 7.0) * 0.9;
        p.z += cos(t * 1.1 + aSeed * 5.0) * 0.9;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        // Capped and distance-faded: a mote drifting past the lens must not become a blob.
        gl_PointSize = clamp((aSize * 26.0) / max(1.0, dist), 1.0, 9.0);
        vTwinkle *= smoothstep(2.0, 9.0, dist);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vTwinkle;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        float core = pow(1.0 - r, 2.4);
        gl_FragColor = vec4(uColor * (0.9 + vTwinkle), core * vTwinkle * 0.9);
      }
    `,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  // Safety barriers: a sloped concrete base, bolted sponsor panels and a rounded steel cap
  const wall = track.wallHalfWidth, wh = track.wallHeight;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xc9c7bf, roughness: 0.82, metalness: 0.03, side: THREE.DoubleSide });
  const whv = wh + 0.35;
  for (const s of [-1, 1]) {
    group.add(new THREE.Mesh(profileStrip(track, [[s * (wall - 0.1), 0, 0], [s * (wall + 0.18), 0.34, 0.24], [s * (wall + 0.24), whv * 0.55, 0.55], [s * (wall + 0.27), whv * 0.86, 0.84], [s * (wall + 0.34), whv * 0.97, 0.92], [s * (wall + 0.45), whv, 0.97], [s * (wall + 0.7), whv, 1]], 12, s > 0), wallMat));
    group.add(new THREE.Mesh(profileStrip(track, [[s * (wall + 0.7), whv, 0], [s * (wall + 0.95), 0, 1]], 12), new THREE.MeshStandardMaterial({ color: 0x8d9096, roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide })));
  }

  // Start / finish chequered line
  group.add(buildFinishLine(track));

  // Start gate arch
  group.add(buildGantry(track, 0, 'START  FINISH', 0xb6ff3b, true));

  // Neon checkpoint arches
  track.checkpointIndices.forEach((cp, k) => group.add(buildGantry(track, cp, `CHECKPOINT ${k + 1}`, 0x2de2e6, false)));

  // Nitro canisters: hover, spin and glow on the racing line. Driving over one banks
  // a Nitro Boost in the power slot; the player activates it manually with the power button.
  const canisterMat = new THREE.MeshStandardMaterial({ map: makeNitroCanisterTexture(), emissive: 0x3a1500, roughness: 0.35, metalness: 0.15 });
  const canisterCapMat = new THREE.MeshStandardMaterial({ color: 0x2a2148, roughness: 0.4, metalness: 0.3 });
  const canisterRingMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const nitroPickups: NitroPickupInfo[] = [];
  const addCanister = (index: number, centre: THREE.Vector3, phase: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.92, 2.0, 14), canisterMat);
    body.position.y = 1.0;
    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.8, 0.5, 14), canisterMat);
    shoulder.position.y = 2.2;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.5, 10), canisterCapMat);
    cap.position.y = 2.65;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.09, 8, 28), canisterRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.05;
    g.add(body, shoulder, cap, ring);
    g.position.copy(centre);
    g.position.y += 0.55;
    group.add(g);
    nitroPickups.push({ index, position: centre.clone(), radius: POWERUP.nitro_pickup_radius, mesh: g, active: true, takenAt: -999, phase });
  };

  layout.nitroPickups.forEach((sample, k) => addCanister(sample, frameAt(track, sample).centre, k * 1.7));

  // Apex-cut shortcuts: raised slabs on the inside of sharp corners with a nitro
  // canister, so a brave shoulder line (slower surface, shorter path) beats the long way round.
  const apronTex = makeApexApronTexture();
  const apronMat = new THREE.MeshStandardMaterial({ map: apronTex, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  const cutPostMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  const wrapS = (i: number) => ((i % track.count) + track.count) % track.count;
  for (const cut of layout.apexCuts) {
    const half = Math.floor(cut.spanSamples / 2);
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    let row = 0;
    for (let s = -half; s <= half; s += 2) {
      const f = frameAt(track, wrapS(cut.centreSample + s));
      const y = f.centre.y + 0.06;
      const a = f.centre.clone().addScaledVector(f.right, cut.side * 7.4); a.y = y;
      const b = f.centre.clone().addScaledVector(f.right, cut.side * 13.9); b.y = y;
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      uv.push(0, (s + half) * 0.32, 1, (s + half) * 0.32);
      if (row > 0) { const p = (row - 1) * 2; idx.push(p, p + 2, p + 1, p + 2, p + 3, p + 1); }
      row++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, apronMat));
    // Nitro canister riding on the cut: bank it manually instead of an instant pad boost.
    const fc = frameAt(track, wrapS(cut.centreSample));
    const padPos = fc.centre.clone().addScaledVector(fc.right, cut.side * 10.6);
    addCanister(cut.centreSample + 10000, padPos, cut.centreSample * 0.37);
    // Glowing posts marking the cut entry/exit on the inside edge.
    for (const s of [-half, half]) {
      const f = frameAt(track, wrapS(cut.centreSample + s));
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.6, 0.35), cutPostMat);
      post.position.copy(f.centre).addScaledVector(f.right, cut.side * 14.3);
      post.position.y = f.centre.y + 1.3;
      group.add(post);
    }
  }

  // Corner boards: lit arrows on posts, pointing the way round each sharp bend
  const boardMat = new THREE.MeshStandardMaterial({ map: cornerBoardTexture(), roughness: 0.45, metalness: 0.1 });
  const backMat = new THREE.MeshLambertMaterial({ color: 0x2a2148 });
  const boardGeo = new THREE.BoxGeometry(6.6, 2.5, 0.18);
  const postGeo = new THREE.BoxGeometry(0.22, 4.4, 0.22);
  for (const corner of layout.chevrons) {
    let turn = track.headings[(corner.sample + 14) % track.count] - track.headings[(corner.sample - 14 + track.count) % track.count];
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    // Boards stand on the outside of the bend, facing the oncoming driver.
    const toRight = turn < 0, outside = toRight ? -1 : 1;
    for (let c = 0; c < corner.count; c++) {
      const i = (corner.sample + (c - (corner.count - 1) / 2) * 11 + track.count) | 0;
      const f = frameAt(track, i % track.count);
      const board = new THREE.Group();
      const face = new THREE.Mesh(boardGeo, [backMat, backMat, backMat, backMat, boardMat, backMat]);
      face.position.y = 3.9;
      if (!toRight) face.rotation.z = Math.PI;
      board.add(face);
      for (const s of [-2.5, 2.5]) { const post = new THREE.Mesh(postGeo, backMat); post.position.set(s, 2.2, -0.14); board.add(post); }
      board.position.copy(f.centre).addScaledVector(f.right, outside * (track.wallHalfWidth + 2.4));
      board.position.y = f.centre.y - 0.4;
      board.rotation.y = track.headings[i % track.count] + Math.PI + outside * -0.35;
      group.add(board);
    }
  }

  // Jump ramps: a glowing lip bar at the crest, edge pylons with beacon lights and a
  // warning board on the approach, so every launch reads clearly at speed. On top of
  // that, a painted chevron face, hazard-striped side skirts and waving lip flags make
  // every ramp unmissable from the chase camera.
  const rampChevronTex = makeRampChevronTexture();
  rampChevronTex.wrapS = rampChevronTex.wrapT = THREE.RepeatWrapping;
  const rampFaceMat = new THREE.MeshStandardMaterial({ map: rampChevronTex, roughness: 0.65, metalness: 0, side: THREE.DoubleSide });
  const rampHazardTex = makeHazardStripeTexture();
  rampHazardTex.wrapS = rampHazardTex.wrapT = THREE.RepeatWrapping;
  const rampSkirtMat = new THREE.MeshStandardMaterial({ map: rampHazardTex, roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
  const rampFlagMats = [new THREE.MeshBasicMaterial({ color: 0xff4fa3, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: 0x2de2e6, side: THREE.DoubleSide })];
  const rampFlags: THREE.Mesh[] = [];
  const lipMat = new THREE.MeshBasicMaterial({ color: 0xff9a2e });
  const pylonMat = new THREE.MeshLambertMaterial({ color: 0x33254f });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  for (const ramp of track.ramps) {
    const lip = frameAt(track, ramp.lipSample);
    const lipBar = new THREE.Mesh(new THREE.BoxGeometry(road * 1.75, 0.32, 0.7), lipMat);
    lipBar.position.copy(lip.centre).add(new THREE.Vector3(0, 0.16, 0));
    lipBar.rotation.y = track.headings[ramp.lipSample];
    group.add(lipBar);
    for (const sample of [ramp.startSample, ramp.lipSample]) {
      const f = frameAt(track, sample);
      for (const s of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 8), pylonMat);
        pylon.position.copy(f.centre).addScaledVector(f.right, s * (road - 0.4));
        pylon.position.y = f.centre.y + 1.6;
        group.add(pylon);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), beaconMat);
        beacon.position.copy(pylon.position);
        beacon.position.y += 1.75;
        group.add(beacon);
      }
    }
    // Chevron face ribbon following the carved ramp profile.
    {
      const halfW = road * 0.52;
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      let row = 0;
      for (let smp = ramp.startSample - 4; smp <= ramp.lipSample + 3; smp++) {
        const f = frameAt(track, wrapS(smp));
        const a = f.centre.clone().addScaledVector(f.right, -halfW); a.y += 0.09;
        const b = f.centre.clone().addScaledVector(f.right, halfW); b.y += 0.09;
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        uv.push(0, row * 0.32, 1, row * 0.32);
        if (row > 0) { const q = (row - 1) * 2; idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); }
        row++;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const face = new THREE.Mesh(geo, rampFaceMat);
      face.name = 'ramp-face';
      group.add(face);
      // Hazard skirts closing the sides down to the ground.
      for (const side of [-1, 1]) {
        const sp: number[] = [], su: number[] = [], si: number[] = [];
        let srow = 0;
        for (let smp = ramp.startSample - 2; smp <= ramp.lipSample + 1; smp++) {
          const f = frameAt(track, wrapS(smp));
          const top = f.centre.clone().addScaledVector(f.right, side * halfW * 1.03); top.y += 0.04;
          const bot = f.centre.clone().addScaledVector(f.right, side * (halfW + 0.7));
          const gy = groundAt ? groundAt(bot.x, bot.z) - 0.5 : f.centre.y - 2.6;
          bot.y = Math.max(gy, f.centre.y - 3.4);
          sp.push(top.x, top.y, top.z, bot.x, bot.y, bot.z);
          su.push(srow * 0.45, 1, srow * 0.45, 0);
          if (srow > 0) { const q = (srow - 1) * 2; si.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); }
          srow++;
        }
        const sgeo = new THREE.BufferGeometry();
        sgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sp), 3));
        sgeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(su), 2));
        sgeo.setIndex(si);
        sgeo.computeVertexNormals();
        const skirt = new THREE.Mesh(sgeo, rampSkirtMat);
        skirt.name = 'ramp-skirt';
        group.add(skirt);
      }
      // Waving flags on tall poles at the lip.
      const lipGroup = new THREE.Group();
      lipGroup.position.copy(lip.centre);
      lipGroup.rotation.y = track.headings[ramp.lipSample];
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.0, 8), pylonMat);
        pole.position.set(side * (road + 0.7), 2.5, 0);
        lipGroup.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), rampFlagMats[side > 0 ? 1 : 0]);
        flag.position.set(side * (road + 0.7) + side * 1.15, 4.25, 0);
        lipGroup.add(flag);
        rampFlags.push(flag);
      }
      group.add(lipGroup);
    }
    const approach = frameAt(track, (ramp.startSample - 10 + track.count) % track.count);
    const warn = new THREE.Group();
    const warnFace = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.7, 0.16), [backMat, backMat, backMat, backMat, boardMat, backMat]);
    warnFace.position.y = 2.9;
    warn.add(warnFace);
    for (const s of [-1.5, 1.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.9, 0.2), pylonMat);
      post.position.set(s, 1.45, -0.1);
      warn.add(post);
    }
    warn.position.copy(approach.centre).addScaledVector(approach.right, road + 2.6);
    warn.position.y = approach.centre.y - 0.3;
    warn.rotation.y = track.headings[(ramp.startSample - 10 + track.count) % track.count] + Math.PI;
    group.add(warn);
  }

  // Support pillars under the elevated sections so raised road reads as engineered,
  // not floating terrain.
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x4a4468, roughness: 0.8, metalness: 0.05 });
  for (let i = 0; i < track.count; i += 45) {
    const y = track.points[i].y;
    const baseY = (groundAt ? groundAt(track.points[i].x, track.points[i].z) : GROUND_Y) - 1.5;
    const h = y - baseY;
    if (h < 2.2) continue;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.5, h, 10), pillarMat);
    pillar.position.set(track.points[i].x, baseY + h / 2, track.points[i].z);
    group.add(pillar);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(road * 1.5, 0.5, 1.1), pillarMat);
    beam.position.set(track.points[i].x, y - 0.3, track.points[i].z);
    beam.rotation.y = track.headings[i];
    group.add(beam);
  }

  // Blue Drift Charge Strips: glowing chevron ribbons across the racing line on
  // corner approaches. Driving over one charges the drift meter; the texture
  // scrolls towards the corner so the energy visibly flows in.
  const stripTex = makeCanvasTexture(128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(8,60,140,0.55)';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#59f3ff';
    c.lineWidth = 13;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.shadowColor = '#2de2e6';
    c.shadowBlur = 12;
    for (const yOff of [30, 86]) {
      c.beginPath();
      c.moveTo(22, yOff - 20);
      c.lineTo(w / 2, yOff + 14);
      c.lineTo(w - 22, yOff - 20);
      c.stroke();
      c.beginPath();
      c.moveTo(22, yOff + 6);
      c.lineTo(w / 2, yOff + 40);
      c.lineTo(w - 22, yOff + 6);
      c.stroke();
    }
  });
  stripTex.wrapS = stripTex.wrapT = THREE.RepeatWrapping;
  const stripMat = new THREE.MeshBasicMaterial({ map: stripTex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
  const stripEdgeMat = new THREE.MeshBasicMaterial({ color: 0x2de2e6, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const stripHalf = road * 0.82;
  for (const spec of layout.driftStrips) {
    const rows = spec.lengthSamples + 1;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let k = 0; k < rows; k++) {
      const i = (spec.startSample + k) % track.count;
      const pt = track.points[i];
      for (const off of [-stripHalf, stripHalf]) {
        pos.push(pt.x + track.rightX[i] * off, pt.y + 0.055, pt.z + track.rightZ[i] * off);
      }
      uv.push(0, k * 0.55, 1, k * 0.55);
      if (k > 0) {
        const a = (k - 1) * 2;
        idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const ribbon = new THREE.Mesh(geo, stripMat);
    ribbon.name = `drift-strip-${spec.id}`;
    group.add(ribbon);
    // Bright edge rails so the strip reads from chase-camera height.
    for (const edgeOff of [-stripHalf - 0.18, stripHalf + 0.18]) {
      const epos: number[] = [], eidx: number[] = [];
      for (let k = 0; k < rows; k++) {
        const i = (spec.startSample + k) % track.count;
        const pt = track.points[i];
        epos.push(pt.x + track.rightX[i] * (edgeOff - 0.16), pt.y + 0.06, pt.z + track.rightZ[i] * (edgeOff - 0.16));
        epos.push(pt.x + track.rightX[i] * (edgeOff + 0.16), pt.y + 0.06, pt.z + track.rightZ[i] * (edgeOff + 0.16));
        if (k > 0) {
          const a = (k - 1) * 2;
          eidx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
        }
      }
      const egeo = new THREE.BufferGeometry();
      egeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(epos), 3));
      egeo.setIndex(eidx);
      egeo.computeVertexNormals();
      group.add(new THREE.Mesh(egeo, stripEdgeMat));
    }
  }

  // Roadside billboards: giant sponsor boards merged into a handful of draw calls.
  {
    const designs = [
      billboardTexture('TURBO!', 'ALIEN RACING GP', '#ff2e88', '#7b2cbf', '#ffd23f'),
      billboardTexture('NITRO', 'FEEL THE BURN', '#120a33', '#2a0f5c', '#2de2e6'),
      billboardTexture('DRIFT!', 'KING OF THE CORNER', '#0b2a6b', '#123a8c', '#b6ff3b'),
      billboardTexture('APEX GP', 'SEASON FINALE', '#d81f4b', '#8c1030', '#ffffff'),
    ];
    const faceGeos: THREE.BufferGeometry[][] = designs.map(() => []);
    const postGeos: THREE.BufferGeometry[] = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let bi = 0;
    for (let i = 30; i < track.count; i += 60, bi++) {
      const side = bi % 2 === 0 ? 1 : -1;
      const bp = track.points[i];
      const off = side * (track.wallHalfWidth + 6.5);
      const base = new THREE.Vector3(bp.x + track.rightX[i] * off, bp.y - 0.5, bp.z + track.rightZ[i] * off);
      const rotY = track.headings[i] + Math.PI - side * 0.14;
      e.set(0, rotY, 0); q.setFromEuler(e);
      m4.compose(base, q, new THREE.Vector3(1, 1, 1));
      const face = new THREE.PlaneGeometry(10, 3.6);
      face.translate(0, 4.1, 0.12);
      face.applyMatrix4(m4);
      faceGeos[bi % designs.length].push(face);
      const back = new THREE.BoxGeometry(10.3, 3.85, 0.22);
      back.translate(0, 4.1, -0.02);
      back.applyMatrix4(m4);
      postGeos.push(back);
      for (const px of [-3.6, 3.6]) {
        const post = new THREE.BoxGeometry(0.4, 4.4, 0.4);
        post.translate(px, 2.0, -0.25);
        post.applyMatrix4(m4);
        postGeos.push(post);
      }
    }
    designs.forEach((tex, k) => {
      if (faceGeos[k].length) group.add(new THREE.Mesh(mergeGeometries(faceGeos[k]), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })));
    });
    if (postGeos.length) group.add(new THREE.Mesh(mergeGeometries(postGeos), new THREE.MeshLambertMaterial({ color: 0x2e2748 })));
  }

  // Painted chevron arrows on the asphalt before each sharp corner (and ramps).
  {
    const arrowTex = makeCanvasTexture(256, 256, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 20; c.lineCap = 'round'; c.lineJoin = 'round';
      for (const yOff of [52, 128, 204]) {
        c.beginPath();
        c.moveTo(38, yOff + 26); c.lineTo(w / 2, yOff - 22); c.lineTo(w - 38, yOff + 26);
        c.stroke();
      }
    });
    const cornerMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, color: 0xffd23f, depthWrite: false, side: THREE.DoubleSide });
    const rampMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, color: 0xff9a2e, depthWrite: false, side: THREE.DoubleSide });
    const landingMat = new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, color: 0x53ff7a, depthWrite: false, side: THREE.DoubleSide });
    const arrowGeo = new THREE.PlaneGeometry(6.5, 9);
    arrowGeo.rotateX(-Math.PI / 2);
    const placeArrow = (sample: number, mat: THREE.Material) => {
      const f = frameAt(track, ((sample % track.count) + track.count) % track.count);
      const mesh = new THREE.Mesh(arrowGeo, mat);
      const basis = new THREE.Matrix4().makeBasis(f.right, f.up, f.forward.clone().negate());
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.position.copy(f.centre).add(new THREE.Vector3(0, 0.05, 0));
      group.add(mesh);
    };
    for (const corner of layout.chevrons) { placeArrow(corner.sample - 60, cornerMat); placeArrow(corner.sample - 95, cornerMat); }
    for (const ramp of track.ramps) placeArrow(ramp.startSample - 30, rampMat);
    for (const ramp of track.ramps) placeArrow(ramp.lipSample + 17, landingMat);
  }

  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).receiveShadow = true; });

  return {
    group,
    nitroPickups,
    update(time: number, charge = 0) {
      // Bioluminescent verge: wave phase + how hard the player is pushing.
      livingEdgeMat.uniforms.uTime.value = time;
      livingEdgeMat.uniforms.uCharge.value = charge;
      moteMat.uniforms.uTime.value = time;
      // The corner boards blink softly, like race-control panels.
      boardMat.color.setScalar(0.86 + Math.sin(time * 5) * 0.14);
      lipMat.color.setHex(0xff9a2e).multiplyScalar(0.85 + Math.sin(time * 6) * 0.15);
      // Nitro canisters spin, bob and respawn after collection.
      for (const pk of nitroPickups) {
        if (!pk.active && time - pk.takenAt > POWERUP.nitro_respawn_seconds) {
          pk.active = true;
          pk.mesh.visible = true;
        }
        pk.mesh.rotation.y = time * 1.9 + pk.phase;
        pk.mesh.position.y = pk.position.y + 0.55 + Math.sin(time * 2.3 + pk.phase) * 0.22;
      }
      // Ramp lip flags ripple in the slipstream.
      rampFlags.forEach((flag, i) => { flag.rotation.y = Math.sin(time * 6 + i * 1.3) * 0.35; });
      // Drift strips pulse and flow energy towards the corner.
      stripMat.opacity = 0.82 + Math.sin(time * 3.4) * 0.14;
      stripEdgeMat.opacity = 0.75 + Math.sin(time * 3.4 + 0.7) * 0.2;
      stripTex.offset.y = -(time * 0.55) % 1;
    },
  };
}

function buildFinishLine(track: TrackData): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(track.roadHalfWidth * 2, 5.2);
  geo.rotateX(-Math.PI / 2);
  const tex = makeCheckerTexture();
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  const f = frameAt(track, 0);
  const basis = new THREE.Matrix4().makeBasis(f.right, f.up, f.forward.clone().negate());
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.position.copy(f.centre).add(new THREE.Vector3(0, 0.07, 0));
  mesh.name = 'finish-line';
  return mesh;
}

/** Race gantry: two lattice towers and a truss carrying a lit banner. */
function buildGantry(track: TrackData, index: number, text: string, color: number, lights: boolean): THREE.Group {
  const g = new THREE.Group();
  const f = frameAt(track, index);
  const half = track.wallHalfWidth + 1.8, h = 10.6;
  const steel = new THREE.MeshLambertMaterial({ color: 0x4a4570 });
  const glow = new THREE.MeshBasicMaterial({ color });
  const bars: THREE.Matrix4[] = [];
  const o = new THREE.Object3D();
  const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number) => {
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    o.scale.set(w, a.distanceTo(b), w);
    o.updateMatrix();
    bars.push(o.matrix.clone());
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) bar(V(s * half + dx, -1, dz), V(s * half + dx, h, dz), 0.16);
    for (let k = 0; k < 6; k++) { const y = k * 1.55, z = k % 2 ? 0.5 : -0.5; bar(V(s * half - 0.5, y, z), V(s * half + 0.5, y + 1.55, z), 0.09); bar(V(s * half - 0.5, y, -z), V(s * half - 0.5, y + 1.55, z), 0.09); }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, h - 1, 0.16), glow);
    strip.position.set(s * (half - 0.62), h / 2, -0.6);
    g.add(strip);
  }
  for (const y of [h - 0.1, h + 2.3]) for (const z of [-0.5, 0.5]) bar(V(-half - 0.6, y, z), V(half + 0.6, y, z), 0.15);
  for (let k = 0; k < 16; k++) { const x = -half + (k / 16) * half * 2, w = (half * 2) / 16; bar(V(x, k % 2 ? h : h + 2.3, 0.5), V(x + w, k % 2 ? h + 2.3 : h, 0.5), 0.08); }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, bars.length);
  bars.forEach((m, i) => mesh.setMatrixAt(i, m));
  g.add(mesh);
  const tex = makeCanvasTexture(1024, 112, (c, w, hh) => {
    c.fillStyle = '#1a0d38'; c.fillRect(0, 0, w, hh);
    c.fillStyle = `#${color.toString(16).padStart(6, '0')}`; c.fillRect(0, 0, w, 7); c.fillRect(0, hh - 7, w, 7);
    for (const x of [0, w - 96]) for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) { c.fillStyle = (a + b) % 2 ? '#ffffff' : '#1a0d38'; c.fillRect(x + a * 16, 8 + b * 16, 16, 16); }
    c.fillStyle = '#ffffff'; c.font = 'italic 900 74px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, hh / 2 + 3, w - 230);
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1, 2.9), new THREE.MeshBasicMaterial({ map: tex }));
  banner.position.set(0, h + 1.25, -0.68);
  banner.rotation.y = Math.PI;
  g.add(banner);
  if (lights) for (let k = 0; k < 5; k++) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 8), new THREE.MeshBasicMaterial({ color: 0x5cff7a })); lamp.position.set(-3 + k * 1.5, h - 0.85, -0.5); g.add(lamp); }
  // Chequered flags on the tower tops — visible from half a lap away.
  const flagTex = makeCheckerTexture();
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), steel);
    pole.position.set(s * (half - 0.4), h + 3.2, 0);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.0), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
    flag.position.set(s * (half - 2.1), h + 4.0, 0);
    flag.rotation.y = Math.PI + s * 0.18;
    flag.rotation.z = s * -0.06;
    g.add(flag);
  }
  g.position.copy(f.centre);
  g.rotation.y = track.headings[index];
  return g;
}

/** Giant sponsor billboard face: gradient, speed stripes, chequered borders, bold type. */
function billboardTexture(word: string, sub: string, bg1: string, bg2: string, fg: string): THREE.CanvasTexture {
  return makeCanvasTexture(1024, 384, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, bg1); grad.addColorStop(1, bg2);
    c.fillStyle = grad; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.10)';
    for (let x = -h; x < w; x += 90) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 40, h); c.lineTo(x + 40 + h, 0); c.lineTo(x + h, 0); c.fill(); }
    for (const y0 of [0, h - 28]) for (let x = 0; x < w; x += 28) { c.fillStyle = ((x / 28) | 0) % 2 ? '#ffffff' : '#160a2e'; c.fillRect(x, y0, 28, 28); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = fg;
    c.font = 'italic 900 150px sans-serif';
    c.fillText(word, w / 2, h / 2 - 18, w - 90);
    c.font = 'italic 900 44px sans-serif';
    c.fillStyle = '#ffffff';
    c.fillText(sub, w / 2, h / 2 + 88, w - 160);
  });
}

/** Amber arrows on a dark board (drawn pointing right). */
function makeApexApronTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c9d2e0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a8b2c4';
    ctx.fillRect(0, 0, 12, h);
    ctx.fillRect(w - 12, 0, 12, h);
    ctx.strokeStyle = 'rgba(70,80,110,0.35)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 42) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // Chevrons pointing along +v (direction of travel).
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    for (const cy of [52, 128, 204]) {
      ctx.beginPath();
      ctx.moveTo(26, cy + 22);
      ctx.lineTo(w / 2, cy - 16);
      ctx.lineTo(w - 26, cy + 22);
      ctx.stroke();
    }
  });
}

function cornerBoardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 96, (c, w, h) => {
    c.fillStyle = '#1b1238'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffffff'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
    c.fillStyle = '#ffd23f';
    for (let k = 0; k < 4; k++) { const x = 24 + k * 54; c.beginPath(); c.moveTo(x, 18); c.lineTo(x + 20, 18); c.lineTo(x + 46, h / 2); c.lineTo(x + 20, h - 18); c.lineTo(x, h - 18); c.lineTo(x + 26, h / 2); c.fill(); }
  });
}
