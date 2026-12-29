/**
 * Deterministic circuit planner.
 *
 * The four original circuits in trackLayout.ts were hand-tuned sample by sample.
 * The seven campaign worlds added later need the same guarantees (ramps only on
 * sustained straights, drift strips on corner approaches, apex-cut shortcuts on the
 * inside of real corners, obstacles spaced out and clear of every piece of corner
 * furniture) but hand-tuning 7 × ~30 sample indices is error prone. Instead each new
 * world defines only its control-point loop, and this planner derives the furniture
 * from the sampled centreline with pure, testable rules:
 *
 *  - `measure()` re-samples the loop exactly like trackData.ts does (closed
 *    centripetal Catmull-Rom, 900 spaced samples) and computes signed curvature.
 *  - `planCircuit()` picks ramp / strip / chevron / shortcut / obstacle / canister
 *    samples from that curvature profile.
 *
 * Everything here is a pure function of the control points, so a circuit is
 * identical on every device and in every test.
 */
import * as THREE from 'three';
import type { ApexCutSpec, ChevronSpec, LayoutDriftStrip, RampSpec } from './trackLayout';
import type { ObstacleSpec } from './obstacleSpecs';

export const PLANNER_SAMPLE_COUNT = 900;

export interface CircuitMeasure {
  count: number;
  spacing: number;
  /** Signed curvature per sample in radians per sample (+ = left-hand bend). */
  curvature: Float32Array;
  /** Smoothed |curvature| used for straightness tests. */
  bend: Float32Array;
}

/** Re-samples a control-point loop and measures its curvature. */
export function measureCircuit(controlPoints: ReadonlyArray<readonly [number, number, number]>): CircuitMeasure {
  const curve = new THREE.CatmullRomCurve3(controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 'centripetal');
  const pts = curve.getSpacedPoints(PLANNER_SAMPLE_COUNT).slice(0, PLANNER_SAMPLE_COUNT);
  const n = pts.length;
  const headings = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    headings[i] = Math.atan2(next.x - prev.x, next.z - prev.z);
  }
  const curvature = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let d = headings[(i + 1) % n] - headings[(i - 1 + n) % n];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curvature[i] = d / 2;
  }
  // Smooth |curvature| over a ±6 sample window so single-sample noise cannot win.
  const bend = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -6; k <= 6; k++) sum += Math.abs(curvature[(i + k + n) % n]);
    bend[i] = sum / 13;
  }
  let length = 0;
  for (let i = 0; i < n; i++) length += pts[i].distanceTo(pts[(i + 1) % n]);
  return { count: n, spacing: length / n, curvature, bend };
}

const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** true when samples [from, from+span] are all straighter than `maxBend`. */
function isStraight(m: CircuitMeasure, from: number, span: number, maxBend: number): boolean {
  for (let k = 0; k < span; k++) if (m.bend[wrap(from + k, m.count)] > maxBend) return false;
  return true;
}

/**
 * Finds corners as contiguous runs of sustained bend (a single-sample spike is not a
 * corner). Returns each run's peak sample, its peak bend and its length, strongest first.
 */
export function cornerRuns(m: CircuitMeasure, minBend: number): Array<{ peak: number; bend: number; length: number }> {
  const n = m.count;
  const runs: Array<{ peak: number; bend: number; length: number }> = [];
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (seen[i] || m.bend[i] < minBend) continue;
    // Walk forward through the corner, tolerating short dips below the threshold.
    const members: number[] = [];
    let gap = 0;
    let k = i;
    while (gap <= 6 && members.length < n) {
      const s = wrap(k, n);
      if (m.bend[s] >= minBend) { members.push(s); gap = 0; } else gap++;
      k++;
      if (k - i > n) break;
    }
    if (members.length < 8) { seen[i] = 1; continue; }
    let peak = members[0];
    for (const s of members) { seen[s] = 1; if (m.bend[s] > m.bend[peak]) peak = s; }
    runs.push({ peak, bend: m.bend[peak], length: members.length });
  }
  runs.sort((a, b) => b.bend - a.bend);
  // Keep corners that do not overlap each other.
  const out: Array<{ peak: number; bend: number; length: number }> = [];
  for (const r of runs) {
    if (out.every((o) => Math.min(Math.abs(o.peak - r.peak), n - Math.abs(o.peak - r.peak)) > 40)) out.push(r);
  }
  return out;
}

export interface PlannedCircuit {
  nitroPickups: number[];
  chevrons: ChevronSpec[];
  driftStrips: LayoutDriftStrip[];
  apexCuts: ApexCutSpec[];
  obstacles: ObstacleSpec[];
  ramps: RampSpec[];
}

export interface PlanOptions {
  /** World flavour for obstacle kinds (industrial worlds get crates, wild ones rocks). */
  crateBias?: number;
  /** Ramp height range in metres. */
  rampHeight?: [number, number];
  /** Number of shortcuts (1..3). */
  shortcuts?: number;
  /** Sign label painted on the shortcut entrance board. */
  shortcutName?: string;
}

/**
 * Derives the corner furniture for a circuit.
 * Every placement respects one invariant set, checked in tests/campaign_tests.ts:
 *  - ramps sit only on sustained straights (approach + landing clear),
 *  - strips sit on the approach to a corner, never on a ramp,
 *  - apex cuts sit on the inside of a corner and span it,
 *  - obstacles are >= 26 samples apart and clear of ramps, strips and cuts,
 *  - canisters sit on straights, clear of everything else.
 */
