import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Cinematic post-processing stack for Alien Racing.
 *
 *   scene -> HDR (half-float, MSAA) render target
 *         -> UnrealBloom (quarter resolution on mobile) so neon, flames, gates and chrome
 *            highlights glow like a real arcade racer
 *         -> OutputPass (ACES filmic tone mapping + sRGB)
 *         -> CinematicGrade: vignette, saturation/contrast, speed-driven chromatic aberration
 *            and a warm "heat" tint while boosting.
 *
 * Everything is one extra full-screen pass plus the bloom mip chain; `setBloomEnabled(false)`
 * drops the stack back to a plain tone-mapped render on slow devices.
 */

const CinematicGradeShader = {
  name: 'CinematicGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.46 },
    uSaturation: { value: 1.14 },
    uContrast: { value: 1.05 },
    uAberration: { value: 0.0 },
    uWarmth: { value: 0.0 },
    uAspect: { value: 1.78 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uAberration;
    uniform float uWarmth;
    uniform float uAspect;
    varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      vec2 ca = c * vec2(uAspect, 1.0);
      float r2 = dot(ca, ca);
      // Chromatic aberration appears only at speed and only at the frame edges, so the kart stays crisp.
      vec2 off = c * (0.0006 + 0.0046 * uAberration) * r2 * 3.2;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col = (col - 0.5) * uContrast + 0.5;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSaturation);
      col = mix(col, col * vec3(1.07, 0.985, 0.9) + vec3(0.035, 0.012, 0.0), uWarmth);
      float v = 1.0 - smoothstep(0.32, 1.5, r2 * 1.55) * uVignette;
      gl_FragColor = vec4(col * v, 1.0);
    }
  `,
};

export class PostFx {
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly mobile: boolean;
  private pixelRatio = 1;
  private width = 1;
  private height = 1;
  private boostSm = 0;
  private speedSm = 0;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, mobile: boolean) {
    this.mobile = mobile;
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.target = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: mobile ? 2 : 4,
    });
    this.composer = new EffectComposer(renderer, this.target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, width * 0.5), Math.max(1, height * 0.5)), mobile ? 0.34 : 0.4, 0.42, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(CinematicGradeShader);
    this.composer.addPass(this.grade);
    this.setPixelRatio(renderer.getPixelRatio());
    this.setSize(width, height);
  }

  setPixelRatio(ratio: number): void {
    this.pixelRatio = ratio;
    this.composer.setPixelRatio(ratio);
    this.setSize(this.width, this.height);
  }

  setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.composer.setSize(this.width, this.height);
    // Bloom runs at quarter resolution on phones (soft glow does not need full-res mips).
    const scale = this.mobile ? 0.5 : 0.75;
    this.bloom.setSize(Math.max(2, this.width * this.pixelRatio * scale), Math.max(2, this.height * this.pixelRatio * scale));
    this.grade.uniforms.uAspect.value = this.width / this.height;
  }

  setBloomEnabled(enabled: boolean): void {
    this.bloom.enabled = enabled;
  }

  /** Per-frame dynamics: speed 0..1, boosting 0/1, airborne flag. Smoothed internally. */
  setDynamics(speed01: number, boosting: boolean, dt: number): void {
    const k = 1 - Math.exp(-6 * dt);
    this.speedSm += (Math.min(1, Math.max(0, speed01)) - this.speedSm) * k;
    this.boostSm += ((boosting ? 1 : 0) - this.boostSm) * k;
    const u = this.grade.uniforms;
    u.uAberration.value = this.speedSm * 0.5 + this.boostSm * 0.6;
    u.uWarmth.value = this.boostSm * 0.35;
    u.uSaturation.value = 1.12 + this.boostSm * 0.06;
    this.bloom.strength = (this.mobile ? 0.34 : 0.4) + this.boostSm * 0.1;
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.bloom.dispose();
    this.composer.dispose();
    this.target.dispose();
  }
}

/**
 * Pushes opaque emissive (MeshBasicMaterial) surfaces above 1.0 in the HDR buffer so neon rims,
 * light bars, gate arches and beacons bloom selectively while ordinary lit paint stays clean.
 * Sky, sprites, decals and transparent effects are left untouched. Idempotent.
 */
export function boostEmissiveMaterials(root: THREE.Object3D, factor = 2.1): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as { isSprite?: boolean }).isSprite) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshBasicMaterial)) continue;
      if (m.map || m.transparent || m.toneMapped === false || m.fog === false || m.wireframe) continue;
      if (m.userData.hdrBoosted) continue;
      m.color.multiplyScalar(factor);
      m.userData.hdrBoosted = true;
    }
  });
}
