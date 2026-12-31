/**
 * Render-quality + adaptive-resolution tests (pure logic, no browser).
 *
 * These lock the contract that keeps the game above 30 fps on a mid-range phone:
 * tier detection, presets that genuinely differ, and an adaptive controller that drops fast,
 * recovers slowly and never oscillates.
 *
 *   npx esbuild tests/quality_tests.ts --bundle --platform=node --outfile=/tmp/qt.cjs && node /tmp/qt.cjs
 */
import { AdaptiveResolution, detectQualityTier, perfSummary, resolveQuality, QUALITY_PRESETS } from '../src/game/config/quality';

let pass = 0, fail = 0;
const ok = (c: unknown, label: string) => { if (c) { pass++; console.log(`✓ ${label}`); } else { fail++; console.log(`✗ FAIL ${label}`); } };

// ---- tier detection
console.log('\n[Q1] Device tier detection');
ok(detectQualityTier({ isMobile: true, deviceMemory: 2, cores: 4 }) === 'low', 'a 2 GB phone starts on low');
ok(detectQualityTier({ isMobile: true, deviceMemory: 6, cores: 8, gpuRenderer: 'Adreno (TM) 740' }) === 'high', 'a modern flagship phone starts on high');
ok(detectQualityTier({ isMobile: true, deviceMemory: 4, cores: 8 }) === 'medium', 'a mid-range phone starts on medium');
ok(detectQualityTier({ isMobile: false, deviceMemory: 4, cores: 4 }) === 'medium', 'a 4 GB Chromebook-class laptop starts on medium');
ok(detectQualityTier({ isMobile: false, deviceMemory: 16, cores: 16, gpuRenderer: 'NVIDIA GeForce RTX 4070' }) === 'high', 'a gaming desktop starts on high');
ok(detectQualityTier({ isMobile: false, gpuRenderer: 'Intel(R) UHD Graphics 620' }) === 'low', 'weak integrated graphics start on low');
ok(detectQualityTier({ isMobile: true, software: true }) === 'low', 'a software rasteriser always starts on low');

// ---- presets make the trade visible
console.log('\n[Q2] Presets actually differ');
ok(QUALITY_PRESETS.low.postFx === false && QUALITY_PRESETS.high.postFx, 'bloom is off on low and on for high');
ok(QUALITY_PRESETS.low.shadows === false && QUALITY_PRESETS.high.shadows, 'shadows are off on low');
ok(QUALITY_PRESETS.low.maxPixelRatio < QUALITY_PRESETS.high.maxPixelRatio, 'low renders fewer pixels than high');
ok(QUALITY_PRESETS.low.particleScale < QUALITY_PRESETS.high.particleScale, 'low emits fewer particles');
ok(QUALITY_PRESETS.low.cullDistance < QUALITY_PRESETS.high.cullDistance, 'low culls props sooner');
ok(resolveQuality('auto', { isMobile: true, deviceMemory: 2 }).adaptive, "'auto' keeps adaptive resolution on");
ok(!resolveQuality('low', { isMobile: false, deviceMemory: 32, cores: 32 }).adaptive, 'an explicit tier locks the resolution');

// ---- adaptive resolution
console.log('\n[Q3] Adaptive resolution');
{
  const opts = { minScale: 0.6, maxScale: 1, targetMs: 1000 / 60, window: 20 };
  const good = new AdaptiveResolution(opts, 1);
  let changed = 0;
  for (let i = 0; i < 400; i++) if (good.sample(12) !== null) changed++;
  ok(good.current === 1 && changed === 0, 'a comfortable frame rate never touches the resolution');

  const bad = new AdaptiveResolution(opts, 1);
  let drops = 0;
  for (let i = 0; i < 400; i++) if (bad.sample(30) !== null) drops++;
  ok(bad.current < 1 && drops >= 1, `a sustained 30 ms average drops the scale (${bad.current.toFixed(2)}×)`);

  const floor = new AdaptiveResolution(opts, 1);
  for (let i = 0; i < 4000; i++) floor.sample(60);
  ok(floor.current === opts.minScale, `the scale never goes below the floor (${floor.current.toFixed(2)}×)`);

  const panic = new AdaptiveResolution(opts, 1);
  let firstDrop = -1;
  for (let i = 0; i < 40; i++) if (panic.sample(i === 3 ? 200 : 16) !== null && firstDrop < 0) firstDrop = i;
  ok(firstDrop >= 0 && firstDrop < 20, `one 200 ms hitch triggers an immediate drop (frame ${firstDrop})`);

  const recover = new AdaptiveResolution(opts, 0.6);
  for (let i = 0; i < 2000; i++) recover.sample(10);
  ok(recover.current > 0.6, `it recovers when frames get cheap again (${recover.current.toFixed(2)}×)`);

  // Asymmetry: does not oscillate between two scales on a borderline workload.
  const wobble = new AdaptiveResolution(opts, 0.8);
  const seen = new Set<number>();
  for (let i = 0; i < 1200; i++) { wobble.sample(i % 3 === 0 ? 22 : 15); seen.add(wobble.current); }
  ok(seen.size <= 3, `a borderline workload settles instead of oscillating (${seen.size} distinct scales)`);
  ok([...seen].every((v) => v >= opts.minScale - 1e-9 && v <= opts.maxScale + 1e-9), 'every scale stays inside the clamps');
}

// ---- summary maths
console.log('\n[Q4] Frame-time summary');
{
  const s = perfSummary([16, 16, 16, 16, 16, 16, 16, 16, 16, 16]);
  ok(Math.abs(s.fps - 62.5) < 0.01 && s.p95 === 16 && s.p99 === 16, `steady 16 ms reads as ${s.fps.toFixed(0)} fps with tight percentiles`);
  const spike = perfSummary([16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 120]);
  ok(spike.p95 >= 16 && spike.worst === 120, `a single 120 ms hitch shows up in the worst/P99 (${spike.p99.toFixed(0)} ms)`);
  ok(perfSummary([]).fps === 0, 'an empty window reports zero instead of NaN');
}

console.log(`\nQuality tests: ${pass}/${pass + fail} passed`);
if (fail > 0) process.exitCode = 1;
