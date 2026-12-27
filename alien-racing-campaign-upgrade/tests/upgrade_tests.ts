/**
 * ALIEN RACING - upgrade acceptance tests (pure logic, runs in Node).
 *   npx esbuild tests/upgrade_tests.ts --bundle --platform=node --outfile=/tmp/ut2.cjs && node /tmp/ut2.cjs
 * Covers: save migration, beginner unlock, AI brain situations, assisted drift
 * corner detection, ramp jumps in physics, blast disruption, AI racer state,
 * ramp profiles and obstacle fairness.
 */
import { buildTrackData, wrapIndex } from '../src/game/track/trackData';
import { OBSTACLE_SPECS } from '../src/game/track/obstacleSpecs';
import { BEGINNER_POWER_UPS, POWERUP } from '../src/game/powerups/powerupTypes';
import { decideAiPowerUp, AiSituation } from '../src/game/powerups/aiPowerUpBrain';
import { assistedSteer, cornerAhead } from '../src/game/racing/assistedDrift';
import { KartPhysics } from '../src/game/vehicle/kartPhysics';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { applyRaceResult, defaultSave, loadCampaign, saveCampaign } from '../src/game/campaign/campaign';
import type { CampaignSave } from '../src/game/campaign/campaignData';

let passed = 0, failed = 0;
function ok(cond: boolean, name: string, detail = '') {
  if (cond) { passed++; console.log('✓', name, detail); }
  else { failed++; console.error('✗ FAIL', name, detail); }
}

// ---------- save migration & beginner unlock ----------
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } }).localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => { mem.set(k, String(v)); },
};
const legacy = defaultSave();
delete (legacy as Partial<CampaignSave>).beginnerPowerUpsUnlocked;
legacy.races.race1 = { stars: 1, completed: true, bestTimeMs: 90000, bestPosition: 1, firstClear: true, podiumRewarded: false, thirdStarRewarded: false };
legacy.techParts = 123;
saveCampaign(legacy);
const migrated = loadCampaign();
ok(migrated.beginnerPowerUpsUnlocked === true, 'Existing save with Race 1 completed migrates to beginner unlock');
ok(migrated.techParts === 123 && migrated.races.race1?.completed === true, 'Migration preserves existing progress');
mem.clear();
ok(loadCampaign().beginnerPowerUpsUnlocked === false, 'Fresh save starts without the beginner unlock');
const fresh = defaultSave();
const res = applyRaceResult(fresh, 'race1', { finished: true, position: 1, totalRacers: 1, raceTimeMs: 80000, overtakes: 0, powerUpsUsed: 0, hitsTaken: 0 });
ok(res.save.beginnerPowerUpsUnlocked === true, 'Completing Race 1 (First Contact) unlocks all five beginner power-ups at once');
ok(res.grant.lines.some((l) => l.includes('Beginner power-ups unlocked')), 'Unlock is reported in the race reward lines');
ok(BEGINNER_POWER_UPS.length === 5 && BEGINNER_POWER_UPS.includes('energyBlast') && BEGINNER_POWER_UPS.includes('pulseMine') && BEGINNER_POWER_UPS.includes('doubleStrike'), 'Beginner collection is exactly the five specified abilities');

