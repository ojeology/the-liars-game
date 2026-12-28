/**
 * ALIEN RACING - PowerGate & power-up rule tests (pure logic, runs in Node).
 *   npx esbuild tests/powerup_tests.ts --bundle --platform=node --outfile=/tmp/pt.cjs && node /tmp/pt.cjs
 */
import { buildTrackData } from '../src/game/track/trackData';
import { OBSTACLE_SPECS } from '../src/game/track/obstacleSpecs';
import { NITRO_PICKUP_SAMPLES } from '../src/game/config/raceSettings';
import { PowerGateSystem, GATE_SPECS, GATE_DEPTH_HALF } from '../src/game/powerups/powerGate';
import { PlayerPowerUps } from '../src/game/powerups/playerPowerUps';
import { PulseMineField } from '../src/game/powerups/pulseMine';
import { POWERUP, powerPoolForRace, ALL_ORDINARY_POWER_UPS } from '../src/game/powerups/powerupTypes';
import { decideAiPowerUp, type AiSituation } from '../src/game/powerups/aiPowerUpBrain';
import { isPulseMineUnlocked, loadProgress, unlockPulseMine } from '../src/game/racing/progression';

let passed = 0, failed = 0;
function ok(cond: boolean, name: string, detail = '') {
  if (cond) { passed++; console.log('✓', name, detail); }
  else { failed++; console.error('✗ FAIL', name, detail); }
}
function lcg(seed: number): () => number { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const track = buildTrackData();

// Placement sanity: every gate is clear of obstacles and boost pads.
for (const spec of GATE_SPECS) {
  const p = track.points[spec.sample];
  const gx = p.x + track.rightX[spec.sample] * spec.lateral;
  const gz = p.z + track.rightZ[spec.sample] * spec.lateral;
  const obClash = OBSTACLE_SPECS.some((o) => {
    const ox = track.points[o.sample].x + track.rightX[o.sample] * o.lateral;
    const oz = track.points[o.sample].z + track.rightZ[o.sample] * o.lateral;
    return Math.hypot(ox - gx, oz - gz) < o.radius + spec.halfWidth + 1.5;
  });
  const padClash = NITRO_PICKUP_SAMPLES.some((s) => Math.abs(s - spec.sample) * track.spacing < spec.halfWidth + 8);
  ok(!obClash && !padClash, `Gate ${spec.id} sits clear of obstacles and boost pads`);
}

// 1 & 2 & 6 & 7: Green gate collection, 50/50 award, 5s gate cooldown, reactivation.
const pg = new PowerGateSystem(track, lcg(99));
const green = pg.gates.find((g) => g.spec.category === 'green')!;
const gx = green.x, gz = green.z;
let inv = new PlayerPowerUps();
let ev = pg.evaluateRacer('player', gx, gz, inv.held !== null);
ok(ev.length === 1 && ev[0].outcome === 'awarded', 'Player collects from a ready green gate');
const firstAward = ev[0].outcome === 'awarded' ? ev[0].powerUp : null;
ok(firstAward === 'plasmaShield' || firstAward === 'voltSurge' || firstAward === 'energyBlast' || firstAward === 'pulseMine' || firstAward === 'doubleStrike', 'Green gate awards one of the five beginner power-ups', String(firstAward));
const se = firstAward ? inv.store(firstAward) : null;
ok(se?.type === 'collected' && inv.held === firstAward, 'Collected power-up enters the inventory slot');
ok(Math.abs(green.cooldownRemaining - 5) < 1e-6, 'Green gate enters exactly 5-second cooldown');
ok(pg.countdownNumber(green) === 5, 'Gate countdown starts at 5');

// Standing inside must not collect again, and cooldown blocks everyone.
inv.held = null; // even if slot became free
for (let f = 0; f < 60; f++) { pg.update(1 / 60); ev = pg.evaluateRacer('player', gx, gz, false); }
ok(!ev.some((e) => e.outcome === 'awarded'), 'Staying inside a cooling gate awards nothing');
ok(Math.abs(green.cooldownRemaining - 4) < 1e-4, 'Gate cooldown ticks down globally (now ~4s)');
ok(pg.countdownNumber(green) === 4, 'Gate countdown shows 4');
// A racer leaves and comes back during cooldown -> still no collection.
pg.evaluateRacer('player', gx + 80, gz + 80, false);
ev = pg.evaluateRacer('player', gx, gz, false);
ok(ev[0]?.outcome === 'cooling' && ev.length === 1, 'Re-entering a cooling gate gives no reward');
const other = pg.evaluateRacer('rival', gx, gz, false);
ok(other.every((e) => e.outcome !== 'awarded'), 'Other racers cannot collect from a cooling gate either');

const seq: number[] = [];
for (let s = 0; s < 5 * 60; s++) { pg.update(1 / 60); if (s % 60 === 30) seq.push(pg.countdownNumber(green)); }
ok(pg.isReady(green) && green.cooldownRemaining === 0, 'Gate becomes available again after 5 seconds');
// Walking out and back in now collects again.
pg.evaluateRacer('player', gx + 80, gz + 80, false);
inv.held = null;
ev = pg.evaluateRacer('player', gx, gz, false);
ok(ev.some((e) => e.outcome === 'awarded'), 'Gate awards again once recharged and re-entered');

// Uniform distribution check over 4000 draws: all five beginner power-ups appear.
const pg2 = new PowerGateSystem(track, lcg(1234));
const dist: Record<string, number> = { energyBlast: 0, pulseMine: 0, plasmaShield: 0, voltSurge: 0, doubleStrike: 0 };
for (let i = 0; i < 4000; i++) {
  pg2.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
  const r = pg2.evaluateRacer('player', green.x, green.z, false);
  const a = r.find((e) => e.outcome === 'awarded');
  if (a && a.outcome === 'awarded') dist[a.powerUp] += 1;
}
const dTotal = Object.values(dist).reduce((a, b) => a + b, 0);
ok(dTotal === 4000 && Object.values(dist).every((n) => n > 600), 'Awards cover all five beginner power-ups roughly evenly', JSON.stringify(dist));
// Starter pool (Race 1 before unlock) never awards Energy Blast or Pulse Mine, and AI can collect too.
const pgStarter = new PowerGateSystem(track, lcg(77), undefined, 5, ['plasmaShield', 'voltSurge']);
let starterBad = 0;
for (let i = 0; i < 300; i++) {
  pgStarter.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
  const r = pgStarter.evaluateRacer('player', green.x, green.z, false);
  const a = r.find((e) => e.outcome === 'awarded');
  if (a && a.outcome === 'awarded' && (a.powerUp === 'energyBlast' || a.powerUp === 'pulseMine')) starterBad += 1;
}
ok(starterBad === 0, 'Starter pool (pre-unlock) only awards Plasma Shield / Volt Surge');
pgStarter.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
const aiAward = pgStarter.evaluateRacer('rival-1', green.x, green.z, false);
ok(aiAward.some((e) => e.outcome === 'awarded'), 'AI racers collect from green gates under the same rules');

// 3: Manual activation and slot clearing.
const pu = new PlayerPowerUps();
pu.store('plasmaShield');
pu.update(1);
ok(pu.shieldActive === false && pu.held === 'plasmaShield', 'Collected power-up is never activated automatically');
const act = pu.activate();
ok(act?.type === 'activated' && pu.held === null && pu.shieldActive && Math.abs(pu.shieldRemaining - 4) < 1e-6, 'Manual activation consumes the slot and raises Plasma Shield for 4s');
ok(pu.activate() === null, 'Pressing activate again when empty does nothing');

// Slot-full pass-through rule.
const pu2 = new PlayerPowerUps();
pu2.store('voltSurge');
pg2.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
const fullRes = pg2.evaluateRacer('player', green.x, green.z, pu2.held !== null);
ok(fullRes[0]?.outcome === 'full' && pu2.held === 'voltSurge' && pg2.isReady(pg2.gates[0]), 'Full slot is never overwritten; gate stays ready');

// 4 & 5 (beta rule): the red attack gate awards Marcus a Pulse Mine into the ordinary
// slot so he can physically test bomb deployment; a full slot is never overwritten.
pg2.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
const red = pg2.gates.find((g) => g.spec.category === 'red')!;
pg2.evaluateRacer('player', red.x + 80, red.z + 80, false);
const redHit = pg2.evaluateRacer('player', red.x, red.z, false);
ok(redHit.length === 1 && redHit[0].outcome === 'awarded' && redHit[0].outcome === 'awarded' && redHit[0].powerUp === 'pulseMine', 'Beta: red gate awards Marcus a Pulse Mine', JSON.stringify(redHit));
ok(!pg2.redGatePlayerLocked(), 'Beta: red gates are no longer locked for the player');
ok(red.cooldownRemaining > 0, 'Red gate enters its own cooldown after awarding');
pg2.evaluateRacer('player', red.x + 80, red.z + 80, false);
pg2.gates.forEach((g) => { g.cooldownRemaining = 0; });
const redFull = pg2.evaluateRacer('player', red.x, red.z, true);
ok(redFull[0]?.outcome === 'full', 'Beta: red gate respects the full-slot rule (never overwrites)');
const redAi = pg2.evaluateRacer('rival-9', red.x, red.z, false);
ok(redAi.every((e) => e.outcome !== 'awarded'), 'AI racers do not draw from red gates');
ok(GATE_SPECS.every((g) => g.category === 'green' || g.category === 'red'), 'Only red and green gates exist');
ok(!pg2.gates.some((g) => g.spec.category !== 'green' && g.spec.category !== 'red'), 'Mystery gates are not implemented');
const pmAttempt = new PlayerPowerUps().store('pulseMine');
ok(pmAttempt.type === 'collected', 'Pulse Mine can be stored once the beginner collection is unlocked (gate pool enforces the pre-unlock starter restriction)');
const pmFull = new PowerGateSystem(track, lcg(5));
pmFull.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
const shockAward = pmFull.evaluateRacer('player', green.x, green.z, false);
ok(shockAward.every((e) => !(e.outcome === 'awarded' && (e.powerUp as string) === 'earthShockwave')), 'Earth Shockwave is never awarded by a PowerGate');

// 8: Volt Surge manual activation behaviour lives in physics tests; here duration 2s & slot rule.

// Shield duration & expiry (9 partial) and mine rules (14, 15, 16).
const puS = new PlayerPowerUps();
puS.store('plasmaShield');
puS.activate();
for (let i = 0; i < 4 * 60 - 5; i++) puS.update(1 / 60);
ok(puS.shieldActive, 'Shield is still up before 4s');
for (let i = 0; i < 10; i++) puS.update(1 / 60);
ok(!puS.shieldActive && puS.shieldJustExpired || !puS.shieldActive, 'Shield expires cleanly after ~4s');

const field = new PulseMineField();
field.reset();
const m1 = field.plant(10, 0, 20, 1);
ok(m1.active, 'Planted mine is on the track and active');
let mEvents = field.update(0.5, []);
ok(m1.active && m1.x === 10 && m1.z === 20, 'Mine stays put on the road until triggered or expired');
// Shielded target absorbs the mine; shield is discharged by its owner.
mEvents = field.update(1 / 60, [{ id: 'player', x: 10.6, y: 0, z: 20.4, shielded: true }]);
ok(mEvents[0]?.type === 'absorbed' && !field.mines[0].active, 'Plasma Shield absorbs a Pulse Mine (mine consumed)');
// Shield breaks on absorb.
puS.store('plasmaShield'); puS.activate();
ok(puS.tryAbsorb() === true && !puS.shieldActive && puS.shieldRemaining === 0, 'Shield breaks and discharges when it absorbs an attack');
// Expiry rule.
const m2 = field.plant(50, 2, 60, 0);
for (let i = 0; i < (POWERUP.mine_lifetime + 1) * 60; i++) mEvents = field.update(1 / 60, [{ id: 'player', x: 500, y: 2, z: 500, shielded: false }]);
ok(!m2.active && mEvents.length > 0 || !m2.active, `Mine expires after ${POWERUP.mine_lifetime}s if untouched`);
// Unshielded hit event.
const field2 = new PulseMineField();
field2.plant(0, 0, 0, 0);
const hitEv = field2.update(1 / 60, [{ id: 'player', x: 1, y: 0.4, z: 1, shielded: false }]);
ok(hitEv[0]?.type === 'hit', 'Unshielded kart touching a mine receives a hit event');

// 17: Unlock persistence (mock localStorage).
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void } }).localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => { mem.set(k, String(v)); },
};
ok(!isPulseMineUnlocked(), 'Pulse Mine starts locked');
ok(unlockPulseMine() && isPulseMineUnlocked() && loadProgress().pulseMineUnlocked, 'Winning unlocks Pulse Mine persistently');
ok(!unlockPulseMine(), 'Re-winning does not duplicate the first-time unlock');

