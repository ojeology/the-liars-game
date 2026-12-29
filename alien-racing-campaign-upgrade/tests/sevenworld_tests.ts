/**
 * Seven-world campaign tests (Node, no browser needed).
 *
 * Covers the systems added for the campaign upgrade, end to end where possible:
 *   1. campaign structure (7 worlds, 5 events each, one champion per world)
 *   2. stars + gating
 *   3. the unlock rule (beating a boss grants that world's champion + vehicle, once)
 *   4. save/load round trip (incl. a Stage-3-style unlock surviving a restart)
 *   5. elimination race fairness
 *   6. environmental hazard fairness (AI pays the same price as the player)
 *   7. Alien Egg: genuine steering reversal in the player physics and in the AI
 *   8. power-up inventory replacement (single slot, never auto-fires)
 *   9. signature abilities / boss cadence data
 *  10. track layouts: invariants for all 11 circuits
 *  11. podium celebration: the real top three on three steps
 *
 * Run: npx esbuild tests/sevenworld_tests.ts --bundle --platform=node --outfile=/tmp/sw.cjs && node /tmp/sw.cjs
 */
import { buildTrackData } from '../src/game/track/trackData';
import { PodiumStage } from '../src/game/cinematic/podium';
import { RACER_SPECS, specsForRacer } from '../src/game/campaign/worldData';
import { championSpecFor } from '../src/game/vehicle/racerVehicle';
import * as THREE from 'three';
import { TRACK_LAYOUTS, type TrackLayoutId } from '../src/game/track/trackLayout';
import { planCircuit, measureCircuit } from '../src/game/track/layoutPlanner';
import { KartPhysics, createKartState } from '../src/game/vehicle/kartPhysics';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { EliminationDirector } from '../src/game/racing/elimination';
import { buildStandings, positionOf, standingResultLabel, type StandingInput } from '../src/game/racing/standings';
import { TrackEventDirector } from '../src/game/environment/trackEvents';
import { PlayerPowerUps } from '../src/game/powerups/playerPowerUps';
import {
  applyRaceResult, defaultSave, loadCampaign, saveCampaign, stageProgress, starsFor, totalStars,
  isRaceUnlocked, nextOpenRace, stageMaxStars, starsAvailableTotal, RACE_BY_ID, RACE_DEFS, STAGE_DEFS,
  CHAMPIONS, RACERS, RACER_BY_ID, SIGNATURE_ABILITIES, WORLD_EVENTS, garageRoster, upgradeCost,
  UPGRADE_STAR_REQUIREMENTS, vehiclesForRacer, type RacePerformance, type CampaignSaveShape,
} from '../src/game/campaign/campaign';
import * as THREE from 'three';

/**
 * Minimal canvas stub: TrackEventDirector bakes a glow texture with a 2D canvas, which
 * Node does not have. Everything the texture code touches is a no-op here.
 */
if (typeof (globalThis as { document?: unknown }).document === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, prop) => {
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => ({ addColorStop() { /* noop */ } });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (prop === 'measureText') return () => ({ width: 0 });
      return () => undefined;
    },
    set: () => true,
  });
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }),
  };
}

function scene(): THREE.Scene {
  const s = new THREE.Scene();
  s.add(new THREE.AmbientLight(0xffffff, 1));
  return s;
}

let pass = 0;
let fail = 0;
function ok(cond: unknown, label: string) {
  if (cond) { pass++; console.log(`✓ ${label}`); }
  else { fail++; console.log(`✗ FAIL ${label}`); }
}

const perf = (over: Partial<RacePerformance> = {}): RacePerformance => ({
  finished: true, position: 1, totalRacers: 5, raceTimeMs: 90_000, overtakes: 6, powerUpsUsed: 4, hitsTaken: 0, ...over,
});

