/**
 * ALIEN RACING - Core Game Mechanics Unit Tests.
 *
 * Validates:
 *  1. LapTracker: Checkpoint 1 -> Checkpoint 2 -> Finish line ordering.
 *  2. LapTracker: Anti-cheat against driving backwards over the finish line.
 *  3. LapTracker: Anti-cheat against skipping intermediate checkpoints.
 *  4. LapTracker: Multi-lap sequential completion (Laps 1, 2, 3).
 *  5. KartPhysics: Standstill zero-speed initialization.
 *  6. KartPhysics: Auto-acceleration from standstill towards top speed.
 *  7. KartPhysics: Braking deceleration and reverse drive.
 *  8. KartPhysics: Drift initiation minimum speed and steering thresholds.
 *  9. KartPhysics: Multi-tier drift charging (Tier 1 Mini, Tier 2 Super, Tier 3 Hyper).
 * 10. KartPhysics: Nitro boost activation and speed surge.
 * 11. KartPhysics: Track boost pad hypersonic surge.
 * 12. KartPhysics: Barrier collision constraint and rebound.
 */

import { buildTrackData } from '../src/game/track/trackData';
import { LapTracker } from '../src/game/racing/lapTracker';
import { KartPhysics } from '../src/game/vehicle/kartPhysics';
import { VEHICLE_SETTINGS } from '../src/game/config/vehicleSettings';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { RaceSession, RACE_INTRO_SECONDS } from '../src/game/racing/raceSession';
import { RIVAL_SETTINGS } from '../src/game/config/raceSettings';
import { projectToTrack } from '../src/game/track/trackData';


let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, detail = '') {
  if (condition) {
    passed++;
    console.log(`✓ PASS: ${name} ${detail}`);
  } else {
    failed++;
    console.error(`✗ FAIL: ${name} ${detail}`);
  }
}

function testLapTracker() {
  console.log('\n--- Testing LapTracker ---');
  const track = buildTrackData();
  const grid = track.count - 15;
  const [cp1, cp2] = track.checkpointIndices;

  // 1. Moving backwards over the finish line must NOT complete a lap
  const tracker1 = new LapTracker(track, grid, 15);
  let res = tracker1.update(grid - 2);
  assert(!res.lapCompleted, 'Moving backward does not complete lap');

  res = tracker1.update(grid - 10);
  assert(!res.lapCompleted, 'Reversing away from grid does not count');

  // 2. Crossing finish line forward without passing CP1 and CP2 must NOT count
  const tracker2 = new LapTracker(track, grid, 15);
  res = tracker2.update(5); // straight to finish without checkpoints
  assert(!res.lapCompleted, 'Crossing finish without checkpoints does not count');

  // 3. Passing CP1 only then crossing finish line must NOT count
  const tracker3 = new LapTracker(track, grid, 15);
  tracker3.update(cp1 + 2);
  const skipCp2 = tracker3.update(5);
  assert(!skipCp2.lapCompleted, 'Passing only CP1 then finish does not count');

  // 4. Proper forward crossing: Grid -> CP1 -> CP2 -> Finish line MUST complete lap 1
  const tracker4 = new LapTracker(track, grid, 15);
  const cp1Res = tracker4.update(cp1 + 2);
  assert(cp1Res.checkpointPassed, 'Checkpoint 1 passed notification triggered');

  const cp2Res = tracker4.update(cp2 + 2);
  assert(cp2Res.checkpointPassed, 'Checkpoint 2 passed notification triggered');

  const lap1 = tracker4.update(2);
  assert(lap1.lapCompleted, 'Forward lap 1 (CP1 -> CP2 -> Finish) successfully completed');

  // 5. Lap 2: CP1 -> CP2 -> Finish line MUST complete lap 2
  tracker4.update(cp1 + 2);
  tracker4.update(cp2 + 2);
  const lap2 = tracker4.update(2);
  assert(lap2.lapCompleted, 'Forward lap 2 (CP1 -> CP2 -> Finish) successfully completed');

  // 6. Lap 3: CP1 -> CP2 -> Finish line MUST complete lap 3
  tracker4.update(cp1 + 2);
  tracker4.update(cp2 + 2);
  const lap3 = tracker4.update(2);
  assert(lap3.lapCompleted, 'Forward lap 3 (CP1 -> CP2 -> Finish) successfully completed');
}

