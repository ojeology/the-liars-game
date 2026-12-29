import * as THREE from 'three';
import { TrackData, isClearOfTrack } from '../track/trackData';
import { GROUND_Y } from '../track/trackMeshes';
import { PALETTE, colorOf } from '../render/palette';
import { makeBannerTexture, makeGlowDotTexture, makeLavaTexture } from '../render/textures';
import { instanced, ModelName, Palette, Placement } from '../assets/models';
import { ROCK_PALETTE, stoneMaterial } from '../track/obstacles';
import { buildTowers } from './cityscape';

/** Small deterministic PRNG so the level looks identical on every device. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Per-race visual themes (Beach-Buggy-style: every race looks like a different world). */
export type WorldTheme =
  | 'beach' | 'alien' | 'dusk' | 'night' | 'robot'
  // seven-world campaign themes
  | 'robotCity' | 'jungle' | 'volcano' | 'ice' | 'desert' | 'ocean' | 'cosmic';

export interface WorldThemeSpec {
  skyTop: number; skyMid: number; skyHorizon: number;
  fog: number; fogNear: number; fogFar: number;
  hemiSky: number; hemiGround: number; hemiInt: number;
  sunColor: number; sunInt: number;
  groundTint: number; lake: number; lamp: number;
}

export const WORLD_THEMES: Record<WorldTheme, WorldThemeSpec> = {
  beach: { skyTop: 0x1e6fd9, skyMid: 0x5ec8f2, skyHorizon: 0xffd9a0, fog: 0xffe0b3, fogNear: 420, fogFar: 1650, hemiSky: 0xbfe8ff, hemiGround: 0xe8c98a, hemiInt: 1.35, sunColor: 0xfff2d8, sunInt: 2.0, groundTint: 0xffe6bd, lake: 0x2fd4e8, lamp: 0xfff4d6 },
  alien: { skyTop: 0x2a0f5c, skyMid: 0x7b2cbf, skyHorizon: 0xff8fb1, fog: 0xf3a0c4, fogNear: 460, fogFar: 1750, hemiSky: 0xffd6f0, hemiGround: 0x2aa86e, hemiInt: 1.25, sunColor: 0xfff0d0, sunInt: 1.85, groundTint: 0xffffff, lake: 0x2de2e6, lamp: 0xffe9a8 },
  dusk: { skyTop: 0x3a1654, skyMid: 0xb23a7d, skyHorizon: 0xff9a4a, fog: 0xf0a06a, fogNear: 400, fogFar: 1550, hemiSky: 0xffc4a3, hemiGround: 0x6b4a5e, hemiInt: 1.15, sunColor: 0xffb066, sunInt: 1.9, groundTint: 0xffd9c0, lake: 0xff8fb1, lamp: 0xffc46b },
  night: { skyTop: 0x070418, skyMid: 0x1c0f3d, skyHorizon: 0x4a2a7a, fog: 0x2a1a52, fogNear: 330, fogFar: 1350, hemiSky: 0x8a7ad8, hemiGround: 0x1c3a34, hemiInt: 0.95, sunColor: 0xbcd8ff, sunInt: 1.25, groundTint: 0xbfa8e8, lake: 0x2de2e6, lamp: 0x9df3ff },
  robot: { skyTop: 0x1a0508, skyMid: 0x5c1420, skyHorizon: 0xb23a2e, fog: 0x7a2a30, fogNear: 300, fogFar: 1250, hemiSky: 0xff9a8a, hemiGround: 0x3a2020, hemiInt: 1.0, sunColor: 0xff8a5e, sunInt: 1.6, groundTint: 0xd8a08a, lake: 0xff5a3c, lamp: 0xff7a4a },
  // Robot Territory: smoggy industrial dusk over an automated foundry city.
  robotCity: { skyTop: 0x1b1024, skyMid: 0x6b2a2e, skyHorizon: 0xff9a4a, fog: 0x8a4a3a, fogNear: 280, fogFar: 1200, hemiSky: 0xffb894, hemiGround: 0x3a2a2e, hemiInt: 1.05, sunColor: 0xffb066, sunInt: 1.7, groundTint: 0xc89a8a, lake: 0xff7a2e, lamp: 0xffc46b },
  // Alien Jungle: dense teal-green canopy, heavy humid haze.
  jungle: { skyTop: 0x03231a, skyMid: 0x10604a, skyHorizon: 0x9dffa8, fog: 0x2f8a5e, fogNear: 220, fogFar: 1000, hemiSky: 0xb6ffcc, hemiGround: 0x123a26, hemiInt: 1.25, sunColor: 0xd7ffb0, sunInt: 1.55, groundTint: 0x7ce0a0, lake: 0x4dffd0, lamp: 0xb6ff8a },
  // Volcanic Planet: ash-black sky, glowing rim, lava light from below.
  volcano: { skyTop: 0x140200, skyMid: 0x5e1405, skyHorizon: 0xff7a2e, fog: 0x8a3010, fogNear: 180, fogFar: 900, hemiSky: 0xff9a5a, hemiGround: 0x2a0a04, hemiInt: 1.15, sunColor: 0xff8a3a, sunInt: 1.9, groundTint: 0xd08a6a, lake: 0xff4a1f, lamp: 0xff9a3a },
  // Frozen World: pale blue-white with a low blazing sun.
  ice: { skyTop: 0x4a8ac0, skyMid: 0xa8d8f0, skyHorizon: 0xffffff, fog: 0xdff2ff, fogNear: 320, fogFar: 1500, hemiSky: 0xffffff, hemiGround: 0x9ec8e0, hemiInt: 1.45, sunColor: 0xffffff, sunInt: 2.1, groundTint: 0xeaf8ff, lake: 0x8df0ff, lamp: 0xffffff },
  // Desert Wasteland: hard blue sky, dust on the horizon.
  desert: { skyTop: 0x24568f, skyMid: 0x9fcbe8, skyHorizon: 0xffd98a, fog: 0xf0d2a0, fogNear: 360, fogFar: 1450, hemiSky: 0xfff0cc, hemiGround: 0xb08a4a, hemiInt: 1.4, sunColor: 0xfff0c0, sunInt: 2.2, groundTint: 0xf0d29a, lake: 0x59d6c8, lamp: 0xfff0c0 },
  // Ocean Planet: deep-sea pressure, light filtering down through water.
  ocean: { skyTop: 0x01132c, skyMid: 0x0a4a7a, skyHorizon: 0x59f3ff, fog: 0x0f5a7a, fogNear: 150, fogFar: 850, hemiSky: 0x8dfaff, hemiGround: 0x062a38, hemiInt: 1.2, sunColor: 0xb0fbff, sunInt: 1.45, groundTint: 0x7ad8e0, lake: 0x2de2e6, lamp: 0x7dfff0 },
  // Cosmic Frontier: station at night, nebula and hard starlight.
  cosmic: { skyTop: 0x02000a, skyMid: 0x1a0a3a, skyHorizon: 0xa05aff, fog: 0x1e1236, fogNear: 260, fogFar: 1250, hemiSky: 0xc8a6ff, hemiGround: 0x0d0818, hemiInt: 1.05, sunColor: 0xfff0c0, sunInt: 1.5, groundTint: 0xb0a0d8, lake: 0xc8a6ff, lamp: 0xff6bd9 },
};

