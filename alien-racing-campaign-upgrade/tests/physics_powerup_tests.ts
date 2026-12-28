/**
 * Tests for Volt Surge, Pulse Mine disruption, countdown cheating and the 1s deploy timing.
 *   npx esbuild tests/physics_powerup_tests.ts --bundle --platform=node --outfile=/tmp/pp.cjs && node /tmp/pp.cjs
 */
import { VEHICLE_SETTINGS as S } from '../src/game/config/vehicleSettings';
import { POWERUP } from '../src/game/powerups/powerupTypes';
import { RIVAL_SETTINGS as R } from '../src/game/config/raceSettings';
import { KartPhysics } from '../src/game/vehicle/kartPhysics';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { RaceSession } from '../src/game/racing/raceSession';
import { MineDirector } from '../src/game/racing/mineDirector';
import { buildTrackData, projectToTrack } from '../src/game/track/trackData';

let passed = 0, failed = 0;
function ok(c: boolean, name: string, detail = '') {
  if (c) { passed++; console.log('✓', name, detail); } else { failed++; console.error('✗ FAIL', name, detail); }
}
const track = buildTrackData();
const surf = { lateral: 0, rightX: 1, rightZ: 0, onShoulder: false };

// Volt Surge: never runs unless explicitly triggered.
const p = new KartPhysics();
p.reset(0, 0, 0, 0.4);
for (let i = 0; i < 300; i++) p.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
const normalTop = p.state.forwardSpeed;
ok(!p.state.voltSurgeActive && normalTop < 56, `Without activation there is no Volt Surge (cruise ${normalTop.toFixed(1)} u/s)`);

// Volt Surge top speed & duration & smooth ending.
p.triggerVoltSurge(POWERUP.volt_duration, POWERUP.volt_surge_speed);
let peak = 0;
for (let i = 0; i < POWERUP.volt_duration * 60 - 4; i++) { p.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true); peak = Math.max(peak, p.state.forwardSpeed); }
ok(p.state.voltSurgeActive && peak > normalTop + 6 && peak <= POWERUP.volt_surge_speed + 1.5, `Volt Surge gives a noticeable, bounded speed burst (${peak.toFixed(1)} vs normal ${normalTop.toFixed(1)} u/s)`);

let maxDropStep = 0, prev = p.state.forwardSpeed;
const endValues: number[] = [];
for (let i = 0; i < 60; i++) {
  p.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  maxDropStep = Math.max(maxDropStep, prev - p.state.forwardSpeed);
  prev = p.state.forwardSpeed;
  if (i % 20 === 0) endValues.push(p.state.forwardSpeed);
}
ok(!p.state.voltSurgeActive && maxDropStep < 1.5, 'Volt Surge ends smoothly without an abrupt speed snap', `samples ${endValues.map((v) => v.toFixed(1)).join(' -> ')}`);

// Volt Surge keeps normal steering behaviour (cannot be uncontrollable).
p.reset(0, 0, 0, 0.4);
for (let i = 0; i < 200; i++) p.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
const a1 = p.state.heading;
for (let i = 0; i < 60; i++) p.step(1 / 60, { steer: 0.6, autoDrift: false, brake: false }, surf, true);
const turnWithoutVolt = Math.abs(p.state.heading - a1);
p.reset(0, 0, 0, 0.4);
for (let i = 0; i < 200; i++) p.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
p.triggerVoltSurge(3);
const a2 = p.state.heading;
for (let i = 0; i < 60; i++) p.step(1 / 60, { steer: 0.6, autoDrift: false, brake: false }, surf, true);
const turnWithVolt = Math.abs(p.state.heading - a2);
ok(turnWithVolt >= turnWithoutVolt - 0.12 && turnWithVolt < S.max_yaw_rate * 1.1, 'Steering stays normal during Volt Surge', `${turnWithoutVolt.toFixed(2)} vs ${turnWithVolt.toFixed(2)} rad/s`);

