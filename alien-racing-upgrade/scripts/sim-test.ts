/**
 * Headless simulation test for the Alien Racing web prototype.
 * Runs the real track, kart controller and race manager in Node (no rendering).
 *   npx esbuild scripts/sim-test.ts --bundle --platform=node --format=cjs --outfile=/tmp/sim-test.cjs && node /tmp/sim-test.cjs
 * This verifies game logic only. It is NOT a device, performance or touch-input test.
 */
import { KartController, type KartInput } from "../src/game/physics";
import { CHECKPOINT_COUNT, GRID_PROGRESS, ROAD_HALF_WIDTH, SAMPLE_COUNT, Track, WALL_OFFSET } from "../src/game/track";
import { COUNTDOWN_SECONDS, RaceManager, type RaceEvent } from "../src/game/race";
import { VEHICLE_SETTINGS } from "../src/game/vehicleSettings";

let failures = 0;
let passes = 0;
function check(cond: boolean, msg: string): void {
  if (cond) {
    passes++;
    console.log("PASS  " + msg);
  } else {
    failures++;
    console.log("FAIL  " + msg);
  }
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- 1. track geometry
const track = new Track();
console.log(`\n[1] Track: length ${track.length.toFixed(1)} u, ${SAMPLE_COUNT} samples, wall limit ${track.wallLimit.toFixed(2)} u`);
check(track.length > 800 && track.length < 1400, "circuit length is in the intended 800-1400 u range");

let minSep = Infinity;
let minPair: [number, number] = [0, 0];
for (let i = 0; i < SAMPLE_COUNT; i++) {
  for (let j = i + 45; j < SAMPLE_COUNT; j++) {
    const gap = Math.min(j - i, SAMPLE_COUNT - (j - i));
    if (gap < 45) continue;
    const a = track.samples[i].pos;
    const b = track.samples[j].pos;
    const d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < minSep) {
      minSep = d;
      minPair = [i, j];
    }
  }
}
console.log(`    closest non-adjacent sections: ${minSep.toFixed(1)} u at samples ${minPair[0]}/${minPair[1]}`);
check(minSep > ROAD_HALF_WIDTH * 2 + WALL_OFFSET * 2 + 4, "no two track sections overlap or sit wall-to-wall");

let maxSlope = 0;
let maxTurn = 0;
const turns: { at: number; deg: number; radius: number }[] = [];
for (let i = 0; i < SAMPLE_COUNT; i++) {
  const a = track.samples[i];
  const b = track.samples[(i + 1) % SAMPLE_COUNT];
  maxSlope = Math.max(maxSlope, Math.abs((b.pos.y - a.pos.y) / track.segLength));
  const turn = Math.abs(wrap(track.yawAt((i + 10) % SAMPLE_COUNT) - track.yawAt(i)));
  turns.push({ at: i / SAMPLE_COUNT, deg: (turn * 180) / Math.PI, radius: (track.segLength * 10) / Math.max(turn, 1e-6) });
}
turns.sort((p, q) => q.deg - p.deg);
maxTurn = (turns[0].deg * Math.PI) / 180;
const sharpest = turns.filter((t, i) => i === 0 || Math.abs(t.at - turns[i - 1].at) > 0.05).slice(0, 4);
console.log(`    steepest road slope ${(maxSlope * 100).toFixed(1)}%`);
for (const t of sharpest) console.log(`    sharp turn at progress ${t.at.toFixed(3)}: ${t.deg.toFixed(0)} deg per ${(track.segLength * 10).toFixed(0)} u (centre-line radius ~${t.radius.toFixed(1)} u)`);
check(maxSlope < 0.3, "no slope steeper than 30%");
check(maxTurn * (180 / Math.PI) > 60, "circuit contains a tight corner (>= 60 deg per 17 u)");

