/**
 * ALIEN RACING - Stage 1 campaign logic tests (Node, no rendering).
 *   npx esbuild tests/campaign_tests.ts --bundle --platform=node --outfile=/tmp/camp.cjs && node /tmp/camp.cjs
 */
import {
  applyRaceResult, buyCosmetic, buyUpgrade, commitRaceResult, COSMETICS, COSMETIC_BY_ID, defaultSave, emptyGrant, equipCosmetic,
  equippedLook, isRaceUnlocked, loadCampaign, nextOpenRace, qualifyingStars, replayTechReward, selectCharacter, totalStars, starsFor, unequipCosmetic, upgradeCost,
  upgradeEffects, UPGRADE_COSTS, UPGRADE_DEFS, UPGRADE_MAX_LEVEL, UPGRADE_STAR_REQUIREMENTS, TOTAL_QUALIFYING_STARS as TOTAL_STARS_AVAILABLE, BOSS_SPEC, RACE_BY_ID, RACE_DEFS, RacePerformance, saveCampaign,
} from '../src/game/campaign/campaign';
import { COSMETIC_BY_ID, STAGE_DEFS } from '../src/game/campaign/worldData';
import { OpponentField, QUALIFIER_HERO_GRID_OFFSET } from '../src/game/racing/opponentField';
import { RivalRacer } from '../src/game/racing/rivalRacer';
import { buildTrackData } from '../src/game/track/trackData';
import { RaceSession, RACE_INTRO_SECONDS } from '../src/game/racing/raceSession';
import { KartPhysics } from '../src/game/vehicle/kartPhysics';
import { PlayerPowerUps } from '../src/game/powerups/playerPowerUps';
import { PowerGateSystem } from '../src/game/powerups/powerGate';

let passed = 0, failed = 0;
function ok(c: boolean, name: string, detail = '') {
  if (c) { passed++; console.log('✓', name, detail); }
  else { failed++; console.error('✗ FAIL', name, detail); }
}
const perf = (o: Partial<RacePerformance> = {}): RacePerformance => ({ finished: true, position: 1, totalRacers: 6, raceTimeMs: 80000, overtakes: 4, powerUpsUsed: 3, hitsTaken: 0, ...o });
const stageStarsFor = (stage: string, sv: ReturnType<typeof defaultSave>) =>
  RACE_DEFS.filter((r) => r.stage === stage).reduce((n, r) => n + (sv.races[r.id]?.stars ?? 0), 0);
const tutorialPerf = (o: Partial<RacePerformance> = {}): RacePerformance => ({ finished: true, position: 1, totalRacers: 1, raceTimeMs: 70000, overtakes: 0, powerUpsUsed: 1, hitsTaken: 0, ...o });