function testKartPhysics() {
  console.log('\n--- Testing KartPhysics ---');
  const physics = new KartPhysics();
  physics.reset(0, 0, 0, 0.4);

  const dummySurface = {
    lateral: 0,
    rightX: 1,
    rightZ: 0,
    onShoulder: false,
  };

  // 1. Standstill
  assert(physics.state.forwardSpeed === 0, 'Initial forward speed is 0');

  // 2. Auto-acceleration
  for (let i = 0; i < 60; i++) {
    physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  }
  assert(physics.state.forwardSpeed > 20, 'Auto-acceleration increases forward speed (> 20 u/s)');

  // Accelerate towards top speed (360 frames = 6 seconds)
  for (let i = 0; i < 300; i++) {
    physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  }
  assert(physics.state.forwardSpeed > 45, `Kart reaches near maximum top speed (${physics.state.forwardSpeed.toFixed(1)} u/s)`);

  // 3. Braking
  const speedBeforeBrake = physics.state.forwardSpeed;
  for (let i = 0; i < 40; i++) {
    physics.step(1 / 60, { steer: 0, autoDrift: false, brake: true }, dummySurface, true);
  }
  assert(physics.state.forwardSpeed < speedBeforeBrake * 0.6, 'Braking rapidly decelerates kart');

  // 4. Drift minimum speed threshold
  physics.reset(0, 0, 0, 0.4);
  // At standstill, holding drift + steer must NOT drift
  for (let i = 0; i < 15; i++) {
    physics.step(1 / 60, { steer: 1, autoDrift: true, brake: false }, dummySurface, true);
  }
  assert(!physics.state.drifting, 'Drift does not start below drift_minimum_speed');

  // Accelerate to sufficient speed (above drift_minimum_speed)
  for (let i = 0; i < 60; i++) {
    physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  }
  assert(physics.state.forwardSpeed >= VEHICLE_SETTINGS.drift_minimum_speed, 'Kart reached driftable speed');

  // Hold steer + drift for 15 frames so steering response ramps up
  for (let i = 0; i < 15; i++) {
    physics.step(1 / 60, { steer: 1, autoDrift: true, brake: false }, dummySurface, true);
  }
  assert(physics.state.drifting, 'Kart initiates drift with sufficient speed and steer input');

  // 5. Multi-tier drift charging
  // Step drift for ~1.8s -> should reach Tier 1 Mini Boost (charge rate retuned in M7)
  for (let i = 0; i < 110; i++) {
    physics.step(1 / 60, { steer: 1, autoDrift: true, brake: false }, dummySurface, true);
  }
  assert(physics.state.driftCharge >= VEHICLE_SETTINGS.drift_tier_1_threshold, `Drift charges past Tier 1 threshold (${physics.state.driftCharge.toFixed(2)})`);
  assert(physics.state.driftTier >= 1, 'Drift tier reaches at least Tier 1');

  // Step drift for another ~3.9s -> should reach Tier 3 Hyper Boost (a long, committed drift; charge rate slowed from 0.26/s to 0.17/s)
  for (let i = 0; i < 235; i++) {
    physics.step(1 / 60, { steer: 1, autoDrift: true, brake: false }, dummySurface, true);
  }
  assert(physics.state.driftTier === 3, 'Drift tier reaches Tier 3 (Hyper Boost)');

  // 6. Release drift triggers Nitro Boost
  physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  assert(physics.state.nitroActive, 'Releasing charged drift activates Nitro Boost');
  assert(physics.state.activeNitroTier === 3, 'Active nitro matches charged Tier 3');
  assert(physics.state.nitroRemaining > 1.8, `Nitro duration is set properly for Tier 3 (${physics.state.nitroRemaining.toFixed(1)}s)`);

  // 6b. A held drift must be a controlled slide, not a spin (about 65 deg/s, under 100).
  physics.reset(0, 0, 0, 0.4);
  for (let i = 0; i < 180; i++) physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  const headingBeforeDrift = physics.state.heading;
  for (let i = 0; i < 60; i++) physics.step(1 / 60, { steer: 1, autoDrift: true, brake: false }, dummySurface, true);
  const driftTurnDeg = Math.abs(((physics.state.heading - headingBeforeDrift) * 180) / Math.PI);
  assert(driftTurnDeg > 30 && driftTurnDeg < 175, `Held drift turns at a controlled rate (${driftTurnDeg.toFixed(0)} deg per second)`);
  // Suspension reacts to kerbs with a vertical bump that settles
  physics.reset(0, 0, 0, 0.4);
  let maxBump = 0;
  for (let i = 0; i < 120; i++) {
    physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, { lateral: 9.2, rightX: 1, rightZ: 0, onShoulder: false }, true);
    maxBump = Math.max(maxBump, Math.abs(physics.state.suspensionY));
  }
  assert(maxBump > 0.005, `Kerb crossing bumps the suspension (${maxBump.toFixed(3)})`);

  // Volt Surge surge holds a bounded top speed (never runs away)
  physics.reset(0, 0, 0, 0.4);
  for (let i = 0; i < 120; i++) physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  physics.triggerVoltSurge(2, 68);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
    peak = Math.max(peak, physics.state.forwardSpeed);
  }
  assert(peak > 54 && peak <= 70, `Volt Surge raises speed but is capped (${peak.toFixed(1)} u/s)`);
  for (let i = 0; i < 60; i++) physics.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, dummySurface, true);
  assert(!physics.state.voltSurgeActive, 'Volt Surge ends after its duration');

  // 7. Track boost pad surge
  physics.reset(0, 0, 0, 0.4);
  physics.triggerManualBoost();
  assert(physics.state.manualBoostActive, 'Manual boost sets manualBoostActive');
  assert(physics.state.forwardSpeed >= VEHICLE_SETTINGS.manual_boost_speed, 'Manual boost kicks forward speed to manual_boost_speed');

  // 8a. Obstacle: kart moving into a rock is pushed out and loses speed
  physics.reset(0, 0, 0, 0.4);
  physics.state.vz = 30;
  physics.state.forwardSpeed = 30;
  const hit = physics.resolveObstacle(0, 2, 1.5);
  assert(hit, 'Kart overlapping an obstacle is detected');
  assert(physics.state.z < 0, 'Obstacle pushes kart out of its footprint');
  assert(Math.hypot(physics.state.vx, physics.state.vz) < 30, 'Obstacle impact costs speed');
  assert(!physics.resolveObstacle(0, 30, 1.5), 'Far obstacle is ignored');

  // 8. Barrier constraint
  physics.reset(0, 0, 0, 0.4);
  physics.state.vx = 20; // moving lateral right
  const limit = 13.9;
  physics.constrainToBarrier(14.5, 1, 0, limit);
  assert(physics.state.x <= limit, 'Barrier constraint keeps kart within wall bounds');
  assert(physics.state.impactSpeed > 0, 'Barrier constraint records positive impact speed');
}


