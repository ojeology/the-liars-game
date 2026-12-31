/**
 * Render quality tiers + the adaptive-resolution controller.
 *
 * Why this file exists: the game is going to Poki and CrazyGames, where the bar is "30 fps
 * minimum, 60 fps target, on a three-year-old mid-range phone and a 4 GB Chromebook". Every
 * visual system we added (HDR bloom, city traffic, wildlife, particles, 7 themed worlds) costs
 * GPU time, so the exact same source has to be able to render at several budgets.
 *
 * Everything here is pure logic (no THREE, no DOM), so it is covered by node tests:
 *  - `detectQualityTier()` picks a starting tier from device hints,
 *  - `AdaptiveResolution` decides the render scale frame by frame, with hysteresis so it can
 *    recover after a hard moment without oscillating,
 *  - `perfSummary()` turns a frame-time window into the numbers the portal QA actually asks for.
 */

export type QualityTier = 'low' | 'medium' | 'high';
/** What the player chose. 'auto' resolves to a detected tier and keeps adaptive scaling on. */
export type QualityChoice = 'auto' | QualityTier;

export interface QualityPreset {
  tier: QualityTier;
  /** Hard cap on device pixel ratio (1 = render at CSS pixels, 0.75 = 25% fewer pixels). */
  maxPixelRatio: number;
  /** Lowest render scale adaptive resolution may fall to. */
  minRenderScale: number;
  /** MSAA samples on the HDR target (0 = no MSAA). */
  msaa: number;
  /** HDR bloom + cinematic grade. Off = single tone-mapped pass. */
  postFx: boolean;
  bloomStrength: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Fraction of city traffic / props that is instantiated. */
  propDensity: number;
  /** Fraction of wildlife instances. */
  wildlifeDensity: number;
  /** Multiplier on particle counts (sparks, explosions, boost). */
  particleScale: number;
  /** Metres beyond which small props stop being updated/rendered. */
  cullDistance: number;
  /** Cap on lights that cast shadows (the scene has several). */
  maxShadowLights: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    maxPixelRatio: 1,
    minRenderScale: 0.6,
    msaa: 0,
    postFx: false,
    bloomStrength: 0,
    shadows: false,
    shadowMapSize: 512,
    propDensity: 0.35,
    wildlifeDensity: 0.35,
    particleScale: 0.45,
    cullDistance: 120,
    maxShadowLights: 0,
  },
  medium: {
    tier: 'medium',
    maxPixelRatio: 1.25,
    minRenderScale: 0.7,
    msaa: 2,
    postFx: true,
    bloomStrength: 0.3,
    shadows: true,
    shadowMapSize: 1024,
    propDensity: 0.7,
    wildlifeDensity: 0.7,
    particleScale: 0.75,
    cullDistance: 200,
    maxShadowLights: 1,
  },
  high: {
    tier: 'high',
    maxPixelRatio: 1.5,
    minRenderScale: 0.8,
    msaa: 4,
    postFx: true,
    bloomStrength: 0.4,
    shadows: true,
    shadowMapSize: 2048,
    propDensity: 1,
    wildlifeDensity: 1,
    particleScale: 1,
    cullDistance: 320,
    maxShadowLights: 2,
  },
};

export interface DeviceHints {
  /** Coarse touch/mobile detection from the UA (used only as one signal among several). */
  isMobile: boolean;
  /** navigator.deviceMemory (GB) when available. */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency when available. */
  cores?: number;
  /** window.devicePixelRatio. */
  dpr?: number;
  /** WebGL UNMASKED_RENDERER_WEBGL string, when readable. */
  gpuRenderer?: string;
  /** True when the WebGL context is a software rasteriser (SwiftShader / llvmpipe). */
  software?: boolean;
  /** Shortest screen edge in CSS pixels. */
  shortEdge?: number;
}

/**
 * Picks a starting tier. Deliberately conservative: it is much cheaper to raise quality after
 * two seconds of measuring than to have a player's first race stutter.
 */
export function detectQualityTier(hints: DeviceHints): QualityTier {
  if (hints.software) return 'low';
  const gpu = (hints.gpuRenderer ?? '').toLowerCase();
  const weakGpu = /adreno\s*(?:\(tm\)\s*)?(3|4|5\d\d|6[0-2]\d)|mali-4|mali-t|powervr|intel\s*hd|uhd\s*graphics\s*6|swiftshader|llvmpipe/.test(gpu);
  // GPU names come with vendor decoration ('Adreno (TM) 740', 'Mali-G78 MP14'), so allow it.
  const strongGpu = /rtx|radeon\s*rx|apple\s*m\d|apple\s*gpu|adreno\s*(?:\(tm\)\s*)?(7|8)|mali-g[7-9]|geforce\s*(gtx|rtx)|arc\s*a\d/.test(gpu);
  const mem = hints.deviceMemory ?? 4;
  const cores = hints.cores ?? 4;

  if (weakGpu) return 'low';
  if (hints.isMobile) {
    if (mem <= 3 || cores <= 4) return 'low';
    if (strongGpu && mem >= 6) return 'high';
    return 'medium';
  }
  // Desktop / laptop / Chromebook.
  if (mem <= 4 && cores <= 4) return 'medium';
  if (strongGpu && mem >= 8 && cores >= 8) return 'high';
  if (cores <= 2) return 'low';
  return 'medium';
}

