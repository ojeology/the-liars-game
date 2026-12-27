import * as THREE from 'three';
import { addSkyAndLighting, followSun, updateClouds } from '../environment/environment';
import { buildTowers } from '../environment/cityscape';
import { instanced } from '../assets/models';
import { Character, createCharacter, poseStanding } from '../characters/character';
import { ROCK_PALETTE, stoneMaterial } from '../track/obstacles';
import { createKartModel, KartModel } from '../vehicle/kartModel';
import { createKartState } from '../vehicle/kartPhysics';

/**
 * Landing page scene: Marcus beside his kart on Zarnok's planet, with Zarnok waiting behind.
 * The camera only sways, so the heroes always stay clear of the menu on the left.
 */
export class LandingBackdrop {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 1200);
  private readonly heroKart: KartModel;
  private readonly rivalKart: KartModel;
  private readonly marcus: Character;
  private readonly state = createKartState();
  private time = 0;
  private lastNow = 0;
  private rafId = 0;
  private disposed = false;
  private readonly onResize = () => this.resize();
  private readonly onVisibility = () => {
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    if (!document.hidden && !this.disposed) {
      this.lastNow = performance.now();
      this.rafId = requestAnimationFrame(this.frame);
    }
  };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    addSkyAndLighting(this.scene);
    followSun(this.scene, 0, 0);
    // The set stands on the planet's ground plane.
    const set = new THREE.Group();
    set.position.y = -0.6;
    this.scene.add(set);

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 6.7, 0.24, 64), new THREE.MeshStandardMaterial({ color: 0x40366a, roughness: 0.7 }));
    pad.position.y = 0.0;
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.15, 0.07, 8, 96), new THREE.MeshBasicMaterial({ color: 0xffb52e }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.13;
    set.add(pad, ring);

    this.heroKart = createKartModel({ driver: 'none', theme: 'hero', plateNumber: '1' });
    this.heroKart.root.position.set(1.9, 0.12, 0.3);
    this.heroKart.root.rotation.y = -0.62;
    this.marcus = createCharacter('hero');
    this.marcus.root.position.set(0.15, 0.12, 1.5);
    this.marcus.root.rotation.y = 0.12;
    this.marcus.root.scale.setScalar(1.15);
    this.rivalKart = createKartModel({ driver: 'alien', theme: 'rival', plateNumber: '2' });
    this.rivalKart.root.position.set(4.3, 0.12, -4.0);
    this.rivalKart.root.rotation.y = -0.45;
    set.add(this.heroKart.root, this.marcus.root, this.rivalKart.root);
    set.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m !== pad && !(m.material as THREE.Material).transparent) m.castShadow = true; });

    // Planet dressing behind the set
    const stone = stoneMaterial();
    set.add(
      instanced('rock3', [{ x: 9.5, y: -0.3, z: -8, rot: 1, scale: 1.3 }, { x: -11, y: -0.3, z: -13, rot: 2, scale: 1.7 }], ROCK_PALETTE, stone),
      instanced('cliff2', [{ x: 17, y: -0.5, z: -24, rot: 0.6, scale: 1.7 }, { x: -20, y: -0.5, z: -30, rot: 2.2, scale: 2.1 }], ROCK_PALETTE, stone),
      instanced('swirltree', [{ x: 10.5, y: 0, z: -11, rot: 0.3, scale: 1.4 }, { x: -7, y: 0, z: -14, rot: -0.5, scale: 1.6 }], { '#601860': 0xff4fae, '#246c9c': 0x2f7fd1 }),
      instanced('lighttree', [{ x: 7.8, y: 0, z: -5.5, rot: 1, scale: 1.3 }, { x: -9, y: 0, z: -9, rot: 2, scale: 1.5 }, { x: 3, y: 0, z: -15, rot: 0, scale: 1.7 }], { '#c09c18': 0xffe04a, '#60186c': 0x7a2fa0 }),
      instanced('coral', [{ x: 8.4, y: 0, z: -2.6, rot: -0.6, scale: 0.8 }, { x: -7.5, y: 0, z: -6, rot: 0.5, scale: 1.1 }], { '#00a8a8': 0x25d6cf }),
      instanced('grass', Array.from({ length: 34 }, (_, i) => ({ x: Math.cos(i * 2.4) * (7.6 + (i % 7) * 1.5), y: 0, z: -Math.abs(Math.sin(i * 2.4)) * (7.4 + (i % 7) * 1.7), rot: i, scale: 0.8 + (i % 4) * 0.2 })), { '#c06c24': 0x7ef0a8 }),
    );
    const city = buildTowers(Array.from({ length: 20 }, (_, i) => ({ x: -150 + i * 17, z: -240 - ((i * 53) % 70), w: 15, d: 15, h: 30 + ((i * 47) % 78) })), 12);
    set.add(city);

    const face = new THREE.DirectionalLight(0xffe9d2, 1.5);
    face.position.set(1.5, 3, 9);
    this.scene.add(face);

    this.resize();
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.heroKart.dispose();
    this.rivalKart.dispose();
    this.marcus.dispose();
    this.renderer.dispose();
  }

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.time += dt;
    const t = this.time;
    const sway = Math.sin(t * 0.22);
    this.camera.position.set(-0.3 + sway * 0.9, 0.95 + Math.sin(t * 0.31) * 0.1, 8.1);
    // Aim left of the heroes so the menu side of the picture stays open.
    this.camera.lookAt(-0.75 + sway * 0.25, 0.82, 0);

    // Every so often he glances at his kart, then back at the player.
    const cycle = t % 11;
    const glance = THREE.MathUtils.smoothstep(cycle, 6, 6.6) - THREE.MathUtils.smoothstep(cycle, 8.2, 8.9);
    poseStanding(this.marcus, { time: t, lookYaw: glance * 0.8 + Math.sin(t * 0.4) * 0.05, lookPitch: glance * 0.1 });
    this.marcus.face({ blink: t % 3.3 < 0.13 ? 1 : 0, lookX: glance * 0.6, lookY: 0, mouth: 0, smile: 0.9, brow: glance * 0.2 - 0.05 });
    this.heroKart.update({ ...this.state, steer: Math.sin(t * 0.5) * 0.2 }, dt, t, 'none');
    this.rivalKart.update({ ...this.state, steer: Math.sin(t * 0.7) * 0.3 }, dt, t, 'none');
    updateClouds(this.scene, dt);
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.frame);
  };

  private resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }
}
