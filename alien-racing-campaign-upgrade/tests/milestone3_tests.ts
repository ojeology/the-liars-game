/**
 * Milestone 3 pure-logic tests: red-gate beta Pulse Mine, Double Strike type +
 * targeting, drift strips + automatic corner drift charge, AI brain rules.
 * Run: npx esbuild tests/milestone3_tests.ts --bundle --platform=node --outfile=/tmp/m3.cjs && node /tmp/m3.cjs
 */
import { buildTrackData, wrapIndex } from '../src/game/track/trackData';
import { PowerGateSystem } from '../src/game/powerups/powerGate';
import { PlayerPowerUps } from '../src/game/powerups/playerPowerUps';
import { isGreenPowerUp, POWERUP, BEGINNER_POWER_UPS } from '../src/game/powerups/powerupTypes';
import { decideAiPowerUp, pickDoubleStrikeTarget, AiSituation } from '../src/game/powerups/aiPowerUpBrain';
import { DRIFT_STRIP_SPECS, stripAtIndex } from '../src/game/racing/driftStrips';
import { cornerAhead, driftIntent } from '../src/game/racing/assistedDrift';
import { KartPhysics } from '../src/game/vehicle/kartPhysics';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { deployGeometryFor, DEPLOY_GEOMETRIES } from '../src/game/characters/driverRig';

let failed = 0;
function ok(cond: boolean, name: string, detail = '') {
  if (!cond) { failed++; console.log(`FAIL: ${name} ${detail}`); }
  else console.log(`ok: ${name}`);
}

const track = buildTrackData();

// ---------- Double Strike is an ordinary slot power-up ----------
ok(isGreenPowerUp('doubleStrike'), 'doubleStrike is a valid ordinary power-up type');
ok(BEGINNER_POWER_UPS.includes('doubleStrike'), 'Double Strike joins the beginner pool');
const inv = new PlayerPowerUps();
ok(inv.store('doubleStrike').type === 'collected' && inv.held === 'doubleStrike', 'Double Strike stores in the single slot');
ok(inv.store('pulseMine').type === 'rejectedFull' && inv.held === 'doubleStrike', 'A held Double Strike is never overwritten');
const act = inv.activate();
ok(act?.type === 'activated' && act.powerUp === 'doubleStrike' && inv.held === null, 'Double Strike activates manually and clears the slot');
ok(inv.store('pulseMine').type === 'collected', 'Red-gate Pulse Mine stores in the ordinary slot (beta)');

// ---------- Red gate beta rule ----------
const pg = new PowerGateSystem(track, Math.random);
pg.gates.forEach((g) => { g.cooldownRemaining = 0; g.inside.clear(); });
const red = pg.gates.find((g) => g.spec.category === 'red')!;
ok(!pg.redGatePlayerLocked(), 'Red gates unlocked for the player in beta');
const r1 = pg.evaluateRacer('player', red.x, red.z, false);
ok(r1.some((e) => e.outcome === 'awarded' && e.powerUp === 'pulseMine'), 'Player receives Pulse Mine from red gate', JSON.stringify(r1));
ok(red.cooldownRemaining > 0, 'Red gate cooldown starts after award');
pg.evaluateRacer('player', red.x + 90, red.z + 90, false);
pg.gates.forEach((g) => { g.cooldownRemaining = 0; });
const r2 = pg.evaluateRacer('player', red.x, red.z, true);
ok(r2.some((e) => e.outcome === 'full'), 'Full slot passes through red gate untouched');
const r3 = pg.evaluateRacer('rival-3', red.x, red.z, false) ;
ok(r3.every((e) => e.outcome !== 'awarded'), 'AI does not draw Pulse Mine from red gate');

// ---------- Double Strike targeting ----------
ok(pickDoubleStrikeTarget([{ id: 'a', along: 30, across: 2 }, { id: 'b', along: -10, across: 1 }]) === 'a', 'Targeting prefers rival ahead');
ok(pickDoubleStrikeTarget([{ id: 'b', along: -12, across: 1 }]) === 'b', 'Targeting allows nearby rival behind');
ok(pickDoubleStrikeTarget([{ id: 'far', along: 90, across: 0 }]) === null, 'Never targets beyond ahead range');
ok(pickDoubleStrikeTarget([{ id: 'far', along: -60, across: 0 }]) === null, 'Never targets beyond behind range');
ok(pickDoubleStrikeTarget([]) === null, 'No target in empty field');
ok(pickDoubleStrikeTarget([{ id: 'near', along: 12, across: 5 }, { id: 'far', along: 40, across: 0 }]) === 'near', 'Nearest ahead wins');
ok(pickDoubleStrikeTarget([{ id: 'bd', along: -40, across: 0 }, { id: 'bn', along: -9, across: 0 }]) === 'bn', 'Nearest behind wins when nothing ahead');