// ---------------- 1. Campaign data integrity
console.log('\n[1] Campaign structure');
// Seven worlds: Robot Territory still opens with its own six races (tutorial, three
// qualifiers, elimination, boss) and the campaign continues across six more worlds.
const ROBOT_RACES = RACE_DEFS.filter((r) => r.stage === 'robot');
ok(ROBOT_RACES.length === 6, 'Stage 1 contains exactly 6 races');
ok(ROBOT_RACES.every((r, i) => r.order === i + 1), 'Races are ordered 1..6');
ok(RACE_DEFS.length === 36, `the campaign is seven worlds (${RACE_DEFS.length} races)`);
ok(RACE_BY_ID.race1.kind === 'tutorial' && RACE_BY_ID.race1.opponents.length === 0 && !RACE_BY_ID.race1.boss, 'Race 1 First Contact is solo (no opponents, no boss)');
ok(RACE_BY_ID.race1.laps === 2, 'Tutorial is a short 2-lap run');
ok(['race2', 'race3', 'race4'].every((id) => { const r = RACE_BY_ID[id]; return r.kind === 'qualifier' && r.opponents.length >= 4 && !r.boss; }), 'Robot qualifiers each field 4+ alien opponents and no boss');
ok(RACE_BY_ID.race5.kind === 'elimination' && RACE_BY_ID.race5.opponents.length >= 4, 'Race 5 is the elimination race with a full field');
ok(RACE_DEFS.filter((r) => r.kind !== 'boss').every((r) => r.opponents.every((o) => o.id !== BOSS_SPEC.id)), 'Robot Champion never appears in the qualifying races');
ok(RACE_BY_ID.race6.kind === 'boss' && RACE_BY_ID.race6.opponents.length === 0 && RACE_BY_ID.race6.boss?.id === BOSS_SPEC.id, 'Race 6 is the Robot Showdown against R0-Z1K');
ok(RACE_BY_ID.race6.requiredStars === 9, 'Boss race lists the 9-star requirement');
ok(RACE_DEFS.filter((r) => r.kind === 'qualifier').every((r) => !!r.challenge), 'Every qualifier has a third-star challenge');
const roster = [...new Map(RACE_DEFS.flatMap((r) => r.opponents).map((o) => [o.id, o])).values()];
ok(roster.length >= 8, `Unique qualifying opponents: ${roster.length}`);
ok(new Set(roster.map((o) => o.name)).size === roster.length, 'Every opponent has a unique name');
ok(new Set(roster.map((o) => o.species)).size === roster.length, 'Every opponent is a distinct alien species');
ok(new Set(roster.map((o) => o.description)).size === roster.length, 'Every opponent has a unique identity/personality');
ok(new Set(roster.map((o) => JSON.stringify(o.palette))).size === roster.length, 'No two opponents share the same colour scheme');
ok(new Set(roster.map((o) => `${o.stats.topSpeed}/${o.stats.cornerGrip}`)).size >= 6, 'Opponents have different performance profiles');
const allKinds = new Set<unknown>([...roster.map((o) => o.vehicle), BOSS_SPEC.vehicle]);
ok(allKinds.size >= 7, `Distinct vehicle categories in use: ${[...allKinds].join(', ')}`);
for (const id of ['race2', 'race3', 'race4'] as const) {
  const kinds = new Set(RACE_BY_ID[id].opponents.map((o) => o.vehicle));
  ok(kinds.size >= 3, `${id} fields a mixed alien grid (${[...kinds].join(', ')})`);
}
{
  const kinds = new Set<string>([...allKinds, ...STAGE_DEFS.map((st) => st.champion.vehicle)]);
  ok(['monster', 'bike', 'truck', 'hover', 'trike', 'speedster', 'kart', 'mech', 'star'].every((k) => kinds.has(k)), `All nine machine types exist across the campaign (${[...kinds].sort().join(', ')})`);
}
ok(roster.some((o) => o.vehicle === 'monster') && roster.some((o) => o.vehicle === 'speedster' && o.stats.topSpeed >= 45), 'Roster includes a monster truck and a noticeably fast alien racer');
ok(roster.some((o) => o.stats.topSpeed <= 43.6) && roster.some((o) => o.stats.cornerGrip >= 56), 'Roster mixes heavy/slow and agile racers');

// ---------------- 2. Stars
console.log('\n[2] Stars');
const tut = starsFor(RACE_BY_ID.race1, tutorialPerf({ position: 1 }));
ok(tut.total === 1, 'Tutorial awards 1 star for finishing');
ok(starsFor(RACE_BY_ID.race1, tutorialPerf({ finished: false })).total === 0, 'Tutorial with no finish = 0 stars');
const r2 = RACE_BY_ID.race2;
ok(starsFor(r2, perf({ position: 6, overtakes: 0 })).total === 1, 'Qualifier: finish outside top 3, no challenge = 1 star');
ok(starsFor(r2, perf({ position: 3, overtakes: 0 })).total === 2, 'Qualifier: top three = 2 stars');
ok(starsFor(r2, perf({ position: 2, overtakes: 3 })).total === 3, 'Qualifier: top three with the special challenge = 3 stars');
ok(starsFor(r2, perf({ position: 2, overtakes: 2 })).total === 2, 'Overtake challenge needs the full target');
ok(RACE_BY_ID.race3.challenge?.kind === 'powerups' && starsFor(RACE_BY_ID.race3, perf({ position: 1, powerUpsUsed: 2 })).total === 3, 'Race 3 challenge: use 2 power-ups');
ok(RACE_BY_ID.race4.challenge?.kind === 'time' && starsFor(RACE_BY_ID.race4, perf({ position: 1, raceTimeMs: RACE_BY_ID.race4.challenge.target })).challenge && !starsFor(RACE_BY_ID.race4, perf({ position: 1, raceTimeMs: RACE_BY_ID.race4.challenge.target + 1 })).challenge, 'Race 4 challenge: beat the stage time target');
ok(starsFor(RACE_BY_ID.race5, perf({ position: 1, totalRacers: 5 })).total === 3, 'Elimination race: winning it pays three stars');
ok(starsFor(RACE_BY_ID.race5, perf({ position: 4, totalRacers: 5 })).total === 2, 'Elimination race: surviving without winning pays two');
let robotStars = 0;
for (const r of RACE_DEFS.filter((x) => x.stage === 'robot')) { if (r.kind === 'tutorial') robotStars += 1; else if (r.kind !== 'boss') robotStars += 3; }
ok(robotStars === 13, `Robot Territory offers ${robotStars} stars (1 tutorial + 4×3)`);
ok(starsFor(RACE_BY_ID.race6, perf({ position: 1 })).total === 0, 'Boss race shows no standard stars');