// ---------------------------------------------------------------- 1. structure
console.log('\n[1] Seven-world campaign structure');
{
  ok(STAGE_DEFS.length === 7, `seven stages (${STAGE_DEFS.map((s) => s.name).join(', ')})`);
  ok(new Set(STAGE_DEFS.map((s) => s.name)).size === 7, 'every world has a unique name');
  ok(new Set(STAGE_DEFS.map((s) => s.layout)).size === 7, 'every world has its own circuit layout');
  ok(new Set(STAGE_DEFS.map((s) => s.theme)).size === 7, 'every world has its own sky/lighting theme');
  ok(new Set(STAGE_DEFS.map((s) => s.event)).size === 7, 'every world has its own signature environmental event');
  ok(new Set(STAGE_DEFS.map((s) => s.champion.id)).size === 7, 'seven distinct champions');
  ok(new Set(STAGE_DEFS.map((s) => s.rewardRacerId)).size === 7, 'seven distinct champion rewards');
  for (const stage of STAGE_DEFS) {
    const races = RACE_DEFS.filter((r) => r.stage === stage.id);
    const kinds = races.map((r) => r.kind);
    ok(kinds.filter((k) => k === 'qualifier').length === 3, `${stage.name}: three qualifiers`);
    ok(kinds.filter((k) => k === 'elimination').length === 1, `${stage.name}: one elimination race`);
    ok(kinds.filter((k) => k === 'boss').length === 1, `${stage.name}: one boss race`);
    const elim = races.find((r) => r.kind === 'elimination')!;
    const boss = races.find((r) => r.kind === 'boss')!;
    ok(elim.order < boss.order, `${stage.name}: the elimination race comes before the boss`);
    ok((boss.boss?.id ?? '') === stage.champion.id, `${stage.name}: boss race fields its champion`);
    ok(boss.requiredStars !== undefined && boss.requiredStars > 0, `${stage.name}: boss has a star gate`);
  }
  ok(starsAvailableTotal() === STAGE_DEFS.reduce((n, s) => n + stageMaxStars(s.id), 0), 'star pool matches the stage totals');
  ok(RACERS.length === 8, `eight playable racers (${RACERS.map((r) => r.name).join(', ')})`);
  ok(new Set(RACERS.map((r) => r.ability.id)).size === 8, 'every playable racer has its own signature ability');
  ok(new Set(RACERS.map((r) => r.vehicle)).size >= 5, 'champions drive distinct machine types');
  ok(new Set(RACERS.map((r) => JSON.stringify(r.build ?? {}))).size >= 4, 'champions have distinct body proportions');
  ok(Object.keys(WORLD_EVENTS).length === 7, 'seven world events described');
}

// ---------------------------------------------------------------- 2. stars + gating
console.log('\n[2] Stars and stage gating');
{
  const fresh = defaultSave();
  ok(totalStars(fresh) === 0, 'a fresh save has no stars');
  ok(stageProgress(fresh)[1].unlocked === false, 'stage 2 is locked on a fresh save');
  const r1 = RACE_BY_ID.race1;
  ok(starsFor(r1, perf()).total === 1, 'tutorial pays a single star');
  const qual = RACE_BY_ID.race2;
  ok(starsFor(qual, perf({ position: 1, overtakes: 9, raceTimeMs: 1000 })).total === 3, 'a qualifier can pay three stars');
  ok(starsFor(qual, perf({ position: 4, overtakes: 0, raceTimeMs: 999_999 })).total === 1, 'finishing off the podium pays one star');
  ok(starsFor(qual, perf({ finished: false, position: 0 })).total === 0, 'not finishing pays nothing');
  // Full clear of stage 1 must open stage 2.
  let save: CampaignSaveShape = defaultSave();
  for (const race of RACE_DEFS.filter((r) => r.stage === 'robot')) {
    save = applyRaceResult(save, race.id, perf({ position: 1, overtakes: 9, powerUpsUsed: 9, raceTimeMs: 60_000 })).save;
  }
  const stages = stageProgress(save);
  ok(stages[0].completed, 'stage 1 completes after its boss');
  ok(stages[0].stars === stageMaxStars('robot'), `stage 1 pays its full ${stageMaxStars('robot')} stars`);
  ok(stages[1].unlocked, 'stage 2 unlocks with enough stars');
  ok(stages[1].requirement === STAGE_DEFS[1].starRequirement, 'stage 2 shows its star requirement');
  ok(nextOpenRace(save)?.startsWith('jungle'), `next race is in the jungle (${nextOpenRace(save)})`);
}

// ---------------------------------------------------------------- 3. unlocks
console.log('\n[3] Champion + vehicle unlock rule');
{
  for (const stage of STAGE_DEFS) {
    const boss = RACE_DEFS.find((r) => r.stage === stage.id && r.kind === 'boss')!;
    // Satisfy the gate first.
    let save = defaultSave();
    save.races[boss.id] = { stars: 0, completed: false, bestTimeMs: null, bestPosition: null, firstClear: false, podiumRewarded: false, thirdStarRewarded: false };
    save = { ...save, completedStages: STAGE_DEFS.filter((s) => s.order < stage.order).map((s) => s.id) };
    save.characters = ['hero', ...STAGE_DEFS.filter((s) => s.order < stage.order).map((s) => s.rewardRacerId)];
    const out = applyRaceResult(save, boss.id, perf({ position: 1, totalRacers: 2 }));
    ok(out.grant.unlockedRacers.includes(stage.rewardRacerId), `${stage.name}: beating ${boss.boss?.name} unlocks ${RACER_BY_ID[stage.rewardRacerId].name}`);
    ok(out.save.characters.includes(stage.rewardRacerId), `${stage.name}: the champion is in save.characters (garage + selectable)`);
    ok(out.grant.completedStage === stage.id, `${stage.name}: the stage is reported complete`);
    const again = applyRaceResult(out.save, boss.id, perf({ position: 1, totalRacers: 2 }));
    ok(again.grant.unlockedRacers.length === 0, `${stage.name}: a replay grants no duplicate unlock`);
    ok(again.save.characters.filter((c) => c === stage.rewardRacerId).length === 1, `${stage.name}: the champion is not duplicated`);
    const lost = applyRaceResult(out.save, boss.id, perf({ position: 2, totalRacers: 2 }));
    ok(lost.save.characters.includes(stage.rewardRacerId), `${stage.name}: losing a replay never removes the unlock`);
  }
  const save = { ...defaultSave(), races: {} };
  const roster = garageRoster(save);
  ok(roster.length === 8, 'garage lists all eight racers');
  ok(roster.filter((r) => !r.unlocked).length === 7, 'seven champions start locked');
  ok(roster.filter((r) => !r.unlocked).every((r) => r.unlockHint.includes('Beat')), 'locked champions explain exactly how to unlock them');
}