// ---------- AI brain situations (spec table) ----------
const base: AiSituation = {
  held: null, rivalAhead: null, rivalBehind: null, underFire: false, shielded: false,
  voltActive: false, deployingMine: false, metresBehindPlayer: 0, onStraight: true, cooldownReady: true,
};
ok(decideAiPowerUp({ ...base, held: 'energyBlast', rivalAhead: 30 }) === 'energyBlast', 'AI: rival ahead in range -> Energy Blast');
ok(decideAiPowerUp({ ...base, held: 'energyBlast', rivalAhead: 90 }) === null, 'AI: rival out of blast range -> hold');
ok(decideAiPowerUp({ ...base, held: 'pulseMine', rivalBehind: 14 }) === 'pulseMine', 'AI: rival chasing behind -> Pulse Mine');
ok(decideAiPowerUp({ ...base, held: 'pulseMine', rivalBehind: null }) === null, 'AI: nobody behind -> keep the mine');
ok(decideAiPowerUp({ ...base, held: 'plasmaShield', underFire: true }) === 'plasmaShield', 'AI: being targeted -> Plasma Shield');
ok(decideAiPowerUp({ ...base, held: 'plasmaShield', rivalBehind: 10 }) === 'plasmaShield', 'AI: rival closing from behind -> Plasma Shield');
ok(decideAiPowerUp({ ...base, held: 'voltSurge', metresBehindPlayer: 60 }) === 'voltSurge', 'AI: falling behind -> Volt Surge');
ok(decideAiPowerUp({ ...base, held: 'voltSurge', rivalAhead: 10, onStraight: true }) === 'voltSurge', 'AI: overtaking opportunity on a straight -> Volt Surge');
ok(decideAiPowerUp({ ...base, held: 'voltSurge', rivalAhead: 10, onStraight: false }) === null, 'AI: no boost into a corner');
ok(decideAiPowerUp({ ...base, held: 'energyBlast', rivalAhead: 20, cooldownReady: false }) === null, 'AI: activation cooldown blocks spam');
ok(decideAiPowerUp({ ...base, held: 'pulseMine', rivalBehind: 12, deployingMine: true }) === null, 'AI: cannot drop a mine mid-deployment');

// ---------- assisted drift corner detection on the real track ----------
const track = buildTrackData();
let leftCorner = -1, rightCorner = -1, straight = -1;
for (let i = 0; i < track.count; i++) {
  const c = cornerAhead(track, i);
  if (c.cornerSign < 0 && leftCorner < 0) leftCorner = i;
  if (c.cornerSign > 0 && rightCorner < 0) rightCorner = i;
  if (c.cornerSign === 0 && straight < 0 && i > 40) straight = i;
  if (leftCorner >= 0 && rightCorner >= 0 && straight >= 0) break;
}
ok(leftCorner >= 0 && rightCorner >= 0, 'Track has both left and right corners for assisted drift', `L@${leftCorner} R@${rightCorner}`);
ok(straight >= 0, 'Track has straights where assisted drift must stay off', `straight@${straight}`);
if (rightCorner >= 0) {
  const info = cornerAhead(track, rightCorner);
  const a = assistedSteer(0, info, true);
  ok(!a.assisting && a.steer === 0, 'Zero player steering: NO auto-steer (the game must not play itself)');
  const b = assistedSteer(0.6, info, true);
  ok(b.assisting && b.steer > 0.7, 'Steering INTO a right corner amplifies that steer right', b.steer.toFixed(2));
  const c = assistedSteer(-0.6, info, true);
  ok(!c.assisting && c.steer === -0.6, 'Counter-steering is never overridden by the assist');
  const d = assistedSteer(0.6, info, false);
  ok(!d.assisting && d.steer === 0.6, 'No assist while auto-drift is not allowed (e.g. airborne)');
}
if (leftCorner >= 0) {
  const a = assistedSteer(-0.6, cornerAhead(track, leftCorner), true);
  ok(a.assisting && a.steer < -0.7, 'Steering INTO a left corner amplifies that steer left', a.steer.toFixed(2));
}
if (straight >= 0) {
  const a = assistedSteer(0.1, cornerAhead(track, straight), true);
  ok(!a.assisting && Math.abs(a.steer - 0.1) < 1e-9, 'Straight road: no unwanted drift assist (wall-side driving unaffected)');
}

