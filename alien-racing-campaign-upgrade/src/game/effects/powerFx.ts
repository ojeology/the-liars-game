/**
 * ALIEN RACING - big, readable power-up effects.
 *
 * Everything hangs off a per-racer anchor that follows the vehicle, so effects stay attached
 * while the car drifts, jumps and spins:
 *   - Plasma Shield: a fresnel energy bubble with rolling hex bands, a flash on activation and a
 *     ripple when it absorbs a hit.
 *   - Nitro / Volt boost: layered additive flame jets out of the exhaust, speed streaks rushing
 *     past the bodywork, and a sustained glow.
 *   - Volt Surge: continuous jagged electric arcs crawling over the bodywork.
 *   - Impacts: pooled "novas" (a bright blast sprite, an expanding ground ring and sparks) for
 *     mines, rockets, shockwaves and signature abilities, plus small trail puffs on projectiles.
 *
 * All pools are pre-allocated, so effects cost no per-frame allocation on mobile.
 */
import * as THREE from 'three';
import { makeGlowDotTexture } from '../render/textures';

export interface PowerFxRacer {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  shield: boolean;
  volt: boolean;
  boost: boolean;
  /** Rear exhaust z in the car's local frame (negative = behind). */
  exhaustZ?: number;
}

const SHIELD_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    vP = position;
    gl_Position = projectionMatrix * mv;
  }
`;

const SHIELD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFlash;
  uniform vec3 uColor;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vP;
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.1);
    float bands = 0.5 + 0.5 * sin(vP.y * 15.0 - uTime * 5.5);
    float grid = smoothstep(0.78, 1.0, abs(sin(vP.x * 10.0 + uTime * 0.8)) * abs(sin(vP.z * 10.0 - uTime)) + 0.3 * bands);
    float a = (0.1 + fres * 0.9 + grid * 0.32 + uFlash * 0.6) * uOpacity;
    vec3 col = mix(uColor, vec3(1.0), fres * 0.55 + uFlash * 0.5);
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  }
`;

const FLAME_VERT = /* glsl */ `
  varying float vT;
  varying vec3 vP;
  uniform float uLen;
  void main() {
    vT = clamp(-position.z / uLen + 0.5, 0.0, 1.0);
    vP = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  uniform vec3 uOuter;
  varying float vT;
  varying vec3 vP;
  void main() {
    float core = pow(1.0 - vT, 2.2);
    float flicker = 0.78 + 0.22 * sin(uTime * 61.0 + vP.x * 19.0) * sin(uTime * 37.0 + vP.y * 13.0);
    float a = uStrength * (1.0 - vT) * flicker;
    vec3 col = mix(uOuter, vec3(1.0, 0.96, 0.82), core);
    gl_FragColor = vec4(col * a, a);
  }
`;

interface Bubble {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  opacity: number;
  flash: number;
}

interface Flames {
  group: THREE.Group;
  mats: THREE.ShaderMaterial[];
  strength: number;
}

interface Streaks {
  line: THREE.LineSegments;
  pos: Float32Array;
  z: Float32Array;
  x: Float32Array;
  y: Float32Array;
  mat: THREE.LineBasicMaterial;
  strength: number;
}

interface Arcs {
  line: THREE.LineSegments;
  pos: Float32Array;
  mat: THREE.LineBasicMaterial;
  timer: number;
  strength: number;
}

interface Nova {
  sprite: THREE.Sprite;
  ring: THREE.Mesh | null;
  age: number;
  life: number;
  size: number;
  active: boolean;
}

const ARC_COUNT = 5;
const ARC_STEPS = 6;
const STREAK_COUNT = 34;