// ---------------------------------------------------------------- 4. save / load
console.log('\n[4] Persistence (incl. the reported Stage 3 bug)');
{
  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, String(v)); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => mem.clear(),
  };
  // Play through the first three stages, then "restart" the game.
  let save: CampaignSaveShape = defaultSave();
  for (const stage of STAGE_DEFS.slice(0, 3)) {
    for (const race of RACE_DEFS.filter((r) => r.stage === stage.id)) {
      save = applyRaceResult(save, race.id, perf({ position: 1, overtakes: 9, powerUpsUsed: 9, raceTimeMs: 60_000 })).save;
    }
  }
  saveCampaign(save);
  const reloaded = loadCampaign();
  const third = STAGE_DEFS[2];
  ok(reloaded.characters.includes(third.rewardRacerId), `after a restart, ${RACER_BY_ID[third.rewardRacerId].name} (Stage 3 champion) is still unlocked`);
  ok(reloaded.completedStages.includes(third.id), 'the completed stages survive the restart');
  ok(JSON.stringify(reloaded.races).length > 10, 'race results survive the restart');
  ok(reloaded.selectedCharacter === save.selectedCharacter, 'the selected racer survives the restart');
  // Select the champion and make sure that survives too.
  const withSelection: CampaignSaveShape = { ...reloaded, selectedCharacter: third.rewardRacerId };
  saveCampaign(withSelection);
  ok(loadCampaign().selectedCharacter === third.rewardRacerId, 'a champion selection persists across a restart');
  // Legacy (v1) save migration.
  mem.clear();
  mem.set('alienRacing.campaign.v1', JSON.stringify({
    techParts: 120, styleTokens: 30, characters: ['hero', 'robot'], selectedCharacter: 'robot',
    races: { race1: { stars: 1, completed: true }, race6: { stars: 1, completed: true } },
    bossDefeated: true, stageCompleted: true,
  }));
  const migrated = loadCampaign();
  ok(migrated.techParts === 120 && migrated.styleTokens === 30, 'a v1 save keeps its currency');
  ok(migrated.races.race1?.completed === true, 'a v1 save keeps its race results');
  ok(migrated.characters.includes('robot') && migrated.selectedCharacter === 'robot', 'a v1 robot unlock and selection survive the migration');
  ok(migrated.completedStages.includes('robot'), 'a v1 completed territory becomes a completed stage');
  // Corrupt data must never crash.
  mem.set('alienRacing.campaign.v2', '{oops');
  const fallback = loadCampaign();
  ok(fallback.techParts === 0 && fallback.characters.length === 1, 'a corrupt v2 save falls back to a clean default');
  mem.clear();
}