// ---------------------------------------------------------------- 2. bot race
function runBot(name: string, useDrift: boolean): void {
  const kart = new KartController();
  kart.reset(track, GRID_PROGRESS);
  const race = new RaceManager();
  race.beginCountdown();
  const dt = 1 / 60;
  const events: RaceEvent[] = [];
  let t = 0;
  let wallHits = 0;
  let maxLat = 0;
  let maxMeter = 0;
  let boosts = 0;
  let maxSpeed = 0;
  let driftTime = 0;
  let peakSlip = 0;
  let airborne = 0;
  let nitroQueued = false;
  let recoveries = 0;
  let countdownSeen = 0;
  let goSeen = 0;
  const hitSpots: string[] = [];

  while (t < 300 && race.state !== "finished") {
    t += dt;
    const idx = Math.max(0, kart.queryIndex);
    const look = track.samples[(idx + 16) % SAMPLE_COUNT].pos;
    const desired = Math.atan2(look.x - kart.position.x, look.z - kart.position.z);
    const err = wrap(desired - kart.yaw); // positive = must turn left
    let steer = clamp(-err * 2.4, -1, 1);
    const turnAhead = wrap(track.yawAt((idx + 34) % SAMPLE_COUNT) - track.yawAt((idx + 6) % SAMPLE_COUNT));
    const absTurn = Math.abs(turnAhead);
    const nearTurn = Math.abs(wrap(track.yawAt((idx + 22) % SAMPLE_COUNT) - track.yawAt((idx + 4) % SAMPLE_COUNT)));
    let brake = absTurn > 0.9 && kart.telemetry.speed > 24;
    let drift = false;
    if (useDrift && kart.telemetry.speed > 22 && kart.grounded) {
      // Like a careful player: start the drift as the corner arrives, release it at the exit.
      const keepDrifting = kart.drifting && nearTurn > 0.35 && Math.abs(err) < 0.7;
      if (keepDrifting || (!kart.drifting && nearTurn > 0.6 && nearTurn < 2.0)) {
        drift = true;
        brake = false;
      }
    }
    if (kart.telemetry.nitroReady && !kart.drifting && absTurn < 0.3) nitroQueued = true;
    const input: KartInput = { steer, drift, brake, nitro: nitroQueued };
    nitroQueued = false;
    kart.step(dt, input, track, VEHICLE_SETTINGS, race.state === "racing");
    const q = track.query(kart.position, kart.queryIndex);
    events.length = 0;
    race.update(dt, q.progress, track, events);
    for (const e of events) {
      if (e.type === "countdownTick") countdownSeen++;
      if (e.type === "go") goSeen++;
    }
    if (race.state === "racing") {
      if (kart.events.wallHit > 2.5) {
        wallHits++;
        hitSpots.push(`${(q.progress * 100).toFixed(0)}%${q.lateral > 0 ? "R" : "L"}@${kart.telemetry.speed.toFixed(0)}`);
      }
      if (kart.stationaryTime > 3) {
        recoveries++;
        kart.recover(track);
      }
      maxLat = Math.max(maxLat, Math.abs(q.lateral));
      maxMeter = Math.max(maxMeter, kart.nitroMeter);
      if (kart.events.boostStarted) boosts++;
      maxSpeed = Math.max(maxSpeed, kart.telemetry.speed);
      if (kart.drifting) {
        driftTime += dt;
        peakSlip = Math.max(peakSlip, Math.abs(kart.telemetry.lateralSpeed));
      }
      if (!kart.grounded) airborne += dt;
    }
  }
  console.log(`\n[2] Bot race (${name})`);
  console.log(`    state=${race.state} laps=${race.lapTimes.map((x) => x.toFixed(2)).join(" / ") || "-"} total=${race.raceTime.toFixed(2)} s`);
  console.log(`    wall hits=${wallHits} [${hitSpots.join(" ")}]  recoveries=${recoveries}  max |lateral|=${maxLat.toFixed(2)} u (wall at ${track.wallLimit.toFixed(2)})`);
  console.log(`    top speed=${maxSpeed.toFixed(1)} u/s  drift time=${driftTime.toFixed(1)} s  peak slip=${peakSlip.toFixed(1)} u/s  max meter=${maxMeter.toFixed(2)}  boosts=${boosts}  airborne=${airborne.toFixed(2)} s`);
  check(countdownSeen === 3 && goSeen === 1, `${name}: countdown produced exactly 3 ticks and one GO`);
  check(race.state === "finished" && race.lapTimes.length === 3, `${name}: bot completed all 3 laps`);
  check(race.lapTimes.every((x) => x > 15 && x < 120), `${name}: every lap time is plausible (15-120 s)`);
  check(maxLat <= track.wallLimit + 0.05, `${name}: kart never passed through a barrier`);
  check(recoveries === 0, `${name}: bot never needed stuck-recovery`);
  check(wallHits <= (useDrift ? 9 : 4), `${name}: bot touches the barriers at most ${useDrift ? 9 : 4} times`);
  if (useDrift) {
    check(driftTime > 2, `${name}: drift state was entered and held`);
    check(peakSlip > 5, `${name}: rear steps out while drifting (lateral speed > 5 u/s)`);
    check(maxMeter >= VEHICLE_SETTINGS.nitro_min_charge, `${name}: drifting charged the nitro meter past the threshold`);
    check(boosts >= 1 && maxSpeed > VEHICLE_SETTINGS.maximum_speed * 1.2, `${name}: nitro boosted speed above normal top speed`);
  }
}
runBot("grip", false);
runBot("drift + nitro", true);