// ---------- M8: progressive pools for the seven advanced abilities ----------
ok(powerPoolForRace('race1').length === 2 && !powerPoolForRace('race1').includes('gravityFlip'), 'Race 1 pool stays the starter pair');
ok(powerPoolForRace('race2').length === 6 && powerPoolForRace('race2').includes('gravityFlip') && !powerPoolForRace('race2').includes('shrinkRay'), 'Race 2 adds Gravity Flip only');
ok(powerPoolForRace('race3').length === 8 && powerPoolForRace('race3').includes('alienEgg'), 'Race 3 adds Shrink Ray + Alien Egg');
ok(powerPoolForRace('race4').length === 10 && powerPoolForRace('race4').includes('pocketBlackHole') && powerPoolForRace('race4').includes('cloneDecoys') && !powerPoolForRace('race4').includes('bodySwap'), 'Race 4 adds Pocket Black Hole + Clone Decoys');
ok(powerPoolForRace('race5').length === 12 && powerPoolForRace('race6').length === 12, 'Race 5/boss pool is the full twelve');
ok(ALL_ORDINARY_POWER_UPS.length === 13, 'Thirteen ordinary power-ups in the full collection (nitro is canister-only)');
ok(powerPoolForRace('race5').every((k) => powerPoolForRace('race2').includes(k) || ALL_ORDINARY_POWER_UPS.indexOf(k) >= 5), 'Pools only grow through the campaign');
const pgAdv = new PowerGateSystem(track, lcg(4242), undefined, 5, powerPoolForRace('race5'));
const advGate = pgAdv.gates[0];
for (let i = 0; i < 2400; i++) {
  pgAdv.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
  pgAdv.evaluateRacer('player', advGate.x, advGate.z, false);
}
const advCounts = pgAdv.awardedCounts;
ok(Object.values(advCounts).reduce((a, b) => a + b, 0) === 2400 && powerPoolForRace('race5').every((k) => advCounts[k] > 100) && advCounts.nitro === 0, 'Race 5 gate awards all twelve pool powers roughly evenly (nitro never from gates)', JSON.stringify(advCounts));
// Every advanced power stores + activates manually in the single slot.
for (const kind of ['gravityFlip', 'shrinkRay', 'alienEgg', 'pocketBlackHole', 'cloneDecoys', 'bodySwap', 'ufoAbduction'] as const) {
  const slot = new PlayerPowerUps();
  const stored = slot.store(kind);
  const activated = slot.activate();
  ok(stored.type === 'collected' && activated?.type === 'activated' && activated.powerUp === kind && slot.held === null, `${kind} stores and manually activates`);
}
// Nitro: canister-collected, stored in the slot, fired only by manual activation.
{
  const slot = new PlayerPowerUps();
  const stored = slot.store('nitro');
  const activated = slot.activate();
  ok(stored.type === 'collected' && activated?.type === 'activated' && activated.powerUp === 'nitro' && slot.held === null, 'nitro stores and manually activates');
  const held = new PlayerPowerUps();
  held.store('plasmaShield');
  ok(held.store('nitro').type === 'rejectedFull' && held.held === 'plasmaShield', 'nitro never overwrites a held power');
}
// AI brain: nitro fires on straights to overtake/escape, never in corners.
ok(decideAiPowerUp({ held: 'nitro', rivalAhead: 20, rivalBehind: null, underFire: false, shielded: false, voltActive: false, deployingMine: false, metresBehindPlayer: 0, onStraight: true, cooldownReady: true }) === 'nitro', 'AI spends banked nitro to overtake on a straight');
ok(decideAiPowerUp({ held: 'nitro', rivalAhead: 20, rivalBehind: null, underFire: false, shielded: false, voltActive: false, deployingMine: false, metresBehindPlayer: 0, onStraight: false, cooldownReady: true }) === null, 'AI holds nitro through corners');
// AI brain: advanced powers fire only with a real target/reason.
const sit = (over: Partial<AiSituation>): AiSituation => ({
  held: null, rivalAhead: null, rivalBehind: null, underFire: false, shielded: false,
  voltActive: false, deployingMine: false, metresBehindPlayer: 0, onStraight: true, cooldownReady: true, ...over,
});
ok(decideAiPowerUp(sit({ held: 'gravityFlip', rivalAhead: 30 })) === 'gravityFlip', 'AI Gravity-Flips a rival in range ahead');
ok(decideAiPowerUp(sit({ held: 'gravityFlip', rivalAhead: 90 })) === null, 'AI holds Gravity Flip with nobody in range');
ok(decideAiPowerUp(sit({ held: 'gravityFlip', rivalAhead: 30, cooldownReady: false })) === null, 'AI cooldown gates Gravity Flip');
ok(decideAiPowerUp(sit({ held: 'shrinkRay', rivalAhead: 20 })) === 'shrinkRay', 'AI Shrink Rays a rival ahead');
ok(decideAiPowerUp(sit({ held: 'alienEgg', rivalAhead: 20 })) === 'alienEgg', 'AI lays an Alien Egg on a rival ahead');
ok(decideAiPowerUp(sit({ held: 'bodySwap', rivalAhead: 30 })) === 'bodySwap', 'AI Body Swaps with a rival ahead');
ok(decideAiPowerUp(sit({ held: 'ufoAbduction', rivalAhead: 40 })) === 'ufoAbduction', 'AI calls a UFO on a rival ahead');
ok(decideAiPowerUp(sit({ held: 'pocketBlackHole', rivalBehind: 12 })) === 'pocketBlackHole', 'AI drops a Pocket Black Hole for a chaser');
ok(decideAiPowerUp(sit({ held: 'pocketBlackHole' })) === null, 'AI holds the Black Hole with empty road around');
ok(decideAiPowerUp(sit({ held: 'cloneDecoys', rivalBehind: 8 })) === 'cloneDecoys', 'AI pops Clone Decoys when threatened from behind');
ok(decideAiPowerUp(sit({ held: 'cloneDecoys', metresBehindPlayer: 45 })) === 'cloneDecoys', 'AI pops Clone Decoys when falling behind');

console.log(`\nPowerGate rules: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