/** Adds sky, fog, lights, celestial ringed planet, and ground to the scene. */
export function addSkyAndLighting(scene: THREE.Scene, theme: WorldTheme = 'alien'): void {
  const spec = WORLD_THEMES[theme];
  scene.fog = new THREE.Fog(spec.fog, spec.fogNear, spec.fogFar);

  // Gradient sky dome drawn with vertex colours (no texture needed).
  const skyGeo = new THREE.SphereGeometry(900, 24, 16);
  const pos = skyGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = colorOf(spec.skyTop);
  const mid = colorOf(spec.skyMid);
  const horizon = colorOf(spec.skyHorizon);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = THREE.MathUtils.clamp(pos.getY(i) / 900, 0, 1);
    if (h < 0.35) c.copy(horizon).lerp(mid, h / 0.35);
    else c.copy(mid).lerp(top, (h - 0.35) / 0.65);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false }),
  );
  sky.name = 'sky';
  scene.add(sky);

  // Two alien suns / moons as soft glowing sprites.
  const glow = makeGlowDotTexture();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: spec.sunColor, fog: false, depthWrite: false, toneMapped: false }));
  sun.position.set(-420, 230, -560);
  sun.scale.set(260, 260, 1);
  scene.add(sun);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: PALETTE.cyan, fog: false, depthWrite: false, toneMapped: false }));
  moon.position.set(520, 170, 380);
  moon.scale.set(150, 150, 1);
  scene.add(moon);

  // Giant ringed planet in the alien sky (Xylos Major)
  const planetGroup = new THREE.Group();
  planetGroup.position.set(-260, 310, -680);
  const planetGeo = new THREE.SphereGeometry(72, 24, 16);
  const planetMat = new THREE.MeshBasicMaterial({ color: 0x582492, fog: false, toneMapped: false });
  const planetMesh = new THREE.Mesh(planetGeo, planetMat);
  planetGroup.add(planetMesh);

  // Planetary rings
  const ringGeo = new THREE.RingGeometry(92, 142, 32);
  ringGeo.rotateX(Math.PI / 2.3);
  ringGeo.rotateY(Math.PI / 6);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x2de2e6,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.65,
    fog: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  planetGroup.add(ringMesh);
  scene.add(planetGroup);

  // Distant cosmic twinkling stars
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(120 * 3);
  const rndStar = mulberry32(777);
  for (let i = 0; i < 120; i++) {
    const theta = rndStar() * Math.PI * 2;
    const phi = 0.2 + rndStar() * 1.1; // upper hemisphere
    const r = 880;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfff4ff, size: 2.8, transparent: true, opacity: 0.85, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Lighting: one hemisphere light and one directional light with no shadows.
  const hemi = new THREE.HemisphereLight(spec.hemiSky, spec.hemiGround, spec.hemiInt);
  scene.add(hemi);

  // Key light: a warm sun that casts shadows. The shadow camera is small and follows
  // the kart (see followSun), so only the nearby track and karts cost shadow-map time.
  const sunLight = new THREE.DirectionalLight(spec.sunColor, spec.sunInt);
  sunLight.position.set(-38, 62, 26);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  const shadowCam = sunLight.shadow.camera;
  shadowCam.left = -26;
  shadowCam.right = 26;
  shadowCam.top = 26;
  shadowCam.bottom = -26;
  shadowCam.near = 1;
  shadowCam.far = 160;
  sunLight.shadow.bias = -0.0012;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  scene.add(sunLight.target);
  // Soft fill from the opposite side so shadowed faces keep their colour.
  const fill = new THREE.DirectionalLight(0x8fd8ff, 0.45);
  fill.position.set(60, 30, -70);
  scene.add(fill);

  // Mesas: weathered rock formations on the horizon give the world depth.
  const mRnd = mulberry32(4242);
  const mesas: Record<'cliff1' | 'cliff2' | 'cliff3', Placement[]> = { cliff1: [], cliff2: [], cliff3: [] };
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + mRnd() * 0.14, dist = 500 + mRnd() * 190;
    mesas[(['cliff2', 'cliff3', 'cliff1'] as const)[i % 3]].push({ x: Math.cos(a) * dist, y: -8, z: Math.sin(a) * dist, rot: mRnd() * 6.3, scale: 13 + mRnd() * 13, sy: 0.75 + mRnd() * 0.6 });
  }
  for (const [name, at] of Object.entries(mesas)) scene.add(instanced(name as ModelName, at, { '#844824': 0x8a5fb0 }));

  // Clouds: soft sprites drifting slowly across the sky (cheap, no geometry cost).
  const cloudTex = makeGlowDotTexture();
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, color: 0xffe9f7, transparent: true, opacity: 0.5, fog: false, depthWrite: false });
  const clouds: THREE.Sprite[] = [];
  const cRnd = mulberry32(777);
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Sprite(cloudMat);
    const a = cRnd() * Math.PI * 2;
    const d = 380 + cRnd() * 300;
    c.position.set(Math.cos(a) * d, 150 + cRnd() * 110, Math.sin(a) * d);
    const w = 150 + cRnd() * 160;
    c.scale.set(w, w * 0.36, 1);
    scene.add(c);
    clouds.push(c);
  }
  (scene as THREE.Scene & { __clouds?: THREE.Sprite[] }).__clouds = clouds;

  // Ground is the heightfield terrain built by GameWorld (see terrain.ts).
}

/** Moves the shadow camera with the kart so shadows stay sharp near the player. */
export function followSun(scene: THREE.Scene, x: number, z: number): void {
  const sun = scene.children.find((o) => o instanceof THREE.DirectionalLight && o.castShadow) as THREE.DirectionalLight | undefined;
  if (!sun) return;
  sun.target.position.set(x, 0, z);
  sun.position.set(x - 38, 62, z + 26);
  sun.target.updateMatrixWorld();
}

/** Drifts the cloud sprites; call once per frame. */
export function updateClouds(scene: THREE.Scene, dt: number): void {
  const clouds = (scene as THREE.Scene & { __clouds?: THREE.Sprite[] }).__clouds;
  if (!clouds) return;
  for (const c of clouds) {
    c.position.x += dt * 2.2;
    if (c.position.x > 720) c.position.x = -720;
  }
}