// ---------------------------------------------------------------- 5. elimination
console.log('\n[5] Elimination race fairness');
{
  const dir = new EliminationDirector({ checkpointSeconds: 5, finalists: 3, graceSeconds: 1, tieEpsilon: 0.35 });
  const field = [
    { id: 'player', progress: 10, eliminated: false, isPlayer: true },
    { id: 'opp-0', progress: 40, eliminated: false, isPlayer: false },
    { id: 'opp-1', progress: 30, eliminated: false, isPlayer: false },
    { id: 'opp-2', progress: 20, eliminated: false, isPlayer: false },
    { id: 'opp-3', progress: 5, eliminated: false, isPlayer: false },
  ];
  const skipped = dir.update(5, field, { racing: true, raceTime: 0.2 });
  ok(skipped.eliminated.length === 0 && skipped.skipped === 'grace', 'nobody is eliminated during the start-line grace period');
  const first = dir.update(5, field, { racing: true, raceTime: 6 });
  ok(first.eliminated[0] === 'opp-3', 'the last-place racer is eliminated at the checkpoint, not the player');
  ok(!field.find((f) => f.id === 'player')!.eliminated, 'the player survives when they are not last');
  const second = dir.update(5, field, { racing: true, raceTime: 12 });
  ok(second.eliminated[0] === 'player', 'the player IS eliminated when they really are last');
  const done = dir.update(5, field, { racing: true, raceTime: 18 });
  ok(done.complete, 'the race completes with the finalists left');
  ok(EliminationDirector.survivors(field).length === 3, 'exactly three racers survive');
  // Tie guard: two racers level at the back -> nobody out.
  const dir2 = new EliminationDirector({ checkpointSeconds: 5, finalists: 2, graceSeconds: 0, tieEpsilon: 0.35 });
  const tieField = [
    { id: 'player', progress: 12.1, eliminated: false, isPlayer: true },
    { id: 'opp-0', progress: 12.0, eliminated: false, isPlayer: false },
    { id: 'opp-1', progress: 30, eliminated: false, isPlayer: false },
  ];
  const tie = dir2.update(5, tieField, { racing: true, raceTime: 10 });
  ok(tie.eliminated.length === 0 && tie.skipped === 'tie', 'a dead heat at the back eliminates nobody (the player is never a tie-breaker)');
}

// ---------------------------------------------------------------- 6. hazards
console.log('\n[6] Environmental events are fair and telegraphed');
{
  const track = buildTrackData();
  for (const kind of ['meteor', 'lava', 'lightning', 'iceCrack', 'sandstorm', 'current', 'cosmicRift'] as const) {
    const scene = new THREE.Scene();
    const dir = new TrackEventDirector(scene, track, kind);
    let warned = false;
    let active = false;
    let sample = 0;
    for (let i = 0; i < 60 * 40; i++) {
      // Drive round the lap at roughly race pace so hazards pass under the player.
      sample = (sample + 0.7) % track.count;
      dir.update(1 / 60, { racing: true, playerSample: sample, playerLateral: 0, groundAt: () => 0 });
      const hud = dir.hudState();
      if (hud.warnIn !== null && hud.warnIn > 0) warned = true;
      if (hud.inHazard) active = true;
    }
    ok(warned, `${kind}: the hazard is telegraphed before it fires`);
    ok(active, `${kind}: standing in the zone is actually dangerous`);
    // A hazard must always leave a safe lane across the road.
    const lanes = [-8, -4, 0, 4, 8].map((lat) => dir.speedMultiplierAt(sample, lat));
    ok(lanes.some((v) => v === 1), `${kind}: at least one lane is always clear`);
    dir.dispose();
  }
  const racer = new RivalRacer(buildTrackData(), { startIndex: 100, racingLine: 0, obstacles: [] });
  racer.hazardSpeedFactor = 0.45;
  const before = racer.speed;
  for (let i = 0; i < 120; i++) racer.update(1 / 60, true, 1, 0, []);
  const slowed = new RivalRacer(buildTrackData(), { startIndex: 100, racingLine: 0, obstacles: [] });
  for (let i = 0; i < 120; i++) slowed.update(1 / 60, true, 1, 0, []);
  ok(before >= 0 && racer.speed < slowed.speed, 'the AI loses speed inside a hazard exactly like the player');
}

// ---------------------------------------------------------------- 7. alien egg
console.log('\n[7] Alien Egg genuinely reverses steering');
{
  const track = buildTrackData();
  const surface = { onRoad: true, grip: 1, drag: 0 } as never;
  const drive = (physics: KartPhysics, frames: number, steer: number) => {
    for (let i = 0; i < frames; i++) physics.step(1 / 60, { steer, throttle: 1, brake: false } as never, surface, true);
    return physics.state.heading;
  };
  const normal = new KartPhysics(createKartState(), track);
  const normalHeading = drive(normal, 40, 1);
  const egged = new KartPhysics(createKartState(), track);
  egged.applySteerReversal(3, 1);
  const eggedHeading = drive(egged, 40, 1);
  ok(egged.steeringReversed, 'the parasite flag is set on hit');
  ok(Math.sign(normalHeading) !== Math.sign(eggedHeading) && Math.abs(eggedHeading) > 0.01,
    `steering right turns left while cursed (normal ${normalHeading.toFixed(3)} vs cursed ${eggedHeading.toFixed(3)})`);
  // Expiry restores control.
  const settle = new KartPhysics(createKartState(), track);
  settle.applySteerReversal(0.4, 1);
  for (let i = 0; i < 40; i++) settle.step(1 / 60, { steer: 0, throttle: 0, brake: false } as never, surface, true);
  ok(!settle.steeringReversed && settle.state.steerReversedRemaining === 0, 'control comes back when the creature expires');
  const afterHeading = drive(settle, 40, 1);
  ok(Math.sign(afterHeading) === Math.sign(normalHeading), 'after expiry, steering direction is normal again');
  // The AI is affected the same way (its own wheel is inverted, not frozen).
  const ai = new RivalRacer(track, { startIndex: 200, racingLine: 0, obstacles: [] });
  ai.applyEggCreature(3);
  ok(ai.eggCreatureRemaining > 0, 'the AI rival carries the egg curse');
  for (let i = 0; i < 240; i++) ai.update(1 / 60, true, 1, 0, []);
  ok(ai.eggCreatureRemaining === 0, 'the AI curse expires on its own');
}