// Mine disruption: never airborne, never immobilised, recovers after ~1.8s.
const d = new KartPhysics();
d.reset(0, 0, 0, 0.4);
for (let i = 0; i < 200; i++) d.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
const beforeMine = d.state.forwardSpeed;
d.applyMineDisruption(POWERUP.mine_disrupt_seconds, POWERUP.mine_speed_keep);
ok(d.state.forwardSpeed < beforeMine * 0.6, 'Pulse Mine hit cuts speed sharply at impact', `${beforeMine.toFixed(0)} -> ${d.state.forwardSpeed.toFixed(0)}`);
let minY = 999, maxHeightDelta = 0, minSpeed = 999;
const startY = d.state.y;
for (let i = 0; i < POWERUP.mine_disrupt_seconds * 60; i++) {
  d.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  minSpeed = Math.min(minSpeed, d.state.forwardSpeed);
  maxHeightDelta = Math.max(maxHeightDelta, Math.abs(d.state.hopOffset));
}
ok(minSpeed > 5, 'Kart keeps rolling and never becomes permanently immobilised', `min ${minSpeed.toFixed(1)}`);
// Stage 1 boss upgrade: an unshielded Pulse Mine hit now launches the kart into a brief
// barrel roll (exciting but fair: low hop, full rotation, always lands and keeps driving).
{
  const b = new KartPhysics();
  b.reset(0, 0, 0, 0.4);
  for (let i = 0; i < 180; i++) b.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  b.applyMineDisruption();
  let peakLaunch = 0, peakSpin = 0, minSpd = 999, landedAt = -1;
  for (let i = 0; i < 120; i++) {
    b.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
    peakLaunch = Math.max(peakLaunch, b.state.launchOffset);
    peakSpin = Math.max(peakSpin, Math.abs(b.state.launchSpin));
    minSpd = Math.min(minSpd, b.state.forwardSpeed);
    if (landedAt < 0 && i > 5 && b.state.launchOffset === 0) landedAt = i;
  }
  ok(peakLaunch > 0.25 && peakSpin > 5.8, `Mine blast launches the kart into a visible low hop and one full barrel roll (peak ${peakLaunch.toFixed(2)} m, ${(peakSpin / (2 * Math.PI)).toFixed(2)} rotations)`);
  ok(landedAt > 20 && landedAt < 70 && b.state.launchOffset === 0 && b.state.launchSpin === 0, `Kart lands cleanly after the flip (${(landedAt / 60).toFixed(2)} s airborne)`);
  ok(minSpd > 5 && b.state.forwardSpeed > 22, 'Kart keeps rolling through the launch and drives on after recovery');
  ok(maxHeightDelta < 0.01, 'The blast uses its own launch channel (no conflict with the drift hop)');
}

d.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
ok(d.state.mineDisruptRemaining === 0, 'Mine disruption ends after ~1.8 seconds');

// Race countdown: 3 -> 2 -> cheat (Volt Surge before GO) -> GO.
const sess = new RaceSession(3, true);
const log: Array<{ kind: string; t: number }> = [];
sess.beginIntro(3, true);
let clock = 0;
const track2 = buildTrackData();
const rival = new RivalRacer(track2, { startIndex: track2.count - 3, racingLine: 2.8 });
rival.reset(track2.count - 3);
const heroStartS = track2.points[track2.count - 15];
let countEvents = 0;
while (sess.phase !== 'racing' && clock < 20) {
  const dt = 1 / 60; clock += dt;
  for (const e of sess.update(dt)) {
    if (e.type === 'countdown') { countEvents++; log.push({ kind: `count-${e.value}`, t: +(sess.countdown_seconds - sess.countdownRemaining).toFixed(2) }); }
    if (e.type === 'cheat') { rival.startCheatSurge(); log.push({ kind: 'cheat', t: +(sess.countdown_seconds - sess.countdownRemaining).toFixed(2) }); }
    if (e.type === 'go') log.push({ kind: 'go', t: +(sess.countdown_seconds - sess.countdownRemaining).toFixed(2) });
  }
  // Hero held at grid during countdown (as GameWorld enforces with allowDriving=false).
  rival.update(dt, sess.phase === 'racing');
  if (sess.phase === 'racing') break;
}
const kinds = log.map((l) => l.kind).join(',');
ok(kinds.includes('count-3,count-2,cheat') && kinds.endsWith(',go'), 'Countdown sequence is 3 -> 2 -> rival cheats with Volt Surge -> GO', kinds);
ok(rival.voltActive && rival.cheatRemaining > 0, 'At the moment of cheating the robot has Volt Surge active');
// Run one more second past GO to measure his lead.
for (let i = 0; i < 60; i++) rival.update(1 / 60, true);
const pGridX = heroStartS.x;
const leadAfterGo = Math.hypot(rival.state.x - pGridX, rival.state.z - heroStartS.z);
ok(leadAfterGo > 20 && leadAfterGo < 140, `Robot builds a strong but catchable opening lead (~${leadAfterGo.toFixed(0)} m ahead of hero)`);
ok(!sess.cheatHappened ? false : true, 'Cheat flag recorded on session');