// ---------------- 3. Progression rules
console.log('\n[3] Progression');
let save = defaultSave();
ok(save.characters.length === 1 && save.characters[0] === 'hero', 'Only the human hero is playable at the start');
ok(isRaceUnlocked(save, 'race1') && !isRaceUnlocked(save, 'race2') && !isRaceUnlocked(save, 'race6'), 'Initially only Race 1 is unlocked');
ok(nextOpenRace(save) === 'race1', 'Next available race is Race 1');
let res = applyRaceResult(save, 'race1', tutorialPerf());
save = res.save;
ok(res.grant.tech === 45 && save.races.race1?.stars === 1 && save.races.race1?.completed === true, 'Finishing Race 1 awards the tutorial star and a Tech reward');
ok(isRaceUnlocked(save, 'race2') && nextOpenRace(save) === 'race2', 'Race 2 unlocks after finishing the tutorial');
ok(!isRaceUnlocked(save, 'race3'), 'Race 3 stays locked until Race 2 is completed');
res = applyRaceResult(save, 'race2', perf({ position: 4, overtakes: 1 })); save = res.save;
ok(save.races.race2?.stars === 1 && res.grant.tech === RACE_BY_ID.race2.techReward, 'Race 2 first clear: 1 star and the race Tech reward');
ok(isRaceUnlocked(save, 'race3'), 'Race 3 unlocks after clearing Race 2 (no podium needed)');
res = applyRaceResult(save, 'race2', perf({ position: 2, overtakes: 3 })); save = res.save;
ok(save.races.race2?.stars === 3 && res.grant.tech === 20 + replayTechReward(RACE_BY_ID.race2) && res.grant.style > 0,
  'Replay improving to 3 stars pays the podium bonus once plus the replay slice', `tech ${res.grant.tech}, style ${res.grant.style}`);
const beforeRepeat = save.techParts;
res = applyRaceResult(save, 'race2', perf({ position: 2, overtakes: 3 })); save = res.save;
ok(res.grant.tech === replayTechReward(RACE_BY_ID.race2) && res.grant.style === 0
  && save.techParts === beforeRepeat + replayTechReward(RACE_BY_ID.race2) && save.races.race2?.stars === 3,
  'Repeating the same result pays only the replay slice — never a second first-clear, podium or star bonus',
  `tech ${res.grant.tech}, style ${res.grant.style}`);
ok(replayTechReward(RACE_BY_ID.race2) < RACE_BY_ID.race2.techReward / 2, 'A replay is always worth less than half of a first clear');
res = applyRaceResult(save, 'race2', perf({ position: 6, overtakes: 0, raceTimeMs: 99000 })); save = res.save;
ok(save.races.race2?.stars === 3, 'A worse replay keeps the previously earned stars');
for (const id of ['race3', 'race4', 'race5'] as const) {
  res = applyRaceResult(save, id, perf({ position: 4, overtakes: 0, powerUpsUsed: 0, raceTimeMs: 120000 })); save = res.save;
}
ok(isRaceUnlocked(save, 'race5') && save.races.race5?.completed, 'All qualifiers and the elimination race can be completed through the reward flow');
const bossGate = RACE_BY_ID.race6.requiredStars ?? 9;
ok(qualifyingStars(save) < bossGate && !isRaceUnlocked(save, 'race6'), `Boss stays locked below its ${bossGate}-star gate even after finishing the elimination`);
// Replay the qualifiers for full stars until the gate is met.
for (const id of ['race3', 'race4'] as const) {
  res = applyRaceResult(save, id, perf({ position: 1, overtakes: 9, powerUpsUsed: 9, raceTimeMs: 60000 })); save = res.save;
}
ok(stageStarsFor('robot', save) >= bossGate && isRaceUnlocked(save, 'race6'), `At ${bossGate} stage stars the Robot Showdown unlocks (${stageStarsFor('robot', save)})`);
ok(nextOpenRace(save) === 'race6', 'Next open race is the Robot Showdown');
const beforeLossTech = save.techParts; const beforeLossStyle = save.styleTokens;
res = applyRaceResult(save, 'race6', perf({ position: 2, totalRacers: 2 })); save = res.save;
ok(res.grant.tech === 0 && res.grant.style === 0 && save.techParts === beforeLossTech && save.styleTokens === beforeLossStyle && !save.races.race6?.firstClear, 'Losing the champion race pays absolutely nothing');
ok(!save.bossDefeated && !save.characters.includes('robot') && !save.completedStages?.includes('robot') && save.stageCompleted === false, 'Losing the showdown changes nothing (no unlocks lost)');
res = applyRaceResult(save, 'race6', perf({ position: 1, totalRacers: 2 })); save = res.save;
ok(save.bossDefeated && save.stageCompleted && save.characters.includes('robot'), 'Beating R0-Z1K completes Robot Territory and unlocks the Robot Champion');
ok(res.grant.tech === 150 + 20 && res.grant.style === 30 && res.grant.unlockedRacers.includes('robot') && res.grant.completedStage === 'robot', 'Boss first clear pays +170 Tech (150 clear + 20 podium), +30 Style and reports the champion unlock', `tech ${res.grant.tech}, style ${res.grant.style}, stage ${res.grant.completedStage}`);
const afterBoss = save;
res = applyRaceResult(save, 'race6', perf({ position: 1, totalRacers: 2 })); save = res.save;
ok(!res.grant.unlockedRacers.length && !res.grant.completedStage && res.grant.style === 0 && save.characters.filter((c) => c === 'robot').length === 1, 'Boss replays never pay the first-clear reward twice', `tech ${res.grant.tech}, style ${res.grant.style}`);
save = afterBoss;
ok(selectCharacter(save, 'robot').ok && selectCharacter(save, 'robot').save.selectedCharacter === 'robot', 'Unlocked Robot Champion can be selected');
const lockedSave = defaultSave();
ok(!selectCharacter(lockedSave, 'robot').ok, 'Robot Champion cannot be selected before being unlocked');