export class PowerFx {
  private readonly scene: THREE.Scene;
  private readonly glow = makeGlowDotTexture();
  private readonly anchors = new Map<string, THREE.Group>();
  private readonly bubbles = new Map<string, Bubble>();
  private readonly flames = new Map<string, Flames>();
  private readonly streaks = new Map<string, Streaks>();
  private readonly arcs = new Map<string, Arcs>();
  private readonly prevShield = new Map<string, boolean>();
  private readonly novas: Nova[] = [];
  private readonly puffs: Nova[] = [];
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly ringGeo = new THREE.RingGeometry(0.82, 1, 48);
  private readonly sphereGeo = new THREE.SphereGeometry(1, 40, 24);
  private readonly coneGeo = new THREE.ConeGeometry(0.42, 3.4, 14, 1, true);
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.disposables.push(this.ringGeo, this.sphereGeo, this.coneGeo, this.glow);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.coneGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) this.novas.push(this.makeNova(true));
    for (let i = 0; i < 96; i++) this.puffs.push(this.makeNova(false));
  }

  private makeNova(withRing: boolean): Nova {
    const mat = new THREE.SpriteMaterial({ map: this.glow, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    this.scene.add(sprite);
    let ring: THREE.Mesh | null = null;
    if (withRing) {
      const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
      ring = new THREE.Mesh(this.ringGeo, rm);
      ring.visible = false;
      this.scene.add(ring);
      this.disposables.push(rm);
    }
    this.disposables.push(mat);
    return { sprite, ring, age: 0, life: 1, size: 1, active: false };
  }

  private anchorFor(id: string): THREE.Group {
    let g = this.anchors.get(id);
    if (!g) {
      g = new THREE.Group();
      g.name = `powerfx-${id}`;
      this.scene.add(g);
      this.anchors.set(id, g);
    }
    return g;
  }

  private bubbleFor(id: string): Bubble {
    let b = this.bubbles.get(id);
    if (!b) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: SHIELD_VERT,
        fragmentShader: SHIELD_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uFlash: { value: 0 },
          uColor: { value: new THREE.Color(0x3be8ff) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      mesh.position.set(0, 1.05, 0);
      mesh.scale.setScalar(3.25);
      mesh.visible = false;
      this.anchorFor(id).add(mesh);
      b = { mesh, mat, opacity: 0, flash: 0 };
      this.bubbles.set(id, b);
      this.disposables.push(mat);
    }
    return b;
  }

  private flamesFor(id: string, exhaustZ: number): Flames {
    let f = this.flames.get(id);
    if (!f) {
      const group = new THREE.Group();
      const mats: THREE.ShaderMaterial[] = [];
      for (const x of [-0.5, 0.5]) {
        const mat = new THREE.ShaderMaterial({
          vertexShader: FLAME_VERT,
          fragmentShader: FLAME_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uStrength: { value: 0 },
            uLen: { value: 3.4 },
            uOuter: { value: new THREE.Color(0xff7a1a) },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        });
        const cone = new THREE.Mesh(this.coneGeo, mat);
        cone.position.set(x, 0.62, exhaustZ - 1.7);
        cone.scale.set(1, 1, 1);
        group.add(cone);
        mats.push(mat);
        this.disposables.push(mat);
      }
      group.visible = false;
      this.anchorFor(id).add(group);
      f = { group, mats, strength: 0 };
      this.flames.set(id, f);
    }
    return f;
  }

  private streaksFor(id: string): Streaks {
    let s = this.streaks.get(id);
    if (!s) {
      const pos = new Float32Array(STREAK_COUNT * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const line = new THREE.LineSegments(geo, mat);
      line.frustumCulled = false;
      const z = new Float32Array(STREAK_COUNT), x = new Float32Array(STREAK_COUNT), y = new Float32Array(STREAK_COUNT);
      for (let k = 0; k < STREAK_COUNT; k++) {
        x[k] = (Math.random() - 0.5) * 3.6;
        y[k] = 0.25 + Math.random() * 1.9;
        z[k] = -3 - Math.random() * 12;
      }
      this.anchorFor(id).add(line);
      s = { line, pos, z, x, y, mat, strength: 0 };
      this.streaks.set(id, s);
      this.disposables.push(geo, mat);
    }
    return s;
  }

  private arcsFor(id: string): Arcs {
    let a = this.arcs.get(id);
    if (!a) {
      const pos = new Float32Array(ARC_COUNT * ARC_STEPS * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const line = new THREE.LineSegments(geo, mat);
      line.frustumCulled = false;
      this.anchorFor(id).add(line);
      a = { line, pos, mat, timer: 0, strength: 0 };
      this.arcs.set(id, a);
      this.disposables.push(geo, mat);
    }
    return a;
  }

  /** Re-rolls the jagged arcs over the bodywork (called a few times a second while Volt Surge is on). */
  private rollArcs(a: Arcs): void {
    let w = 0;
    for (let k = 0; k < ARC_COUNT; k++) {
      let px = (Math.random() - 0.5) * 2.1, py = 0.4 + Math.random() * 1.4, pz = (Math.random() - 0.5) * 5.4;
      const ex = (Math.random() - 0.5) * 2.1, ey = 0.4 + Math.random() * 1.4, ez = (Math.random() - 0.5) * 5.4;
      for (let s = 0; s < ARC_STEPS; s++) {
        const t2 = (s + 1) / ARC_STEPS;
        const nx = px + (ex - px) * (1 / (ARC_STEPS - s)) , ny = py + (ey - py) * (1 / (ARC_STEPS - s)), nz = pz + (ez - pz) * (1 / (ARC_STEPS - s));
        const jit = t2 < 1 ? 0.28 : 0;
        const qx = nx + (Math.random() - 0.5) * jit, qy = ny + (Math.random() - 0.5) * jit, qz = nz + (Math.random() - 0.5) * jit;
        a.pos[w++] = px; a.pos[w++] = py; a.pos[w++] = pz;
        a.pos[w++] = qx; a.pos[w++] = qy; a.pos[w++] = qz;
        px = qx; py = qy; pz = qz;
      }
    }
    a.line.geometry.getAttribute('position').needsUpdate = true;
  }

  /** Called once per rendered frame with the live positions of every racer that matters. */
  update(dt: number, time: number, racers: readonly PowerFxRacer[]): void {
    this.time = time;
    const k = 1 - Math.exp(-7 * dt);
    const seen = new Set<string>();
    for (const r of racers) {
      seen.add(r.id);
      const anchor = this.anchorFor(r.id);
      anchor.position.set(r.x, r.y, r.z);
      anchor.rotation.y = r.heading;

      // Shield bubble: fades in, flashes on activation, fades out.
      const b = this.bubbleFor(r.id);
      const was = this.prevShield.get(r.id) ?? false;
      if (r.shield && !was) b.flash = 1;
      this.prevShield.set(r.id, r.shield);
      b.opacity += ((r.shield ? 1 : 0) - b.opacity) * k;
      b.flash = Math.max(0, b.flash - dt * 2.4);
      b.mesh.visible = b.opacity > 0.01;
      b.mat.uniforms.uTime.value = time;
      b.mat.uniforms.uOpacity.value = b.opacity;
      b.mat.uniforms.uFlash.value = b.flash;
      b.mesh.scale.setScalar(3.25 + Math.sin(time * 9) * 0.04 + b.flash * 0.25);

      // Nitro / boost flames + speed streaks.
      const f = this.flamesFor(r.id, r.exhaustZ ?? -2.8);
      f.strength += ((r.boost ? 1 : 0) - f.strength) * k;
      f.group.visible = f.strength > 0.02;
      for (const m of f.mats) {
        m.uniforms.uTime.value = time;
        m.uniforms.uStrength.value = 0.85 * f.strength * (0.9 + Math.random() * 0.2);
      }
      const st = this.streaksFor(r.id);
      st.strength += ((r.boost ? 1 : 0) - st.strength) * k;
      st.mat.opacity = Math.min(0.85, st.strength * 0.9);
      st.line.visible = st.strength > 0.02;
      if (st.line.visible) {
        const speed = 34 * dt * (0.7 + st.strength);
        for (let i = 0; i < STREAK_COUNT; i++) {
          st.z[i] += speed * 3.2;
          if (st.z[i] > -2.2) {
            st.z[i] = -10 - Math.random() * 10;
            st.x[i] = (Math.random() - 0.5) * 3.6;
            st.y[i] = 0.25 + Math.random() * 1.9;
          }
          const len = 2.6 + (i % 4) * 0.9;
          const o = i * 6;
          st.pos[o] = st.x[i]; st.pos[o + 1] = st.y[i]; st.pos[o + 2] = st.z[i];
          st.pos[o + 3] = st.x[i]; st.pos[o + 4] = st.y[i]; st.pos[o + 5] = st.z[i] - len;
        }
        st.line.geometry.getAttribute('position').needsUpdate = true;
      }

      // Volt Surge arcs.
      const ar = this.arcsFor(r.id);
      ar.strength += ((r.volt ? 1 : 0) - ar.strength) * k;
      ar.mat.opacity = Math.min(1, ar.strength * 1.1);
      ar.line.visible = ar.strength > 0.02;
      if (ar.line.visible) {
        ar.timer -= dt;
        if (ar.timer <= 0) {
          ar.timer = 0.05 + Math.random() * 0.05;
          this.rollArcs(ar);
        }
      }
    }
    // Anchors of racers that left the race are hidden.
    for (const [id, g] of this.anchors) if (!seen.has(id)) g.visible = false;
    for (const id of seen) { const g = this.anchors.get(id); if (g) g.visible = true; }

    // Impact novas and trail puffs.
    for (const n of this.novas) this.stepNova(n, dt);
    for (const n of this.puffs) this.stepNova(n, dt);
  }

  private stepNova(n: Nova, dt: number): void {
    if (!n.active) return;
    n.age += dt;
    const t = Math.min(1, n.age / n.life);
    if (t >= 1) {
      n.active = false;
      n.sprite.visible = false;
      if (n.ring) n.ring.visible = false;
      return;
    }
    const grow = 1 - Math.pow(1 - t, 3);
    const sm = n.sprite.material as THREE.SpriteMaterial;
    n.sprite.scale.setScalar(n.size * (0.25 + grow * 0.95));
    sm.opacity = Math.pow(1 - t, 1.3);
    if (n.ring) {
      const rm = n.ring.material as THREE.MeshBasicMaterial;
      n.ring.scale.setScalar(n.size * (0.35 + grow * 1.5));
      rm.opacity = Math.pow(1 - t, 1.1) * 0.95;
    }
  }

  private claim(pool: Nova[]): Nova {
    let n = pool.find((p) => !p.active);
    if (!n) {
      n = pool.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    }
    return n;
  }

  /**
   * A large, readable impact: a bright blast core, an expanding ground ring and the colour flash.
   * `size` is the on-screen radius in metres.
   */
  nova(x: number, y: number, z: number, color: number, size = 12, life = 0.75): void {
    const n = this.claim(this.novas);
    n.active = true;
    n.age = 0;
    n.life = life;
    n.size = size;
    n.sprite.position.set(x, y, z);
    n.sprite.visible = true;
    (n.sprite.material as THREE.SpriteMaterial).color.setHex(color);
    (n.sprite.material as THREE.SpriteMaterial).opacity = 1;
    if (n.ring) {
      n.ring.position.set(x, y - 0.4, z);
      n.ring.visible = true;
      (n.ring.material as THREE.MeshBasicMaterial).color.setHex(color);
      (n.ring.material as THREE.MeshBasicMaterial).opacity = 0.95;
    }
  }

  /** A small glowing puff: used along projectile trails and for sparks. */
  puff(x: number, y: number, z: number, color: number, size = 1.4, life = 0.42): void {
    const n = this.claim(this.puffs);
    n.active = true;
    n.age = 0;
    n.life = life;
    n.size = size;
    n.sprite.position.set(x, y, z);
    n.sprite.visible = true;
    (n.sprite.material as THREE.SpriteMaterial).color.setHex(color);
    (n.sprite.material as THREE.SpriteMaterial).opacity = 1;
  }

  /** A shield absorbing a hit: a bright flash on the bubble. */
  ripple(id: string): void {
    const b = this.bubbleFor(id);
    b.flash = 1;
  }

  /** Whether any shield or boost is currently visibly running for a racer (for HUD/testing). */
  isEffectActive(id: string): { shield: boolean; boost: boolean; volt: boolean } {
    return {
      shield: (this.bubbles.get(id)?.opacity ?? 0) > 0.05,
      boost: (this.flames.get(id)?.strength ?? 0) > 0.05,
      volt: (this.arcs.get(id)?.strength ?? 0) > 0.05,
    };
  }

  dispose(): void {
    for (const g of this.anchors.values()) g.parent?.remove(g);
    for (const n of [...this.novas, ...this.puffs]) {
      n.sprite.parent?.remove(n.sprite);
      n.ring?.parent?.remove(n.ring);
    }
    for (const d of this.disposables) d.dispose();
    void this.time;
  }
}
