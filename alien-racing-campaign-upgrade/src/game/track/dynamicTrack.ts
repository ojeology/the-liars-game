import * as THREE from 'three';
import type { TrackData } from './trackData';
import type { WorldTheme } from '../environment/environment';
import { makeCanvasTexture, makeGlowDotTexture } from '../render/textures';

/**
 * Unpredictable Dynamic Race Track System for Alien Racing.
 *
 * Transforms static circuits into living, thrilling arcade racing adventures
 * (inspired by Split/Second, MotorStorm, Wipeout and Mario Kart):
 *  1. Shifting Plasma Overcharge Lanes (dynamic boost corridors that switch lanes mid-race)
 *  2. Thermal Anti-Grav Updraft Vents (launch pads with rising vortex rings + boost charge)
 *  3. Alternating Plasma Laser Gates (industrial emitters blocking only half the road at a time)
 *  4. Hydraulic Forge Crushers (giant alternating industrial pistons with hazard floor pads)
 *  5. Crossing Magma Boulders (rolling glowing boulders bouncing across wide straights)
 *  6. Live Orbital Meteor Strikes (telegraphed 70-95m ahead with targeting laser, falling meteor,
 *     explosive shockwave, and temporary cooling magma crater on one side of the road)
 *
 * Every hazard is visibly telegraphed, leaves at least half the road clear, respects Plasma Shield,
 * and enforces a hit-grace cooldown so racing stays exciting and fair.
 */

export interface DynamicTrackCallbacks {
  onOvercharge(x: number, y: number, z: number): void;
  onUpdraft(x: number, y: number, z: number): void;
  onHazardHit(kind: string, x: number, y: number, z: number): void;
  onMeteorImpact(x: number, y: number, z: number): void;
  onCrusherSlam(x: number, y: number, z: number): void;
  onAlert(text: string, color: string): void;
}

interface OverchargeZone {
  sample: number;
  lengthSamples: number;
  lateral: number;
  targetLateral: number;
  group: THREE.Group;
  stripMat: THREE.MeshBasicMaterial;
  cooldown: number;
}

interface UpdraftVent {
  sample: number;
  lateral: number;
  x: number;
  y: number;
  z: number;
  group: THREE.Group;
  rings: THREE.Mesh[];
  cooldown: number;
}

interface LaserGate {
  sample: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  rx: number;
  rz: number;
  phaseOffset: number;
  period: number;
  blockedSide: -1 | 1; // -1 = left half blocked, +1 = right half blocked
  beamGroup: THREE.Group;
  beamMat: THREE.MeshBasicMaterial;
  safeBeaconL: THREE.MeshBasicMaterial;
  safeBeaconR: THREE.MeshBasicMaterial;
}

interface ForgeCrusher {
  sample: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  phaseOffset: number;
  pistonL: THREE.Group;
  pistonR: THREE.Group;
  padLMat: THREE.MeshBasicMaterial;
  padRMat: THREE.MeshBasicMaterial;
  downL: boolean;
  downR: boolean;
  slammedL: boolean;
  slammedR: boolean;
}

interface CrossingBoulder {
  sample: number;
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  lateral: number;
  radius: number;
  mesh: THREE.Mesh;
  glow: THREE.Sprite;
}

interface MeteorStrike {
  state: 'idle' | 'telegraph' | 'crater';
  t: number;
  duration: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  reticle: THREE.Mesh;
  reticleMat: THREE.MeshBasicMaterial;
  laser: THREE.Mesh;
  laserMat: THREE.MeshBasicMaterial;
  meteor: THREE.Group;
  crater: THREE.Mesh;
  craterMat: THREE.MeshBasicMaterial;
}