// ---------------- 4. Race durations / RaceSession
console.log('\n[4] RaceSession laps and boss cheat');
{
  const session = new RaceSession(2, false);
  session.beginIntro(2, false);
  ok(session.totalLaps === 2 && !session.cheatEnabled, 'RaceSession accepts per-race laps and cheat flag');
  for (let t = 0; t < (RACE_INTRO_SECONDS + 3 + 0.1) * 60; t++) session.update(1 / 60);
  ok(session.phase === 'racing', 'Intro -> countdown -> racing still works');
  let ev = session.completeLap();
  ok(ev.some((e) => e.type === 'lap') && session.phase === 'racing' && session.lapsCompleted === 1 && session.displayLap() === 2, 'Tutorial lap 1 does not finish the race (2-lap race)');
  ev = session.completeLap();
  ok(ev.some((e) => e.type === 'finish') && session.phase === 'finished', 'Second lap finishes the 2-lap tutorial');
}
{
  const session = new RaceSession(3, true);
  session.beginIntro(3, true);
  const events: string[] = [];
  for (let t = 0; t < (RACE_INTRO_SECONDS + 3.5) * 60 && session.phase !== 'racing'; t++) for (const e of session.update(1 / 60)) events.push(e.type === 'countdown' ? `c${e.value}` : e.type);
  ok(events.join(',').includes('c3,c2,cheat,c1,go'), 'Boss race countdown emits 3, 2, cheat, 1, GO', events.join(','));
  ok(session.cheatHappened, 'Cheat flag set on the boss race');
}
{
  const session = new RaceSession(3, false);
  session.beginIntro(3, false);
  const events: string[] = [];
  for (let t = 0; t < (RACE_INTRO_SECONDS + 3.5) * 60 && session.phase !== 'racing'; t++) for (const e of session.update(1 / 60)) events.push(e.type);
  ok(!events.includes('cheat'), 'Qualifying races have no countdown cheat');
}