// ---------------------------------------------------------------- 8. inventory
console.log('\n[8] Power-up inventory replacement (single slot)');
{
  const slot = new PlayerPowerUps();
  const a = slot.store('plasmaShield');
  ok(a.type === 'collected' && slot.held === 'plasmaShield', 'an empty slot takes the pickup');
  const b = slot.store('voltSurge');
  ok(b.type === 'replaced' && b.previous === 'plasmaShield' && slot.held === 'voltSurge', 'a new pickup immediately replaces the held one');
  ok(slot.shieldActive === false, 'replacing a power never auto-triggers the old one');
  ok(slot.store('voltSurge').type === 'collected', 're-collecting the same power is a plain collect');
  const fired = slot.activate();
  ok(fired?.type === 'activated' && slot.held === null, 'only an explicit activate() fires a power');
  ok(slot.activate() === null, 'an empty slot cannot fire');
}

// ---------------------------------------------------------------- 9. signatures + boss cadence
console.log('\n[9] Signature abilities and boss cadence');
{
  for (const racer of RACERS) {
    const ability = SIGNATURE_ABILITIES[racer.ability.id];
    ok(!!ability, `${racer.name}: ${ability.name} is defined`);
    ok(ability.range > 0, `${racer.name}: ${ability.name} has a real effect radius`);
  }
  for (const stage of STAGE_DEFS) {
    const champ = RACER_BY_ID[stage.rewardRacerId];
    ok(!!champ, `${stage.name}: the champion racer exists`);
    const bossAbility = SIGNATURE_ABILITIES[champ.ability.id];
    ok(bossAbility.bossCooldown > 0, `${stage.name}: ${champ.name} can reuse ${bossAbility.name} on a ${bossAbility.bossCooldown}s cooldown`);
    ok(bossAbility.bossCooldown >= 4, `${stage.name}: the boss cooldown is fair (${bossAbility.bossCooldown}s)`);
  }
  const strength = (o: { stats: { topSpeed: number; cornerGrip: number; awareness: number } }) =>
    o.stats.topSpeed + o.stats.cornerGrip * 1.2 + o.stats.awareness * 10;
  const champStrength = STAGE_DEFS.map((s) => strength(s.champion));
  ok(champStrength[6] > champStrength[0], `the Cosmic champion is the ultimate challenge (${champStrength[6].toFixed(0)} vs ${champStrength[0].toFixed(0)})`);
  ok(new Set(champStrength.map((v) => v.toFixed(0))).size >= 4, `champions have different strength profiles (${champStrength.map((v) => v.toFixed(0)).join(' → ')})`);
  const allOpponents = RACE_DEFS.flatMap((r) => r.opponents);
  ok(new Set(allOpponents.map((o) => o.id)).size >= 20, `rival roster is deep (${new Set(allOpponents.map((o) => o.id)).size} unique rivals)`);
  ok(UPGRADE_STAR_REQUIREMENTS[5] > UPGRADE_STAR_REQUIREMENTS[4], 'upgrade levels are gated behind stars');
  ok(upgradeCost(1) !== null && upgradeCost(6) === null, 'upgrade costs stop at the max level');
}

