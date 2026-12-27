import * as THREE from 'three';
import { TrackData, isClearOfTrack } from '../track/trackData';
import { GROUND_Y } from '../track/trackMeshes';
import { PALETTE, colorOf } from '../render/palette';
import { makeGlowDotTexture, makeGroundTexture } from '../render/textures';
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

/** Adds sky, fog, lights, celestial ringed planet, and ground to the scene. */
export function addSkyAndLighting(scene: THREE.Scene): void {
  scene.fog = new THREE.Fog(PALETTE.fog, 220, 780);

  // Gradient sky dome drawn with vertex colours (no texture needed).
  const skyGeo = new THREE.SphereGeometry(900, 24, 16);
  const pos = skyGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = colorOf(PALETTE.skyTop);
  const mid = colorOf(PALETTE.skyMid);
  const horizon = colorOf(PALETTE.skyHorizon);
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
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }),
  );
  sky.name = 'sky';
  scene.add(sky);

  // Two alien suns / moons as soft glowing sprites.
  const glow = makeGlowDotTexture();
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: PALETTE.sun, fog: false, depthWrite: false }));
  sun.position.set(-420, 230, -560);
  sun.scale.set(260, 260, 1);
  scene.add(sun);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: PALETTE.cyan, fog: false, depthWrite: false }));
  moon.position.set(520, 170, 380);
  moon.scale.set(150, 150, 1);
  scene.add(moon);

  // Giant ringed planet in the alien sky (Xylos Major)
  const planetGroup = new THREE.Group();
  planetGroup.position.set(-260, 310, -680);
  const planetGeo = new THREE.SphereGeometry(72, 24, 16);
  const planetMat = new THREE.MeshBasicMaterial({ color: 0x582492, fog: false });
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
  const hemi = new THREE.HemisphereLight(0xffd6f0, 0x2aa86e, 1.25);
  scene.add(hemi);

  // Key light: a warm sun that casts shadows. The shadow camera is small and follows
  // the kart (see followSun), so only the nearby track and karts cost shadow-map time.
  const sunLight = new THREE.DirectionalLight(0xfff0d0, 1.85);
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

  // Large ground plane with a mottled alien-grass texture.
  const groundTex = makeGroundTexture();
  groundTex.wrapS = THREE.RepeatWrapping;
  groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(240, 240);
  const groundGeo = new THREE.PlaneGeometry(2400, 2400);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: groundTex }));
  ground.position.y = GROUND_Y;
  ground.name = 'ground';
  scene.add(ground);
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
export function addEnvironmentDecor(track: TrackData, scene: THREE.Scene): void {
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
      regions.get(key)!.push({ x: p.x, y: GROUND_Y - 0.05, z: p.z, rot: p.rotY, scale: scale[0] + rnd() * (scale[1] - scale[0]) });
    });
    let k = 0;
    for (const at of regions.values()) scene.add(instanced(name, at, palettes[k++ % palettes.length], material));
  };
  plant('swirltree', 22, 21, 60, [1.3, 2.3], [{ '#601860': 0xff4fae, '#246c9c': 0x2f7fd1 }, { '#601860': 0xffb52e, '#246c9c': 0x8a3fb8 }]);
  plant('blobtree', 14, 23, 62, [1.5, 2.6], [{ '#302460': 0x5a3a9c, '#c06c24': 0xff8a3a }, { '#302460': 0x2c6b8f, '#c06c24': 0xff5f9e }]);
  plant('lighttree', 26, 20, 50, [1.5, 2.6], [{ '#c09c18': 0xffe04a, '#60186c': 0x7a2fa0 }, { '#c09c18': 0x8dfff0, '#60186c': 0x3a4fb0 }]);
  plant('spiketree', 14, 20, 48, [1.2, 2.0], [{ '#487824': 0xa6e83a, '#602424': 0xa03a5a }]);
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
    spire.position.set(spot.x, GROUND_Y + h / 2, spot.z);
    scene.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), beaconMat);
    beacon.position.set(spot.x, GROUND_Y + h + 0.6, spot.z);
    scene.add(beacon);
  }

  addLandmarks(scene);
}

/** Hand-placed landmarks that give each part of the lap a memorable identity. */
function addLandmarks(scene: THREE.Scene): void {
  // Alien lake in the infield.
  const lakeGeo = new THREE.CircleGeometry(24, 32);
  lakeGeo.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(
    lakeGeo,
    new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  lake.position.set(-20, GROUND_Y + 0.08, 20);
  scene.add(lake);

  // Domed research station near the start straight.
  scene.add(instanced('dome', [{ x: 40, y: GROUND_Y, z: 25, rot: 0.3, scale: 3.6 }, { x: 66, y: GROUND_Y, z: 12, rot: 1, scale: 1.8 }], { '#242424': 0x2f6f9c, '#a8a8a8': 0xf0f3fa, '#787878': 0x9aa3c0, '#6c6c6c': 0x7a83a5 }));

  // Alien Monolith Obelisks with glowing cyan runes near western descent
  const monolithMat = new THREE.MeshLambertMaterial({ color: 0x180928 });
  const runeMat = new THREE.MeshBasicMaterial({ color: PALETTE.cyan });
  for (const [mx, mz, myRot] of [[-220, -10, 0.4], [-235, 25, -0.3], [-195, 30, 0.8]]) {
    const obelisk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 14, 2.4), monolithMat);
    obelisk.position.set(mx, GROUND_Y + 7, mz);
    obelisk.rotation.y = myRot;
    scene.add(obelisk);

    const runeBand = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.4, 2.5), runeMat);
    runeBand.position.set(mx, GROUND_Y + 8.5, mz);
    runeBand.rotation.y = myRot;
    scene.add(runeBand);
  }
}