// ---------------- 5. Upgrades
console.log('\n[5] Upgrades');
{
  const s0 = defaultSave();
  const e0 = upgradeEffects(s0);
  ok(e0.topSpeedMul === 1 && e0.accelMul === 1 && e0.gateCooldown === 6 && e0.shieldDuration === 4 && Math.abs(e0.mineDisrupt - 1.6) < 1e-9 && e0.mineSpeedKeep === 0.55 && !e0.startShield, 'Stock upgrades produce the known base handling values', `mineDisrupt ${e0.mineDisrupt.toFixed(2)}s (hero grit)`);
  let s = { ...s0, techParts: 10000 };
  for (const rd of RACE_DEFS) s.races[rd.id] = { stars: 3, completed: true, bestTimeMs: 80000, bestPosition: 1, firstClear: true, podiumRewarded: true, thirdStarRewarded: true };
  for (const def of UPGRADE_DEFS) {
    let count = 0;
    for (let l = 0; l < UPGRADE_MAX_LEVEL; l++) { const r = buyUpgrade(s, def.id); if (r.ok) { s = r.save; count++; } }
    ok(count === UPGRADE_MAX_LEVEL && s.upgrades[def.id] === 5, `${def.name} can be upgraded to level 5`);
    const more = buyUpgrade(s, def.id);
    ok(!more.ok && (more.reason ?? '').includes('maxed'), `${def.name} cannot exceed level 5`);
  }
  const trackCost = UPGRADE_COSTS.reduce((a, b) => a + b, 0);
  ok(trackCost === 1380, `Each category costs ${trackCost} Tech Parts to max`, String(trackCost));
  ok(UPGRADE_COSTS.every((c, i) => i === 0 || c > UPGRADE_COSTS[i - 1] * 1.7), 'Every level costs meaningfully more than the one before it');
  ok(UPGRADE_COSTS[0] >= 30, 'The first upgrade costs real money (no free levels on race one)', String(UPGRADE_COSTS[0]));
  const e5 = upgradeEffects(s);
  ok(e5.topSpeedMul > 1.05 && e5.accelMul > 1.13 && e5.gateCooldown <= 4.25 && e5.shieldDuration > 5.5 && e5.mineDisrupt < 1.2 && e5.mineSpeedKeep > 0.6, 'Level 5 upgrades change every effect value', `top×${e5.topSpeedMul.toFixed(2)} accel×${e5.accelMul.toFixed(2)} gate ${e5.gateCooldown.toFixed(1)}s shield ${e5.shieldDuration.toFixed(1)}s`);
  ok(e5.startShield > 0, 'A maxed shield upgrade grants a Plasma Shield off the start line');
  const poor = buyUpgrade({ ...s0, techParts: 5 }, 'engine');
  ok(!poor.ok && (poor.reason ?? '').startsWith('Needs '), 'Upgrade is refused without enough Tech Parts', poor.reason);
  const gated = buyUpgrade({ ...s0, techParts: 999999, races: {}, upgrades: { ...s0.upgrades, engine: 3 } }, 'engine');
  ok(!gated.ok && (gated.reason ?? '').includes('needs 32'), 'Level 4 is star-gated behind campaign progress', gated.reason ?? '');
  const gated3 = buyUpgrade({ ...s0, techParts: 999999, races: {}, upgrades: { ...s0.upgrades, energy: 2 } }, 'energy');
  ok(!gated3.ok && (gated3.reason ?? '').includes('needs 14'), 'Level 3 is star-gated too, so upgrades pace with the campaign', gated3.reason ?? '');
  ok(UPGRADE_STAR_REQUIREMENTS[5] <= TOTAL_STARS_AVAILABLE, 'The level-5 star gate is reachable inside the campaign', `${UPGRADE_STAR_REQUIREMENTS[5]} of ${TOTAL_STARS_AVAILABLE}`);
  ok(upgradeCost(1) === UPGRADE_COSTS[0] && upgradeCost(6) === null, 'Upgrade cost table has five levels');
  const surf = { lateral: 0, rightX: 1, rightZ: 0, onShoulder: false };
  const p0 = new KartPhysics(); p0.reset(0, 0, 0, 0.4); for (let i = 0; i < 240; i++) p0.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  const p1 = new KartPhysics(); p1.setUpgrades(e5.topSpeedMul, e5.accelMul); p1.reset(0, 0, 0, 0.4); for (let i = 0; i < 240; i++) p1.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  const a0 = new KartPhysics(); a0.reset(0, 0, 0, 0.4); for (let i = 0; i < 60; i++) a0.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  const a1 = new KartPhysics(); a1.setUpgrades(e5.topSpeedMul, e5.accelMul); a1.reset(0, 0, 0, 0.4); for (let i = 0; i < 60; i++) a1.step(1 / 60, { steer: 0, autoDrift: false, brake: false }, surf, true);
  ok(p1.state.forwardSpeed > p0.state.forwardSpeed * 1.04 && a1.state.forwardSpeed > a0.state.forwardSpeed * 1.08, 'Engine upgrade measurably raises real acceleration and top speed', `${a0.state.forwardSpeed.toFixed(1)} -> ${a1.state.forwardSpeed.toFixed(1)} u/s after 1s; ${p0.state.forwardSpeed.toFixed(1)} -> ${p1.state.forwardSpeed.toFixed(1)} after 4s`);
  const gate = new PowerGateSystem(buildTrackData(), Math.random, undefined, e5.gateCooldown);
  ok(gate.cooldownSeconds < 5, 'Energy Core upgrade shortens the real PowerGate cooldown');
  const pu = new PlayerPowerUps(); pu.shieldDuration = e5.shieldDuration; pu.store('plasmaShield'); pu.activate();
  ok(Math.abs(pu.shieldRemaining - e5.shieldDuration) < 1e-9, 'Plasma Shield upgrade raises the real shield duration');
}