/** Places trees, rocks, crystals and landmarks outside the barriers. */
export function addEnvironmentDecor(track: TrackData, scene: THREE.Scene, theme: WorldTheme = 'alien', groundAt: (x: number, z: number) => number = () => GROUND_Y): void {
  const rnd = mulberry32(2026);

  type Spot = { x: number; z: number; rotY: number };

  // Find positions just beyond the barriers (inside or outside the loop).
  const findSpot = (count: number, minOffset: number, maxOffset: number): Spot[] => {
    const out: Spot[] = [];
    let attempts = 0;
    while (out.length < count && attempts < count * 12) {
      attempts++;
      const i = Math.floor(rnd() * track.count);
      const side = rnd() < 0.5 ? -1 : 1;
      const d = minOffset + rnd() * (maxOffset - minOffset);
      const x = track.points[i].x + track.rightX[i] * side * d;
      const z = track.points[i].z + track.rightZ[i] * side * d;
      if (!isClearOfTrack(track, x, z, 5)) continue;
      out.push({ x, z, rotY: rnd() * Math.PI * 2 });
    }
    return out;
  };

  // Alien flora from the model pack. Each species is split into four map regions so that
  // whole regions are skipped when they are behind the camera.
  const plant = (name: ModelName, count: number, near: number, far: number, scale: [number, number], palettes: Palette[], material?: THREE.Material) => {
    const regions = new Map<string, Placement[]>();
    findSpot(count, near, far).forEach((p) => {
      const key = `${p.x > 0 ? 1 : 0}${p.z > -20 ? 1 : 0}`;
      if (!regions.has(key)) regions.set(key, []);
      regions.get(key)!.push({ x: p.x, y: groundAt(p.x, p.z) - 0.05, z: p.z, rot: p.rotY, scale: scale[0] + rnd() * (scale[1] - scale[0]) });
    });
    let k = 0;
    for (const at of regions.values()) scene.add(instanced(name, at, palettes[k++ % palettes.length], material));
  };
  plant('swirltree', 22, 21, 60, [1.8, 3.1], [{ '#601860': 0xff4fae, '#246c9c': 0x2f7fd1 }, { '#601860': 0xffb52e, '#246c9c': 0x8a3fb8 }]);
  plant('blobtree', 14, 23, 62, [2.0, 3.5], [{ '#302460': 0x5a3a9c, '#c06c24': 0xff8a3a }, { '#302460': 0x2c6b8f, '#c06c24': 0xff5f9e }]);
  plant('lighttree', 26, 20, 50, [2.0, 3.5], [{ '#c09c18': 0xffe04a, '#60186c': 0x7a2fa0 }, { '#c09c18': 0x8dfff0, '#60186c': 0x3a4fb0 }]);
  plant('spiketree', 14, 20, 48, [1.6, 2.7], [{ '#487824': 0xa6e83a, '#602424': 0xa03a5a }]);
  plant('coral', 26, 19, 44, [0.9, 1.7], [{ '#00a8a8': 0x25d6cf }, { '#00a8a8': 0xff7ac0 }]);
  plant('bulbs', 34, 18.5, 38, [0.8, 1.5], [{ '#c09c18': 0xffd84a, '#60186c': 0x8a35b5 }]);
  plant('grass', 100, 18, 40, [1.0, 2.1], [{ '#c06c24': 0x7ef0a8 }, { '#c06c24': 0xffa66b }]);
  const stone = stoneMaterial();
  plant('rock1', 16, 19, 60, [0.8, 2.2], [ROCK_PALETTE], stone);
  plant('rock2', 16, 19, 60, [0.6, 2.0], [ROCK_PALETTE], stone);
  plant('rock4', 12, 19, 60, [0.9, 2.4], [ROCK_PALETTE], stone);
  plant('cliff2', 9, 34, 78, [1.4, 2.6], [ROCK_PALETTE], stone);

  // Nova City: the skyline straight ahead from the starting grid.
  const spots = Array.from({ length: 34 }, () => ({ x: 330 + rnd() * 150, z: -90 + rnd() * 300, w: 14 + rnd() * 13, d: 14 + rnd() * 13, h: 34 + rnd() ** 1.6 * 105 }));
  const city = buildTowers(spots, 31);
  city.position.y = GROUND_Y;
  scene.add(city);

  // Holographic sponsor rings straddling the track: you race through them.
  const ringMat = new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.75, depthWrite: false });
  const ringMat2 = new THREE.MeshBasicMaterial({ color: 0xff6bd9, transparent: true, opacity: 0.7, depthWrite: false });
  [300, 560, 800].forEach((sample, k) => {
    const i = sample % track.count;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.35, 8, 40), k === 1 ? ringMat2 : ringMat);
    ring.position.set(track.points[i].x, track.points[i].y + 7.5, track.points[i].z);
    ring.rotation.y = track.headings[i] + Math.PI / 2;
    scene.add(ring);
  });

  // Industrial spires with blinking beacons just beyond the barriers.
  const spireMat = new THREE.MeshLambertMaterial({ color: 0x3a2d5e });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4054 });
  for (const spot of findSpot(7, 30, 70)) {
    const h = 10 + rnd() * 14;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, h, 8), spireMat);
    spire.position.set(spot.x, groundAt(spot.x, spot.z) + h / 2, spot.z);
    scene.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), beaconMat);
    beacon.position.set(spot.x, groundAt(spot.x, spot.z) + h + 0.6, spot.z);
    scene.add(beacon);
  }

  // Shared temps for instanced scenery below.
  const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler(), v3 = new THREE.Vector3(), vsc = new THREE.Vector3();

  // Rolling alien hills in the mid-ground (the plain used to run flat to the horizon mesas).
  {
    const hillGeo = new THREE.IcosahedronGeometry(1, 1);
    const hp = hillGeo.attributes.position;
    for (let i = 0; i < hp.count; i++) {
      const vx = hp.getX(i), vy = hp.getY(i), vz = hp.getZ(i);
      const nn = 1 + 0.16 * Math.sin(vx * 5.1 + vz * 3.3) + 0.1 * Math.cos(vz * 6.7 - vy * 4.0);
      hp.setXYZ(i, vx * nn, Math.max(vy, -0.15) * 0.42 * nn, vz * nn);
    }
    hillGeo.computeVertexNormals();
    const hillMats = [
      new THREE.MeshLambertMaterial({ color: 0x3f9e63, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0x7d5fb8, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0x2f8f7a, flatShading: true }),
    ];
    const hillSpots: Array<{ x: number; z: number; rot: number; s: number }> = [];
    let guard = 0;
    while (hillSpots.length < 52 && guard++ < 1200) {
      const i = Math.floor(rnd() * track.count);
      const side = rnd() < 0.5 ? -1 : 1;
      const d = 58 + rnd() * 110;
      const x = track.points[i].x + track.rightX[i] * side * d;
      const z = track.points[i].z + track.rightZ[i] * side * d;
      const s = 13 + rnd() * 20;
      if (!isClearOfTrack(track, x, z, s + 15)) continue;
      hillSpots.push({ x, z, rot: rnd() * Math.PI * 2, s });
    }
    hillMats.forEach((mat, mi) => {
      const mine = hillSpots.filter((_, k) => k % hillMats.length === mi);
      const mesh = new THREE.InstancedMesh(hillGeo, mat, Math.max(1, mine.length));
      mine.forEach((sp, k) => {
        eul.set(0, sp.rot, 0); quat.setFromEuler(eul);
        v3.set(sp.x, groundAt(sp.x, sp.z) - sp.s * 0.06, sp.z);
        vsc.set(sp.s, sp.s * (0.55 + (k % 4) * 0.16), sp.s * (0.8 + (k % 3) * 0.2));
        m4.compose(v3, quat, vsc);
        mesh.setMatrixAt(k, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
    });
  }

  // Bridges straddling the track: stone pylons either side, a lit deck overhead
  // that you dive under at speed, and a sponsor banner on the approach face.
  {
    const span = track.wallHalfWidth * 2 + 12;
    const deckMat = new THREE.MeshLambertMaterial({ color: 0x6d6494 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x2e2748 });
    const pylonMat = new THREE.MeshLambertMaterial({ color: 0x8a7fa8 });
    const bridgeDefs: Array<{ sample: number; text: string; glow: number }> = [
      { sample: 185, text: 'NEBULA GP', glow: 0x2de2e6 },
      { sample: 480, text: 'APEX BRIDGE', glow: 0xff6bd9 },
      { sample: 705, text: 'ROBOT TERRITORY', glow: 0xffd23f },
    ];
    for (const def of bridgeDefs) {
      const i = def.sample % track.count;
      const centre = track.points[i];
      const g = new THREE.Group();
      g.position.set(centre.x, centre.y, centre.z);
      g.rotation.y = track.headings[i];
      const deckY = 8.6;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 0.85, 5.6), deckMat);
      deck.position.y = deckY;
      g.add(deck);
      const stripMat = new THREE.MeshBasicMaterial({ color: def.glow });
      for (const s of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(span, 0.22, 0.18), stripMat);
        strip.position.set(0, deckY + 0.1, s * 2.85);
        g.add(strip);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.35, 0.18), darkMat);
        rail.position.set(0, deckY + 0.95, s * 2.7);
        g.add(rail);
      }
      const under = new THREE.Mesh(new THREE.BoxGeometry(span, 0.18, 0.4), stripMat);
      under.position.set(0, deckY - 0.55, -2.7);
      g.add(under);
      for (const s of [-1, 1]) {
        const px = s * (track.wallHalfWidth + 3.4);
        const topLocal = deckY - 0.4;
        const baseY = groundAt(centre.x - track.rightX[i] * px, centre.z - track.rightZ[i] * px) - 1.5;
        const hgt = centre.y + topLocal - baseY;
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.3, hgt, 10), pylonMat);
        pylon.position.set(px, (baseY - centre.y + topLocal) / 2, 0);
        g.add(pylon);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 6.4), darkMat);
        cap.position.set(px, deckY - 0.6, 0);
        g.add(cap);
      }
      const arch = new THREE.Mesh(new THREE.TorusGeometry(track.wallHalfWidth + 2.6, 0.4, 8, 24, Math.PI), darkMat);
      arch.position.y = deckY - 0.5;
      g.add(arch);
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 1.5),
        new THREE.MeshBasicMaterial({ map: makeBannerTexture(def.text, '#150826', '#ffffff'), side: THREE.DoubleSide }),
      );
      banner.position.set(0, deckY - 1.7, -2.85);
      banner.rotation.y = Math.PI;
      g.add(banner);
      scene.add(g);
    }
  }

  // Glowing crystal clusters crouched beside the barriers.
  {
    const spots = findSpot(64, 17.5, 34);
    const geo = new THREE.ConeGeometry(0.55, 2.4, 6);
    geo.translate(0, 1.1, 0);
    const mats = [
      new THREE.MeshLambertMaterial({ color: 0xff4fd8, emissive: 0x7a1666 }),
      new THREE.MeshLambertMaterial({ color: 0x2de2e6, emissive: 0x0d5a66 }),
    ];
    mats.forEach((mat, mi) => {
      const mine = spots.filter((_, k) => k % mats.length === mi);
      const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, mine.length));
      mine.forEach((sp, k) => {
        eul.set((rnd() - 0.5) * 0.5, sp.rotY, (rnd() - 0.5) * 0.5); quat.setFromEuler(eul);
        const s = 0.7 + rnd() * 1.3;
        v3.set(sp.x, groundAt(sp.x, sp.z), sp.z); vsc.set(s, s * (0.8 + rnd() * 0.9), s);
        m4.compose(v3, quat, vsc);
        mesh.setMatrixAt(k, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
    });
  }

  // Trackside lamp posts whipping past the barriers: cheap parallax that sells
  // speed by day and turns night/robot races into neon corridors.
  {
    const lampMat = new THREE.MeshBasicMaterial({ color: WORLD_THEMES[theme].lamp });
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, 5.4, 6);
    poleGeo.translate(0, 2.7, 0);
    const headGeo = new THREE.SphereGeometry(0.36, 10, 8);
    const nLamps = Math.floor(track.count / 30);
    const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshLambertMaterial({ color: 0x2e2748 }), nLamps);
    const heads = new THREE.InstancedMesh(headGeo, lampMat, nLamps);
    for (let k = 0; k < nLamps; k++) {
      const i = (k * 30) % track.count;
      const side = k % 2 === 0 ? 1 : -1;
      const off = side * (track.wallHalfWidth + 1.8);
      v3.set(track.points[i].x + track.rightX[i] * off, track.points[i].y - 0.3, track.points[i].z + track.rightZ[i] * off);
      const identity = new THREE.Quaternion();
      const one = new THREE.Vector3(1, 1, 1);
      m4.compose(v3, identity, one);
      poles.setMatrixAt(k, m4);
      v3.y += 5.5;
      m4.compose(v3, identity, one);
      heads.setMatrixAt(k, m4);
    }
    poles.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    scene.add(poles, heads);
  }

  // Beach props for the tutorial's sunny shoreline theme.
  if (theme === 'beach') {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xf0ead8 });
    const canopyMats = [0xff5a6e, 0x2fb9e8, 0xffb52e].map((c) => new THREE.MeshLambertMaterial({ color: c }));
    const umbGeo = new THREE.ConeGeometry(1.7, 0.55, 10);
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6);
    poleGeo.translate(0, 1.2, 0);
    findSpot(12, 19, 30).forEach((sp, k) => {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(sp.x, groundAt(sp.x, sp.z), sp.z);
      pole.rotation.z = (rnd() - 0.5) * 0.24;
      scene.add(pole);
      const canopy = new THREE.Mesh(umbGeo, canopyMats[k % canopyMats.length]);
      canopy.position.set(sp.x, groundAt(sp.x, sp.z) + 2.35, sp.z);
      canopy.rotation.copy(pole.rotation);
      canopy.rotation.y = sp.rotY;
      scene.add(canopy);
    });
    const ballGeo = new THREE.SphereGeometry(0.45, 12, 10);
    const ballMats = [0xff5a6e, 0xffffff, 0x2fb9e8].map((c) => new THREE.MeshLambertMaterial({ color: c }));
    findSpot(9, 18, 27).forEach((sp, k) => {
      const ball = new THREE.Mesh(ballGeo, ballMats[k % ballMats.length]);
      ball.position.set(sp.x, groundAt(sp.x, sp.z) + 0.45, sp.z);
      scene.add(ball);
    });
  }

  // Grandstands packed with a bright instanced crowd along the start/finish
  // straight — the home crowd that makes the grid feel alive.
  {
    const standSamples = [885, 855, 45, 15];
    const tierGeo = new THREE.BoxGeometry(1, 1, 1);
    const tiers = new THREE.InstancedMesh(tierGeo, new THREE.MeshLambertMaterial({ color: 0x4a4570 }), standSamples.length * 3);
    const roofs = new THREE.InstancedMesh(tierGeo, new THREE.MeshLambertMaterial({ color: 0xd81f4b }), standSamples.length);
    const crowdGeo = new THREE.CapsuleGeometry(0.3, 0.55, 3, 8);
    crowdGeo.translate(0, 0.55, 0);
    const perStand = 110;
    const crowd = new THREE.InstancedMesh(crowdGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), standSamples.length * perStand);
    const crowdColors = [0xff3ea5, 0xffd23f, 0x2de2e6, 0xb6ff3b, 0xff8a2b, 0x9d6bff, 0xffffff, 0xff5a6e];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const col = new THREE.Color();
    let ti = 0, ci = 0;
    standSamples.forEach((sample, si) => {
      const side = si % 2 === 0 ? 1 : -1;
      const pt = track.points[sample];
      const rx = track.rightX[sample], rz = track.rightZ[sample];
      const yaw = Math.atan2(track.tangentX[sample], track.tangentZ[sample]);
      e.set(0, yaw, 0); q.setFromEuler(e);
      const baseOff = side * (track.wallHalfWidth + 6);
      for (let tier = 0; tier < 3; tier++) {
        const off = baseOff + side * tier * 1.5;
        v.set(pt.x + rx * off, pt.y + 0.5 + tier * 0.95, pt.z + rz * off);
        sc.set(20, 0.9, 1.6);
        m4.compose(v, q, sc);
        tiers.setMatrixAt(ti++, m4);
      }
      const roofOff = baseOff + side * 1.5;
      v.set(pt.x + rx * roofOff, pt.y + 4.6, pt.z + rz * roofOff);
      sc.set(21, 0.25, 5.2);
      m4.compose(v, q, sc);
      roofs.setMatrixAt(si, m4);
      for (let k = 0; k < perStand; k++) {
        const tier = k % 3;
        const along = (rnd() - 0.5) * 18.5;
        const off = baseOff + side * tier * 1.5 + (rnd() - 0.5) * 0.7;
        const fx = track.tangentX[sample], fz = track.tangentZ[sample];
        v.set(pt.x + rx * off + fx * along, pt.y + 0.95 + tier * 0.95, pt.z + rz * off + fz * along);
        const sv = 0.85 + rnd() * 0.4;
        sc.set(sv, sv * (0.9 + rnd() * 0.3), sv);
        m4.compose(v, q, sc);
        crowd.setMatrixAt(ci, m4);
        crowd.setColorAt(ci, col.setHex(crowdColors[(rnd() * crowdColors.length) | 0]));
        ci++;
      }
    });
    tiers.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    scene.add(tiers, roofs, crowd);
  }

  addJourneyZones(track, scene, theme, groundAt);
  addLandmarks(scene, theme, groundAt);
}


