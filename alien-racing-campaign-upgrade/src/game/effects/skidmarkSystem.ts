import * as THREE from 'three';

/** Maximum number of quad segments in the circular skidmark buffer. */
const MAX_SEGMENTS = 140;

/**
 * Mobile-friendly skidmark system.
 * Renders tire skid ribbons left on the road during drifting and hard braking.
 * All segments are batched into a single BufferGeometry draw call.
 */
export class SkidmarkSystem {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly opacities: Float32Array;
  private cursor = 0;
  private segmentCount = 0;
  private lastLeftPos: THREE.Vector3 | null = null;
  private lastRightPos: THREE.Vector3 | null = null;

  constructor(scene: THREE.Scene) {
    // Each quad has 2 triangles = 6 vertices.
    // 2 skid marks (left and right tire) = up to MAX_SEGMENTS quads.
    const vertexCount = MAX_SEGMENTS * 6;
    this.positions = new Float32Array(vertexCount * 3);
    this.colors = new Float32Array(vertexCount * 3);
    this.opacities = new Float32Array(MAX_SEGMENTS);

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'skidmarks';
    scene.add(this.mesh);
  }

  /**
   * Drops a skidmark segment if kart is drifting or braking hard.
   */
  addSegment(
    leftWorld: THREE.Vector3,
    rightWorld: THREE.Vector3,
    groundY: number,
    r: number = 0.12,
    g: number = 0.05,
    b: number = 0.22,
  ): void {
    const tireWidth = 0.22;
    const liftY = groundY + 0.035; // slightly above road surface to avoid z-fighting

    if (this.lastLeftPos && this.lastRightPos) {
      const dist = leftWorld.distanceTo(this.lastLeftPos);
      if (dist >= 0.4 && dist <= 4.0) {
        this.writeQuad(this.lastLeftPos, leftWorld, tireWidth, liftY, r, g, b);
        this.writeQuad(this.lastRightPos, rightWorld, tireWidth, liftY, r, g, b);
      }
    }

    this.lastLeftPos = leftWorld.clone();
    this.lastRightPos = rightWorld.clone();
  }

  /** Ends the continuous skid stroke (e.g. when drift is released). */
  endStroke(): void {
    this.lastLeftPos = null;
    this.lastRightPos = null;
  }

  private writeQuad(
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    width: number,
    y: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_SEGMENTS;
    this.segmentCount = Math.min(MAX_SEGMENTS, this.segmentCount + 1);
    this.opacities[idx] = 1.0;

    // Calculate normal vector perpendicular to stroke direction
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * (width * 0.5);
    const nz = (dx / len) * (width * 0.5);

    const baseV = idx * 6 * 3;
    const baseC = idx * 6 * 3;

    // Quad vertices: (A, B, C) and (A, C, D)
    const ax = p0.x - nx;
    const az = p0.z - nz;
    const bx = p0.x + nx;
    const bz = p0.z + nz;
    const cx = p1.x + nx;
    const cz = p1.z + nz;
    const dxPos = p1.x - nx;
    const dzPos = p1.z - nz;

    const verts = [
      ax, y, az,
      bx, y, bz,
      cx, y, cz,
      ax, y, az,
      cx, y, cz,
      dxPos, y, dzPos,
    ];

    for (let i = 0; i < 18; i++) {
      this.positions[baseV + i] = verts[i];
    }

    for (let i = 0; i < 6; i++) {
      this.colors[baseC + i * 3] = r;
      this.colors[baseC + i * 3 + 1] = g;
      this.colors[baseC + i * 3 + 2] = b;
    }

    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number): void {
    // Gradually fade out older skid marks
    const fadeRate = 0.35 * dt;
    let changed = false;
    for (let i = 0; i < MAX_SEGMENTS; i++) {
      if (this.opacities[i] > 0) {
        this.opacities[i] = Math.max(0, this.opacities[i] - fadeRate);
        const baseC = i * 6 * 3;
        const fade = this.opacities[i];
        for (let j = 0; j < 6; j++) {
          this.colors[baseC + j * 3] *= fade;
          this.colors[baseC + j * 3 + 1] *= fade;
          this.colors[baseC + j * 3 + 2] *= fade;
        }
        changed = true;
      }
    }
    if (changed) {
      (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  clear(): void {
    this.positions.fill(0);
    this.colors.fill(0);
    this.opacities.fill(0);
    this.cursor = 0;
    this.segmentCount = 0;
    this.lastLeftPos = null;
    this.lastRightPos = null;
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