// ---------------- 6. Cosmetics
console.log('\n[6] Cosmetics');
{
  const s0 = defaultSave();
  ok(s0.cosmetics.owned.length === 3 && s0.cosmetics.equipped.paint === 'paint-magenta' && s0.cosmetics.equipped.outfit === 'outfit-vanguard' && s0.cosmetics.equipped.trail === 'trail-cyan', 'Default cosmetics are owned and equipped');
  ok(COSMETICS.some((c) => c.slot === 'paint' && c.cost > 0) && COSMETICS.some((c) => c.slot === 'outfit' && c.cost > 0) && COSMETICS.some((c) => c.slot === 'trail' && c.cost > 0), 'Shop offers paid kart paints, driver outfits and ion trails');
  let s = { ...s0, styleTokens: 0 };
  const noMoney = buyCosmetic(s, 'paint-solar');
  ok(!noMoney.ok && (noMoney.reason ?? '').includes('Style Tokens'), 'Cosmetic purchase refused without Style Tokens', noMoney.reason);
  ok(!equipCosmetic(s, 'paint-solar').ok, 'Unowned cosmetic cannot be equipped');
  s = { ...s0, styleTokens: 50 };
  const bought = buyCosmetic(s, 'paint-solar'); s = bought.save;
  ok(bought.ok && s.cosmetics.owned.includes('paint-solar') && s.styleTokens === 50 - COSMETIC_BY_ID['paint-solar'].cost, 'Buying a cosmetic deducts Style Tokens and adds it to the inventory');
  ok(!buyCosmetic(s, 'paint-solar').ok, 'A cosmetic cannot be bought twice');
  const eq = equipCosmetic(s, 'paint-solar'); s = eq.save;
  ok(eq.ok && s.cosmetics.equipped.paint === 'paint-solar' && equippedLook(s).paint.paint === COSMETIC_BY_ID['paint-solar'].palette!.paint, 'Equipping a paint job changes the kart look used by the game');
  ok(unequipCosmetic(s, 'paint').save.cosmetics.equipped.paint === 'paint-magenta', 'Unequip returns the slot to its default look');
  const outfit = buyCosmetic({ ...s, styleTokens: 40 }, 'outfit-solar').save;
  const eqOutfit = equipCosmetic(outfit, 'outfit-solar').save;
  const heroLook = equippedLook(eqOutfit);
  ok(heroLook.characterId === 'hero' && heroLook.driverPalette?.SciFi_Main === 0xff8a1f, 'Equipped outfit recolours the human hero in gameplay');
  const robotLook = equippedLook({ ...eqOutfit, characters: ['hero', 'robot'], selectedCharacter: 'robot' });
  ok(robotLook.characterId === 'robot' && Array.isArray(robotLook.driverPalette ? Object.keys(robotLook.driverPalette) : null), 'The Robot Champion has its own driver palette when selected');
  const trail = equipCosmetic(buyCosmetic({ ...s, styleTokens: 40 }, 'trail-crimson').save, 'trail-crimson').save;
  ok(equippedLook(trail).trail === 0xff5a36, 'Equipped ion trail changes the exhaust/boost colour');
  ok(JSON.stringify(upgradeEffects(s0)) === JSON.stringify(upgradeEffects(eqOutfit)), 'Cosmetics never change vehicle performance');
}


