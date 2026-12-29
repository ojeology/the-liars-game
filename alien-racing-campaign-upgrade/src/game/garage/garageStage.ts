/**
 * Garage preview stage.
 *
 * The garage used to show a coloured card with the racer's initials. This stage builds
 * the *actual* machine — the same `createPlayerVehicle` factory the race uses, so
 * Vanguard-1 and every champion's car look exactly as they do on track — together with
 * the driver rig, on a lit turntable the player can spin.
 *
 * Locked champions are shown too, but as a dimmed hologram: you can see the real silhouette
 * of the character and the car you are working towards.
 */
import * as THREE from 'three';
import { createPlayerVehicle, type PlayerVehicle } from '../vehicle/racerVehicle';
import { equippedLook } from '../campaign/campaign';
import type { CampaignSave } from '../campaign/campaign';
import type { RacerDef } from '../campaign/worldData';

export interface GarageStageOptions {
  canvas: HTMLCanvasElement;
  /** Cosmetic look used for the hero's kart. */
  save: CampaignSave;
}

export class GarageStage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement;
  private save: CampaignSave;
  private vehicle: PlayerVehicle | null = null;
  private holder = new THREE.Group();
  private readonly key: THREE.DirectionalLight;
  private readonly rim: THREE.PointLight;
  private readonly turntable = new THREE.Group();
  private spin = 0.55;
  private dragging = false;
  private lastX = 0;
  private yaw = 0.7;
  private time = 0;
  private fit: { halfWidth: number; halfHeight: number; centreY: number } | null = null;
  private observer: ResizeObserver | null = null;
  private lastW = 0;
  private lastH = 0;
  private raf = 0;
  private disposed = false;
  private readonly onDown: (e: PointerEvent) => void;
  private readonly onMove: (e: PointerEvent) => void;
  private readonly onUp: () => void;

  constructor(options: GarageStageOptions) {
    this.canvas = options.canvas;
    this.save = options.save;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = false;

    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
    this.camera.position.set(0, 3.4, 8.6);
    this.camera.lookAt(0, 1.15, 0);

    // ---- lighting: one warm key, one cool rim, soft ambient fill
    this.scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x2a1a3a, 0.85));
    this.key = new THREE.DirectionalLight(0xfff3d6, 1.5);
    this.key.position.set(4.5, 9, 6);
    this.scene.add(this.key);
    const fill = new THREE.DirectionalLight(0x9fb8ff, 0.5);
    fill.position.set(-6, 4, -4);
    this.scene.add(fill);
    this.rim = new THREE.PointLight(0xffb02e, 2.4, 22, 2);
    this.rim.position.set(-3.2, 2.4, -3.4);
    this.scene.add(this.rim);

    // ---- turntable platform
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.7, 0.28, 40),
      new THREE.MeshStandardMaterial({ color: 0x1d1630, roughness: 0.65, metalness: 0.35 }),
    );
    disc.position.y = -0.14;
    this.turntable.add(disc);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.52, 0.05, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffb02e, toneMapped: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    this.turntable.add(ring);
    const grid = new THREE.GridHelper(7, 14, 0x4a3f6e, 0x2a2244);
    grid.position.y = 0.01;
    this.turntable.add(grid);
    this.turntable.add(this.holder);
    this.scene.add(this.turntable);

    // ---- pointer orbit
    this.onDown = (e) => { this.dragging = true; this.lastX = e.clientX; this.canvas.setPointerCapture?.(e.pointerId); };
    this.onMove = (e) => {
      if (!this.dragging) return;
      this.yaw -= (e.clientX - this.lastX) * 0.01;
      this.lastX = e.clientX;
    };
    this.onUp = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerdown', this.onDown);
    this.canvas.addEventListener('pointermove', this.onMove);
    this.canvas.addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('pointercancel', this.onUp);

    this.resize();
    // The canvas is laid out by CSS (aspect-ratio box), so track its real size: framing
    // the camera against a stale aspect is what makes a kart look tiny on a wide stage.
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(this.canvas);
    }
    this.loop();
  }

  /** Swap the machine on the turntable. */
  setRacer(racer: RacerDef, options: { locked: boolean; save: CampaignSave }): void {
    this.save = options.save;
    this.vehicle?.dispose();
    this.vehicle = null;
    for (const child of [...this.holder.children]) this.holder.remove(child);
    try {
      const look = racer.id === 'hero' ? equippedLook(this.save) : null;
      const built = createPlayerVehicle(racer, {
        paint: look?.paint ?? {
          paint: racer.palette.body,
          paintDark: racer.palette.body2,
          nose: racer.palette.accent,
          pods: racer.palette.body2,
          stripe: racer.palette.accent,
          glow: racer.palette.glow,
        },
        trail: look?.trail ?? racer.palette.glow,
        driverPalette: look?.driverPalette,
      });
      this.vehicle = built;
      const root = built.root;
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      this.holder.add(root);
      // Locked champions are shown as a blue-white hologram of the same model.
      this.applyHologram(options.locked);
      this.resize();
      this.frameModel(root);
      this.rim.color.setHex(racer.accent);
      this.rim.intensity = options.locked ? 1.2 : 2.4;
      this.spin = options.locked ? 0.25 : 0.55;
    } catch {
      this.vehicle = null;
    }
  }

  /** Fits the camera to the machine on the turntable (trucks are much bigger than karts). */
  private frameModel(root: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) { this.fit = null; return; }
    const size = new THREE.Vector3();
    const centre = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(centre);
    root.position.y -= box.min.y; // sit the wheels on the platform
    // Half-extents the camera has to cover: the turntable spins, so use the diagonal.
    this.fit = {
      halfWidth: Math.max(Math.hypot(size.x, size.z) * 0.5, 1),
      halfHeight: Math.max(size.y * 0.5, 0.8),
      centreY: centre.y - box.min.y,
    };
    this.applyFit();
  }

  /** Places the camera so the whole machine fits, whatever the canvas aspect is. */
  private applyFit(): void {
    if (!this.fit) return;
    const vFov = (this.camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
    const dV = this.fit.halfHeight / Math.tan(vFov / 2);
    const dH = this.fit.halfWidth / Math.tan(Math.max(hFov / 2, 0.15));
    const dist = Math.max(dV, dH) * 1.02 + 0.35;
    this.camera.position.set(dist * 0.2, this.fit.centreY + this.fit.halfHeight * 0.62, dist);
    this.camera.lookAt(0, this.fit.centreY * 0.9, 0);
    this.camera.updateProjectionMatrix();
  }

  private applyHologram(locked: boolean): void {
    this.holder.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | undefined;
      if (!mat || Array.isArray(mesh.material)) return;
      if (locked) {
        mat.transparent = true;
        mat.opacity = 0.42;
        if ('color' in mat && mat.color) mat.color.lerp(new THREE.Color(0x8fd8ff), 0.55);
        mat.depthWrite = false;
      }
    });
  }

  resize(): void {
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 220;
    if (w === this.lastW && h === this.lastH) return;
    this.lastW = w;
    this.lastH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyFit();
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.update(1 / 60);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    this.time += dt;
    if (!this.dragging) this.yaw += this.spin * dt;
    this.turntable.rotation.y = this.yaw;
    this.rim.intensity = (this.vehicle ? 2.2 : 1.2) + Math.sin(this.time * 2.2) * 0.25;
    // A slow breathing lift so the model reads as 3D even at a glance.
    this.holder.position.y = Math.sin(this.time * 1.1) * 0.035;
    if (this.vehicle) {
      // Idle pose: the rig drives a stationary frame so wheels/driver settle naturally.
      try { this.vehicle.update(null as never, dt, this.time, 'none'); } catch { /* static model */ }
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer?.disconnect();
    this.observer = null;
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.vehicle?.dispose();
    this.vehicle = null;
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m?.dispose?.();
    });
    this.renderer.dispose();
  }
}