// Mine deployment timers: 1.0s total, plant at 44% (~0.44s), kart keeps moving, completes cleanly.
rival.reset(track2.count - 3);
const r = new RivalRacer(track2, { startIndex: track2.count - 3, racingLine: 2.6 });
for (let i = 0; i < 120; i++) r.update(1 / 60, true);
ok(r.startMineDeploy(), 'Deployment starts');
let plantFrame = -1, minSpeedDeploy = 999, frames = 0;
while (r.isDeployingMine && frames < 200) {
  r.update(1 / 60, true);
  frames++;
  minSpeedDeploy = Math.min(minSpeedDeploy, r.state.forwardSpeed);
  if (r.justPlantedMine) plantFrame = frames;
}
ok(plantFrame > 15 && plantFrame < 35, 'Mine is placed mid-sequence (~0.44 s)', `plant at frame ${plantFrame} (${(plantFrame / 60).toFixed(2)} s)`);
ok(Math.abs(frames / 60 - 1.0) < 0.05, `Entire deployment takes ~1 second (${(frames / 60).toFixed(2)} s)`);
ok(minSpeedDeploy > 10, `Kart continues driving through the whole jump (${minSpeedDeploy.toFixed(1)} u/s min speed)`);
ok(r.deploysCompleted === 1 && r.deployProgress === 1 && !r.isDeployingMine, 'Robot is back in his seat after ~1 s');

// MineDirector guarantees at least 2 controlled deployments in a simulated 90s race.
const md = new MineDirector();
md.reset();
let simDeploys = 0, lastT = -999, minGap = 999;
for (let f = 0; f < 90 * 60; f++) {
  const dt = 1 / 60, rt = f * dt;
  const deploying = rt >= simDeploys * 20 && simDeploys < md.started ? false : false;
  void deploying;
}
md.reset();
let busyFor = 0;
for (let f = 0; f < 100 * 60; f++) {
  const dt = 1 / 60, rt = f * dt;
  if (busyFor > 0) busyFor -= dt;
  const deployNow = md.step(dt, { racing: true, raceTime: rt, playerLap: 1 + Math.floor(rt / 30), rivalLead: 38 - (rt % 20), deploying: busyFor > 0 });
  if (deployNow) { simDeploys++; if (lastT >= 0) minGap = Math.min(minGap, rt - lastT); lastT = rt; busyFor = POWERUP.mine_deploy_seconds; }
}
ok(simDeploys >= 2, `Director schedules at least two Pulse Mine deployments (${simDeploys})`);
ok(minGap >= POWERUP.mine_min_gap_seconds - 0.1, `Deployments are well separated (${minGap.toFixed(1)}s min gap)`);
void R;
// Gravity Flip on the player kart: rises, floats, slams, recovers - never permanently disabled.
{
  const fp = new KartPhysics();
  fp.reset(0, 0, 0, 0.4);
  for (let i = 0; i < 200; i++) fp.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  const cruiseF = fp.state.forwardSpeed;
  fp.applyGravityFlip();
  let peakOff = 0;
  let speedAtPeak = 0;
  for (let i = 0; i < 75; i++) {
    fp.step(1 / 60, { steer: 0.5, autoDrift: false, brake: false }, surf, true);
    if (fp.state.gravityOffset > peakOff) { peakOff = fp.state.gravityOffset; speedAtPeak = fp.state.forwardSpeed; }
  }
  ok(peakOff > 2.5, 'Gravity Flip lifts the player kart high', peakOff.toFixed(2));
  ok(speedAtPeak < cruiseF, 'Gravity Flip cuts speed while floating', `${speedAtPeak.toFixed(1)} vs ${cruiseF.toFixed(1)}`);
  for (let i = 0; i < 90; i++) fp.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  ok(fp.state.gravityRemaining === 0 && fp.state.gravityOffset === 0, 'Gravity Flip ends with a slam back to the road');
  ok(fp.state.forwardSpeed > 8, 'Player keeps racing after the slam (never disabled)');
}
// Shrink Ray + Alien Egg creature on the player kart.
{
  const sp = new KartPhysics();
  sp.reset(0, 0, 0, 0.4);
  for (let i = 0; i < 200; i++) sp.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  const cruiseS = sp.state.forwardSpeed;
  sp.applyShrink();
  for (let i = 0; i < 120; i++) sp.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  ok(sp.state.shrinkRemaining > 0 && sp.state.forwardSpeed < cruiseS, 'Shrink Ray slows the player kart', `${sp.state.forwardSpeed.toFixed(1)} vs ${cruiseS.toFixed(1)}`);
  for (let i = 0; i < 200; i++) sp.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  ok(sp.state.shrinkRemaining === 0, 'Shrink wears off');
  sp.applyEggCreatureDisruption();
  ok(sp.state.eggRemaining > 2 && sp.state.mineDisruptRemaining > 2, 'Alien Egg creature disturbs player steering for ~3.4s');
  for (let i = 0; i < 240; i++) sp.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  // Teleport (Body Swap / UFO): exact placement, clean state.
  const tp = new KartPhysics();
  tp.reset(0, 0, 0, 0.4);
  tp.applyGravityFlip();
  tp.teleportTo(50, -20, 1.2, 20);
  ok(tp.state.x === 50 && tp.state.z === -20 && tp.state.gravityRemaining === 0 && !tp.state.airborne, 'Teleport places the player kart exactly, clearing flight state');
}