// ---------- AI brain: Double Strike gating ----------
const base: AiSituation = {
  held: 'doubleStrike', rivalAhead: 30, rivalBehind: null, underFire: false,
  shielded: false, voltActive: false, deployingMine: false,
  metresBehindPlayer: 10, onStraight: true, cooldownReady: true,
  doubleStrikeAhead: 30, doubleStrikeBehind: null, striking: false,
};
ok(decideAiPowerUp(base) === 'doubleStrike', 'AI fires Double Strike at rival ahead in range');
ok(decideAiPowerUp({ ...base, doubleStrikeAhead: null, doubleStrikeBehind: 20, rivalAhead: null, rivalBehind: 20 }) === 'doubleStrike', 'AI fires Double Strike at rival behind in range');
ok(decideAiPowerUp({ ...base, doubleStrikeAhead: null, doubleStrikeBehind: null, rivalAhead: null, rivalBehind: null }) === null, 'AI never fires Double Strike without a target');
ok(decideAiPowerUp({ ...base, doubleStrikeAhead: 90 }) === null, 'AI holds Double Strike when target out of range');
ok(decideAiPowerUp({ ...base, striking: true }) === null, 'AI does not re-fire while striking');
ok(decideAiPowerUp({ ...base, cooldownReady: false }) === null, 'AI respects activation cooldown');
ok(decideAiPowerUp({ ...base, deployingMine: true }) === null, 'AI holds Double Strike while deploying a mine');

// ---------- Drift strips ----------
ok(DRIFT_STRIP_SPECS.length >= 4, 'Drift strips exist on multiple corners', `${DRIFT_STRIP_SPECS.length}`);
for (const spec of DRIFT_STRIP_SPECS) {
  ok(stripAtIndex(track.count, spec.startSample), `Strip ${spec.id} covers its start sample`);
  ok(stripAtIndex(track.count, wrapIndex(spec.startSample + spec.lengthSamples - 1, track.count)), `Strip ${spec.id} covers its end sample`);
  // A strip must sit on a corner approach: cornerAhead sees a corner from near its end.
  const info = cornerAhead(track, wrapIndex(spec.startSample + spec.lengthSamples, track.count));
  ok(info.cornerSign !== 0, `Strip ${spec.id} precedes a real corner`, JSON.stringify(info));
}
let straightStrips = 0;
for (let i = 0; i < track.count; i += 7) {
  if (stripAtIndex(track.count, i) && cornerAhead(track, i).cornerSign === 0 && cornerAhead(track, wrapIndex(i + 30, track.count)).cornerSign === 0) straightStrips++;
}
ok(straightStrips === 0, 'No drift strip sits on a plain straight', `${straightStrips}`);

// ---------- Automatic drift + strip charge (physics) ----------
const phys = new KartPhysics();
phys.reset(0, 0, 0, 0.4);
const surf = { lateral: 0, rightX: 1, rightZ: 0, onShoulder: false };
// Accelerate on the spot.
for (let i = 0; i < 240; i++) phys.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
ok(phys.state.forwardSpeed >= 30, 'Kart reaches cornering speed');
// Strip charge banks meter even before any drift.
phys.addStripCharge(0.5);
ok(phys.state.driftCharge >= 0.5 && phys.state.driftTier >= 1, 'Strip charge banks tier-1 meter', phys.state.driftCharge.toFixed(2));
// Automatic drift engages with the signal + steer (no button anywhere).
for (let i = 0; i < 30; i++) phys.step(1 / 60, { steer: 0.8, autoDrift: true, brake: false }, surf, true);
ok(phys.state.drifting, 'Auto-drift signal starts the drift at speed with steer');
ok(phys.state.driftCharge > 0.5, 'Drift keeps charging from the strip bank', phys.state.driftCharge.toFixed(2));
// Corner exit (signal off) releases nitro from the banked charge.
let nitro = false;
for (let i = 0; i < 10; i++) { phys.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true); if (phys.state.nitroActive) nitro = true; }
ok(nitro, 'Corner-exit auto release fires nitro boost');
// No drift signal -> no drift even with full steer.
const phys2 = new KartPhysics();
phys2.reset(0, 0, 0, 0.4);
for (let i = 0; i < 240; i++) phys2.step(1 / 60, { steer: 1, autoDrift: false, brake: false }, surf, true);
ok(!phys2.state.drifting, 'No auto-drift signal means no drifting (straights stay clean)');