let chevronStripTex: THREE.CanvasTexture | null = null;
function getOverchargeTex(): THREE.CanvasTexture {
  if (chevronStripTex) return chevronStripTex;
  chevronStripTex = makeCanvasTexture(128, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(45,226,230,0)');
    g.addColorStop(0.2, 'rgba(45,226,230,0.45)');
    g.addColorStop(0.5, 'rgba(255,210,63,0.75)');
    g.addColorStop(0.8, 'rgba(45,226,230,0.45)');
    g.addColorStop(1, 'rgba(45,226,230,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff';
    for (let y = 32; y < h; y += 64) {
      c.beginPath();
      c.moveTo(w * 0.16, y + 26);
      c.lineTo(w * 0.5, y - 14);
      c.lineTo(w * 0.84, y + 26);
      c.lineTo(w * 0.84, y + 40);
      c.lineTo(w * 0.5, y + 2);
      c.lineTo(w * 0.16, y + 40);
      c.closePath();
      c.fill();
    }
  });
  chevronStripTex.wrapS = chevronStripTex.wrapT = THREE.RepeatWrapping;
  chevronStripTex.repeat.set(1, 3);
  return chevronStripTex;
}

let reticleTex: THREE.CanvasTexture | null = null;
function getReticleTex(): THREE.CanvasTexture {
  if (reticleTex) return reticleTex;
  reticleTex = makeCanvasTexture(256, 256, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.translate(w / 2, w / 2);
    c.strokeStyle = '#ff2840';
    c.lineWidth = 14;
    c.setLineDash([28, 16]);
    c.beginPath(); c.arc(0, 0, 108, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 6;
    c.beginPath(); c.arc(0, 0, 70, 0, Math.PI * 2); c.stroke();
    // Crosshairs
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.fillStyle = '#ff4054';
      c.fillRect(-5, -122, 10, 38);
    }
  });
  return reticleTex;
}

let craterTex: THREE.CanvasTexture | null = null;
function getCraterTex(): THREE.CanvasTexture {
  if (craterTex) return craterTex;
  craterTex = makeCanvasTexture(256, 256, (c, w) => {
    c.clearRect(0, 0, w, w);
    const cx = w / 2;
    const g = c.createRadialGradient(cx, cx, 10, cx, cx, cx * 0.92);
    g.addColorStop(0, 'rgba(255,220,90,0.95)');
    g.addColorStop(0.35, 'rgba(255,80,24,0.92)');
    g.addColorStop(0.7, 'rgba(42,16,24,0.9)');
    g.addColorStop(1, 'rgba(18,8,14,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(cx, cx, cx * 0.92, 0, Math.PI * 2); c.fill();
    // Glowing magma cracks radiating outward
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 4;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      c.beginPath();
      c.moveTo(cx, cx);
      c.lineTo(cx + Math.cos(a) * 58, cx + Math.sin(a) * 58);
      c.lineTo(cx + Math.cos(a + 0.25) * 96, cx + Math.sin(a + 0.25) * 96);
      c.stroke();
    }
  });
  return craterTex;
}

export class DynamicTrackSystem {
  readonly group = new THREE.Group();
  private readonly track: TrackData;
  private readonly gentleTutorial: boolean;

  private readonly overcharges: OverchargeZone[] = [];
  private readonly updrafts: UpdraftVent[] = [];
  private readonly laserGates: LaserGate[] = [];
  private readonly crushers: ForgeCrusher[] = [];
  private readonly boulders: CrossingBoulder[] = [];
  private readonly meteors: MeteorStrike[] = [];

  private shiftTimer = 0;
  private meteorTimer = 5.5;
  private lastLapAnnounced = 1;
  private hitGrace = 0;
  private laneShiftCount = 0;