/**
 * M8 journey zones: one lap now travels through distinct connected places —
 * Sky Ridge cliffside (120-260), the Azure Skybridge over the lake (280-380),
 * the Forge Tunnel industrial gallery (460-540), the Emberfall lava fields
 * (560-670) and the Cloud Plateau platforms (680-800) — before the descent
 * back into the start straight. All set dressing sits outside the barriers or
 * under the road, so racing lines, AI and obstacles are untouched. A few
 * events animate per frame via scene.__zoneUpdate: the tunnel gate doors open
 * for approaching karts, boulders roll down the Sky Ridge hillside (never
 * onto the road), the Skybridge waterfall pulses, and a plateau platform
 * ferries crates back and forth beside the track.
 */
function addJourneyZones(track: TrackData, scene: THREE.Scene, theme: WorldTheme, groundAt: (x: number, z: number) => number = () => GROUND_Y): void {
  const rnd = mulberry32(60606);
  const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), eul = new THREE.Euler();
  const v3 = new THREE.Vector3(), vsc = new THREE.Vector3();
  const setInst = (mesh: THREE.InstancedMesh, idx: number, x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number) => {
    eul.set(0, yaw, 0); quat.setFromEuler(eul);
    v3.set(x, y, z); vsc.set(sx, sy, sz);
    m4.compose(v3, quat, vsc);
    mesh.setMatrixAt(idx, m4);
  };
  const ptAt = (sample: number, lateral: number) => {
    const i = ((sample % track.count) + track.count) % track.count;
    return {
      x: track.points[i].x + track.rightX[i] * lateral,
      y: track.points[i].y,
      z: track.points[i].z + track.rightZ[i] * lateral,
      yaw: track.headings[i],
      index: i,
    };
  };
  const finish = (mesh: THREE.InstancedMesh) => { mesh.instanceMatrix.needsUpdate = true; scene.add(mesh); };

  // ---- overhead zone signs on simple gantries -----------------------------------
  const signAt = (sample: number, text: string, glow: number) => {
    const c = ptAt(sample, 0);
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z);
    g.rotation.y = c.yaw;
    const postMat = new THREE.MeshLambertMaterial({ color: 0x2e2748 });
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7.6, 0.7), postMat);
      post.position.set(sx * (track.wallHalfWidth + 1.6), 3.8, 0);
      g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(track.wallHalfWidth * 2 + 4, 0.8, 0.8), postMat);
    beam.position.y = 7.6;
    g.add(beam);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(track.wallHalfWidth * 2 + 4, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: glow }));
    strip.position.set(0, 7.1, 0.5);
    g.add(strip);
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 1.9),
      new THREE.MeshBasicMaterial({ map: makeBannerTexture(text, '#150826', '#ffffff'), side: THREE.DoubleSide }),
    );
    banner.position.set(0, 6.1, -0.55);
    banner.rotation.y = Math.PI;
    g.add(banner);
    scene.add(g);
  };
  signAt(122, 'SKY RIDGE PASS', 0x2de2e6);
  signAt(282, 'AZURE SKYBRIDGE', 0x2de2e6);
  signAt(462, 'FORGE TUNNEL', 0xff8a2b);
  signAt(562, 'EMBERFALL', 0xff5a2e);
  signAt(682, 'CLOUD PLATEAU', 0xffd23f);
  signAt(388, 'FROST HOLLOW', 0xbfe8ff);
  signAt(806, 'PINE FOREST', 0x59ff8a);

  // ---- Sky Ridge: cliff cones hugging the sweeper -------------------------------
  {
    const geo = new THREE.ConeGeometry(1, 1, 7);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a6fae, flatShading: true });
    const samples: number[] = [];
    for (let smp = 120; smp <= 258; smp += 7) samples.push(smp);
    const mesh = new THREE.InstancedMesh(geo, mat, samples.length * 2);
    samples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const off = side * (27 + rnd() * 13);
        const c = ptAt(smp, off);
        const w = 8 + rnd() * 7;
        setInst(mesh, k * 2 + (side > 0 ? 1 : 0), c.x, groundAt(c.x, c.z) - 0.5, c.z, rnd() * 6.3, w, 12 + rnd() * 11, w * (0.7 + rnd() * 0.5));
      }
    });
    finish(mesh);
  }

  // ---- Azure Skybridge: piers under the elevated hairpin over lake water -------
  const waterfallMats: THREE.MeshBasicMaterial[] = [];
  {
    const lakeMat = new THREE.MeshBasicMaterial({ color: WORLD_THEMES[theme].lake });
    for (const [x, z, r] of [[268, -18, 78], [196, -46, 62], [252, 52, 48]] as Array<[number, number, number]>) {
      const lakeGeo = new THREE.CircleGeometry(r, 36);
      lakeGeo.rotateX(-Math.PI / 2);
      const lake = new THREE.Mesh(lakeGeo, lakeMat);
      lake.position.set(x, GROUND_Y + 0.18, z);
      scene.add(lake);
    }
    const pierGeo = new THREE.CylinderGeometry(1.7, 2.4, 1, 10);
    pierGeo.translate(0, 0.5, 0);
    const pierMat = new THREE.MeshLambertMaterial({ color: 0x6d6494 });
    const pierSamples: number[] = [];
    for (let smp = 282; smp <= 380; smp += 12) pierSamples.push(smp);
    const piers = new THREE.InstancedMesh(pierGeo, pierMat, pierSamples.length * 2);
    const beamGeo = new THREE.BoxGeometry(27, 0.7, 1.3);
    const beams = new THREE.InstancedMesh(beamGeo, pierMat, pierSamples.length);
    pierSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * 11.0);
        const pierBase = groundAt(c.x, c.z) - 2.5;
        setInst(piers, k * 2 + (side > 0 ? 1 : 0), c.x, pierBase, c.z, c.yaw, 1, Math.max(1, c.y - pierBase), 1);
      }
      const cc = ptAt(smp, 0);
      setInst(beams, k, cc.x, cc.y - 1.0, cc.z, cc.yaw, 1, 1, 1);
    });
    finish(piers); finish(beams);
    const stripGeo = new THREE.CircleGeometry(1, 24);
    stripGeo.rotateX(-Math.PI / 2);
    const stripSamples: number[] = [];
    for (let smp = 284; smp <= 380; smp += 10) stripSamples.push(smp);
    const strips = new THREE.InstancedMesh(stripGeo, lakeMat, stripSamples.length * 2);
    stripSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * 34);
        setInst(strips, k * 2 + (side > 0 ? 1 : 0), c.x, GROUND_Y + 0.3, c.z, c.yaw, 26, 1, 20);
      }
    });
    finish(strips);
    // Guard rails along the deck so the elevated hairpin reads as a bridge.
    {
      const railSamples: number[] = [];
      for (let smp = 282; smp <= 380; smp += 6) railSamples.push(smp);
      const railMat = new THREE.MeshLambertMaterial({ color: 0xd8d2f2 });
      const postGeo = new THREE.BoxGeometry(0.22, 2.6, 0.22);
      const posts = new THREE.InstancedMesh(postGeo, railMat, railSamples.length * 2);
      const topGeo = new THREE.BoxGeometry(0.16, 0.16, track.spacing * 6.2);
      const tops = new THREE.InstancedMesh(topGeo, railMat, railSamples.length * 2);
      railSamples.forEach((smp, k) => {
        for (const side of [-1, 1]) {
          const c = ptAt(smp, side * (track.wallHalfWidth + 0.15));
          setInst(posts, k * 2 + (side > 0 ? 1 : 0), c.x, c.y + 1.3, c.z, c.yaw, 1, 1, 1);
          setInst(tops, k * 2 + (side > 0 ? 1 : 0), c.x, c.y + 2.62, c.z, c.yaw, 1, 1, 1);
        }
      });
      finish(posts); finish(tops);
    }
    // Rocky shores where the lake water meets the embankment.
    {
      const rockGeo = new THREE.DodecahedronGeometry(1, 0);
      const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshLambertMaterial({ color: 0x7a6a9a, flatShading: true }), 18);
      let ri = 0;
      for (let smp = 286; smp <= 378 && ri < 18; smp += 11) {
        for (const side of [-1, 1]) {
          if (ri >= 18) break;
          const c = ptAt(smp, side * (27 + rnd() * 5));
          const sc = 1 + rnd() * 1.6;
          setInst(rocks, ri++, c.x, groundAt(c.x, c.z) + 0.4 + sc * 0.3, c.z, rnd() * 6.3, sc, sc * 0.7, sc);
        }
      }
      rocks.count = ri;
      finish(rocks);
    }
    // Waterfall spilling off the hillside beside the bridge.
    const fallMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.4, depthWrite: false });
    waterfallMats.push(fallMat);
    const fallC = ptAt(352, 33);
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(9, 17, 7), new THREE.MeshLambertMaterial({ color: 0x8a6fae, flatShading: true }));
    cliff.position.set(fallC.x, groundAt(fallC.x, fallC.z) + 8, fallC.z);
    scene.add(cliff);
    const splash = new THREE.Mesh(new THREE.CircleGeometry(5.5, 20), lakeMat);
    splash.geometry.rotateX(-Math.PI / 2);
    splash.position.set(fallC.x, GROUND_Y + 0.22, fallC.z);
    scene.add(splash);
    void fallMat;
  }

  // ---- Forge Tunnel: ribbed industrial gallery + factory stacks ------------------
  let emberGeo: THREE.BufferGeometry | null = null;
  let emberBase: Float32Array | null = null;
  let gateGroup: THREE.Group | null = null;
  let gateDoors: THREE.Group[] = [];
  let gateOpen = 0;
  {
    const ribSamples: number[] = [];
    for (let smp = 460; smp <= 540; smp += 6) ribSamples.push(smp);
    const pillarGeo = new THREE.BoxGeometry(1.3, 7.6, 1.3);
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0x3a3358 });
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, ribSamples.length * 2);
    const ribGeo = new THREE.BoxGeometry(track.wallHalfWidth * 2 + 6, 1.1, 1.5);
    const ribs = new THREE.InstancedMesh(ribGeo, pillarMat, ribSamples.length);
    const wallGeo = new THREE.BoxGeometry(1.0, 5.2, track.spacing * 6.2);
    const wallMat = new THREE.MeshLambertMaterial({ color: 0x4a3f74 });
    const walls = new THREE.InstancedMesh(wallGeo, wallMat, ribSamples.length * 2);
    const winGeo = new THREE.BoxGeometry(0.2, 0.8, 2.4);
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffb52e });
    const winSamples = ribSamples.filter((_, k) => k % 2 === 0);
    const wins = new THREE.InstancedMesh(winGeo, winMat, winSamples.length * 2);
    ribSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const j = k * 2 + (side > 0 ? 1 : 0);
        const p = ptAt(smp, side * (track.wallHalfWidth + 2.2));
        setInst(pillars, j, p.x, p.y + 3.8, p.z, p.yaw, 1, 1, 1);
        const w = ptAt(smp, side * (track.wallHalfWidth + 2.7));
        setInst(walls, j, w.x, w.y + 2.6, w.z, w.yaw, 1, 1, 1);
      }
      const c = ptAt(smp, 0);
      setInst(ribs, k, c.x, c.y + 7.6, c.z, c.yaw, 1, 1, 1);
    });
    winSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const w = ptAt(smp, side * (track.wallHalfWidth + 2.1));
        setInst(wins, k * 2 + (side > 0 ? 1 : 0), w.x, w.y + 3.6, w.z, w.yaw, 1, 1, 1);
      }
    });
    finish(pillars); finish(ribs); finish(walls); finish(wins);
    // Factory stacks beyond the tunnel walls.
    const stackMat = new THREE.MeshLambertMaterial({ color: 0x54477e });
    for (const [smp, off, h] of [[472, 32, 22], [498, -34, 27], [528, 30, 19]] as Array<[number, number, number]>) {
      const c = ptAt(smp, off);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, h, 10), stackMat);
      stack.position.set(c.x, groundAt(c.x, c.z) + h / 2, c.z);
      scene.add(stack);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff4054 }));
      beacon.position.set(c.x, groundAt(c.x, c.z) + h + 0.8, c.z);
      scene.add(beacon);
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.3, 8, 20), new THREE.MeshBasicMaterial({ color: 0xff8a2b }));
      band.rotation.x = Math.PI / 2;
      band.position.set(c.x, groundAt(c.x, c.z) + h - 2.5, c.z);
      scene.add(band);
    }
    // Mechanical gate mid-tunnel: doors slide open for approaching karts.
    const gc = ptAt(505, 0);
    gateGroup = new THREE.Group();
    gateGroup.position.set(gc.x, gc.y, gc.z);
    gateGroup.rotation.y = gc.yaw;
    const doorMat = new THREE.MeshLambertMaterial({ color: 0xd86a1e });
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
    gateDoors = [];
    for (const side of [-1, 1]) {
      const door = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BoxGeometry(12.5, 6.2, 0.8), doorMat);
      panel.position.y = 3.1;
      door.add(panel);
      for (const ey of [0.8, 3.1, 5.4]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.35, 0.95), edgeMat);
        edge.position.y = ey;
        door.add(edge);
      }
      door.position.x = side * 6.25;
      gateGroup.add(door);
      gateDoors.push(door);
    }
    const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(track.wallHalfWidth * 2 + 6, 1.2, 1.4), pillarMat);
    gateBeam.position.y = 7.2;
    gateGroup.add(gateBeam);
    scene.add(gateGroup);
  }

  // ---- Emberfall: lava pools, basalt cones and glowing channels ------------------
  {
    const lavaSamples: number[] = [];
    for (let smp = 564; smp <= 668; smp += 9) lavaSamples.push(smp);
    const poolGeo = new THREE.CircleGeometry(1, 20);
    poolGeo.rotateX(-Math.PI / 2);
    const lavaTex = makeLavaTexture();
    const poolMats = [new THREE.MeshBasicMaterial({ map: lavaTex, color: 0xffd2a0 }), new THREE.MeshBasicMaterial({ map: lavaTex, color: 0xffffff })];
    const pools: THREE.InstancedMesh[] = poolMats.map((m) => new THREE.InstancedMesh(poolGeo, m, lavaSamples.length));
    const poolIdx = [0, 0];
    const poolCenters: Array<{ x: number; y: number; z: number; r: number }> = [];
    const rimGeo = new THREE.DodecahedronGeometry(0.9, 0);
    const rimRocks = new THREE.InstancedMesh(rimGeo, new THREE.MeshLambertMaterial({ color: 0x33261f, flatShading: true }), lavaSamples.length * 7);
    let rimIdx = 0;
    lavaSamples.forEach((smp, k) => {
      const side = k % 2 === 0 ? 1 : -1;
      const c = ptAt(smp, side * (15.5 + rnd() * 6));
      const r = 8 + rnd() * 6;
      const py = groundAt(c.x, c.z) + 0.06;
      const m = k % 2;
      setInst(pools[m], poolIdx[m]++, c.x, py, c.z, rnd() * 6.3, r, 1, r * (0.6 + rnd() * 0.5));
      poolCenters.push({ x: c.x, y: py, z: c.z, r });
      for (let j = 0; j < 7; j++) {
        const ang = rnd() * Math.PI * 2, d = r * (0.82 + rnd() * 0.3), sc = 0.6 + rnd() * 1.1;
        setInst(rimRocks, rimIdx++, c.x + Math.cos(ang) * d, py + sc * 0.35, c.z + Math.sin(ang) * d, rnd() * 6.3, sc, sc * (0.6 + rnd() * 0.5), sc);
      }
    });
    pools.forEach((m, mi) => { m.count = poolIdx[mi]; });
    pools.forEach(finish);
    rimRocks.count = rimIdx;
    finish(rimRocks);
    // Ember particles drifting up from the pools (animated in __zoneUpdate).
    const EMBER_N = 150;
    emberBase = new Float32Array(EMBER_N * 3);
    const emberPos = new Float32Array(EMBER_N * 3);
    for (let i = 0; i < EMBER_N; i++) {
      const pc = poolCenters[i % poolCenters.length];
      const ang = rnd() * Math.PI * 2, d = rnd() * pc.r * 0.8;
      emberBase[i * 3] = pc.x + Math.cos(ang) * d;
      emberBase[i * 3 + 1] = pc.y + 0.3;
      emberBase[i * 3 + 2] = pc.z + Math.sin(ang) * d;
    }
    emberPos.set(emberBase);
    emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: makeGlowDotTexture(), color: 0xffa030, size: 0.55, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    embers.frustumCulled = false;
    scene.add(embers);
    const basaltGeo = new THREE.ConeGeometry(1, 1, 6);
    basaltGeo.translate(0, 0.5, 0);
    const basalt = new THREE.InstancedMesh(basaltGeo, new THREE.MeshLambertMaterial({ color: 0x2a2438, flatShading: true }), lavaSamples.length);
    lavaSamples.forEach((smp, k) => {
      const side = k % 2 === 0 ? -1 : 1;
      const c = ptAt(smp + 4, side * (21 + rnd() * 14));
      const w = 5 + rnd() * 6;
      setInst(basalt, k, c.x, groundAt(c.x, c.z) - 0.3, c.z, rnd() * 6.3, w, 5 + rnd() * 8, w);
    });
    finish(basalt);
    basalt.castShadow = true;
    const chanGeo = new THREE.BoxGeometry(1.7, 0.22, track.spacing * 8.4);
    const chans = new THREE.InstancedMesh(chanGeo, poolMats[0], lavaSamples.length * 2);
    lavaSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * 16.8);
        setInst(chans, k * 2 + (side > 0 ? 1 : 0), c.x, c.y - 0.18, c.z, c.yaw, 1, 1, 1);
      }
    });
    finish(chans);
  }

  // ---- Cloud Plateau: supports, floating side platforms, ferry platform ----------
  let ferry: THREE.Group | null = null;
  let ferryBase: { x: number; y: number; z: number; rx: number; rz: number } | null = null;
  {
    const platSamples: number[] = [];
    for (let smp = 684; smp <= 798; smp += 14) platSamples.push(smp);
    const supGeo = new THREE.CylinderGeometry(1.5, 2.1, 1, 10);
    supGeo.translate(0, 0.5, 0);
    const supMat = new THREE.MeshLambertMaterial({ color: 0x6d6494 });
    const sups = new THREE.InstancedMesh(supGeo, supMat, platSamples.length * 2);
    const discGeo = new THREE.CylinderGeometry(3.6, 3.6, 0.7, 18);
    const discMat = new THREE.MeshLambertMaterial({ color: 0x7d74a8 });
    const discs = new THREE.InstancedMesh(discGeo, discMat, platSamples.length);
    const crateGeo = new THREE.BoxGeometry(1.7, 1.7, 1.7);
    const crates = new THREE.InstancedMesh(crateGeo, new THREE.MeshLambertMaterial({ color: 0xff9a2e }), platSamples.length);
    platSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * 7.2);
        const supBase = groundAt(c.x, c.z) - 1.5;
        setInst(sups, k * 2 + (side > 0 ? 1 : 0), c.x, supBase, c.z, c.yaw, 1, Math.max(1, c.y - supBase), 1);
      }
      const side = k % 2 === 0 ? 1 : -1;
      const d = ptAt(smp + 6, side * (20 + rnd() * 5));
      setInst(discs, k, d.x, d.y + 0.15, d.z, d.yaw, 1, 1, 1);
      setInst(crates, k, d.x, d.y + 1.35, d.z, d.yaw + rnd(), 1, 1, 1);
    });
    finish(sups); finish(discs); finish(crates);
    // Ferry platform that glides in and out beside the climb.
    const fb = ptAt(732, 0);
    ferryBase = { x: fb.x, y: fb.y, z: fb.z, rx: track.rightX[fb.index], rz: track.rightZ[fb.index] };
    ferry = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.7, 20), new THREE.MeshLambertMaterial({ color: 0xffd23f }));
    ferry.add(deck);
    const fc1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), new THREE.MeshLambertMaterial({ color: 0x2de2e6 }));
    fc1.position.set(-1.2, 1.25, 0.4);
    const fc2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), new THREE.MeshLambertMaterial({ color: 0xff5a6e }));
    fc2.position.set(1.1, 1.05, -0.6);
    ferry.add(fc1, fc2);
    ferry.position.set(fb.x - ferryBase.rx * 24, fb.y - 0.3, fb.z - ferryBase.rz * 24);
    scene.add(ferry);
  }

  // ---- Frost Hollow (snowfield, 388-456) + Pine Forest (806-896) + distant hills --
  let snowGeo: THREE.BufferGeometry | null = null;
  let snowBase: Float32Array | null = null;
  const clearOfTrack = (x: number, z: number, minD: number) => {
    for (let j = 0; j < track.count; j += 3) {
      const tp = track.points[j];
      const dx = x - tp.x, dz = z - tp.z;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  };
  const addPines = (from: number, to: number, step: number, latMin: number, latMax: number, snowy: boolean, hue: number) => {
    const spots: Array<{ x: number; y: number; z: number; yaw: number; h: number; w: number }> = [];
    for (let smp = from; smp <= to; smp += step) {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (latMin + rnd() * (latMax - latMin)));
        if (latMax >= 40 && !clearOfTrack(c.x, c.z, 16)) continue;
        const baseY = groundAt(c.x, c.z);
        spots.push({ x: c.x, y: baseY, z: c.z, yaw: rnd() * 6.3, h: 7 + rnd() * 5, w: 1.7 + rnd() * 0.9 });
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.8, 6);
    trunkGeo.translate(0, 0.9, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x5a3a22 }), spots.length);
    const folGeo = new THREE.ConeGeometry(1, 1, 7);
    folGeo.translate(0, 0.5, 0);
    const foliage = new THREE.InstancedMesh(folGeo, new THREE.MeshLambertMaterial({ color: hue, flatShading: true }), spots.length * 2);
    spots.forEach((t, i) => {
      setInst(trunks, i, t.x, t.y, t.z, t.yaw, 1, 1, 1);
      setInst(foliage, i * 2, t.x, t.y + 1.1, t.z, t.yaw, t.w, t.h * 0.62, t.w);
      setInst(foliage, i * 2 + 1, t.x, t.y + 1.1 + t.h * 0.42, t.z, t.yaw, t.w * 0.66, t.h * 0.55, t.w * 0.66);
    });
    finish(trunks); finish(foliage);
    if (snowy) {
      const caps = new THREE.InstancedMesh(folGeo, new THREE.MeshLambertMaterial({ color: 0xf4f8ff, flatShading: true }), spots.length);
      spots.forEach((t, i) => {
        setInst(caps, i, t.x, t.y + 1.1 + t.h * 0.72, t.z, t.yaw, t.w * 0.42, t.h * 0.3, t.w * 0.42);
      });
      finish(caps);
    }
  };
  {
    // Snowfield blankets + snow banks lining the road through Frost Hollow.
    const discGeo = new THREE.CircleGeometry(1, 20);
    discGeo.rotateX(-Math.PI / 2);
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf4f8ff });
    const discSamples: number[] = [];
    for (let smp = 390; smp <= 454; smp += 7) discSamples.push(smp);
    const discs = new THREE.InstancedMesh(discGeo, snowMat, discSamples.length * 2);
    const bankGeo = new THREE.BoxGeometry(2.2, 1.0, track.spacing * 7.2);
    const banks = new THREE.InstancedMesh(bankGeo, snowMat, discSamples.length * 2);
    const shelfGeo = new THREE.BoxGeometry(5.5, 0.55, track.spacing * 7.2);
    const shelves = new THREE.InstancedMesh(shelfGeo, snowMat, discSamples.length * 2);
    discSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const j = k * 2 + (side > 0 ? 1 : 0);
        const c = ptAt(smp, side * (24 + rnd() * 10));
        const r = 16 + rnd() * 10;
        setInst(discs, j, c.x, groundAt(c.x, c.z) + 0.16, c.z, c.yaw, r, 1, r * 0.65);
        const b = ptAt(smp, side * (track.wallHalfWidth - 0.9));
        setInst(banks, j, b.x, b.y + 0.22, b.z, b.yaw, 1, 1, 1);
        const sh = ptAt(smp, side * (track.wallHalfWidth + 2.0));
        setInst(shelves, j, sh.x, sh.y - 0.18, sh.z, sh.yaw, 1, 1, 1);
      }
    });
    finish(discs); finish(banks); finish(shelves);
    const moundGeo = new THREE.SphereGeometry(1, 12, 8);
    const mounds = new THREE.InstancedMesh(moundGeo, snowMat, discSamples.length * 2);
    discSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (19 + rnd() * 12));
        const r = 5 + rnd() * 6;
        setInst(mounds, k * 2 + (side > 0 ? 1 : 0), c.x, groundAt(c.x, c.z), c.z, c.yaw, r, r * 0.38, r * 0.8);
      }
    });
    finish(mounds);
    addPines(390, 454, 5, 15, 34, true, 0x1e5631);
    // Snowmen keeping watch over the hollow.
    const snowballMat = new THREE.MeshLambertMaterial({ color: 0xf8fbff });
    const carrotMat = new THREE.MeshLambertMaterial({ color: 0xff8a2b });
    const coalMat = new THREE.MeshBasicMaterial({ color: 0x14101e });
    for (const [smp, off] of [[410, -13.5], [432, 13.5], [450, -13.5]] as Array<[number, number]>) {
      const c = ptAt(smp, off);
      const man = new THREE.Group();
      man.position.set(c.x, c.y - 0.4, c.z);
      man.rotation.y = c.yaw + Math.PI;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), snowballMat);
      body.position.y = 0.75;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), snowballMat);
      head.position.y = 2.05;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.7, 8), carrotMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 2.05, 0.75);
      man.add(body, head, nose);
      for (const ex of [-0.18, 0.18]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), coalMat);
        eye.position.set(ex, 2.22, 0.5);
        man.add(eye);
      }
      for (const armSide of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 5), new THREE.MeshLambertMaterial({ color: 0x5a3a22 }));
        arm.position.set(armSide * 0.95, 1.5, 0);
        arm.rotation.z = armSide * -1.1;
        man.add(arm);
      }
      scene.add(man);
    }
    // Falling snow over the hollow (animated in __zoneUpdate).
    const SNOW_N = 240;
    snowBase = new Float32Array(SNOW_N * 3);
    const snowPos = new Float32Array(SNOW_N * 3);
    for (let i = 0; i < SNOW_N; i++) {
      const c = ptAt(Math.floor(388 + rnd() * 68), (rnd() - 0.5) * 56);
      snowBase[i * 3] = c.x;
      snowBase[i * 3 + 1] = c.y + 13;
      snowBase[i * 3 + 2] = c.z;
    }
    snowPos.set(snowBase);
    snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowfall = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: makeGlowDotTexture(), color: 0xffffff, size: 0.32, transparent: true, opacity: 0.85, depthWrite: false }));
    snowfall.frustumCulled = false;
    scene.add(snowfall);
  }
  {
    // Pine Forest: dense dark pines pressing in on the home descent.
    addPines(806, 894, 4, 13.5, 33, false, 0x14532d);
    addPines(806, 894, 9, 34, 52, false, 0x1e6b3a);
  }
  {
    // Distant hills ringing the Ridge and the climb, with snow caps.
    const hillGeo = new THREE.ConeGeometry(1, 1, 8);
    hillGeo.translate(0, 0.5, 0);
    const hillMat = new THREE.MeshLambertMaterial({ color: 0x6d5aa8, flatShading: true });
    const capMat = new THREE.MeshLambertMaterial({ color: 0xf4f8ff, flatShading: true });
    const spots: Array<{ x: number; z: number; w: number; h: number }> = [];
    for (const [fromS, toS] of [[90, 280], [660, 795]] as Array<[number, number]>) {
      for (let smp = fromS; smp <= toS; smp += 15) for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (58 + rnd() * 42));
        if (!clearOfTrack(c.x, c.z, 42)) continue;
        spots.push({ x: c.x, z: c.z, w: 24 + rnd() * 20, h: 17 + rnd() * 18 });
      }
    }
    const hills = new THREE.InstancedMesh(hillGeo, hillMat, spots.length);
    const caps = new THREE.InstancedMesh(hillGeo, capMat, spots.length);
    spots.forEach((t, i) => {
      setInst(hills, i, t.x, groundAt(t.x, t.z) - 2, t.z, rnd() * 6.3, t.w, t.h, t.w);
      setInst(caps, i, t.x, groundAt(t.x, t.z) - 2 + t.h * 0.66, t.z, rnd() * 6.3, t.w * 0.42, t.h * 0.34, t.w * 0.42);
    });
    finish(hills); finish(caps);
  }

  // ---- Home farms by the start straight: crop fields, fences, barn, silo, hay, windmill --
  let windmillBlades: THREE.Group | null = null;
  {
    const fieldGeo = new THREE.BoxGeometry(15, 1.1, 10);
    const fieldMats = [0x46b04a, 0xe8c94a, 0xb5651d].map((c) => new THREE.MeshLambertMaterial({ color: c }));
    const fieldSpots: Array<{ x: number; z: number; yaw: number; m: number }> = [];
    for (let smp = 24; smp <= 104; smp += 9) {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (30 + rnd() * 36));
        if (!clearOfTrack(c.x, c.z, 24)) continue;
        fieldSpots.push({ x: c.x, z: c.z, yaw: c.yaw + (rnd() - 0.5) * 0.4, m: fieldSpots.length % 3 });
      }
    }
    const fields = fieldMats.map((m) => new THREE.InstancedMesh(fieldGeo, m, Math.max(1, fieldSpots.length)));
    const counts = [0, 0, 0];
    for (const f of fieldSpots) setInst(fields[f.m], counts[f.m]++, f.x, groundAt(f.x, f.z) + 0.5, f.z, f.yaw, 1, 1, 1);
    fields.forEach((m, i) => { m.count = counts[i]; finish(m); });
    // Fences just outside the boards along the home straight.
    const fenceSamples: number[] = [];
    for (let smp = 24; smp <= 104; smp += 6) fenceSamples.push(smp);
    const postGeo = new THREE.BoxGeometry(0.22, 2.4, 0.22);
    const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), fenceSamples.length * 2);
    const railGeo = new THREE.BoxGeometry(0.1, 0.14, track.spacing * 6.2);
    const rails = new THREE.InstancedMesh(railGeo, new THREE.MeshLambertMaterial({ color: 0x9c6a3e }), fenceSamples.length * 4);
    fenceSamples.forEach((smp, k) => {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * 17.5);
        const fy = groundAt(c.x, c.z);
        const bit = side > 0 ? 1 : 0;
        setInst(posts, k * 2 + bit, c.x, fy + 1.2, c.z, c.yaw, 1, 1, 1);
        setInst(rails, k * 4 + bit, c.x, fy + 1.6, c.z, c.yaw, 1, 1, 1);
        setInst(rails, k * 4 + 2 + bit, c.x, fy + 2.15, c.z, c.yaw, 1, 1, 1);
      }
    });
    finish(posts); finish(rails);
    // Hay bales scattered through the fields.
    const baleGeo = new THREE.CylinderGeometry(1.15, 1.15, 1.5, 10);
    baleGeo.rotateZ(Math.PI / 2);
    const bales = new THREE.InstancedMesh(baleGeo, new THREE.MeshLambertMaterial({ color: 0xe8c94a }), 12);
    let baleIdx = 0;
    for (const f of fieldSpots) {
      if (baleIdx >= 12 || rnd() < 0.55) continue;
      const bx = f.x + (rnd() - 0.5) * 8, bz = f.z + (rnd() - 0.5) * 6;
      setInst(bales, baleIdx++, bx, groundAt(bx, bz) + 1.15, bz, rnd() * 6.3, 1, 1, 1);
    }
    bales.count = baleIdx;
    finish(bales);
    // Barn + silo.
    const barnSpot = ptAt(56, 44);
    if (clearOfTrack(barnSpot.x, barnSpot.z, 26)) {
      const barn = new THREE.Group();
      barn.position.set(barnSpot.x, groundAt(barnSpot.x, barnSpot.z), barnSpot.z);
      barn.rotation.y = barnSpot.yaw + Math.PI / 2;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(11, 6.5, 15), new THREE.MeshLambertMaterial({ color: 0xb23427 }));
      walls.position.y = 3.25;
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 8.2, 3.6, 4), new THREE.MeshLambertMaterial({ color: 0x5a3a4a, flatShading: true }));
      roof.position.y = 8.2;
      roof.scale.set(1, 1, 1.7);
      roof.rotation.y = Math.PI / 4;
      const door = new THREE.Mesh(new THREE.BoxGeometry(5, 4.6, 0.25), new THREE.MeshLambertMaterial({ color: 0xf2ead8 }));
      door.position.set(0, 2.3, 7.6);
      barn.add(walls, roof, door);
      barn.traverse((o) => { o.castShadow = true; });
      scene.add(barn);
      const siloSpot = ptAt(56, 54);
      if (clearOfTrack(siloSpot.x, siloSpot.z, 10)) {
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 12, 14), new THREE.MeshLambertMaterial({ color: 0xc8ccd8 }));
      silo.position.set(siloSpot.x, groundAt(siloSpot.x, siloSpot.z) + 6, siloSpot.z);
      const siloTop = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.6, 14), new THREE.MeshLambertMaterial({ color: 0x8a4a3a }));
      siloTop.position.set(siloSpot.x, groundAt(siloSpot.x, siloSpot.z) + 13.2, siloSpot.z);
      silo.castShadow = true;
      scene.add(silo, siloTop);
      }
    }
    // Windmill with turning blades (animated in __zoneUpdate).
    const wmSpot = ptAt(88, -42);
    if (clearOfTrack(wmSpot.x, wmSpot.z, 24)) {
      const wm = new THREE.Group();
      wm.position.set(wmSpot.x, groundAt(wmSpot.x, wmSpot.z), wmSpot.z);
      wm.rotation.y = wmSpot.yaw + Math.PI;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 12, 8), new THREE.MeshLambertMaterial({ color: 0x9a8aa8 }));
      tower.position.y = 6;
      wm.add(tower);
      windmillBlades = new THREE.Group();
      windmillBlades.position.set(0, 11.6, 1.1);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshLambertMaterial({ color: 0xffd23f }));
      windmillBlades.add(hub);
      const bladeMat = new THREE.MeshLambertMaterial({ color: 0xe8e2f2 });
      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 0.12), bladeMat);
        blade.position.y = 2.6;
        const holder = new THREE.Group();
        holder.rotation.z = (b * Math.PI) / 2;
        holder.add(blade);
        windmillBlades.add(holder);
      }
      wm.add(windmillBlades);
      scene.add(wm);
    }
  }

  // ---- Desert fringe flanking Emberfall: dunes and cacti --------------------------------
  {
    const duneGeo = new THREE.SphereGeometry(1, 14, 10);
    const duneSpots: Array<{ x: number; y: number; z: number; yaw: number; s: number; sy: number }> = [];
    for (let smp = 556; smp <= 676; smp += 11) {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (26 + rnd() * 32));
        if (!clearOfTrack(c.x, c.z, 28)) continue;
        const sy = 4.6 + rnd() * 3.8;
        duneSpots.push({ x: c.x, y: groundAt(c.x, c.z) - sy * 0.4, z: c.z, yaw: rnd() * 6.3, s: 7 + rnd() * 5, sy });
      }
    }
    const dunes = new THREE.InstancedMesh(duneGeo, new THREE.MeshLambertMaterial({ color: 0xdfb264, flatShading: true }), Math.max(1, duneSpots.length));
    duneSpots.forEach((d, i) => setInst(dunes, i, d.x, d.y, d.z, d.yaw, d.s, d.sy, d.s * 0.7));
    dunes.count = duneSpots.length;
    finish(dunes);
    const apronGeo = new THREE.SphereGeometry(1, 12, 8);
    const apronMats = [0xe3b96e, 0xd9a959].map((col) => new THREE.MeshLambertMaterial({ color: col, flatShading: true }));
    const apronSpots: Array<{ x: number; y: number; z: number; yaw: number; m: number }> = [];
    for (let smp = 556; smp <= 676; smp += 13) {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * 26);
        if (!clearOfTrack(c.x, c.z, 16)) continue;
        apronSpots.push({ x: c.x, y: groundAt(c.x, c.z) - 1.2, z: c.z, yaw: c.yaw, m: apronSpots.length % 2 });
      }
    }
    const aprons = apronMats.map((m) => new THREE.InstancedMesh(apronGeo, m, Math.max(1, apronSpots.length)));
    const aCounts = [0, 0];
    for (const a of apronSpots) setInst(aprons[a.m], aCounts[a.m]++, a.x, a.y, a.z, a.yaw, 8.5, 3.2, track.spacing * 7.2);
    aprons.forEach((m, i) => { m.count = aCounts[i]; finish(m); });
    const cactusSpots: Array<{ x: number; y: number; z: number; h: number }> = [];
    for (let smp = 560; smp <= 672; smp += 17) {
      for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (22 + rnd() * 26));
        if (!clearOfTrack(c.x, c.z, 16)) continue;
        cactusSpots.push({ x: c.x, y: groundAt(c.x, c.z), z: c.z, h: 3 + rnd() * 2.2 });
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.44, 1, 8);
    trunkGeo.translate(0, 0.5, 0);
    const cactusMat = new THREE.MeshLambertMaterial({ color: 0x2e8b57, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, cactusMat, Math.max(1, cactusSpots.length));
    const tops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.36, 10, 8), cactusMat, Math.max(1, cactusSpots.length));
    cactusSpots.forEach((c, i) => {
      setInst(trunks, i, c.x, c.y, c.z, 0, 1, c.h, 1);
      setInst(tops, i, c.x, c.y + c.h, c.z, 0, 1, 1, 1);
    });
    trunks.count = cactusSpots.length;
    tops.count = cactusSpots.length;
    finish(trunks); finish(tops);
  }

  // ---- Far mountain tier: layered ridges on the horizon -----------------------------------
  {
    const mGeo = new THREE.ConeGeometry(1, 1, 8);
    mGeo.translate(0, 0.5, 0);
    const spots: Array<{ x: number; z: number; w: number; h: number }> = [];
    for (const [fromS, toS] of [[100, 300], [640, 820]] as Array<[number, number]>) {
      for (let smp = fromS; smp <= toS; smp += 22) for (const side of [-1, 1]) {
        const c = ptAt(smp, side * (96 + rnd() * 54));
        if (!clearOfTrack(c.x, c.z, 62)) continue;
        spots.push({ x: c.x, z: c.z, w: 24 + rnd() * 14, h: 27 + rnd() * 19 });
      }
    }
    const mounts = new THREE.InstancedMesh(mGeo, new THREE.MeshLambertMaterial({ color: 0x6f5da8, flatShading: true }), Math.max(1, spots.length));
    const capSpots = spots.filter((_, i) => i % 2 === 0);
    const caps = new THREE.InstancedMesh(mGeo, new THREE.MeshLambertMaterial({ color: 0xf4f8ff, flatShading: true }), Math.max(1, capSpots.length));
    spots.forEach((t, i) => setInst(mounts, i, t.x, groundAt(t.x, t.z) - 2, t.z, rnd() * 6.3, t.w, t.h, t.w));
    capSpots.forEach((t, i) => setInst(caps, i, t.x, groundAt(t.x, t.z) - 2 + t.h * 0.66, t.z, rnd() * 6.3, t.w * 0.4, t.h * 0.34, t.w * 0.4));
    mounts.count = spots.length;
    caps.count = capSpots.length;
    finish(mounts); finish(caps);
  }

  // ---- Rolling boulders on the Sky Ridge hillside (never on the road) -------------
  const zoneCentre = ptAt(190, 0);
  const boulders: Array<{ mesh: THREE.Mesh; sx: number; sy: number; sz: number; ex: number; ey: number; ez: number; r: number; off: number }> = [];
  {
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x8a6fae, flatShading: true });
    for (let k = 0; k < 3; k++) {
      const s = ptAt(165 + k * 26, 31 + k * 2);
      const e = ptAt(158 + k * 26, 19.5 + k);
      const r = 1.3 + k * 0.35;
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), rockMat);
      mesh.position.set(s.x, groundAt(s.x, s.z) + r + 5, s.z);
      scene.add(mesh);
      boulders.push({ mesh, sx: s.x, sy: groundAt(s.x, s.z) + r + 5, sz: s.z, ex: e.x, ey: e.y + r, ez: e.z, r, off: k / 3 });
    }
  }

  // ---- per-frame dynamic events ----------------------------------------------------
  let lastT = 0;
  (scene as unknown as { __zoneUpdate?: (t: number, x: number, z: number) => void }).__zoneUpdate = (t, px, pz) => {
    const dt = Math.max(0, Math.min(0.1, t - lastT));
    lastT = t;
    // Tunnel gate: doors glide open well before the kart arrives, close behind it.
    if (gateGroup && gateDoors.length === 2) {
      const dist = Math.hypot(px - gateGroup.position.x, pz - gateGroup.position.z);
      const target = dist < 58 ? Math.max(0, Math.min(1, (58 - dist) / 30)) : 0;
      gateOpen = target; void dt;
      gateDoors[0].position.x = -(6.25 + 11 * gateOpen);
      gateDoors[1].position.x = 6.25 + 11 * gateOpen;
    }
    // Rolling boulders while the player is in the mountain section.
    const nearZone = Math.hypot(px - zoneCentre.x, pz - zoneCentre.z) < 170;
    for (const b of boulders) {
      const cycle = (t * 0.055 + b.off) % 1;
      const rolling = nearZone ? cycle : 0;
      b.mesh.position.set(
        b.sx + (b.ex - b.sx) * rolling,
        b.sy + (b.ey - b.sy) * rolling + Math.abs(Math.sin(cycle * 22)) * (nearZone ? 0.5 : 0),
        b.sz + (b.ez - b.sz) * rolling,
      );
      b.mesh.rotation.x = rolling * 14;
      b.mesh.rotation.z = rolling * 9;
    }
    // Emberfall embers rising from the lava pools.
    if (emberGeo && emberBase) {
      const pos = emberGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const life = (t * 0.13 + (i % 23) / 23) % 1;
        pos.setXYZ(i, emberBase[i * 3] + Math.sin(t * 0.9 + i * 1.71) * 0.6 * life, emberBase[i * 3 + 1] + life * 5.5, emberBase[i * 3 + 2] + Math.cos(t * 0.7 + i * 2.33) * 0.5 * life);
      }
      pos.needsUpdate = true;
    }
    // Frost Hollow snowfall drifting down.
    if (snowGeo && snowBase) {
      const pos = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const fall = (t * 1.5 + (i % 29) * 0.48) % 13;
        pos.setXYZ(i, snowBase[i * 3] + Math.sin(t * 0.8 + i * 1.3) * 0.8, snowBase[i * 3 + 1] - fall, snowBase[i * 3 + 2] + Math.cos(t * 0.6 + i * 2.1) * 0.6);
      }
      pos.needsUpdate = true;
    }
    if (windmillBlades) windmillBlades.rotation.z += dt * 1.6;
    // Waterfall shimmer.
    for (const m of waterfallMats) m.opacity = 0.38 + Math.sin(t * 3.1) * 0.1;
    // Ferry platform glide.
    if (ferry && ferryBase) {
      const off = -31 + (Math.sin(t * 0.45) * 0.5 + 0.5) * 8;
      ferry.position.set(
        ferryBase.x + ferryBase.rx * off,
        ferryBase.y + 0.35 + Math.sin(t * 0.9) * 0.18,
        ferryBase.z + ferryBase.rz * off,
      );
      ferry.rotation.y = t * 0.12;
    }
  };
}