// ---------------- 6b. Upgrade economy (the "not too easy, not too hard" contract)
console.log('\n[6b] Upgrade economy');
{
  // Plays the whole campaign through the real reward + purchase logic and reports what a
  // player actually owns. 'thorough' = clean first pass, 3 stars, podiums; 'casual' = finishes
  // but finishes badly; 'grinder' = thorough plus two replays of every race.
  const simulate = (profile: 'casual' | 'thorough' | 'grinder') => {
    let sim = defaultSave();
    for (const stage of STAGE_DEFS) {
      for (const race of RACE_DEFS.filter((r) => r.stage === stage.id)) {
        for (let play = 0; play < (profile === 'grinder' ? 3 : 1); play++) {
          const good = profile !== 'casual';
          const res = applyRaceResult(sim, race.id, perf({
            position: good ? 1 : stage.id === 'robot' || stage.id === 'jungle' ? 2 : 5,
            overtakes: good ? 4 : 1,
          }));
          sim = res.save;
          for (let guard = 0; guard < 40; guard++) {
            const cheapest = UPGRADE_DEFS
              .map((d) => ({ id: d.id, cost: upgradeCost(sim.upgrades[d.id] + 1) }))
              .filter((o) => o.cost !== null)
              .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0))
              .find((o) => buyUpgrade(sim, o.id).ok);
            if (!cheapest) break;
            sim = buyUpgrade(sim, cheapest.id).save;
          }
        }
      }
    }
    const levels = UPGRADE_DEFS.reduce((a, d) => a + sim.upgrades[d.id], 0);
    const maxedTracks = UPGRADE_DEFS.filter((d) => sim.upgrades[d.id] >= UPGRADE_MAX_LEVEL).length;
    return { levels, maxedTracks, tech: sim.techParts, stars: totalStars(sim), save: sim };
  };

  const casual = simulate('casual');
  const thorough = simulate('thorough');
  const grinder = simulate('grinder');
  const maxLevels = UPGRADE_DEFS.length * UPGRADE_MAX_LEVEL;

  ok(thorough.levels / maxLevels > 0.6 && thorough.levels / maxLevels < 0.95,
    `A clean first pass buys most but not all of the ladder (${thorough.levels}/${maxLevels})`);
  ok(thorough.maxedTracks >= 1 && thorough.maxedTracks <= 2,
    `A clean first pass can max ${thorough.maxedTracks} track(s) — maxing everything is a choice, not a given`);
  ok(casual.levels < thorough.levels && casual.levels / maxLevels > 0.4,
    `A careless player still progresses (${casual.levels}/${maxLevels}) without being handed the ladder`);
  ok(grinder.levels > thorough.levels, `Replays are worth something (${thorough.levels} -> ${grinder.levels} levels)`);
  ok(grinder.maxedTracks >= 3, 'Deliberate replaying can finish the garage');
  ok(UPGRADE_COSTS.reduce((a, b) => a + b, 0) * UPGRADE_DEFS.length > RACE_DEFS.reduce((a, r) => a + r.techReward + 20, 0),
    'The full ladder costs more than a perfect campaign pays, so it can never be maxed for free');

  // Race one pays for exactly one level-1 upgrade — the first purchase is a decision.
  const firstRace = applyRaceResult(defaultSave(), 'race1', perf({ position: 1, overtakes: 2 }));
  const wallet = firstRace.save.techParts;
  const oneLevel = UPGRADE_COSTS[0];
  ok(wallet >= oneLevel && wallet < oneLevel * 2,
    `The first race pays for one upgrade and not two (${wallet} Tech vs ${oneLevel} per level)`);
  const firstBuy = buyUpgrade(firstRace.save, 'engine');
  ok(firstBuy.ok && firstBuy.save.techParts < oneLevel, 'After the first upgrade there is not enough left for a second');
}

// ---------------- 7. Save persistence
console.log('\n[7] Persistence');
{
  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; clear(): void } }).localStorage = {
    getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); }, clear: () => mem.clear(),
  };
  let s = defaultSave();
  s = applyRaceResult(s, 'race1', tutorialPerf()).save;
  s = applyRaceResult(s, 'race2', perf({ position: 1, overtakes: 3 })).save;
  s = { ...s, techParts: s.techParts + 300, styleTokens: 80 };
  s = buyUpgrade(s, 'engine').save;
  s = buyCosmetic(s, 'trail-gold').save;
  s = equipCosmetic(s, 'trail-gold').save;
  saveCampaign(s);
  const loaded = loadCampaign();
  ok(loaded.techParts === s.techParts && loaded.styleTokens === s.styleTokens, 'Tech Parts and Style Tokens persist');
  ok(loaded.races.race1?.stars === 1 && loaded.races.race2?.stars === 3 && loaded.upgrades.engine === s.upgrades.engine, 'Stars, completion and upgrades persist');
  ok(loaded.cosmetics.owned.includes('trail-gold') && loaded.cosmetics.equipped.trail === 'trail-gold', 'Purchased and equipped cosmetics persist');
  ok(loaded.characters.includes('hero') && !loaded.characters.includes('robot'), 'Character roster persists (robot still locked)');
  // v1 is only read when there is no v2 save, so the corrupt legacy blob is isolated here.
  mem.delete('alienRacing.campaign.v2');
  mem.set('alienRacing.campaign.v1', '{broken json');
  const fallback = loadCampaign();
  ok(fallback.races.race1 === undefined && fallback.techParts === 0, 'Corrupt save falls back to a clean default instead of crashing');
  mem.clear();
  commitRaceResult('race1', tutorialPerf());
  const reloaded = loadCampaign();
  ok(reloaded.races.race1?.completed === true && reloaded.races.race1?.stars === 1, 'Race results are committed to persistent storage');
  ok(emptyGrant().tech === 0, 'Empty grant helper is zeroed');
}

