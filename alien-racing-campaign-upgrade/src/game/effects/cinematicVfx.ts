import * as THREE from 'three';

/**
 * Pooled 3D cinematic VFX system for Alien Racing power-ups & dynamic track impacts.
 *
 * Designed for mobile-safe draw calls (all geometries & pools pre-allocated once per race)
 * while delivering blockbuster arcade racing spectacle:
 * - Expanding 3D geodesic energy domes + vertical light pillars (Earth Shockwave, EMP Nova, Meteors)
 * - Jagged 3D lightning bolt arcs (EMP Nova chains, Volt Surge, Body Swap quantum tethers)
 * - Twin-core plasma laser beams (Shrink Ray, Energy Blast / Double Strike tactical sights)
 * - Spinning quantum wormhole portals (Body Swap & UFO Abduction)
 * - Velocity-aligned Mach-cone sonic rings (Nitro Boost, Volt Surge, Plasma Overcharge Lanes)
 * - Anti-gravity levitation ring stacks (Gravity Flip)
 * - Tumbling 3D glowing debris / tectonic rock shards with gravity
 */

interface DomeItem {
  group: THREE.Group;
  shellMat: THREE.MeshBasicMaterial;
  wireMat: THREE.MeshBasicMaterial;
  pillarMat: THREE.MeshBasicMaterial;
  t: number;
  duration: number;
  maxR: number;
}

interface BoltItem {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  t: number;
  duration: number;
  a: THREE.Vector3;
  b: THREE.Vector3;
  jitter: number;
}

interface BeamItem {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  t: number;
  duration: number;
  baseRadius: number;
}

interface PortalItem {
  group: THREE.Group;
  ringA: THREE.Mesh;
  ringB: THREE.Mesh;
  matA: THREE.MeshBasicMaterial;
  matB: THREE.MeshBasicMaterial;
  colMat: THREE.MeshBasicMaterial;
  t: number;
  duration: number;
}

interface MachItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  duration: number;
  vx: number;
  vz: number;
}

interface VortexItem {
  group: THREE.Group;
  rings: THREE.Mesh[];
  mat: THREE.MeshBasicMaterial;
  t: number;
  duration: number;
}

interface ShardItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  t: number;
  duration: number;
  groundY: number;
}

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _perpA = new THREE.Vector3();
const _perpB = new THREE.Vector3();

export class CinematicVfx {
  private readonly domes: DomeItem[] = [];
  private domeIdx = 0;

  private readonly bolts: BoltItem[] = [];
  private boltIdx = 0;

  private readonly beams: BeamItem[] = [];
  private beamIdx = 0;

  private readonly portals: PortalItem[] = [];
  private portalIdx = 0;

  private readonly machs: MachItem[] = [];
  private machIdx = 0;

  private readonly vortices: VortexItem[] = [];
  private vortexIdx = 0;

  private readonly shards: ShardItem[] = [];
  private shardIdx = 0;

  private readonly root = new THREE.Group();

  constructor(scene: THREE.Scene) {
    this.root.name = 'cinematic-vfx';
    scene.add(this.root);

    // 1. Expanding geodesic energy domes + vertical beacon pillars
    const domeGeo = new THREE.IcosahedronGeometry(1, 2);
    const pillarGeo = new THREE.CylinderGeometry(0.45, 1.3, 18, 12, 1, true);
    pillarGeo.translate(0, 9, 0);
    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      // Front faces only: when the dome expands past the camera it must not wash the whole screen.
      const shellMat = new THREE.MeshBasicMaterial({
        color: 0xffd23f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
      });
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0x2de2e6, transparent: true, opacity: 0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const pillarMat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const shell = new THREE.Mesh(domeGeo, shellMat);
      const wire = new THREE.Mesh(domeGeo, wireMat);
      wire.scale.setScalar(1.03);
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      group.add(shell, wire, pillar);
      group.visible = false;
      this.root.add(group);
      this.domes.push({ group, shellMat, wireMat, pillarMat, t: 99, duration: 0.8, maxR: 16 });
    }