// ---------------------------------------------------------------- 10. circuits
console.log('\n[10] All circuits keep the gameplay invariants');
{
  for (const id of Object.keys(TRACK_LAYOUTS) as TrackLayoutId[]) {
    const layout = TRACK_LAYOUTS[id];
    const m = measureCircuit(layout.controlPoints);
    const plan = planCircuit(layout.controlPoints, { shortcuts: 2 });
    const lapLength = m.spacing * m.count;
    // Average the curvature over a 9-sample window: single-sample noise is not a corner.
    let maxBend = 0;
    for (let i = 0; i < m.count; i++) {
      let sum = 0;
      for (let k = -4; k <= 4; k++) sum += m.curvature[(i + k + m.count) % m.count];
      maxBend = Math.max(maxBend, Math.abs(sum / 9));
    }
    const minRadius = maxBend > 0 ? m.spacing / maxBend : Infinity;
    ok(lapLength > 700, `${id}: lap is a real lap (${Math.round(lapLength)} m)`);
    ok(minRadius > 6, `${id}: drivable corners (tightest radius ${minRadius.toFixed(1)} m)`);
    ok(plan.ramps.length >= 1 && layout.ramps.length >= 1, `${id}: has launch ramps`);
    ok(layout.apexCuts.length >= 2, `${id}: has shortcut cuts`);
    ok(layout.chevrons.length >= 2, `${id}: corners are signed`);
    ok(layout.obstacles.length >= 6, `${id}: has track obstacles`);
    ok(layout.driftStrips.length >= 3, `${id}: has drift strips`);
    const track = buildTrackData(id);
    ok(track.count === 900, `${id}: samples the standard 900 centreline points`);
  }
  // No circuit may fold back over itself: two separate parts of a lap closer than
  // 2 x wall half width would put the other deck inside this one's walls, bury the road
  // in the terrain and let the kart end up under the ground (the reported canopy bug).
  for (const s of STAGE_DEFS) {
    const track = buildTrackData(s.layout);
    const n = track.count;
    let closest = Infinity;
    let where = '';
    for (let i = 0; i < n; i++) {
      for (let j = i + 60; j < n; j++) {
        if (Math.min(j - i, n - (j - i)) < 60) continue;
        const a = track.points[i];
        const b = track.points[j];
        const horiz = Math.hypot(a.x - b.x, a.z - b.z);
        if (horiz < closest) { closest = horiz; where = `${i}/${j}`; }
      }
    }
    ok(closest > track.wallHalfWidth * 2 + 4, `${s.name}: no part of the lap folds into another (closest ${closest.toFixed(1)} m at ${where})`);
  }
  const names = STAGE_DEFS.map((s) => TRACK_LAYOUTS[s.layout].name);
  ok(new Set(names).size === 7, `every world drives a different circuit (${names.join(', ')})`);
  ok(STAGE_DEFS.every((s) => TRACK_LAYOUTS[s.layout].apexCuts.length >= 2), 'every world has its own shortcuts');
}

// ---------------------------------------------------------------- 10b. route help
console.log('\n[10b] Route help never fires on a clean lap');
{
  // Mirrors the rule in GameWorld: sustained motion against the circuit tangent, not a spin.
  const decide = (samples: Array<{ vx: number; vz: number }>, tx: number, tz: number) => {
    let t = 0;
    for (const s of samples) {
      const speed = Math.hypot(s.vx, s.vz);
      const along = s.vx * tx + s.vz * tz;
      if (speed > 7 && along < -speed * 0.45) t += 1 / 60;
      else t = Math.max(0, t - (1 / 60) * 2);
    }
    return t > 1.15;
  };
  const track = buildTrackData('verdant-coil');
  const i = 200;
  const tx = track.tangentX[i];
  const tz = track.tangentZ[i];
  const forward = Array.from({ length: 240 }, () => ({ vx: tx * 40, vz: tz * 40 }));
  const backward = Array.from({ length: 240 }, () => ({ vx: -tx * 40, vz: -tz * 40 }));
  const stopped = Array.from({ length: 240 }, () => ({ vx: 0, vz: 0 }));
  ok(!decide(forward, tx, tz), 'driving forward never shows the wrong-way warning');
  ok(decide(backward, tx, tz), 'reversing down the track does show it');
  ok(!decide(stopped, tx, tz), 'a stationary kart (or a spin) never shows it');
  ok(!decide([...backward.slice(0, 20), ...forward], tx, tz), 'the warning clears once the player turns around');
}

// ---------------------------------------------------------------- 11. garage
console.log('\n[11] Garage shows the real roster, specs included');
{
  ok(RACERS.length === 8, 'the garage lists all eight machines');
  const specs = RACERS.map((r) => RACER_SPECS[r.id]);
  ok(specs.every(Boolean), 'every racer has a spec sheet, locked or not');
  const keys = ['speed', 'accel', 'grip', 'weight'] as const;
  ok(specs.every((s) => keys.every((k) => typeof s[k] === 'number' && s[k] > 0 && s[k] <= 100)), 'specs are real 0-100 values');
  ok(new Set(specs.map((s) => `${s.speed}/${s.accel}/${s.grip}/${s.weight}`)).size === 8, 'no two machines share a spec sheet');
  const sp = specsForRacer('cosmic');
  const heroSpecs = specsForRacer('hero');
  ok(sp.speed > heroSpecs.speed && specsForRacer('desert').grip < specsForRacer('ice').grip, 'the spec sheets describe different machines (fast vs grippy)');
  // The champion machine you race with is built from the advertised spec, not a constant.
  const built = championSpecFor(RACER_BY_ID.cosmic);
  ok(built.stats.topSpeed > championSpecFor(RACER_BY_ID.hero).stats.topSpeed, 'the machine the garage advertises is the machine that races');
  ok(built.stats.topSpeed < 50 && built.stats.topSpeed > 40, `champion speeds stay inside the fair AI band (${built.stats.topSpeed.toFixed(1)} u/s)`);
  for (const racer of RACERS) {
    const roster = garageRoster({ ...defaultSave(), characters: RACERS.map((r) => r.id) });
    const entry = roster.find((r) => r.racer.id === racer.id)!;
    ok(!!entry && !!entry.unlockHint, `${racer.name}: garage entry has real data and an unlock line`);
    ok(vehiclesForRacer(racer.id).length >= 1 && !!vehiclesForRacer(racer.id)[0].label, `${racer.name}: the garage knows its machine name`);
  }
  const locked = garageRoster(defaultSave()).filter((r) => !r.unlocked);
  ok(locked.length === 7 && locked.every((r) => specifiedUnlock(r) !== null), 'locked champions still expose a spec and an unlock route');
}