// ---------------- 8. Multi-opponent field (real AI)
console.log('\n[8] Multi-opponent AI field');
{
  const track = buildTrackData();
  const field = new OpponentField(track);
  const grid = track.count - QUALIFIER_HERO_GRID_OFFSET;
  field.build(RACE_BY_ID.race2.opponents, grid, 4242);
  ok(field.count === 4, 'Race 2 field builds 4 AI opponents');
  ok(field.entries.every((e) => e.lap.getProgress() > -QUALIFIER_HERO_GRID_OFFSET && e.lap.getProgress() < 0) && new Set(field.entries.map((e) => e.lap.getProgress())).size === 4, 'Opponents start ahead of the player on the grid and behind the line', field.entries.map((e) => e.lap.getProgress().toFixed(0)).join(',') + ' vs hero -26');
  const dt = 1 / 60;
  let raceTime = 0, maxStep = 0;
  const finished: Array<{ name: string; t: number; order: number }> = [];
  const prev = field.entries.map((e) => ({ x: e.racer.state.x, z: e.racer.state.z }));
  for (let f = 0; f < 60 * 280 && finished.length < field.count; f++) {
    raceTime += dt;
    const { newlyFinished } = field.update(dt, true, 3, raceTime, -QUALIFIER_HERO_GRID_OFFSET, () => []);
    for (const e of newlyFinished) finished.push({ name: e.spec.name, t: +raceTime.toFixed(1), order: e.finishOrder });
    field.entries.forEach((e, i) => {
      const d = Math.hypot(e.racer.state.x - prev[i].x, e.racer.state.z - prev[i].z) / dt;
      if (d > 50) (globalThis as unknown as { __jumps: string[] }).__jumps = [...(((globalThis as unknown as { __jumps?: string[] }).__jumps) ?? []), `${e.spec.name}@${e.racer.index}:${d.toFixed(0)}`];
      maxStep = Math.max(maxStep, d);
      prev[i] = { x: e.racer.state.x, z: e.racer.state.z };
    });
  }
  ok(finished.length === 4, 'All 4 AI opponents complete 3 laps and finish the race', finished.map((x) => `${x.name} ${x.t}s`).join(', '));
  ok(finished.every((x) => x.t > 60 && x.t < 150), 'AI lap pace is realistic (60-150 s for 3 laps)');
  ok(new Set(finished.map((x) => x.t)).size >= 2, 'Opponents finish at different times (varied pace)');
  ok(new Set(finished.map((x) => x.order)).size === 4 && finished.every((x) => x.order >= 1 && x.order <= 4), 'Finishing order is recorded for every opponent');
  ok(maxStep < 90, 'Opponents move continuously (no teleporting)', `peak world step ${(maxStep / 60).toFixed(2)} units/frame (nominal speed 46 u/s; denser sample spacing in corners inflates this)`);
  ok(field.entries.every((e) => !Number.isNaN(e.racer.state.x)), 'AI positions stay valid');
  const crashes = field.entries.reduce((a, e) => a + e.racer.crashes, 0);
  console.log(`   note: ${crashes} obstacle accidents among the 4 opponents during the race`);
  const f5 = new OpponentField(track);
  f5.build(RACE_BY_ID.race5.opponents, grid, 99);
  let done5 = 0;
  for (let f = 0; f < 60 * 280 && done5 < f5.count; f++) done5 += f5.update(1 / 60, true, 3, f / 60, -QUALIFIER_HERO_GRID_OFFSET, () => []).newlyFinished.length;
  ok(f5.count === 5 && done5 === 5, 'All 5 opponents finish the 3-lap Race 5 field');
  const slow = new RivalRacer(track, { startIndex: grid, racingLine: 0, topSpeed: 36, cornerGrip: 40, obstacleAwareness: 1, easeOffFrom: 9999 });
  const fast = new RivalRacer(track, { startIndex: grid - 6, racingLine: 0, topSpeed: 46, cornerGrip: 56, obstacleAwareness: 1, easeOffFrom: 9999 });
  const laneBefore = fast.lateral;
  let passed = false, movedOut = false;
  for (let f = 0; f < 60 * 12 && !passed; f++) {
    slow.update(1 / 60, true, 1, 0, []);
    fast.update(1 / 60, true, 1, 0, [{ x: slow.state.x, z: slow.state.z, speed: slow.state.forwardSpeed }]);
    if (Math.abs(fast.lateral - laneBefore) > 0.5) movedOut = true;
    const sIdx = slow.index, fIdx = fast.index;
    const dist = ((fIdx - sIdx) % track.count + track.count) % track.count;
    if (dist > 2 && dist < track.count / 2 && f > 60) passed = true;
  }
  ok(movedOut, 'A faster opponent steers out of the lane to pass traffic ahead');
  ok(passed, 'A faster opponent overtakes a slower racer on track');
  ok(field.entries.length === 4 && field.specs.length === 4, 'OpponentField exposes its racers and specs');
  const solo = new OpponentField(track);
  solo.build(RACE_BY_ID.race1.opponents, grid);
  ok(solo.count === 0 && solo.entries.length === 0, 'Tutorial race builds no AI opponents at all');
}

console.log(`\nCampaign logic tests: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