/** Hand-placed landmarks that give each part of the lap a memorable identity. */
function addLandmarks(scene: THREE.Scene, theme: WorldTheme = 'alien', groundAt: (x: number, z: number) => number = () => GROUND_Y): void {
  // Alien lake in the infield.
  const lakeGeo = new THREE.CircleGeometry(24, 32);
  lakeGeo.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(
    lakeGeo,
    new THREE.MeshBasicMaterial({ color: WORLD_THEMES[theme].lake, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  lake.position.set(-20, GROUND_Y + 0.08, 20);
  scene.add(lake);

  // Domed research station near the start straight.
  scene.add(instanced('dome', [{ x: 40, y: groundAt(40, 25), z: 25, rot: 0.3, scale: 3.6 }, { x: 66, y: groundAt(66, 12), z: 12, rot: 1, scale: 1.8 }], { '#242424': 0x2f6f9c, '#a8a8a8': 0xf0f3fa, '#787878': 0x9aa3c0, '#6c6c6c': 0x7a83a5 }));

  // Alien Monolith Obelisks with glowing cyan runes near western descent
  const monolithMat = new THREE.MeshLambertMaterial({ color: 0x180928 });
  const runeMat = new THREE.MeshBasicMaterial({ color: PALETTE.cyan });
  for (const [mx, mz, myRot] of [[-220, -10, 0.4], [-235, 25, -0.3], [-195, 30, 0.8]]) {
    const obelisk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 14, 2.4), monolithMat);
    obelisk.position.set(mx, groundAt(mx, mz) + 7, mz);
    obelisk.rotation.y = myRot;
    scene.add(obelisk);

    const runeBand = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.4, 2.5), runeMat);
    runeBand.position.set(mx, groundAt(mx, mz) + 8.5, mz);
    runeBand.rotation.y = myRot;
    scene.add(runeBand);
  }
}