// ---------- driftIntent: button-free, but player-driven ----------
const cornerIdx = DRIFT_STRIP_SPECS[1].startSample + 40;
const cInfo = cornerAhead(track, cornerIdx);
const into = cInfo.cornerSign;   // steering value that points INTO this corner
ok(cInfo.cornerSign !== 0, 'Corner ahead is detected for the drift scan');
ok(driftIntent(into, cInfo, true).assisting, 'Steering into the corner signals the button-free drift');
ok(driftIntent(into * 0.5, cInfo, true).assisting, 'A firm steer into the corner is enough intent');
ok(driftIntent(0, cInfo, true).steer === 0 && !driftIntent(0, cInfo, true).assisting, 'Hands-off: no drift and untouched steering (the game does not drive itself)');
ok(!driftIntent(-into, cInfo, true).assisting, 'Steering away from the corner never drifts');
ok(driftIntent(-into, cInfo, true).steer === -into, 'Full counter-steer authority: player steer passes through untouched');
ok(!driftIntent(into, cInfo, false).assisting, 'Drift stays off when not allowed (e.g. airborne)');

// ---------- RivalRacer Double Strike + strips ----------
const rival = new RivalRacer(track, { startIndex: 100, racingLine: 0 });
ok(rival.startDoubleStrike('player'), 'AI racer starts Double Strike sequence');
ok(rival.isStriking && rival.strikeTargetId === 'player', 'Strike state records locked target');
ok(!rival.startDoubleStrike('boss'), 'Second strike refuses while one is running');
let shots: number[] = [];
for (let i = 0; i < POWERUP.double_strike_seconds * 60 + 30; i++) {
  rival.update(1 / 60, true, 1, 0);
  if (rival.justFiredShot > 0) shots.push(rival.justFiredShot);
}
ok(shots.length === 2 && shots[0] === 1 && shots[1] === 2, 'AI strike fires exactly two distinct shots', JSON.stringify(shots));
ok(!rival.isStriking, 'Strike sequence ends and restores normal driving');
// Mine deploy still works for every AI racer.
ok(rival.startMineDeploy(), 'AI racer starts mine deployment');
let planted = false;
for (let i = 0; i < POWERUP.mine_deploy_seconds * 60 + 5; i++) {
  rival.update(1 / 60, true, 1, 0);
  if (rival.justPlantedMine) planted = true;
}
ok(planted && !rival.isDeployingMine && rival.deploysCompleted === 1, 'AI mine deployment plants and completes');
// Strip boost converts banked charge into a boost on exit.
rival.onDriftStrip = true;
for (let i = 0; i < 170; i++) rival.update(1 / 60, true, 1, 0);
ok(rival.stripCharge > 0.6, 'AI banks strip charge while on a strip', rival.stripCharge.toFixed(2));
rival.onDriftStrip = false;
rival.update(1 / 60, true, 1, 0);
ok(rival.stripBoostRemaining > 0 && rival.stripCharge === 0, 'AI strip boost triggers on strip exit');

// ---------- EMP Nova (R0-Z1K signature) ----------
rival.heldPowerUp = 'voltSurge';
rival.shieldRemaining = 3;
rival.voltRemaining = 2;
rival.stripCharge = 0.8;
rival.startDoubleStrike('player');
const speedBeforeEmp = rival.speed;
rival.applyEmpHit();
ok(rival.heldPowerUp === null && rival.shieldRemaining === 0 && rival.voltRemaining === 0 && rival.stripCharge === 0, 'EMP Nova wipes held power, shield, volt and strip charge');
ok(!rival.isStriking && rival.strikeTargetId === '', 'EMP Nova cancels a running Double Strike');
ok(rival.spin > 0 && rival.speed <= speedBeforeEmp * POWERUP.emp_speed_keep + 0.01, 'EMP Nova spins the rival and cuts speed to the EMP keep share', `${speedBeforeEmp.toFixed(1)} -> ${rival.speed.toFixed(1)}`);
ok(POWERUP.emp_radius === 30 && POWERUP.emp_boss_trigger_range < POWERUP.emp_radius, 'EMP constants: radius 30 with a shorter boss trigger range');