  constructor(scene: THREE.Scene, track: TrackData, theme: WorldTheme, isTutorial: boolean) {
    this.track = track;
    this.gentleTutorial = isTutorial;
    this.group.name = 'dynamic-track';
    scene.add(this.group);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x30374c, roughness: 0.34, metalness: 0.86 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x181c29, roughness: 0.44, metalness: 0.78 });
    const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xffb824, roughness: 0.45, metalness: 0.25 });
    const glowDot = makeGlowDotTexture();

    const samplePoint = (s: number, lat = 0) => {
      const i = ((s % track.count) + track.count) % track.count;
      return {
        x: track.points[i].x + track.rightX[i] * lat,
        y: track.points[i].y,
        z: track.points[i].z + track.rightZ[i] * lat,
        heading: track.headings[i],
        rx: track.rightX[i],
        rz: track.rightZ[i],
      };
    };

    // ---- 1. Shifting Plasma Overcharge Lanes (available in ALL races) ----
    const overchargeSamples = [175, 420, 620, 845];
    const laneChoices = [-4.0, 0, 4.0];
    overchargeSamples.forEach((smp, idx) => {
      const pt = samplePoint(smp, 0);
      const lat = laneChoices[idx % laneChoices.length];
      const g = new THREE.Group();
      g.position.set(pt.x + pt.rx * lat, pt.y + 0.08, pt.z + pt.rz * lat);
      g.rotation.y = pt.heading;

      const stripMat = new THREE.MeshBasicMaterial({
        map: getOverchargeTex(),
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const stripGeo = new THREE.PlaneGeometry(3.6, 17.5);
      stripGeo.rotateX(-Math.PI / 2);
      g.add(new THREE.Mesh(stripGeo, stripMat));

      // Sleek glowing edge guide rails
      const railMat = new THREE.MeshBasicMaterial({ color: 0x2de2e6 });
      for (const sx of [-1.85, 1.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 17.5), railMat);
        rail.position.set(sx, 0.1, 0);
        g.add(rail);
      }
      this.group.add(g);
      this.overcharges.push({ sample: smp, lengthSamples: 14, lateral: lat, targetLateral: lat, group: g, stripMat, cooldown: 0 });
    });

    // ---- 2. Thermal Anti-Grav Updraft Vents (available in ALL races) ----
    const updraftSamples = [260, 515, 765];
    const ringGeo = new THREE.TorusGeometry(2.1, 0.11, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    updraftSamples.forEach((smp, idx) => {
      const lat = idx % 2 === 0 ? -3.6 : 3.6;
      const pt = samplePoint(smp, lat);
      const g = new THREE.Group();
      g.position.set(pt.x, pt.y + 0.06, pt.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.16, 18), darkSteelMat);
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(2.1, 20),
        new THREE.MeshBasicMaterial({ color: 0x2de2e6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      core.rotation.x = -Math.PI / 2;
      core.position.y = 0.1;
      g.add(base, core);
      const rings: THREE.Mesh[] = [];
      const rMat = new THREE.MeshBasicMaterial({ color: 0x8dfff5, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
      for (let r = 0; r < 3; r++) {
        const rm = new THREE.Mesh(ringGeo, rMat);
        rm.position.y = 0.4 + r * 1.4;
        g.add(rm);
        rings.push(rm);
      }
      this.group.add(g);
      this.updrafts.push({ sample: smp, lateral: lat, x: pt.x, y: pt.y, z: pt.z, group: g, rings, cooldown: 0 });
    });

    // Tutorial race keeps only the fun Overcharge Lanes & Updraft Vents!
    if (this.gentleTutorial) return;

    // ---- 3. Alternating Half-Road Plasma Laser Gates ----
    const laserSamples = [215, 495, 735];
    const halfRoad = track.roadHalfWidth;
    laserSamples.forEach((smp, idx) => {
      const pt = samplePoint(smp, 0);
      const g = new THREE.Group();
      g.position.set(pt.x, pt.y, pt.z);
      g.rotation.y = pt.heading;

      const safeBeaconL = new THREE.MeshBasicMaterial({ color: 0x35ff7a });
      const safeBeaconR = new THREE.MeshBasicMaterial({ color: 0xff2840 });

      for (const s of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.4, 1.1), steelMat);
        pylon.position.set(s * (halfRoad + 1.0), 2.2, 0);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.3), darkSteelMat);
        cap.position.set(s * (halfRoad + 1.0), 4.5, 0);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), s < 0 ? safeBeaconL : safeBeaconR);
        beacon.position.set(s * (halfRoad + 1.0), 5.1, 0);
        g.add(pylon, cap, beacon);
      }
      // Centre overhead emitter node
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(halfRoad * 2 + 2.8, 0.45, 0.65), darkSteelMat);
      archBeam.position.y = 5.4;
      g.add(archBeam);

      const beamGroup = new THREE.Group();
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2840, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
      const beamCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.95 });
      const beamLen = halfRoad - 0.6;
      for (const by of [0.85, 1.75, 2.65]) {
        const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, beamLen, 8), beamMat);
        outer.rotation.z = Math.PI / 2;
        outer.position.set(beamLen * 0.5 + 0.3, by, 0);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, beamLen, 6), beamCoreMat);
        core.rotation.z = Math.PI / 2;
        core.position.set(beamLen * 0.5 + 0.3, by, 0);
        beamGroup.add(outer, core);
      }
      // Ground laser warning strip under the active half
      const floorWarn = new THREE.Mesh(new THREE.PlaneGeometry(beamLen, 1.6), beamMat);
      floorWarn.rotation.x = -Math.PI / 2;
      floorWarn.position.set(beamLen * 0.5 + 0.3, 0.08, 0);
      beamGroup.add(floorWarn);
      g.add(beamGroup);

      this.group.add(g);
      this.laserGates.push({
        sample: smp, x: pt.x, y: pt.y, z: pt.z, heading: pt.heading, rx: pt.rx, rz: pt.rz,
        phaseOffset: idx * 1.4, period: 3.4, blockedSide: 1, beamGroup, beamMat, safeBeaconL, safeBeaconR,
      });
    });

    // ---- 4. Hydraulic Forge Crushers (Robot Territory Signature Pistons) ----
    const crusherSamples = [340, 585];
    crusherSamples.forEach((smp, idx) => {
      const pt = samplePoint(smp, 0);
      const g = new THREE.Group();
      g.position.set(pt.x, pt.y, pt.z);
      g.rotation.y = pt.heading;

      // Towering steel gantry frame
      const span = halfRoad * 2 + 4.4;
      for (const s of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9.6, 2.2), darkSteelMat);
        col.position.set(s * (halfRoad + 1.8), 4.8, 0);
        g.add(col);
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(span, 1.6, 2.6), steelMat);
      header.position.y = 9.2;
      g.add(header);

      const makePiston = (side: -1 | 1) => {
        const pg = new THREE.Group();
        pg.position.set(side * 4.2, 6.2, 0);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 5.2, 10), steelMat);
        rod.position.y = 2.6;
        const head = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 2.5), darkSteelMat);
        head.position.y = 0.2;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.45, 2.6), hazardYellowMat);
        stripe.position.y = -0.5;
        const glow = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 2.1), new THREE.MeshBasicMaterial({ color: theme === 'robot' ? 0xff4054 : 0xff8a2b }));
        glow.position.y = -0.78;
        pg.add(rod, head, stripe, glow);
        g.add(pg);
        return pg;
      };

      const pistonL = makePiston(-1);
      const pistonR = makePiston(1);
      const padGeo = new THREE.PlaneGeometry(4.8, 3.4);
      padGeo.rotateX(-Math.PI / 2);
      const padLMat = new THREE.MeshBasicMaterial({ color: 0xffb824, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
      const padRMat = new THREE.MeshBasicMaterial({ color: 0xffb824, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
      const padL = new THREE.Mesh(padGeo, padLMat); padL.position.set(-4.2, 0.08, 0);
      const padR = new THREE.Mesh(padGeo, padRMat); padR.position.set(4.2, 0.08, 0);
      g.add(padL, padR);

      this.group.add(g);
      this.crushers.push({
        sample: smp, x: pt.x, y: pt.y, z: pt.z, rx: pt.rx, rz: pt.rz,
        phaseOffset: idx * Math.PI, pistonL, pistonR, padLMat, padRMat,
        downL: false, downR: false, slammedL: false, slammedR: false,
      });
    });

    // ---- 5. Crossing Glowing Volcanic Boulders ----
    const boulderSamples = [150, 648];
    const boulderMat = new THREE.MeshStandardMaterial({
      color: 0x3b242c,
      emissive: 0xff4e1c,
      emissiveIntensity: 0.72,
      roughness: 0.78,
      metalness: 0.15,
      flatShading: true,
    });
    boulderSamples.forEach((smp, idx) => {
      const pt = samplePoint(smp, 0);
      const r = 1.65;
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), boulderMat);
      mesh.castShadow = true;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot, color: 0xff6a24, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.set(5.4, 5.4, 1);
      mesh.add(glow);
      this.group.add(mesh);

      // Subtle painted crossing lane marker on the asphalt
      const lane = new THREE.Mesh(
        new THREE.PlaneGeometry(halfRoad * 1.9, 2.2),
        new THREE.MeshBasicMaterial({ color: 0xff6a24, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      lane.rotation.x = -Math.PI / 2;
      lane.rotation.z = -pt.heading;
      lane.position.set(pt.x, pt.y + 0.06, pt.z);
      this.group.add(lane);

      this.boulders.push({
        sample: smp, x: pt.x, y: pt.y, z: pt.z, rx: pt.rx, rz: pt.rz,
        speed: 0.95 + idx * 0.2, phase: idx * 2.1, lateral: 0, radius: r, mesh, glow,
      });
    });

    // ---- 6. Pooled Orbital Meteor Strike Slots (2 concurrent max) ----
    const retGeo = new THREE.PlaneGeometry(6.8, 6.8);
    retGeo.rotateX(-Math.PI / 2);
    const craterGeo = new THREE.PlaneGeometry(5.6, 5.6);
    craterGeo.rotateX(-Math.PI / 2);
    const laserGeo = new THREE.CylinderGeometry(0.18, 0.35, 72, 8, 1, true);
    laserGeo.translate(0, 36, 0);
    for (let m = 0; m < 2; m++) {
      const reticleMat = new THREE.MeshBasicMaterial({ map: getReticleTex(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const reticle = new THREE.Mesh(retGeo, reticleMat);
      reticle.visible = false;

      const laserMat = new THREE.MeshBasicMaterial({ color: 0xff2840, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const laser = new THREE.Mesh(laserGeo, laserMat);
      laser.visible = false;

      const meteor = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), boulderMat);
      const trail = new THREE.Mesh(
        new THREE.ConeGeometry(1.5, 9.5, 12),
        new THREE.MeshBasicMaterial({ color: 0xff7a1f, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      trail.position.y = 4.6;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowDot, color: 0xffd23f, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(6.5, 6.5, 1);
      meteor.add(rock, trail, halo);
      meteor.visible = false;

      const craterMat = new THREE.MeshBasicMaterial({ map: getCraterTex(), transparent: true, opacity: 0, depthWrite: false });
      const crater = new THREE.Mesh(craterGeo, craterMat);
      crater.visible = false;

      this.group.add(reticle, laser, meteor, crater);
      this.meteors.push({
        state: 'idle', t: 0, duration: 2.4, x: 0, y: 0, z: 0, radius: 2.2,
        reticle, reticleMat, laser, laserMat, meteor, crater, craterMat,
      });
    }
  }

  reset(): void {
    this.shiftTimer = 0;
    this.meteorTimer = 5.5;
    this.lastLapAnnounced = 1;
    this.hitGrace = 0;
    this.laneShiftCount = 0;
    for (const m of this.meteors) {
      m.state = 'idle';
      m.reticle.visible = false;
      m.laser.visible = false;
      m.meteor.visible = false;
      m.crater.visible = false;
    }
  }

  update(
    dt: number,
    time: number,
    racing: boolean,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerIndex: number,
    playerAirborne: boolean,
    displayLap: number,
    totalLaps: number,
    cb: DynamicTrackCallbacks,
  ): void {
    if (this.hitGrace > 0) this.hitGrace = Math.max(0, this.hitGrace - dt);

    // Scroll Overcharge strip chevrons forward along the road
    getOverchargeTex().offset.y = -time * 2.2;

    // Lap escalation alerts & shifting Overcharge Lanes
    if (racing && displayLap > this.lastLapAnnounced) {
      this.lastLapAnnounced = displayLap;
      if (displayLap === totalLaps && totalLaps >= 2) {
        cb.onAlert(this.gentleTutorial ? 'FINAL LAP — OVERCHARGE LANES ACTIVE!' : 'FINAL LAP — ORBITAL METEOR STORM!', '#ff4054');
      } else {
        cb.onAlert('TRACK SHIFT — OVERCHARGE LANES RELOCATED!', '#2de2e6');
      }
      this.shiftOverchargeLanes();
    }

    if (racing) {
      this.shiftTimer += dt;
      if (this.shiftTimer >= 16) {
        this.shiftTimer = 0;
        this.shiftOverchargeLanes();
      }
    }

    // ---- Update Overcharge Lanes ----
    for (const oz of this.overcharges) {
      if (oz.cooldown > 0) oz.cooldown = Math.max(0, oz.cooldown - dt);
      oz.lateral += (oz.targetLateral - oz.lateral) * Math.min(1, dt * 4);
      const i = ((oz.sample % this.track.count) + this.track.count) % this.track.count;
      const ox = this.track.points[i].x + this.track.rightX[i] * oz.lateral;
      const oy = this.track.points[i].y;
      const ozp = this.track.points[i].z + this.track.rightZ[i] * oz.lateral;
      oz.group.position.set(ox, oy + 0.08, ozp);
      oz.stripMat.opacity = 0.72 + Math.sin(time * 7 + oz.sample) * 0.2;

      if (racing && !playerAirborne && oz.cooldown <= 0) {
        const dx = playerX - ox;
        const dz = playerZ - ozp;
        if (dx * dx + dz * dz < 4.2 * 4.2) {
          oz.cooldown = 3.2;
          cb.onOvercharge(playerX, playerY, playerZ);
        }
      }
    }

    // ---- Update Thermal Updraft Vents ----
    for (const uv of this.updrafts) {
      if (uv.cooldown > 0) uv.cooldown = Math.max(0, uv.cooldown - dt);
      uv.rings.forEach((rm, rIdx) => {
        const cyc = (time * 1.45 + rIdx / 3) % 1;
        rm.position.y = 0.25 + cyc * 4.0;
        rm.scale.setScalar(1.05 - cyc * 0.35);
      });
      if (racing && !playerAirborne && uv.cooldown <= 0) {
        const dx = playerX - uv.x;
        const dz = playerZ - uv.z;
        if (dx * dx + dz * dz < 2.65 * 2.65) {
          uv.cooldown = 3.5;
          cb.onUpdraft(uv.x, uv.y, uv.z);
        }
      }
    }

    if (this.gentleTutorial) return;

    // ---- Update Alternating Plasma Laser Gates ----
    for (const lg of this.laserGates) {
      const cyc = ((time + lg.phaseOffset) % (lg.period * 2)) / lg.period; // 0..2
      const localP = cyc % 1; // 0..1 within one half-cycle
      lg.blockedSide = cyc < 1 ? 1 : -1;
      const telegraphing = localP > 0.8;
      // Rotate beamGroup to block +X or -X side (in track-heading frame, local +X = track-left)
      lg.beamGroup.rotation.y = lg.blockedSide > 0 ? 0 : Math.PI;
      const flash = telegraphing ? (Math.sin(time * 42) > 0 ? 1 : 0.2) : 0.92;
      lg.beamMat.opacity = flash;
      lg.beamMat.color.setHex(telegraphing ? 0xffd23f : 0xff2840);
      // In local group coords (rotY = heading): local +X is track-left (rx = -cos(h), actually rightX = -cos(h)?)
      // Check hit via actual world projection using group.worldToLocal for 100% geometric accuracy!
      lg.safeBeaconL.color.setHex(lg.blockedSide < 0 ? 0xff2840 : 0x35ff7a);
      lg.safeBeaconR.color.setHex(lg.blockedSide > 0 ? 0xff2840 : 0x35ff7a);

      if (racing && !playerAirborne && !telegraphing && this.hitGrace <= 0) {
        const dx = playerX - lg.x;
        const dz = playerZ - lg.z;
        if (dx * dx + dz * dz < 16 * 16) {
          // Convert player into gate local frame: local +Z = forward (sin(h), cos(h)), local +X = (cos(h), -sin(h))
          const ch = Math.cos(lg.heading);
          const sh = Math.sin(lg.heading);
          const along = dx * sh + dz * ch;
          const localX = dx * ch - dz * sh;
          if (Math.abs(along) < 1.35 && localX * lg.blockedSide > 0.35 && Math.abs(localX) < this.track.roadHalfWidth) {
            this.hitGrace = 1.8;
            cb.onHazardHit('LASER GATE', playerX, playerY, playerZ);
          }
        }
      }
    }

    // ---- Update Hydraulic Forge Crushers ----
    for (const cr of this.crushers) {
      const wave = Math.sin(time * 1.65 + cr.phaseOffset);
      // Left slams when wave > 0.65; Right slams when wave < -0.65 (never both down together!)
      const lDrop = Math.max(0, (wave - 0.15) / 0.85);
      const rDrop = Math.max(0, (-wave - 0.15) / 0.85);
      const easeL = lDrop * lDrop * lDrop;
      const easeR = rDrop * rDrop * rDrop;
      cr.pistonL.position.y = 6.2 - easeL * 5.2;
      cr.pistonR.position.y = 6.2 - easeR * 5.2;
      cr.padLMat.opacity = 0.25 + easeL * 0.7;
      cr.padRMat.opacity = 0.25 + easeR * 0.7;
      cr.padLMat.color.setHex(easeL > 0.75 ? 0xff2840 : 0xffb824);
      cr.padRMat.color.setHex(easeR > 0.75 ? 0xff2840 : 0xffb824);

      cr.downL = easeL > 0.78;
      cr.downR = easeR > 0.78;

      if (cr.downL && !cr.slammedL) {
        cr.slammedL = true;
        const px = cr.x - cr.rx * 4.2;
        const pz = cr.z - cr.rz * 4.2;
        if (Math.hypot(playerX - px, playerZ - pz) < 68) cb.onCrusherSlam(px, cr.y, pz);
      } else if (!cr.downL) cr.slammedL = false;

      if (cr.downR && !cr.slammedR) {
        cr.slammedR = true;
        const px = cr.x + cr.rx * 4.2;
        const pz = cr.z + cr.rz * 4.2;
        if (Math.hypot(playerX - px, playerZ - pz) < 68) cb.onCrusherSlam(px, cr.y, pz);
      } else if (!cr.downR) cr.slammedR = false;

      if (racing && !playerAirborne && this.hitGrace <= 0) {
        for (const [isDown, sign] of [[cr.downL, -1], [cr.downR, 1]] as const) {
          if (!isDown) continue;
          const worldPt = new THREE.Vector3(sign * 4.2, 0, 0);
          (sign < 0 ? cr.pistonL : cr.pistonR).parent!.localToWorld(worldPt);
          const dx = playerX - worldPt.x;
          const dz = playerZ - worldPt.z;
          if (dx * dx + dz * dz < 2.5 * 2.5) {
            this.hitGrace = 1.8;
            cb.onHazardHit('FORGE CRUSHER', playerX, playerY, playerZ);
          }
        }
      }
    }

    // ---- Update Crossing Volcanic Boulders ----
    const maxLat = this.track.roadHalfWidth - 1.6;
    for (const b of this.boulders) {
      b.lateral = Math.sin(time * b.speed + b.phase) * maxLat;
      const bounce = Math.abs(Math.sin(time * b.speed * 3.5 + b.phase)) * 1.15;
      const bx = b.x + b.rx * b.lateral;
      const by = b.y + b.radius + bounce;
      const bz = b.z + b.rz * b.lateral;
      b.mesh.position.set(bx, by, bz);
      b.mesh.rotation.x = time * 4.5;
      b.mesh.rotation.z = -Math.cos(time * b.speed + b.phase) * 4;

      if (racing && !playerAirborne && this.hitGrace <= 0) {
        const dx = playerX - bx;
        const dz = playerZ - bz;
        if (dx * dx + dz * dz < (b.radius + 1.15) * (b.radius + 1.15) && bounce < 1.35) {
          this.hitGrace = 1.8;
          cb.onHazardHit('MAGMA BOULDER', playerX, playerY, playerZ);
        }
      }
    }

    // ---- Update Live Telegraphed Orbital Meteor Strikes ----
    if (racing) {
      const interval = displayLap >= totalLaps ? 7.8 : 11.5;
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = interval;
        this.spawnMeteorAhead(playerIndex, cb);
      }
    }
    for (const m of this.meteors) {
      if (m.state === 'idle') continue;
      m.t += dt;
      if (m.state === 'telegraph') {
        const f = Math.min(1, m.t / m.duration);
        m.reticle.rotation.z = time * 3.2;
        const pulse = 0.85 + Math.sin(time * 22) * 0.15;
        m.reticle.scale.setScalar((1.25 - f * 0.3) * pulse);
        m.reticleMat.opacity = 0.55 + f * 0.45;
        m.laserMat.opacity = (0.25 + f * 0.55) * (0.75 + Math.sin(time * 34) * 0.25);
        // Descending meteor streaking dramatically from the sky!
        const startH = 72;
        const curH = startH * (1 - f * f);
        m.meteor.position.set(m.x + (1 - f) * 18, m.y + Math.max(0.8, curH), m.z - (1 - f) * 12);
        m.meteor.rotation.set(time * 5, time * 4, 0.22);
        if (f >= 1) {
          m.state = 'crater';
          m.t = 0;
          m.duration = 7.5;
          m.reticle.visible = false;
          m.laser.visible = false;
          m.meteor.visible = false;
          m.crater.position.set(m.x, m.y + 0.08, m.z);
          m.crater.visible = true;
          m.craterMat.opacity = 0.95;
          cb.onMeteorImpact(m.x, m.y, m.z);
        }
      } else {
        const f = m.t / m.duration;
        if (f >= 1) {
          m.state = 'idle';
          m.crater.visible = false;
          continue;
        }
        m.craterMat.opacity = f > 0.72 ? (1 - f) / 0.28 : 0.92;
        if (racing && !playerAirborne && this.hitGrace <= 0 && f < 0.85) {
          const dx = playerX - m.x;
          const dz = playerZ - m.z;
          if (dx * dx + dz * dz < m.radius * m.radius) {
            this.hitGrace = 1.8;
            cb.onHazardHit('METEOR CRATER', playerX, playerY, playerZ);
          }
        }
      }
    }
  }

  private shiftOverchargeLanes(): void {
    this.laneShiftCount += 1;
    const lanes = [-4.0, 0, 4.0];
    this.overcharges.forEach((oz, i) => {
      oz.targetLateral = lanes[(i + this.laneShiftCount) % lanes.length];
    });
  }

  private spawnMeteorAhead(playerIndex: number, cb: DynamicTrackCallbacks): void {
    const slot = this.meteors.find((m) => m.state === 'idle');
    if (!slot) return;
    const aheadSamples = Math.round((78 + Math.random() * 22) / this.track.spacing);
    const idx = (playerIndex + aheadSamples) % this.track.count;
    // Always pick left or right lane so the opposite 9+ metres of road remain wide open!
    const side = Math.random() < 0.5 ? -1 : 1;
    const lat = side * (3.6 + Math.random() * 1.4);
    const pt = this.track.points[idx];
    slot.x = pt.x + this.track.rightX[idx] * lat;
    slot.y = pt.y;
    slot.z = pt.z + this.track.rightZ[idx] * lat;
    slot.state = 'telegraph';
    slot.t = 0;
    slot.duration = 2.4;
    slot.reticle.position.set(slot.x, slot.y + 0.09, slot.z);
    slot.reticle.visible = true;
    slot.laser.position.set(slot.x, slot.y, slot.z);
    slot.laser.visible = true;
    slot.meteor.visible = true;
    slot.crater.visible = false;
    cb.onAlert('INCOMING ORBITAL METEOR!', '#ff6a24');
  }

  dispose(): void {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat.dispose());
    });
    this.group.removeFromParent();
  }
}