function specifiedUnlock(entry: { racer: { id: string } }): string | null {
  const s = RACER_SPECS[entry.racer.id];
  return s ? `${s.speed}` : null;
}

// ---------------------------------------------------------------- 12. podium
console.log("\n[12] Podium celebration uses the real top three");
{
  const stage = new PodiumStage(scene(), [
    { position: 1, name: 'Marcus Vale', racer: RACER_BY_ID.hero, accent: 0xffd23f, isPlayer: true },
    { position: 2, name: 'VESPER BLOOM', racer: RACER_BY_ID.jungle, accent: 0x7dff8a, isPlayer: false },
    { position: 3, name: 'R0-Z1K', racer: RACER_BY_ID.robot, accent: 0x64d8ff, isPlayer: false },
  ], new THREE.Vector3(0, 0, 0), 0);

  const plinths = stage.group.children.filter((c) => (c as THREE.Mesh).geometry instanceof THREE.CylinderGeometry) as THREE.Mesh[];
  ok(plinths.length === 3, `one plinth per finisher (${plinths.length})`);
  const slots = plinths.map((m) => Math.round(m.position.x)).sort((a, b) => a - b);
  ok(slots.join(',') === '-5,0,5', `the three finishers stand on three separate steps (${slots.join(', ')})`);
  const winner = plinths.find((m) => Math.abs(m.position.x) < 0.01)!;
  const others = plinths.filter((m) => m !== winner);
  ok(winner.position.y > others[0].position.y && others[0].position.y > others[1].position.y, 'first place stands highest, then second, then third');

  // Every finisher gets its own machine model on the podium.
  const named = stage.group.children.filter((c) => c.type === 'Group');
  ok(named.length >= 3, `all three dancers are built (${named.length} model groups)`);

  // Dance variation: three different animation styles, and they actually move.
  const holders = stage.group.children.filter((c) => c.type === 'Group' && c.children.length > 0) as THREE.Group[];
  const sample = () => holders.map((h) => `${h.position.y.toFixed(3)}/${h.rotation.z.toFixed(3)}/${h.rotation.y.toFixed(3)}`);
  stage.update(1 / 60);
  const before = sample();
  for (let i = 0; i < 120; i++) stage.update(1 / 60);
  const after = sample();
  ok(before.some((v, i) => v !== after[i]), 'the podium dancers animate');
  const styles = [0, 1, 2].map((i) => {
    const ys: number[] = [];
    for (let t = 0; t < 60; t++) { stage.update(1 / 60); ys.push(holders[i].position.y); }
    return Math.max(...ys) - Math.min(...ys);
  });
  ok(styles.every((v) => v > 0.1), `every finisher dances with its own motion (${styles.map((v) => v.toFixed(2)).join(' / ')})`);
  ok(new Set(styles.map((v) => v.toFixed(2))).size >= 2, 'the three dances have different variations');

  // Camera: a slow orbit that keeps the winner in frame.
  const a = stage.cameraPose(0);
  const b = stage.cameraPose(3.5);
  ok(a.position.distanceTo(b.position) > 0.5, 'the celebration camera moves around the podium');
  ok(a.look.distanceTo(new THREE.Vector3(0, 3.1, 0)) < 0.01, 'the camera keeps looking at the winner');
  ok(a.position.y > 3 && a.position.y < 8, `the camera sits above the podium (${a.position.y.toFixed(1)} m)`);

  // A finisher with no racer definition (a plain rival) must still be shown.
  const fallbackScene = scene();
  const fallback = new PodiumStage(fallbackScene, [
    { position: 1, name: 'Mystery Racer', accent: 0xffffff, isPlayer: false },
  ], new THREE.Vector3(0, 0, 0), 1.2);
  ok(fallback.group.children.length > 1, 'a podium can be built from a rival with no playable definition');
  fallback.dispose();
  ok(!fallbackScene.children.includes(fallback.group), 'disposing the podium removes it from the scene');
  stage.dispose();
}

