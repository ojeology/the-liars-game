/**
 * Race balance simulation running the real game logic in Node (no rendering):
 *  - KartPhysics, LapTracker, TrackData, obstacleSpecs, boost pads, barriers
 *  - RivalRacer (with countdown Volt Surge cheat and ~1s mine deployments)
 *  - MineDirector, PulseMineField, PowerGateSystem, PlayerPowerUps
 *
 *   npx esbuild tests/balance_sim.ts --bundle --platform=node --outfile=/tmp/bal.cjs && node /tmp/bal.cjs run
 */
import { buildTrackData, projectToTrack, wrapIndex } from '../src/game/track/trackData';
import { KartPhysics } from '../src/game/vehicle/kartPhysics';
import { LapTracker } from '../src/game/racing/lapTracker';
import { OBSTACLE_SPECS } from '../src/game/track/obstacleSpecs';
import { VEHICLE_SETTINGS as V } from '../src/game/config/vehicleSettings';
import { NITRO_PICKUP_SAMPLES, RACE_SETTINGS } from '../src/game/config/raceSettings';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { PowerGateSystem } from '../src/game/powerups/powerGate';
import { PlayerPowerUps } from '../src/game/powerups/playerPowerUps';
import { PulseMineField } from '../src/game/powerups/pulseMine';
import { POWERUP } from '../src/game/powerups/powerupTypes';
import { MineDirector } from '../src/game/racing/mineDirector';

const track = buildTrackData();

export interface Skill {
  name: string;
  look: number;
  gain: number;
  dodge: number;
  drift: boolean;
  reaction: number;
  wobble: number;
  avoidMines: number;
}