    // 2. Jagged 3D lightning bolt pool
    const BOLT_SEGS = 11;
    for (let i = 0; i < 10; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BOLT_SEGS + 1) * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color: 0x59f3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.root.add(line);
      this.bolts.push({ line, mat, t: 99, duration: 0.4, a: new THREE.Vector3(), b: new THREE.Vector3(), jitter: 1.2 });
    }

    // 3. Twin-core plasma beams
    const beamOuterGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    const beamCoreGeo = new THREE.CylinderGeometry(0.4, 0.4, 1, 8, 1, true);
    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      group.add(new THREE.Mesh(beamOuterGeo, outerMat), new THREE.Mesh(beamCoreGeo, coreMat));
      group.visible = false;
      this.root.add(group);
      this.beams.push({ group, outerMat, coreMat, t: 99, duration: 0.5, baseRadius: 0.4 });
    }

    // 4. Quantum wormhole portals
    const pRingGeo = new THREE.TorusGeometry(2.6, 0.22, 8, 28);
    const pColGeo = new THREE.CylinderGeometry(2.2, 2.6, 16, 16, 1, true);
    pColGeo.translate(0, 8, 0);
    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      const matA = new THREE.MeshBasicMaterial({ color: 0x2de2e6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const matB = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const colMat = new THREE.MeshBasicMaterial({ color: 0x2de2e6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ringA = new THREE.Mesh(pRingGeo, matA);
      ringA.rotation.x = Math.PI / 2;
      ringA.position.y = 0.6;
      const ringB = new THREE.Mesh(pRingGeo, matB);
      ringB.scale.setScalar(0.75);
      ringB.position.y = 2.4;
      const col = new THREE.Mesh(pColGeo, colMat);
      group.add(ringA, ringB, col);
      group.visible = false;
      this.root.add(group);
      this.portals.push({ group, ringA, ringB, matA, matB, colMat, t: 99, duration: 0.85 });
    }

    // 5. Sonic Mach-cone boost rings
    const machGeo = new THREE.TorusGeometry(1.75, 0.14, 8, 28);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x2de2e6, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const mesh = new THREE.Mesh(machGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.machs.push({ mesh, mat, t: 99, duration: 0.45, vx: 0, vz: 0 });
    }

    // 6. Anti-gravity levitation vortices
    const vRingGeo = new THREE.TorusGeometry(1.9, 0.09, 6, 24);
    vRingGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xc86bff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const rings: THREE.Mesh[] = [];
      for (let r = 0; r < 3; r++) {
        const rm = new THREE.Mesh(vRingGeo, mat);
        rm.position.y = r * 1.4;
        group.add(rm);
        rings.push(rm);
      }
      group.visible = false;
      this.root.add(group);
      this.vortices.push({ group, rings, mat, t: 99, duration: 1.4 });
    }

    // 7. Tumbling 3D physical explosion / tectonic debris shards
    const shardGeo = new THREE.DodecahedronGeometry(0.32, 0);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffb02e, emissive: 0xff6a14, emissiveIntensity: 0.9, roughness: 0.45, metalness: 0.3 });
      const mesh = new THREE.Mesh(shardGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.shards.push({ mesh, mat, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, t: 99, duration: 1.1, groundY: 0 });
    }
  }

  /** Expanding 3D energy dome + wireframe cage + skyward light pillar. */
  spawnDome(x: number, y: number, z: number, color: number, wireColor: number, maxRadius = 22, duration = 0.85): void {
    const it = this.domes[this.domeIdx];
    this.domeIdx = (this.domeIdx + 1) % this.domes.length;
    it.t = 0;
    it.duration = duration;
    it.maxR = maxRadius;
    it.shellMat.color.setHex(color);
    it.wireMat.color.setHex(wireColor);
    it.pillarMat.color.setHex(color);
    it.group.position.set(x, y, z);
    it.group.scale.setScalar(0.5);
    it.group.visible = true;
  }

  /** Jagged 3D lightning bolt snapping between two points in world space. */
  spawnLightning(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color = 0x59f3ff, duration = 0.42, jitter = 1.35): void {
    const it = this.bolts[this.boltIdx];
    this.boltIdx = (this.boltIdx + 1) % this.bolts.length;
    it.t = 0;
    it.duration = duration;
    it.a.set(x1, y1, z1);
    it.b.set(x2, y2, z2);
    it.jitter = jitter;
    it.mat.color.setHex(color);
    it.mat.opacity = 1;
    this.writeBolt(it);
    it.line.visible = true;
  }

  private writeBolt(it: BoltItem): void {
    const pos = it.line.geometry.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    _dir.subVectors(it.b, it.a);
    const len = _dir.length() || 1;
    _dir.divideScalar(len);
    _perpA.set(-_dir.z, 0.25, _dir.x).normalize();
    _perpB.crossVectors(_dir, _perpA).normalize();
    const amp = Math.min(it.jitter, len * 0.12);
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1);
      const env = Math.sin(f * Math.PI);
      const j1 = (Math.random() - 0.5) * 2 * amp * env;
      const j2 = (Math.random() - 0.5) * 2 * amp * env;
      pos.setXYZ(
        i,
        it.a.x + (it.b.x - it.a.x) * f + _perpA.x * j1 + _perpB.x * j2,
        it.a.y + (it.b.y - it.a.y) * f + _perpA.y * j1 + _perpB.y * j2,
        it.a.z + (it.b.z - it.a.z) * f + _perpA.z * j1 + _perpB.z * j2,
      );
    }
    pos.needsUpdate = true;
  }

  /** Glowing twin-core plasma laser beam from A to B. */
  spawnBeam(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color = 0xff4fd8, radius = 0.42, duration = 0.55): void {
    const it = this.beams[this.beamIdx];
    this.beamIdx = (this.beamIdx + 1) % this.beams.length;
    it.t = 0;
    it.duration = duration;
    it.baseRadius = radius;
    it.outerMat.color.setHex(color);
    it.coreMat.color.setHex(0xffffff);
    _mid.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
    _dir.set(x2 - x1, y2 - y1, z2 - z1);
    const len = Math.max(0.2, _dir.length());
    _dir.divideScalar(len);
    it.group.position.copy(_mid);
    it.group.quaternion.setFromUnitVectors(_up, _dir);
    it.group.scale.set(radius, len, radius);
    it.group.visible = true;
  }

  /** Spinning quantum wormhole portal + vertical warp column. */
  spawnPortal(x: number, y: number, z: number, color = 0x2de2e6, accentColor = 0xffd23f, duration = 0.9): void {
    const it = this.portals[this.portalIdx];
    this.portalIdx = (this.portalIdx + 1) % this.portals.length;
    it.t = 0;
    it.duration = duration;
    it.matA.color.setHex(color);
    it.matB.color.setHex(accentColor);
    it.colMat.color.setHex(color);
    it.group.position.set(x, y, z);
    it.group.scale.setScalar(1);
    it.group.visible = true;
  }

  /** Sustained high-energy plasma lance from the Boss Dreadnought's shoulder weapon pods. */
  spawnTitanBeam(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color = 0xff2840, duration = 0.85): void {
    this.spawnBeam(x1, y1, z1, x2, y2, z2, color, 0.62, duration);
    this.spawnBeam(x1, y1 + 0.35, z1, x2, y2 + 0.35, z2, 0xffd23f, 0.22, duration * 0.8);
    this.spawnLightning(x1, y1, z1, x2, y2, z2, 0xff4054, duration * 0.7, 2.2);
  }

  /** Velocity-aligned sonic Mach-cone ring popping around a boosting kart. */
  spawnMachRing(x: number, y: number, z: number, heading: number, color = 0x2de2e6, duration = 0.45): void {
    const it = this.machs[this.machIdx];
    this.machIdx = (this.machIdx + 1) % this.machs.length;
    it.t = 0;
    it.duration = duration;
    it.mat.color.setHex(color);
    it.mesh.position.set(x, y + 1.0, z);
    it.mesh.rotation.set(0, heading, 0);
    it.mesh.scale.setScalar(0.7);
    it.vx = Math.sin(heading) * 14;
    it.vz = Math.cos(heading) * 14;
    it.mesh.visible = true;
  }

  /** Rising stack of anti-gravity levitation rings under a Gravity-Flipped kart. */
  spawnGravityVortex(x: number, y: number, z: number, color = 0xc86bff, duration = 1.6): void {
    const it = this.vortices[this.vortexIdx];
    this.vortexIdx = (this.vortexIdx + 1) % this.vortices.length;
    it.t = 0;
    it.duration = duration;
    it.mat.color.setHex(color);
    it.group.position.set(x, y, z);
    it.group.visible = true;
  }

  /** Launches tumbling 3D glowing rock/energy shards upward with gravity & bounce. */
  spawnDebris(x: number, y: number, z: number, color: number, count = 12, speed = 15): void {
    const n = Math.min(count, this.shards.length);
    for (let k = 0; k < n; k++) {
      const it = this.shards[this.shardIdx];
      this.shardIdx = (this.shardIdx + 1) % this.shards.length;
      const ang = (k / n) * Math.PI * 2 + Math.random() * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.75);
      it.t = 0;
      it.duration = 0.75 + Math.random() * 0.55;
      it.groundY = y + 0.2;
      it.vx = Math.cos(ang) * spd;
      it.vy = speed * (0.55 + Math.random() * 0.65);
      it.vz = Math.sin(ang) * spd;
      it.rx = (Math.random() - 0.5) * 14;
      it.ry = (Math.random() - 0.5) * 14;
      it.mat.color.setHex(color);
      it.mat.emissive.setHex(color);
      it.mesh.position.set(x + Math.cos(ang) * 0.8, y + 0.5, z + Math.sin(ang) * 0.8);
      const sc = 0.65 + Math.random() * 1.1;
      it.mesh.scale.set(sc, sc * 0.75, sc * 1.2);
      it.mesh.visible = true;
    }
  }

  update(dt: number): void {
    // 1. Domes
    for (const d of this.domes) {
      if (!d.group.visible) continue;
      d.t += dt;
      const f = d.t / d.duration;
      if (f >= 1) { d.group.visible = false; continue; }
      const ease = 1 - Math.pow(1 - f, 3);
      const r = 1.2 + (d.maxR - 1.2) * ease;
      d.group.scale.set(r, r * 0.68, r);
      d.group.rotation.y += dt * 1.4;
      const fade = 1 - f;
      d.shellMat.opacity = fade * fade * 0.16;
      d.wireMat.opacity = fade * 0.5;
      d.pillarMat.opacity = Math.max(0, (1 - f * 1.6)) * 0.4;
    }

    // 2. Lightning bolts (re-jagged each frame for electric crackle!)
    for (const b of this.bolts) {
      if (!b.line.visible) continue;
      b.t += dt;
      const f = b.t / b.duration;
      if (f >= 1) { b.line.visible = false; continue; }
      this.writeBolt(b);
      b.mat.opacity = (1 - f) * (0.7 + Math.random() * 0.3);
    }

    // 3. Beams
    for (const b of this.beams) {
      if (!b.group.visible) continue;
      b.t += dt;
      const f = b.t / b.duration;
      if (f >= 1) { b.group.visible = false; continue; }
      const fade = 1 - f;
      const pulse = b.baseRadius * (0.65 + fade * 0.85 + Math.sin(b.t * 48) * 0.12);
      b.group.scale.x = pulse;
      b.group.scale.z = pulse;
      b.outerMat.opacity = fade * 0.68;
      b.coreMat.opacity = fade * 0.95;
    }

    // 4. Portals
    for (const p of this.portals) {
      if (!p.group.visible) continue;
      p.t += dt;
      const f = p.t / p.duration;
      if (f >= 1) { p.group.visible = false; continue; }
      const env = Math.sin(f * Math.PI);
      p.ringA.rotation.z += dt * 7;
      p.ringB.rotation.y += dt * 9;
      p.ringB.rotation.x = Math.PI / 2 + Math.sin(p.t * 8) * 0.45;
      p.group.scale.setScalar(0.55 + env * 0.75);
      p.matA.opacity = env * 0.95;
      p.matB.opacity = env * 0.85;
      p.colMat.opacity = env * 0.36;
    }

    // 5. Mach rings
    for (const m of this.machs) {
      if (!m.mesh.visible) continue;
      m.t += dt;
      const f = m.t / m.duration;
      if (f >= 1) { m.mesh.visible = false; continue; }
      const ease = 1 - (1 - f) * (1 - f);
      m.mesh.position.x += m.vx * dt * (1 - f);
      m.mesh.position.z += m.vz * dt * (1 - f);
      m.mesh.scale.setScalar(0.75 + ease * 2.5);
      m.mat.opacity = (1 - f) * 0.92;
    }

    // 6. Anti-gravity vortices
    for (const v of this.vortices) {
      if (!v.group.visible) continue;
      v.t += dt;
      const f = v.t / v.duration;
      if (f >= 1) { v.group.visible = false; continue; }
      const env = Math.sin(f * Math.PI);
      v.mat.opacity = env * 0.85;
      v.rings.forEach((rm, idx) => {
        const cyc = (v.t * 1.4 + idx / 3) % 1;
        rm.position.y = cyc * 4.5;
        rm.scale.setScalar(1.15 - cyc * 0.45);
        rm.rotation.z = v.t * (idx % 2 ? 4 : -4);
      });
    }

    // 7. Physical debris shards
    for (const s of this.shards) {
      if (!s.mesh.visible) continue;
      s.t += dt;
      const f = s.t / s.duration;
      if (f >= 1) { s.mesh.visible = false; continue; }
      s.vy -= 30 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      if (s.mesh.position.y < s.groundY) {
        s.mesh.position.y = s.groundY;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.78;
        s.vz *= 0.78;
      }
      s.mesh.rotation.x += s.rx * dt;
      s.mesh.rotation.y += s.ry * dt;
      if (f > 0.65) {
        const shrink = (1 - f) / 0.35;
        s.mesh.scale.setScalar(Math.max(0.01, shrink));
      }
    }
  }

  clear(): void {
    for (const d of this.domes) { d.group.visible = false; d.t = 99; }
    for (const b of this.bolts) { b.line.visible = false; b.t = 99; }
    for (const b of this.beams) { b.group.visible = false; b.t = 99; }
    for (const p of this.portals) { p.group.visible = false; p.t = 99; }
    for (const m of this.machs) { m.mesh.visible = false; m.t = 99; }
    for (const v of this.vortices) { v.group.visible = false; v.t = 99; }
    for (const s of this.shards) { s.mesh.visible = false; s.t = 99; }
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mat) => mat.dispose());
    });
    this.root.removeFromParent();
  }
}
