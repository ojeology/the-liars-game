import * as THREE from "three";
import { makeSparkTexture } from "./textures";

let sparkTexture: THREE.CanvasTexture | null = null;
function getSparkTexture(): THREE.CanvasTexture {
  if (!sparkTexture) sparkTexture = makeSparkTexture();
  return sparkTexture;
}

/** One-draw-call billboard particle pool built on InstancedMesh (no custom shaders). */
export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly count: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly gravity: number;
  private cursor = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor(count: number, color: number, gravity: number, opacity: number) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.size = new Float32Array(count);
    this.gravity = gravity;
    const mat = new THREE.MeshBasicMaterial({
      color,
      map: getSparkTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, count);
    this.mesh.frustumCulled = false;
    this.s.setScalar(0);
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void {
    const i = this.cursor;
    this.cursor = (i + 1) % this.count;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
  }

  update(dt: number, cameraQuat: THREE.Quaternion): void {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] > 0) {
        this.life[i] -= dt;
        const o = i * 3;
        this.vel[o + 1] -= this.gravity * dt;
        this.pos[o] += this.vel[o] * dt;
        this.pos[o + 1] += this.vel[o + 1] * dt;
        this.pos[o + 2] += this.vel[o + 2] * dt;
        const t = Math.max(0, this.life[i] / this.maxLife[i]);
        const sc = this.size[i] * Math.sqrt(t);
        this.p.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
        this.s.set(sc, sc, sc);
        this.mesh.setMatrixAt(i, this.m.compose(this.p, cameraQuat, this.s));
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Drift sparks, nitro puffs, landing dust and wall-hit sparks. Bounded pools, no allocation per frame. */
export class Effects {
  private readonly sparks = new ParticlePool(90, 0xffa64d, 9, 0.95);
  private readonly puffs = new ParticlePool(70, 0xcff8f0, 0.6, 0.75);
  private readonly dust = new ParticlePool(50, 0xf1e3b4, 2, 0.6);
  private sparkAcc = 0;
  private puffAcc = 0;
  private readonly tmp = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    scene.add(this.sparks.mesh, this.puffs.mesh, this.dust.mesh);
  }

  drift(dt: number, wheels: THREE.Object3D[], active: boolean, speedRatio: number): void {
    if (!active) return;
    this.sparkAcc += dt * 70 * Math.min(1, speedRatio);
    while (this.sparkAcc >= 1) {
      this.sparkAcc -= 1;
      const w = wheels[Math.floor(Math.random() * wheels.length)];
      w.getWorldPosition(this.tmp);
      this.sparks.emit(
        this.tmp.x + (Math.random() - 0.5) * 0.4,
        this.tmp.y - 0.3,
        this.tmp.z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 3,
        1 + Math.random() * 3,
        (Math.random() - 0.5) * 3,
        0.25 + Math.random() * 0.2,
        0.3 + Math.random() * 0.25,
      );
    }
  }

  boost(dt: number, tips: THREE.Object3D[], active: boolean, backward: THREE.Vector3): void {
    if (!active) return;
    this.puffAcc += dt * 55;
    while (this.puffAcc >= 1) {
      this.puffAcc -= 1;
      const t = tips[Math.floor(Math.random() * tips.length)];
      t.getWorldPosition(this.tmp);
      this.puffs.emit(
        this.tmp.x,
        this.tmp.y,
        this.tmp.z,
        backward.x * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 1.2,
        backward.z * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 1.2,
        0.34 + Math.random() * 0.28,
        0.35 + Math.random() * 0.2,
      );
    }
  }

  landing(p: THREE.Vector3): void {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      this.dust.emit(p.x, p.y + 0.1, p.z, Math.cos(a) * 3, 1 + Math.random() * 2, Math.sin(a) * 3, 0.6, 0.5);
    }
  }

  wallHit(p: THREE.Vector3): void {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      this.sparks.emit(p.x, p.y + 0.4, p.z, Math.cos(a) * 5, 2 + Math.random() * 4, Math.sin(a) * 5, 0.3, 0.35);
    }
  }

  update(dt: number, cameraQuat: THREE.Quaternion): void {
    this.sparks.update(dt, cameraQuat);
    this.puffs.update(dt, cameraQuat);
    this.dust.update(dt, cameraQuat);
  }

  dispose(): void {
    this.sparks.dispose();
    this.puffs.dispose();
    this.dust.dispose();
  }
}