export const SKILLS: Skill[] = [
  { name: 'beginner', look: 16, gain: 3, dodge: 0.45, drift: false, reaction: 15, wobble: 6, avoidMines: 0.4 },
  { name: 'average', look: 18, gain: 4, dodge: 0.72, drift: false, reaction: 10, wobble: 2.5, avoidMines: 0.65 },
  { name: 'good', look: 18, gain: 5, dodge: 0.92, drift: false, reaction: 6, wobble: 1, avoidMines: 0.85 },
  { name: 'good+drift', look: 18, gain: 5, dodge: 0.92, drift: true, reaction: 6, wobble: 1, avoidMines: 0.9 },
];

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function simulateRace(skill: Skill, raceSeed = 7) {
  const rnd = lcg(raceSeed * 31 + 11);
  const gateRand = lcg(raceSeed * 101 + 5);
  const n = track.count, grid = n - 15, p = new KartPhysics(), st = p.state;
  p.reset(track.points[grid].x, track.points[grid].z, track.headings[grid], 0.4);
  const lap = new LapTracker(track, grid, 15);

  const rStart = grid, rival = new RivalRacer(track, { startIndex: rStart, racingLine: 2.8, random: lcg(raceSeed * 997 + 3) }), rLap = new LapTracker(track, rStart, n - rStart);
  const gates = new PowerGateSystem(track, gateRand), powerUps = new PlayerPowerUps(), mines = new PulseMineField(), director = new MineDirector();
  const obs = OBSTACLE_SPECS.map((o) => ({ ...o, x: track.points[o.sample].x + track.rightX[o.sample] * o.lateral, z: track.points[o.sample].z + track.rightZ[o.sample] * o.lateral }));

  let idx = grid, t = 0, rt = 0, laps = 0, last = 0, wob = 0, queue: number[] = [];
  let seenObs = new Set<number>();
  let playerHits = 0, shieldAbsorbs = 0, gatePickups = 0, voltUsed = 0, minePlants = 0;
  const times: number[] = [];
  let playerFinishedT = 0, rivalFinishedT = 0;
  const dt = 1 / 60;
  let cheatDone = false;

  while ((!playerFinishedT || !rivalFinishedT) && rt < 260) {
    t += dt;
    const racing = t >= 3;
    if (racing) rt += dt;

    powerUps.update(dt);
    gates.update(dt);

    if (!cheatDone && t >= 3 - POWERUP.cheat_at_remaining) { rival.startCheatSurge(); cheatDone = true; }

    const leadRival = (rLap.getProgress() - lap.getProgress()) * track.spacing;
    if (director.step(dt, { racing, raceTime: rt, playerLap: Math.min(RACE_SETTINGS.total_laps, laps + 1), rivalLead: leadRival, deploying: rival.isDeployingMine })) {
      rival.startMineDeploy();
    }
    rival.update(dt, racing, 1, leadRival);
    rLap.update(rival.index);
    if (racing && !rivalFinishedT && rLap.getProgress() >= RACE_SETTINGS.total_laps * track.count) rivalFinishedT = rt;

    if (rival.justPlantedMine) {
      const fx = Math.sin(rival.state.heading), fz = Math.cos(rival.state.heading);
      const proj = projectToTrack(track, rival.state.x - fx * 3.5, rival.state.z - fz * 3.5, rival.index);
      const lat = Math.max(-6, Math.min(6, proj.lateral));
      mines.plant(track.points[proj.index].x + track.rightX[proj.index] * lat, track.points[proj.index].y, track.points[proj.index].z + track.rightZ[proj.index] * lat, rival.state.heading);
      minePlants++;
    }

    if (racing) {
      for (const r of gates.evaluateRacer('player', st.x, st.z, powerUps.held !== null)) {
        if (r.outcome === 'awarded') { powerUps.store(r.powerUp); gatePickups++; }
      }
      let mineAhead = false;
      for (const m of mines.mines) {
        if (!m.active) continue;
        const dx = m.x - st.x, dz = m.z - st.z, fx = Math.sin(st.heading), fz = Math.cos(st.heading);
        const along = dx * fx + dz * fz, across = Math.abs(-dx * fz + dz * fx);
        if (along > 0 && along < 60 && across < 4.5) mineAhead = true;
      }
      if (powerUps.held === 'plasmaShield' && mineAhead) { powerUps.activate(); }
      if (powerUps.held === 'voltSurge' && rt > 2) {
        const turn = track.headings[wrapIndex(idx + 24, n)] - track.headings[idx];
        if (Math.abs(turn) < 0.35) {
          if (powerUps.activate()) { p.triggerVoltSurge(POWERUP.volt_duration, POWERUP.volt_surge_speed); voltUsed++; }
        }
      }
    }

    for (const me of mines.update(dt, [{ id: 'player', x: st.x, y: st.y - V.ride_height, z: st.z, shielded: powerUps.shieldActive, immune: st.mineDisruptRemaining > 0 }])) {
      if (me.type === 'hit') { p.applyMineDisruption(POWERUP.mine_disrupt_seconds, POWERUP.mine_speed_keep); playerHits++; }
      if (me.type === 'absorbed') { powerUps.tryAbsorb(); shieldAbsorbs++; }
    }

    if (!playerFinishedT) {
      // Choose a clean road lane (single combined decision so dodging a mine never steers into a rock).
      for (const o of obs) {
        const a = wrapIndex(o.sample - idx, n);
        if (a === 0) seenObs.delete(o.sample);
      }
      for (const o of obs) {
        const a = wrapIndex(o.sample - idx, n);
        if (a > 0 && a < 42 && !seenObs.has(o.sample) && !seenObs.has(-o.sample - 1)) seenObs.add(rnd() < skill.dodge ? o.sample : -o.sample - 1);
      }
      const lanes = [-6, -3.5, -1, 1, 3.5, 6];
      let want = 0, bestScore = Infinity;
      for (const lane of lanes) {
        let score = Math.abs(lane) * 0.25;
        for (const o of obs) {
          if (!seenObs.has(o.sample)) continue;
          const a = wrapIndex(o.sample - idx, n);
          if (a > 0 && a < 38 * skill.dodge + 6 && Math.abs(o.lateral - lane) < o.radius + 2.6) score += 80 / Math.max(1, a * 0.12);
        }
        for (const m of mines.mines) {
          if (!m.active) continue;
          const mp = projectToTrack(track, m.x, m.z, idx);
          const ahead = wrapIndex(mp.index - idx, n) * track.spacing;
          if (ahead > 0 && ahead < 44 * skill.avoidMines && Math.abs(mp.lateral - lane) < 3.8) score += 90 / Math.max(1, ahead * 0.1);
        }
        if (score < bestScore - 1e-6) { bestScore = score; want = lane; }
      }

      if (Math.floor(rt * 2) !== Math.floor((rt - dt) * 2)) wob = (rnd() - 0.5) * skill.wobble;
      const j = wrapIndex(idx + skill.look, n);
      const tx = track.points[j].x + track.rightX[j] * (want + wob), tz = track.points[j].z + track.rightZ[j] * (want + wob);
      let e = Math.atan2(tx - st.x, tz - st.z) - st.heading;
      while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
      let steer = -e * skill.gain;
      steer = steer > 0.35 ? 1 : steer < -0.35 ? -1 : 0;
      queue.push(steer);
      if (queue.length > skill.reaction) steer = queue.shift()!; else steer = 0;

      let turn = track.headings[wrapIndex(idx + 30, n)] - track.headings[wrapIndex(idx + 4, n)];
      while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
      const drift = skill.drift && Math.abs(turn) > 0.55;
      const b = projectToTrack(track, st.x, st.z, idx);
      p.step(dt, { steer, autoDrift: drift, brake: false }, { lateral: b.lateral, rightX: track.rightX[b.index], rightZ: track.rightZ[b.index], onShoulder: Math.abs(b.lateral) > track.roadHalfWidth }, racing);
      if (!racing) { st.forwardSpeed = 0; st.vx = 0; st.vz = 0; }
      const a = projectToTrack(track, st.x, st.z, b.index);
      p.constrainToBarrier(a.lateral, track.rightX[a.index], track.rightZ[a.index], track.wallHalfWidth - V.collision_half_width);
      for (const o of obs) p.resolveObstacle(o.x, o.z, o.radius);
      for (const s of NITRO_PICKUP_SAMPLES) {
        const d = Math.hypot(st.x - track.points[s].x, st.z - track.points[s].z);
        if (d < 4.2 && !st.manualBoostActive) p.triggerManualBoost();
      }
      idx = a.index;
      if (racing && lap.update(idx).lapCompleted) {
        laps++;
        times.push(+(rt - last).toFixed(1));
        last = rt;
        if (laps >= RACE_SETTINGS.total_laps) playerFinishedT = rt;
      }
    }
  }
  return {
    skill: skill.name,
    won: playerFinishedT > 0 && (rivalFinishedT === 0 || playerFinishedT < rivalFinishedT),
    playerTime: +playerFinishedT.toFixed(1),
    rivalTime: +(rivalFinishedT || rt).toFixed(1),
    rivalCrashes: rival.crashes,
    rivalMinesPlaced: rival.deploysStarted,
    minePlants,
    mineHitsTaken: playerHits,
    shieldAbsorbs,
    gatePickups,
    voltUsed,
    finishedPlayer: playerFinishedT > 0,
    finishedRival: rivalFinishedT > 0,
  };
}

if (process.argv[2] === 'run') {
  for (const s of SKILLS) {
    const runs = Array.from({ length: 40 }, (_, i) => simulateRace(s, 101 + i * 977));
    const avg = (f: (r: (typeof runs)[0]) => number) => (runs.reduce((a, r) => a + f(r), 0) / runs.length).toFixed(1);
    console.log(
      s.name.padEnd(11),
      `wins ${runs.filter((r) => r.won).length}/40`.padEnd(11),
      `player ${avg((r) => r.playerTime)}s rival ${avg((r) => r.rivalTime)}s`.padEnd(27),
      `rivalMines min ${Math.min(...runs.map((r) => r.rivalMinesPlaced))} avg ${avg((r) => r.rivalMinesPlaced)}`.padEnd(22),
      `pHits ${avg((r) => r.mineHitsTaken)} absorbs ${avg((r) => r.shieldAbsorbs)} gates ${avg((r) => r.gatePickups)} volt ${avg((r) => r.voltUsed)}`.padEnd(40),
      `rivalCrashes ${avg((r) => r.rivalCrashes)}`.padEnd(16),
      `allFinish ${runs.every((r) => r.finishedPlayer && r.finishedRival)}`,
    );
  }
}