// Ramp flips: steer in the air to rotate; a full rotation landed near level is a stunt.
// (Drive the real ridge surface over the tall mid-lap ramp at racing speed.)
function rampRun(mode: 'brake' | 'steer' | 'none'): { flips: number; dir: number; bad: boolean; airtime: number; peakH: number } {
  const ramp = track.ramps[1];
  const startIdx = (ramp.startSample - 14 + track.count) % track.count;
  const kp = new KartPhysics();
  const sp = track.points[startIdx];
  kp.reset(sp.x, sp.z, track.headings[startIdx], sp.y + 0.4);
  kp.state.forwardSpeed = 46;
  let idx = startIdx;
  let airFrames = 0, peakH = 0, flips = 0, dir = 0, bad = false, released = false;
  for (let f = 0; f < 60 * 6; f++) {
    const st = kp.state;
    let steer = 0;
    let brake = false;
    if (st.airborne) {
      // Brake-flip: hold BRAKE until the rotation nears a full turn, then release to settle level.
      if (mode === 'brake' && Math.abs(st.airPitchSpin) < 5.9) brake = true;
      else if (mode === 'brake') released = true;
      if (mode === 'steer') steer = -1; // full lock in air: aims the line, must NOT spin the kart
    }
    const proj = projectToTrack(track, st.x, st.z, idx);
    idx = proj.index;
    kp.step(1 / 60, { steer, autoDrift: false, brake }, {
      lateral: proj.lateral, rightX: track.rightX[proj.index], rightZ: track.rightZ[proj.index],
      onShoulder: Math.abs(proj.lateral) > track.roadHalfWidth, surfaceY: track.points[proj.index].y,
    }, true);
    if (st.airborne) { airFrames++; peakH = Math.max(peakH, st.airHeight); }
    if (st.stuntFlips > 0) flips = st.stuntFlips;
    if (st.stuntDirection !== 0) dir = st.stuntDirection;
    if (st.badLanding) bad = true;
    if (released && st.justLanded) break;
    if (f > 120 && !st.airborne && airFrames > 0) break;
  }
  return { flips, dir, bad, airtime: airFrames / 60, peakH };
}
const back = rampRun('brake'); // hold BRAKE in the air = backflip
ok(back.flips >= 1 && back.dir === 1 && !back.bad, `Holding BRAKE in the air lands a clean backflip (${back.flips}x, ${back.airtime.toFixed(2)} s airborne, peak ${back.peakH.toFixed(1)} m)`);
const steered = rampRun('steer'); // full steering lock in air aims the landing, never spins the kart
ok(steered.flips === 0 && !steered.bad, 'Full steering lock in the air keeps the kart level (no accidental flip)');
const plain = rampRun('none'); // hands off: auto-level, no flip, no rough landing
ok(plain.flips === 0 && !plain.bad && plain.peakH > 0.8, `Hands-off jump flies level with no stunt and no rough landing (peak ${plain.peakH.toFixed(1)} m)`);

console.log(`\nPhysics/powerup integration rules: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