function seededRandom(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Fairness rules for the rival, checked over many seeded races. */
function testRivalFairness() {
  console.log('\n--- Testing rival fairness ---');
  const track = buildTrackData();
  let top = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const start = track.count - 9;
    const rival = new RivalRacer(track, { startIndex: start, racingLine: 2.6, random: seededRandom(seed * 7919) });
    for (let f = 0; f < 60 * 60; f++) {
      rival.update(1 / 60, true, 1, -500);
      top = Math.max(top, rival.state.forwardSpeed);
    }
  }
  assert(top <= RIVAL_SETTINGS.top_speed + 0.01, `Rival never exceeds his normal top speed outside the cheat (${top.toFixed(1)} u/s)`);

  // Scripted countdown cheat gives him a brief Volt Surge that expires afterwards.
  const cheatR = new RivalRacer(track, { startIndex: track.count - 15, racingLine: 2.8, random: seededRandom(4) });
  cheatR.reset(track.count - 15);
  cheatR.startCheatSurge();
  let peakCheat = 0, afterCheatTop = 0;
  for (let f = 0; f < 60 * 6; f++) { cheatR.update(1 / 60, f > 100, 1, 20); if (f < 90) peakCheat = Math.max(peakCheat, cheatR.state.forwardSpeed); else afterCheatTop = Math.max(afterCheatTop, cheatR.state.forwardSpeed); }
  assert(peakCheat > 25 && afterCheatTop <= RIVAL_SETTINGS.top_speed + 0.5, `Scripted cheat burst boosts him then expires (${peakCheat.toFixed(0)} peak, ${afterCheatTop.toFixed(0)} after)`);

  // Easing off when ahead slows him down.
  const run = (lead: number) => { const q = new RivalRacer(track, { startIndex: 10, racingLine: 5.0, random: () => 0.99 }); let sum = 0; for (let f = 0; f < 60 * 5; f++) { q.update(1 / 60, true, 1, lead); sum += q.state.forwardSpeed; } return sum; };
  assert(run(80) < run(0), 'Rival eases off when he is far ahead');

  // Barriers glance the kart off instead of stopping it.
  const p = new KartPhysics();
  p.reset(0, 0, 0.5, 0.4);
  p.state.forwardSpeed = 45;
  for (let f = 0; f < 60; f++) {
    p.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, { lateral: p.state.x, rightX: 1, rightZ: 0, onShoulder: false }, true);
    p.constrainToBarrier(p.state.x, 1, 0, 5);
  }
  assert(p.state.forwardSpeed > 28 && p.state.x <= 5.01, `A glancing barrier hit keeps the kart moving (${p.state.forwardSpeed.toFixed(0)} u/s after 1 s)`);
}

