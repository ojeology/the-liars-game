/**
 * Dynamic environmental track events, one signature hazard per world.
 *
 * Fairness contract (all of it is enforced here, and asserted in tests):
 *  1. Every hazard is TELEGRAPHED. A glowing warning zone appears `warnSeconds` before
 *     the hazard becomes dangerous, with beacon posts and a HUD banner.
 *  2. Every hazard leaves a SAFE LANE. A zone always covers one lateral half of the road,
 *     never the full width, so a driver who reacts can always get through.
 *  3. Zones are placed far enough apart that a single hazard cannot cover the whole
 *     corner exit + entry.
 *  4. Nothing is random per frame: a deterministic schedule drives the events, so the
 *     same race always plays the same way and automated tests can reproduce it.
 *
 * The director owns its own (small, pooled) visuals; GameWorld only asks it questions.
 */
import * as THREE from 'three';
import type { TrackData } from '../track/trackData';
import type { TrackEventKind } from '../campaign/worldData';
import { WORLD_EVENTS } from '../campaign/worldData';
import { makeGlowDotTexture } from '../render/textures';

export interface HazardZone {
  id: number;
  /** Centreline sample of the zone. */
  sample: number;
  /** Half length of the zone along the road, in samples. */
  spanSamples: number;
  /** Side of the road the hazard covers (+1 = track-right, -1 = track-left). */
  side: 1 | -1;
  /** 0..1 width of the covered lane (never spans the whole road). */
  coverage: number;
  phase: 'warning' | 'active' | 'done';
  timer: number;
  /** True when the zone has been triggered at least once (prevents double hits). */
  fired: boolean;
}

export interface EventHudState {
  kind: TrackEventKind;
  name: string;
  /** Seconds until the next hazard becomes active (null = nothing scheduled). */
  warnIn: number | null;
  /** True while the player is inside an active hazard. */
  inHazard: boolean;
  /** True while the player is inside a warning zone (about to be dangerous). */
  warned: boolean;
  activeCount: number;
  color: number;
}

const ZONE_SPAN = 26;
const CYCLE_SECONDS = 9;
const MAX_ZONES = 3;

export class TrackEventDirector {
  readonly kind: TrackEventKind;
  private readonly track: TrackData;
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly zones: HazardZone[] = [];
  private zoneSeq = 0;
  private schedule = 3.5;
  private clock = 0;
  private nextSample = 300;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly hazardMat: THREE.MeshBasicMaterial;
  private readonly beacons: THREE.Mesh[] = [];
  private readonly hazardPool: THREE.Mesh[] = [];
  /** Zone patches keep their own material instance so each one can pulse independently. */
  private readonly patchMats: THREE.MeshBasicMaterial[] = [];
  private readonly flashSprites: THREE.Sprite[] = [];
  /** Per-zone impact animations (meteor fall, lava burst, bolt strike). */
  private readonly impacts: Array<{ active: boolean; age: number; x: number; y: number; z: number; mesh: THREE.Object3D }> = [];
  private playerInHazard = false;
  private playerWarned = false;
  private hudWarnIn: number | null = null;