// ---------------------------------------------------------------- 3. lap validation
console.log("\n[3] Checkpoint-ordered lap validation");
{
  const race = new RaceManager();
  const ev: RaceEvent[] = [];
  race.beginCountdown();
  for (let i = 0; i < 200; i++) race.update(1 / 60, 0.985, track, ev);
  check(race.state === "racing", "countdown hands over to racing");
  // Drive backwards across the finish line and forwards again repeatedly.
  for (let k = 0; k < 3; k++) {
    for (let p = 0.02; p <= 0.97; p += 0.01) race.update(1 / 60, p, track, ev);
    for (let p = 0.97; p >= 0.02; p -= 0.01) race.update(1 / 60, p, track, ev);
  }
  check(race.lapTimes.length === 0 && race.lap === 1, "reversing across the finish line never counts a lap");
  // Skip a checkpoint: jump from zone 1 to zone 3, then complete the lap.
  for (let p = 0.13; p <= 0.29; p += 0.01) race.update(1 / 60, p, track, ev);
  for (let p = 0.31; p < 0.99; p += 0.01) race.update(1 / 60, p, track, ev);
  for (let p = 0.99; p >= 0.005; p -= 0.01) race.update(1 / 60, p, track, ev);
  race.update(1 / 60, 0.005, track, ev);
  check(race.lapTimes.length === 0, "skipping a checkpoint then crossing the line does not count a lap");
  // Full valid lap.
  for (let p = 0.005; p < 1; p += 0.005) race.update(1 / 60, p, track, ev);
  race.update(1 / 60, 0.004, track, ev);
  check(race.lapTimes.length === 1 && race.lap === 2, "a full in-order lap counts exactly once");
  const best = race.bestLap;
  check(best !== null && Math.abs(best - race.lapTimes[0]) < 1e-9, "best lap equals the completed lap time");
}

// ---------------------------------------------------------------- 4. stuck recovery
console.log("\n[4] Stuck recovery");
{
  const kart = new KartController();
  kart.reset(track, 0.05);
  const s = track.samples[kart.queryIndex];
  // Nose-first into the right-hand barrier (forward = track right vector).
  kart.position.x += s.right.x * (track.wallLimit + 0.01);
  kart.position.z += s.right.z * (track.wallLimit + 0.01);
  kart.yaw = Math.atan2(s.right.x, s.right.z);
  const input: KartInput = { steer: 0, drift: false, brake: false, nitro: false };
  for (let i = 0; i < 60 * 4; i++) kart.step(1 / 60, input, track, VEHICLE_SETTINGS, true);
  const q = track.query(kart.position, kart.queryIndex);
  console.log(`    after 4 s nose-first at the wall: speed=${kart.telemetry.speed.toFixed(2)} u/s, |lateral|=${Math.abs(q.lateral).toFixed(2)}, stationary=${kart.stationaryTime.toFixed(2)} s`);
  check(Math.abs(q.lateral) <= track.wallLimit + 0.05, "kart is held inside the barrier");
  check(kart.stationaryTime > 3, "stationary timer exceeds the 3 s recovery threshold");
  kart.recover(track);
  const q2 = track.query(kart.position, kart.queryIndex);
  check(Math.abs(q2.lateral) < 0.01 && kart.velocity.length() < 0.01, "recovery places the kart on the centre line at rest");
  check(Math.abs(wrap(kart.yaw - track.yawAt(q2.index))) < 1e-6, "recovery faces the kart along the track direction");
  const above = kart.position.y - track.surfaceHeight(kart.position, q2.index);
  check(Math.abs(above) < 0.01, "recovery places the kart on the road surface");
}

// ---------------------------------------------------------------- 5. settings + countdown
console.log("\n[5] Configuration");
check(COUNTDOWN_SECONDS === 3, "countdown length is 3 seconds");
check(CHECKPOINT_COUNT === 10, "ten checkpoint zones per lap");
check(VEHICLE_SETTINGS.nitro_min_charge > 0 && VEHICLE_SETTINGS.nitro_min_charge < 1, "nitro threshold is inside 0..1");

console.log(`\nRESULT: ${passes} passed, ${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