/** Resolves the player's choice into a preset plus whether adaptive scaling should run. */
export function resolveQuality(choice: QualityChoice, hints: DeviceHints): { preset: QualityPreset; adaptive: boolean; detected: QualityTier } {
  const detected = detectQualityTier(hints);
  if (choice === 'auto') return { preset: QUALITY_PRESETS[detected], adaptive: true, detected };
  return { preset: QUALITY_PRESETS[choice], adaptive: false, detected };
}

export interface FrameSample {
  /** Total frame time in milliseconds (sim + render). */
  ms: number;
}

export interface PerfSummary {
  fps: number;
  p50: number;
  p95: number;
  p99: number;
  frames: number;
  worst: number;
}

/** Frame-time summary over a rolling window — the numbers a portal's QA team asks for. */
export function perfSummary(samples: readonly number[]): PerfSummary {
  if (!samples.length) return { fps: 0, p50: 0, p95: 0, p99: 0, frames: 0, worst: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)))];
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  return {
    fps: mean > 0 ? 1000 / mean : 0,
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    frames: sorted.length,
    worst: sorted[sorted.length - 1],
  };
}

export interface AdaptiveOptions {
  /** Lowest scale the controller may choose. */
  minScale: number;
  /** Scale used at (and above) the target frame rate. */
  maxScale: number;
  /** Frame time we are aiming for, in ms (16.7 for 60 fps). */
  targetMs: number;
  /** How many frames to look at before deciding. */
  window?: number;
  /** Downgrade immediately if a single frame is this many times over target. */
  panicFactor?: number;
}

/**
 * Adaptive render-scale controller.
 *
 * Rules (all covered by tests):
 *  - it only *drops* after a sustained window of frames over budget (or one panic frame),
 *  - it only *raises* after a longer sustained window comfortably under budget,
 *  - it is asymmetric on purpose: fast down, slow up, so it never oscillates,
 *  - it is clamped to [minScale, maxScale] and quantised to 0.05 steps.
 */
export class AdaptiveResolution {
  private readonly window: number;
  private readonly panicFactor: number;
  private readonly dropThreshold: number;
  private readonly raiseThreshold: number;
  private readonly dropWindow: number;
  private readonly raiseWindow: number;
  private samples: number[] = [];
  private scale: number;
  private slowStreak = 0;
  private fastStreak = 0;

  constructor(private readonly opts: AdaptiveOptions, startScale?: number) {
    this.window = opts.window ?? 30;
    this.panicFactor = opts.panicFactor ?? 2.6;
    this.dropThreshold = opts.targetMs * 1.25;
    this.raiseThreshold = opts.targetMs * 0.92;
    this.dropWindow = opts.window ?? 30;
    this.raiseWindow = (opts.window ?? 30) * 4;
    this.scale = this.quantise(startScale ?? opts.maxScale);
  }

  get current(): number { return this.scale; }

  private quantise(v: number): number {
    return Math.round(Math.min(this.opts.maxScale, Math.max(this.opts.minScale, v)) * 20) / 20;
  }

  /** Feed one frame; returns a new scale only when it should change, otherwise null. */
  sample(ms: number): number | null {
    this.samples.push(ms);
    if (this.samples.length > this.window) this.samples.shift();
    const mean = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;

    if (ms > this.opts.targetMs * this.panicFactor) { this.slowStreak += this.dropWindow; }
    else if (mean > this.dropThreshold) this.slowStreak += 1;
    else this.slowStreak = 0;
    if (mean < this.raiseThreshold) this.fastStreak += 1;
    else this.fastStreak = 0;

    if (this.slowStreak >= this.dropWindow) {
      this.slowStreak = 0;
      const next = this.quantise(this.scale - 0.1);
      if (next < this.scale) { this.scale = next; this.fastStreak = 0; return next; }
      return null;
    }
    if (this.fastStreak >= this.raiseWindow) {
      this.fastStreak = 0;
      const next = this.quantise(this.scale + 0.05);
      if (next > this.scale) { this.scale = next; return next; }
    }
    return null;
  }

  /** Called when the player changes quality or the tab comes back: snap to a known scale. */
  reset(scale: number): void {
    this.scale = this.quantise(scale);
    this.samples = [];
    this.slowStreak = 0;
    this.fastStreak = 0;
  }
}