  constructor(scene: THREE.Scene, track: TrackData, kind: TrackEventKind) {
    this.kind = kind;
    this.scene = scene;
    this.track = track;
    this.group.name = `track-events-${kind}`;
    this.beaconMat = new THREE.MeshBasicMaterial({ color: WORLD_EVENTS[kind].color, toneMapped: false });
    this.hazardMat = new THREE.MeshBasicMaterial({ color: WORLD_EVENTS[kind].color, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });

    const glow = makeGlowDotTexture();
    for (let i = 0; i < MAX_ZONES; i++) {
      // Warning zone: a flat glowing patch on the lane that is about to be hit.
      const mat = this.hazardMat.clone();
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(7.5, ZONE_SPAN * 0.9), mat);
      patch.rotation.x = -Math.PI / 2;
      patch.visible = false;
      this.group.add(patch);
      this.hazardPool.push(patch);
      this.patchMats.push(mat);
      // Beacons: two posts at the zone entry.
      for (let b = 0; b < 2; b++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.6, 6), this.beaconMat);
        post.visible = false;
        this.group.add(post);
        this.beacons.push(post);
      }
      // Impact flash sprite.
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: WORLD_EVENTS[kind].color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.scale.setScalar(9);
      this.group.add(sprite);
      this.flashSprites.push(sprite);
      // Falling / erupting impact body.
      const body = kind === 'meteor'
        ? new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), new THREE.MeshBasicMaterial({ color: 0xffa02e, toneMapped: false }))
        : kind === 'iceCrack'
          ? new THREE.Mesh(new THREE.ConeGeometry(1.2, 5, 5), new THREE.MeshBasicMaterial({ color: 0xdff4ff, toneMapped: false, transparent: true, opacity: 0.85 }))
          : new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.3, 7, 7), new THREE.MeshBasicMaterial({ color: WORLD_EVENTS[kind].color, toneMapped: false, transparent: true, opacity: 0.8 }));
      body.visible = false;
      this.group.add(body);
      this.impacts.push({ active: false, age: 0, x: 0, y: 0, z: 0, mesh: body });
    }
    scene.add(this.group);
  }

  /** A zone's world placement on the road. */
  private zoneCentre(zone: HazardZone): { x: number; y: number; z: number; yaw: number } {
    const i = ((zone.sample % this.track.count) + this.track.count) % this.track.count;
    const p = this.track.points[i];
    const lateral = zone.side * (7.5 * zone.coverage * 0.5 + 1.4);
    return {
      x: p.x + this.track.rightX[i] * lateral,
      y: p.y,
      z: p.z + this.track.rightZ[i] * lateral,
      yaw: Math.atan2(this.track.tangentX[i], this.track.tangentZ[i]),
    };
  }

  /** Spawns the next hazard, alternating sides so the safe lane always exists. */
  private spawnZone(): void {
    const zone: HazardZone = {
      id: ++this.zoneSeq,
      sample: this.nextSample,
      spanSamples: ZONE_SPAN,
      side: this.zoneSeq % 2 === 1 ? 1 : -1,
      coverage: 0.62,
      phase: 'warning',
      timer: WORLD_EVENTS[this.kind].warnSeconds,
      fired: false,
    };
    this.zones.push(zone);
    if (this.zones.length > MAX_ZONES) this.zones.shift();
    // Deterministic sample walk around the lap, skipping the grid zone.
    this.nextSample = (this.nextSample + 210 + (this.zoneSeq % 3) * 40) % this.track.count;
    if (this.nextSample < 80) this.nextSample += 90;
    this.schedule = CYCLE_SECONDS;
  }

  /** Advances the schedule, zones and visuals. */
  update(dt: number, opts: { racing: boolean; playerSample: number; playerLateral: number; groundAt?: (x: number, z: number) => number }): void {
    this.clock += dt;
    this.playerInHazard = false;
    this.playerWarned = false;
    this.hudWarnIn = null;

    if (opts.racing) {
      this.schedule -= dt;
      if (this.schedule <= 0) this.spawnZone();
    }

    for (const zone of this.zones) {
      if (zone.phase === 'done') continue;
      zone.timer -= dt;
      if (zone.phase === 'warning' && zone.timer <= 0) {
        zone.phase = 'active';
        zone.timer = WORLD_EVENTS[this.kind].hazardSeconds;
        this.fireImpact(zone, opts.groundAt);
      } else if (zone.phase === 'active' && zone.timer <= 0) {
        zone.phase = 'done';
      }
      // Player proximity (road distance + lateral side).
      const along = Math.min(Math.abs(opts.playerSample - zone.sample), this.track.count - Math.abs(opts.playerSample - zone.sample));
      const inZone = along < zone.spanSamples * 0.5;
      const onHazardSide = Math.sign(opts.playerLateral || 1) === zone.side;
      if (inZone && onHazardSide) {
        if (zone.phase === 'active') this.playerInHazard = true;
        if (zone.phase === 'warning') this.playerWarned = true;
      }
      if (zone.phase === 'warning' && along > 0 && along < 120) {
        this.hudWarnIn = this.hudWarnIn === null ? zone.timer : Math.min(this.hudWarnIn, zone.timer);
      }
    }

    this.updateVisuals();
  }

  /** Launches the visible impact (meteor, lava burst, bolt, ice spike...) for a zone. */
  private fireImpact(zone: HazardZone, groundAt?: (x: number, z: number) => number): void {
    const centre = this.zoneCentre(zone);
    const impact = this.impacts.find((i) => !i.active);
    if (impact) {
      impact.active = true;
      impact.age = 0;
      impact.x = centre.x;
      impact.z = centre.z;
      const gy = groundAt ? groundAt(centre.x, centre.z) : centre.y;
      impact.y = gy;
      impact.mesh.visible = true;
      impact.mesh.position.set(centre.x, gy + (this.kind === 'meteor' ? 26 : 0.4), centre.z);
      impact.mesh.rotation.set(0, zone.id * 0.7, 0);
    }
    const slot = this.zones.indexOf(zone) % this.flashSprites.length;
    const sprite = this.flashSprites[slot];
    sprite.position.set(centre.x, centre.y + 2.5, centre.z);
    sprite.material.opacity = 0.95;
    for (let k = 0; k < 2; k++) {
      const beacon = this.beacons[(slot * 2 + k) % this.beacons.length];
      const i = ((zone.sample % this.track.count) + this.track.count) % this.track.count;
      const lat = zone.side * 8.5;
      beacon.position.set(
        this.track.points[i].x + this.track.rightX[i] * lat,
        this.track.points[i].y + 1.3,
        this.track.points[i].z + this.track.rightZ[i] * lat,
      );
      beacon.visible = true;
    }
    zone.fired = true;
  }

  private updateVisuals(): void {
    // Warning / active patches.
    for (let z = 0; z < this.zones.length; z++) {
      const zone = this.zones[z];
      const patch = this.hazardPool[z];
      if (!patch) continue;
      if (zone.phase === 'done') { patch.visible = false; continue; }
      const centre = this.zoneCentre(zone);
      patch.visible = true;
      patch.position.set(centre.x, centre.y + 0.12, centre.z);
      patch.rotation.set(-Math.PI / 2, 0, centre.yaw + Math.PI / 2);
      const mat = this.patchMats[z];
      if (!mat) continue;
      mat.opacity = zone.phase === 'warning'
        ? 0.16 + 0.14 * (0.5 + 0.5 * Math.sin(this.clock * 12))
        : 0.42 + 0.16 * Math.sin(this.clock * 18);
      mat.color.setHex(zone.phase === 'warning' ? 0xfff0a0 : WORLD_EVENTS[this.kind].color);
    }
    // Beacon posts pulse while armed.
    for (const beacon of this.beacons) {
      if (!beacon.visible) continue;
      const pulse = 1 + 0.12 * Math.sin(this.clock * 9);
      beacon.scale.set(pulse, 1, pulse);
    }
    // Impact bodies animate per hazard type.
    for (const impact of this.impacts) {
      if (!impact.active) continue;
      impact.age += 1 / 60;
      const t = impact.age;
      if (this.kind === 'meteor') {
        impact.mesh.position.y = impact.y + Math.max(0, 26 - t * 60);
        impact.mesh.rotation.x += 0.2;
        if (t > 0.5) { impact.active = false; impact.mesh.visible = false; }
      } else if (this.kind === 'lava' || this.kind === 'current' || this.kind === 'cosmicRift') {
        impact.mesh.position.y = impact.y + Math.min(7, t * 18);
        impact.mesh.scale.setScalar(1 + t * 0.4);
        if (t > 0.9) { impact.active = false; impact.mesh.visible = false; impact.mesh.scale.setScalar(1); }
      } else if (this.kind === 'lightning') {
        impact.mesh.position.y = impact.y + 4;
        impact.mesh.scale.set(1, 1 + Math.sin(t * 40) * 0.3, 1);
        if (t > 0.5) { impact.active = false; impact.mesh.visible = false; impact.mesh.scale.setScalar(1); }
      } else {
        // iceCrack / sandstorm: a short pop then settle.
        impact.mesh.position.y = impact.y + 1.5 + t * 2;
        impact.mesh.scale.setScalar(1 + t);
        if (t > 0.8) { impact.active = false; impact.mesh.visible = false; impact.mesh.scale.setScalar(1); }
      }
    }
    // Flash sprites fade.
    for (const sprite of this.flashSprites) {
      if (sprite.material.opacity <= 0) continue;
      sprite.material.opacity = Math.max(0, sprite.material.opacity - 0.035);
      sprite.scale.setScalar(9 + (0.95 - sprite.material.opacity) * 14);
    }
  }

  /** Speed multiplier for a racer at a position (1 = unaffected). */
  speedMultiplierAt(sample: number, lateral: number): number {
    for (const zone of this.zones) {
      if (zone.phase !== 'active') continue;
      const along = Math.min(Math.abs(sample - zone.sample), this.track.count - Math.abs(sample - zone.sample));
      if (along > zone.spanSamples * 0.55) continue;
      if (Math.sign(lateral || 1) !== zone.side) continue;
      return WORLD_EVENTS[this.kind].speedKeep;
    }
    return 1;
  }

  /** True when the player is currently inside an active hazard. */
  get playerHazard(): boolean { return this.playerInHazard; }

  hudState(): EventHudState {
    return {
      kind: this.kind,
      name: WORLD_EVENTS[this.kind].name,
      warnIn: this.hudWarnIn,
      inHazard: this.playerInHazard,
      warned: this.playerWarned,
      activeCount: this.zones.filter((z) => z.phase !== 'done').length,
      color: WORLD_EVENTS[this.kind].color,
    };
  }

  /** Danger zones in world space (minimap markers). */
  markers(): Array<[number, number]> {
    return this.zones
      .filter((z) => z.phase !== 'done')
      .map((z) => {
        const c = this.zoneCentre(z);
        return [c.x, c.z] as [number, number];
      });
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[];
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat.dispose();
      }
    });
    this.beaconMat.dispose();
    this.hazardMat.dispose();
  }
}
