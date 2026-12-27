import * as THREE from 'three';

/**
 * Pooled particle system drawn as a single THREE.Points draw call.
 * Particles fade with additive blending, which looks like glowing
 * smoke, exhaust flame, or colored drift sparks and needs no per-particle sorting.
 */
export class ParticleSystem {
  readonly points: THREE.Points;
  private readonly count: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly velocities: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly baseColors: Float32Array;
  private cursor = 0;

  constructor(scene: THREE.Scene, texture: THREE.Texture, count = 240) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.baseColors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) this.positions[i * 3 + 1] = -1000;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.25,
      map: texture,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.name = 'particles';
    scene.add(this.points);
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    lifeSeconds: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.velocities[i * 3] = vx;
    this.velocities[i * 3 + 1] = vy;
    this.velocities[i * 3 + 2] = vz;
    this.life[i] = lifeSeconds;
    this.maxLife[i] = lifeSeconds;
    this.baseColors[i * 3] = r;
    this.baseColors[i * 3 + 1] = g;
    this.baseColors[i * 3 + 2] = b;
  }

  update(dt: number): void {
    const damp = Math.exp(-1.8 * dt);
    for (let i = 0; i < this.count; i++) {
      const k = i * 3;
      if (this.life[i] > 0) {
        this.life[i] -= dt;
        this.velocities[k] *= damp;
        this.velocities[k + 1] *= damp;
        this.velocities[k + 2] *= damp;
        this.positions[k] += this.velocities[k] * dt;
        this.positions[k + 1] += this.velocities[k + 1] * dt;
        this.positions[k + 2] += this.velocities[k + 2] * dt;
        const f = Math.max(0, this.life[i] / this.maxLife[i]);
        this.colors[k] = this.baseColors[k] * f;
        this.colors[k + 1] = this.baseColors[k + 1] * f;
        this.colors[k + 2] = this.baseColors[k + 2] * f;
        if (this.life[i] <= 0) {
          this.positions[k + 1] = -1000;
          this.colors[k] = this.colors[k + 1] = this.colors[k + 2] = 0;
        }
      }
    }
    const geo = this.points.geometry;
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < this.count; i++) {
      this.life[i] = 0;
      this.positions[i * 3 + 1] = -1000;
      this.colors[i * 3] = this.colors[i * 3 + 1] = this.colors[i * 3 + 2] = 0;
    }
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