// ---------- Universal deploy geometry per vehicle category ----------
for (const kind of ['kart', 'speedster', 'monster', 'bike', 'truck', 'hover', 'trike', 'boss']) {
  const geo = DEPLOY_GEOMETRIES[kind];
  ok(!!geo && geo.hopX > 1 && geo.plantZ < geo.hopZ && geo.arcOut > 0.3, `Deploy geometry exists for ${kind}`, JSON.stringify(geo));
}
ok(deployGeometryFor('monster').hopX > deployGeometryFor('bike').hopX, 'Monster-truck driver exits wider than the bike rider (climb-down vs dismount)');
ok(deployGeometryFor('hover').arcOut < deployGeometryFor('kart').arcOut, 'Hover pilot lowers gently instead of leaping');
ok(deployGeometryFor('kart').hopX === 1.65 && deployGeometryFor('kart').hopZ === -3.85, 'Kart geometry preserves the approved boss deployment points');

// ---------- M8 advanced effects on AI racers ----------
{
  const m8r = new RivalRacer(track, { startIndex: 200, racingLine: 0, random: () => 0.5 });
  for (let i = 0; i < 120; i++) m8r.update(1 / 60, true, 1, 0);
  const cruise = m8r.state.forwardSpeed;
  ok(cruise > 15, 'M8 rival reaches cruise before effects', cruise.toFixed(1));
  m8r.applyGravityFlip();
  let peakFloat = 0;
  for (let i = 0; i < 85; i++) { m8r.update(1 / 60, true, 1, 0); peakFloat = Math.max(peakFloat, m8r.state.airHeight); }
  ok(m8r.gravityActive && peakFloat > 2.2, 'Gravity Flip lifts the AI kart high (float peak)', peakFloat.toFixed(2));
  const speedWhileFloating = m8r.state.forwardSpeed;
  for (let i = 0; i < 130; i++) m8r.update(1 / 60, true, 1, 0);
  ok(!m8r.gravityActive && m8r.state.airHeight === 0, 'Gravity Flip ends and the kart slams back to the road');
  ok(speedWhileFloating < cruise, 'Gravity Flip slows forward progress while floating', `${speedWhileFloating.toFixed(1)} vs ${cruise.toFixed(1)}`);
  m8r.applyShrink();
  ok(m8r.shrunk && m8r.shrinkRemaining > 4, 'Shrink Ray shrinks the AI racer for ~5s');
  for (let i = 0; i < 60; i++) m8r.update(1 / 60, true, 1, 0);
  ok(m8r.shrunk, 'Shrink still active after 1s');
  for (let i = 0; i < 260; i++) m8r.update(1 / 60, true, 1, 0);
  ok(!m8r.shrunk, 'Shrink wears off and the racer regrows');
  m8r.applyEggCreature();
  ok(m8r.eggActive, 'Alien Egg creature grabs the AI steering');
  for (let i = 0; i < 60; i++) m8r.update(1 / 60, true, 1, 0);
  ok(m8r.eggActive, 'Egg creature still attached after 1s');
  for (let i = 0; i < 160; i++) m8r.update(1 / 60, true, 1, 0);
  ok(!m8r.eggActive, 'Egg creature eventually lets go');
  // Teleport / pull primitives used by Body Swap, UFO drop-back and Pocket Black Hole.
  const beforeProg = m8r.progressFloat;
  m8r.teleportTo(beforeProg + 40, 3);
  ok(Math.abs(m8r.progressFloat - (((beforeProg + 40) % track.count + track.count) % track.count)) < 0.01 && m8r.lateral === 3, 'teleportTo moves the racer along the track (Body Swap / UFO)');
  m8r.pullAlong(2, -1);
  ok(m8r.lateral === 2, 'pullAlong nudges lateral (Black Hole pull)');
  m8r.applyGravityFlip();
  m8r.teleportTo(300, 0);
  ok(!m8r.gravityActive && m8r.state.airHeight === 0, 'teleport cancels a Gravity Flip float');
}

console.log(`\nFAILED: ${failed}`);
if (failed > 0) process.exit(1);