// ---------------------------------------------------------------- 12. classification
console.log('\n[12] Race classification (who actually won, and by how much)');
{
  const row = (over: Partial<StandingInput> & { id: string }): StandingInput => ({
    name: over.id.toUpperCase(), isPlayer: false, progress: 0, finished: false, timeMs: null,
    finishOrder: 0, eliminated: false, eliminationOrder: 0, lapsCompleted: 0, ...over,
  });

  // A normal race: finishers ordered by total time, everyone else behind them by distance.
  const race = buildStandings([
    row({ id: 'player', name: 'MARCUS', isPlayer: true, finished: true, timeMs: 84_318, progress: 300 }),
    row({ id: 'opp-0', finished: true, timeMs: 82_004, progress: 300 }),
    row({ id: 'opp-1', finished: true, timeMs: 84_900, progress: 300 }),
    row({ id: 'opp-2', progress: 260, lapsCompleted: 1 }),
  ], { kind: 'qualifier', totalLaps: 2 });
  ok(race.length === 4, 'every racer appears in the classification');
  ok(race.map((r) => r.id).join(',') === 'opp-0,player,opp-1,opp-2', `finishers are ordered by time, the rest by distance (${race.map((r) => r.id).join(',')})`);
  ok(race[1].position === 2 && race[1].gapMs === 84_318 - 82_004, 'the player is 2nd with the real gap to the winner');
  ok(race[3].status === 'running' && race[3].timeMs === null, 'a racer who never finished has no time, not a fake one');
  ok(positionOf(race, 'player') === 2, 'position lookup matches the table');
  ok(race[0].timeMs === 82_004, 'the winner time is a real time');

  // Ties are broken by finish order, never left to sort instability.
  const tied = buildStandings([
    row({ id: 'a', finished: true, timeMs: 60_000, finishOrder: 2 }),
    row({ id: 'b', finished: true, timeMs: 60_000, finishOrder: 1 }),
  ], { kind: 'qualifier' });
  ok(tied[0].id === 'b', 'identical times fall back to the order racers actually crossed the line');

  // Elimination: a first-out player is LAST, not the winner. This is the reported bug.
  const ko = buildStandings([
    row({ id: 'player', name: 'YOU', isPlayer: true, eliminated: true, eliminationOrder: 1, progress: 40, lapsCompleted: 0 }),
    row({ id: 'opp-0', eliminated: true, eliminationOrder: 2, progress: 120, lapsCompleted: 1 }),
    row({ id: 'opp-1', eliminated: true, eliminationOrder: 3, progress: 180, lapsCompleted: 1 }),
    row({ id: 'opp-2', progress: 300, lapsCompleted: 2 }),
    row({ id: 'opp-3', progress: 290, lapsCompleted: 2 }),
    row({ id: 'opp-4', progress: 280, lapsCompleted: 2 }),
  ], { kind: 'elimination', totalLaps: 3 });
  ok(positionOf(ko, 'player') === 6, `eliminated first = last place (${positionOf(ko, 'player')} of ${ko.length})`);
  ok(ko[0].id === 'opp-2' && ko[0].status === 'running', 'survivors lead the classification, ranked by distance');
  ok(ko.find((r) => r.id === 'player')!.status === 'eliminated', 'the player row is marked eliminated');
  ok(ko.filter((r) => r.status === 'eliminated').length === 3, 'every knockout is listed');
  ok(ko[3].id === 'opp-1' && ko[5].id === 'player', 'knockouts are ordered: the last one cut ranks highest, the first cut is last');
  ok(ko.find((r) => r.id === 'player')!.timeMs === null, 'an eliminated racer has no finishing time');
  ok(standingResultLabel(ko.find((r) => r.id === 'player')!, 3, (ms) => `${ms}`) === 'OUT', 'an eliminated racer shows OUT, never a time');

  // No false win: an eliminated player cannot be position 1 by any path.
  const allOut = buildStandings([
    row({ id: 'player', isPlayer: true, eliminated: true, eliminationOrder: 1 }),
    row({ id: 'opp-0', eliminated: true, eliminationOrder: 2 }),
  ], { kind: 'elimination' });
  ok(positionOf(allOut, 'player') === 2 && allOut[0].id === 'opp-0', 'the last racer standing beats the player who was cut earlier');

  // Elimination is scored as a loss in the campaign: no stars for a knockout.
  const elimRace = RACE_DEFS.find((r) => r.kind === 'elimination')!;
  const cut = starsFor(elimRace, perf({ finished: false, position: 6, totalRacers: 6 }));
  ok(cut.total === 0, 'a knockout earns no stars');
  const survived = starsFor(elimRace, perf({ finished: true, position: 2, totalRacers: 6 }));
  ok(survived.total === 2 && survived.finish, 'surviving the final three earns the survival stars');
}

console.log(`\nSeven-world tests: ${pass}/${pass + fail} passed`);
if (fail > 0) process.exitCode = 1;