// ---------- ramp jump physics ----------
{
  const p = new KartPhysics();
  p.reset(0, 0, 0, 0);
  p.state.forwardSpeed = 42;
  const surf = (y: number) => ({ lateral: 0, rightX: 1, rightZ: 0, onShoulder: false, surfaceY: y });
  const input = { steer: 0, drift: false, brake: false };
  // Climb a ramp profile (steep rise), then the lip drops away.
  for (let k = 0; k <= 10; k++) p.step(1 / 60, input, surf(2.9 * (0.55 * (k / 10) + 0.45 * Math.pow(k / 10, 3))), true);
  let sawAir = false, sawLand = false, maxAir = 0;
  p.step(1 / 60, input, surf(0.1), true); // lip drop
  for (let k = 0; k < 180; k++) {
    p.step(1 / 60, input, surf(0.1), true);
    if (p.state.airborne) { sawAir = true; maxAir = Math.max(maxAir, p.state.airHeight); }
    if (p.state.justLanded) sawLand = true;
  }
  ok(sawAir && maxAir > 0.5, 'Fast kart launches off a ramp lip and leaves the ground', `peak ${maxAir.toFixed(2)}m`);
  ok(sawLand && !p.state.airborne && p.state.airHeight === 0, 'Kart lands ballistically and settles (suspension takes the hit)');
  ok(p.state.forwardSpeed > 15, 'Jump keeps forward momentum (no teleport/stop)');
}

// ---------- blast disruption & AI racer combat state ----------
{
  const p = new KartPhysics();
  p.reset(0, 0, 0, 0);
  p.state.forwardSpeed = 40;
  p.applyBlastDisruption();
  ok(p.state.forwardSpeed < 40 * 0.6 && p.state.mineDisruptRemaining > 0, 'Energy Blast hit cuts speed and disturbs steering briefly');
  ok(POWERUP.shockwave_radius > 0 && POWERUP.shockwave_speed_keep < 1, 'Earth Shockwave tuned: bounded radius, speed cost, finite disruption');
}
{
  const r = new RivalRacer(track, { startIndex: 100, racingLine: 0 });
  r.activateShield(4);
  ok(r.shielded && r.absorbShield() && !r.shielded, 'AI Plasma Shield blocks one hit and discharges');
  r.triggerAiVolt(2);
  ok(r.voltActive, 'AI Volt Surge activation registers (visible trail + boost)');
  r.heldPowerUp = 'energyBlast';
  ok(r.heldPowerUp === 'energyBlast', 'AI stores one held beginner power-up');
  r.applyImpact(1, 0.5);
  ok(r.isSpinning, 'AI impact (blast/shockwave) spins/disrupts the racer briefly');
}

// ---------- ramps & obstacle fairness ----------
ok(track.ramps.length === 3, 'Track has three jump ramps', `${track.ramps.length}`);
for (const ramp of track.ramps) {
  const lipY = track.points[ramp.lipSample].y;
  const startY = track.points[ramp.startSample].y;
  const afterY = track.points[(ramp.lipSample + 2) % track.count].y;
  ok(lipY > startY + ramp.height * 0.6 && afterY < lipY - ramp.height * 0.5, `Ramp@${ramp.startSample} rises to a lip then drops (launch)`, `lip ${lipY.toFixed(1)}`);
  const landingClash = OBSTACLE_SPECS.some((o) => {
    const d = ((o.sample - ramp.lipSample) % track.count + track.count) % track.count;
    return d >= 0 && d <= 26;
  });
  ok(!landingClash, `Ramp@${ramp.startSample} landing zone is obstacle-free`);
}
for (const o of OBSTACLE_SPECS) {
  const clearLeft = (o.lateral - o.radius) + track.roadHalfWidth;
  const clearRight = track.roadHalfWidth - (o.lateral + o.radius);
  ok(Math.max(clearLeft, clearRight) >= 9, `Obstacle@${o.sample} leaves a >=9u avoidance route`, `clear ${Math.max(clearLeft, clearRight).toFixed(1)}u`);
}
ok(track.points.some((pt) => pt.y > 4), 'Track has genuinely elevated sections');
console.log(`\nUpgrade tests: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