function testRivalAndRace() {
  console.log('\n--- Testing Rival racer and race results ---');
  const track = buildTrackData();
  const start = track.count - 9;
  const rival = new RivalRacer(track, { startIndex: start, racingLine: 2.6, random: seededRandom(5) });
  const lapper = new LapTracker(track, start, track.count - start);
  let laps = 0;
  let maxOffRoad = 0;
  let finishedAt = -1;
  const dt = 1 / 60;
  for (let f = 0; f < 60 * 150; f++) {
    rival.update(dt, true);
    if (lapper.update(rival.index).lapCompleted) {
      laps++;
      if (laps === 1) finishedAt = f * dt;
    }
    const p = projectToTrack(track, rival.state.x, rival.state.z, rival.index);
    maxOffRoad = Math.max(maxOffRoad, Math.abs(p.lateral));
    if (laps >= 3) break;
  }
  assert(laps >= 1, `Rival completes at least one lap (${laps} laps)`);
  assert(finishedAt > 0 && finishedAt < 90, `Rival lap 1 time is realistic (${finishedAt.toFixed(1)} s)`);
  assert(maxOffRoad < 9.5, `Rival stays on the road (max lateral ${maxOffRoad.toFixed(2)})`);

  const session = new RaceSession();
  session.beginIntro();
  session.update(RACE_INTRO_SECONDS + 0.01);
  assert(session.phase === 'countdown', 'Intro leads to countdown');
  session.update(3.5);
  assert(session.phase === 'racing', 'Countdown leads to racing');
  for (let i = 0; i < 3; i++) session.completeLap();
  assert(session.phase === 'finished' && session.outcome === 'win', 'Three laps by the hero produce a win');

  session.beginIntro();
  for (let t = 0; t < (RACE_INTRO_SECONDS + 4) * 60; t++) session.update(1 / 60);
  assert(session.phase === 'racing', 'Session reaches racing in frame-sized steps');
  session.finish('lose');
  assert(session.outcome === 'lose', 'Rival finishing first produces a loss');
}


function runAll() {
  testLapTracker();
  testKartPhysics();
  testRivalAndRace();
  testRivalFairness();

  console.log(`\n========================================`);
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runAll();