export function planCircuit(controlPoints: ReadonlyArray<readonly [number, number, number]>, options: PlanOptions = {}): PlannedCircuit {
  const m = measureCircuit(controlPoints);
  const n = m.count;
  const crateBias = options.crateBias ?? 0.35;
  const [rampLo, rampHi] = options.rampHeight ?? [3.0, 3.6];
  const shortcutCount = options.shortcuts ?? 2;
  const rampSpan = 11;

  // ---- ramps: sustained straights, spread around the lap -------------------
  const ramps: RampSpec[] = [];
  const rampStarts: number[] = [];
  const targets = [0.08, 0.42, 0.74];
  for (const t of targets) {
    const want = Math.round(t * n);
    let found = -1;
    for (let off = 0; off < n / 2 && found < 0; off++) {
      for (const cand of [want + off, want - off]) {
        const s = wrap(cand, n);
        if (!isStraight(m, s - 14, rampSpan + 60, 0.0075)) continue;
        if (rampStarts.some((r) => Math.abs(r - s) < 90 || Math.abs(r - s) > n - 90)) continue;
        found = s;
        break;
      }
    }
    if (found < 0) continue;
    rampStarts.push(found);
    const wobble = Math.sin(found * 0.11) * 0.5 + 0.5;
    ramps.push({ startSample: found, length: rampSpan, height: Number((rampLo + (rampHi - rampLo) * wobble).toFixed(2)) });
  }

  // ---- corners: drift strips on the approach, chevrons + shortcuts on apex --
  const corners = cornerRuns(m, 0.008);
  const driftStrips: LayoutDriftStrip[] = [];
  for (let i = 0; i < corners.length && driftStrips.length < 4; i++) {
    const peak = corners[i].peak;
    const start = wrap(peak - 22, n);
    if (rampStarts.some((r) => ((start - r + n) % n) < 26 || ((r - start + n) % n) < 26)) continue;
    if (driftStrips.some((d) => Math.abs(((start - d.startSample + n) % n)) < 40)) continue;
    driftStrips.push({ id: `strip-${driftStrips.length + 1}`, startSample: start, lengthSamples: 18 });
  }
  driftStrips.sort((a, b) => a.startSample - b.startSample);

  const chevrons: ChevronSpec[] = corners.slice(0, 3).map((c, i) => ({
    sample: c.peak,
    // Boards sit on the outside of the bend so they read as "the corner goes that way".
    side: (m.curvature[c.peak] > 0 ? 'left' : 'right') as 'left' | 'right',
    count: i === 0 ? 4 : 3,
  }));

  const apexCuts: ApexCutSpec[] = [];
  for (const c of corners) {
    if (apexCuts.length >= shortcutCount) break;
    // Shortcuts only on real corners (a straight-line cut would be a cheat).
    if (c.bend < 0.009 || c.length < 12) continue;
    if (rampStarts.some((r) => ((c.peak - r + n) % n) < 40 || ((r - c.peak + n) % n) < 40)) continue;
    if (driftStrips.some((d) => Math.abs(((c.peak - d.startSample + n) % n)) < 18)) continue;
    // Inside of the bend: positive curvature = left-hand bend => inside is track-left.
    apexCuts.push({ centreSample: c.peak, spanSamples: 34, side: m.curvature[c.peak] > 0 ? -1 : 1, name: options.shortcutName });
  }

  // ---- canisters: straights, clear of ramps and shortcut mouths -------------
  const nitroPickups: number[] = [];
  for (const t of [0.16, 0.5, 0.84]) {
    const want = Math.round(t * n);
    for (let off = 0; off < 120; off++) {
      const s = wrap(want + (off % 2 === 0 ? off : -off) * 3, n);
      if (!isStraight(m, s, 12, 0.009)) continue;
      if (rampStarts.some((r) => Math.abs(((s - r + n) % n)) < 20)) continue;
      if (apexCuts.some((c) => Math.abs(((s - c.centreSample + n) % n)) < 40)) continue;
      if (nitroPickups.some((c) => Math.abs(((s - c + n) % n)) < 60)) continue;
      nitroPickups.push(s);
      break;
    }
  }

  // ---- obstacles: straights and corner entries, evenly spaced ---------------
  const occupied = (s: number): boolean => {
    if (rampStarts.some((r) => {
      // Ramps occupy their own span plus a landing window.
      const d = ((s - r + n) % n);
      return d < 50;
    })) return true;
    if (driftStrips.some((d) => Math.abs(((s - d.startSample + n) % n)) < 16)) return true;
    if (apexCuts.some((c) => Math.abs(((s - c.centreSample + n) % n)) < 26)) return true;
    if (nitroPickups.some((c) => Math.abs(((s - c + n) % n)) < 12)) return true;
    return false;
  };
  const obstacles: ObstacleSpec[] = [];
  const lanes = [5.4, -5.6, 5.8, -5.4, 5.6];
  for (let s = 40; s < n - 40 && obstacles.length < 10; s += 9) {
    if (obstacles.some((o) => Math.abs(o.sample - s) < 26)) continue;
    if (occupied(s)) continue;
    // Obstacles go on gentle bends or straights only (never in a tight corner).
    if (m.bend[s] > 0.02) continue;
    const k = obstacles.length;
    const crate = Math.abs(Math.sin((s + k * 13) * 0.37)) < crateBias;
    obstacles.push({
      sample: s,
      lateral: lanes[k % lanes.length],
      kind: crate ? 'crates' : 'rocks',
      radius: crate ? 1.3 : 1.65,
    });
  }

  return { nitroPickups, chevrons, driftStrips, apexCuts, obstacles, ramps };
}
