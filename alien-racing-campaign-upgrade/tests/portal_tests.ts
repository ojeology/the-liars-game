/**
 * Portal boot tests (pure logic, no browser).
 *
 * These lock the rules a portal submission is judged against:
 *   - a portal embed boots straight into gameplay (no landing page, no hub detour)
 *   - no custom fullscreen control and no outgoing links in a portal build
 *   - a bad or missing `?portal=` value never traps the player on a black screen
 *
 *   npx esbuild tests/portal_tests.ts --bundle --platform=node --outfile=/tmp/pt.cjs && node /tmp/pt.cjs
 */
import { parsePortal, resetPortalCache, readPortal } from '../src/game/config/portal';

let pass = 0, fail = 0;
const ok = (c: unknown, label: string) => { if (c) { pass++; console.log(`✓ ${label}`); } else { fail++; console.log(`✗ FAIL ${label}`); } };

// ---- the site build
console.log('\n[P1] Our own site build');
{
  const p = parsePortal('');
  ok(p.id === 'none' && !p.isPortal, 'no query string means the plain site build');
  ok(!p.autoStart, 'the site build still opens on the landing page');
  ok(p.showFullscreen, 'the site build keeps the custom fullscreen button');
  ok(p.showExternalLinks, 'the site build keeps outgoing links');
  ok(!p.letterbox, 'the site build fills the viewport (no letterbox bars)');
}

// ---- CrazyGames
console.log('\n[P2] CrazyGames embed');
{
  const p = parsePortal('?portal=crazygames');
  ok(p.id === 'crazygames' && p.isPortal, 'portal=crazygames is recognised');
  ok(p.autoStart, 'boots straight into gameplay (0 clicks to the first lap)');
  ok(!p.showFullscreen, 'no custom fullscreen button (CrazyGames rejects the build over it)');
  ok(!p.showExternalLinks, 'no outgoing links');
  ok(p.letterbox, 'letterboxed to 16:9 inside their iframe');
}

// ---- Poki
console.log('\n[P3] Poki embed');
{
  const p = parsePortal('?portal=poki');
  ok(p.id === 'poki' && p.isPortal, 'portal=poki is recognised');
  ok(p.autoStart && !p.showFullscreen && !p.showExternalLinks && p.letterbox, 'same rules as CrazyGames');
}

// ---- QA switches
console.log('\n[P4] QA switches');
{
  const p = parsePortal('?portal=crazygames&autostart=0');
  ok(p.isPortal && !p.autoStart, 'autostart=0 keeps the portal layout but lands on the hub');
  ok(!p.showFullscreen, 'the fullscreen button still stays hidden with autostart=0');
  const local = parsePortal('?portal=local');
  ok(local.isPortal && local.autoStart && local.letterbox, 'portal=local runs the portal path against a local file');
  const q = parsePortal('?portal=poki&quality=low&perf=1');
  ok(q.id === 'poki', 'other query parameters do not break portal detection');
  const auto = parsePortal('?portal=crazygames', { autostart: '0' });
  ok(!auto.autoStart, 'an explicit autostart option overrides the URL');
}

// ---- hostile input
console.log('\n[P5] Bad input never breaks the boot');
{
  ok(parsePortal('?portal=').id === 'none', 'an empty portal value falls back to the site build');
  ok(parsePortal('?portal=steam').id === 'none', 'an unknown portal falls back instead of throwing');
  ok(parsePortal('?PORTAL=CrazyGames').id === 'crazygames', 'case and spacing are tolerated');
  ok(parsePortal('?portal=crazygames').showFullscreen === false, 'fallbacks cannot accidentally re-enable fullscreen');
}

// ---- memoised reader
console.log('\n[P6] readPortal()');
{
  resetPortalCache();
  const first = readPortal();
  const second = readPortal();
  ok(first === second, 'the parsed config is memoised (stable object across renders)');
  ok(typeof first.isPortal === 'boolean', 'readPortal() works with no portal argument (node has no DOM)');
}

console.log(`\nPortal tests: ${pass}/${pass + fail} passed`);
if (fail > 0) process.exitCode = 1;
