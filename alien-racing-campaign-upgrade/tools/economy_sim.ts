/**
 * Economy simulation for the garage upgrade ladder (Node, no browser).
 *
 * The point of this tool is to answer one question with numbers instead of vibes:
 * **is upgrading a car too easy, too hard, or a real decision?**
 *
 * It plays the campaign three ways through the *real* campaign logic (`applyRaceResult` for
 * income, `buyUpgrade` for spending), buying greedily (cheapest first) after every race, and
 * prints what a player owns after each world.
 *
 *   npx esbuild tools/economy_sim.ts --bundle --platform=node --outfile=/tmp/econ.cjs && node /tmp/econ.cjs
 */
import {
  applyRaceResult, buyUpgrade, defaultSave, upgradeCost, UPGRADE_COSTS, UPGRADE_DEFS, UPGRADE_MAX_LEVEL,
  UPGRADE_STAR_REQUIREMENTS, RACE_DEFS, STAGE_DEFS, totalStars, starsAvailableTotal,
  type CampaignSaveShape, type RaceDef, type RacePerformance, type UpgradeId,
} from '../src/game/campaign/campaign';

type Profile = 'casual' | 'thorough' | 'grinder';

const perfFor = (race: RaceDef, profile: Profile): RacePerformance => {
  const good = profile !== 'casual';
  const stars = race.kind === 'tutorial' || race.kind === 'boss' ? 1 : good ? 3 : 1;
  return {
    finished: true,
    // A casual player scrapes a podium in the early worlds and drifts to 4th-6th later.
    position: good ? 1 : race.stage === 'robot' || race.stage === 'jungle' ? 2 : 5,
    totalRacers: race.opponents.length + 1 || 2,
    raceTimeMs: 95_000,
    overtakes: stars >= 2 ? 4 : 1,
    powerUpsUsed: 2,
    hitsTaken: 1,
  };
};

function spend(save: CampaignSaveShape): { save: CampaignSaveShape; bought: string[] } {
  const bought: string[] = [];
  // Cheapest reachable upgrade first — what a player actually does.
  for (let guard = 0; guard < 40; guard++) {
    const options = UPGRADE_DEFS
      .map((d) => ({ id: d.id as UpgradeId, cost: upgradeCost(save.upgrades[d.id] + 1) }))
      .filter((o): o is { id: UpgradeId; cost: number } => o.cost !== null)
      .sort((a, b) => a.cost - b.cost);
    const next = options.find((o) => buyUpgrade(save, o.id).ok);
    if (!next) break;
    save = buyUpgrade(save, next.id).save;
    bought.push(`${next.id} L${save.upgrades[next.id]}`);
  }
  return { save, bought };
}

function run(profile: Profile) {
  let save = defaultSave();
  const rows: string[] = [];
  const raceOrder = STAGE_DEFS.flatMap((stage) => RACE_DEFS.filter((r) => r.stage === stage.id));
  let earned = 0;
  for (const stage of STAGE_DEFS) {
    const stageRaces = raceOrder.filter((r) => r.stage === stage.id);
    for (const race of stageRaces) {
      const plays = profile === 'grinder' ? 3 : 1;
      for (let i = 0; i < plays; i++) {
        const before = save.techParts;
        const res = applyRaceResult(save, race.id, perfFor(race, profile));
        save = res.save;
        earned += save.techParts - before;
        const spent = spend(save);
        save = spent.save;
      }
    }
    const levels = UPGRADE_DEFS.reduce((a, d) => a + save.upgrades[d.id], 0);
    rows.push(
      `  after ${stage.name.padEnd(17)} tech left ${String(save.techParts).padStart(4)} · ` +
      `★${String(totalStars(save)).padStart(2)} · levels ${levels}/${UPGRADE_DEFS.length * UPGRADE_MAX_LEVEL} · ` +
      UPGRADE_DEFS.map((d) => `${d.id[0].toUpperCase()}${save.upgrades[d.id]}`).join(' '),
    );
  }
  return { save, rows, earned };
}

const maxLevels = UPGRADE_DEFS.length * UPGRADE_MAX_LEVEL;
const costAll = UPGRADE_COSTS.reduce((a, b) => a + b, 0) * UPGRADE_DEFS.length;
const costOne = UPGRADE_COSTS.reduce((a, b) => a + b, 0);

console.log('\n=== ALIEN RACING — garage upgrade economy ===\n');
console.log(`ladder per track : ${UPGRADE_COSTS.join(' / ')}  (total ${costOne} Tech)`);
console.log(`star gates       : ${Object.entries(UPGRADE_STAR_REQUIREMENTS).map(([lv, s]) => `L${lv} needs ${s}★`).join(', ') || 'none'}`);
console.log(`cost to max all   : ${costAll} Tech across ${maxLevels} levels`);
console.log(`stars available   : ${starsAvailableTotal()}`);

for (const profile of ['casual', 'thorough', 'grinder'] as Profile[]) {
  const { save, rows, earned } = run(profile);
  const levels = UPGRADE_DEFS.reduce((a, d) => a + save.upgrades[d.id], 0);
  console.log(`\n--- ${profile}: earned ${earned} Tech`);
  for (const r of rows) console.log(r);
  const maxed = UPGRADE_DEFS.filter((d) => save.upgrades[d.id] >= UPGRADE_MAX_LEVEL).length;
  console.log(`  RESULT: ${levels}/${maxLevels} levels (${Math.round((levels / maxLevels) * 100)}%) · ${maxed}/${UPGRADE_DEFS.length} tracks maxed · ${save.techParts} Tech spare`);
}

console.log('\nTargets: a perfect first pass should finish around 60-70% of the ladder (a real choice of\nwhich car stat to max), a grinder should be able to finish it, and no profile should max\neverything before the last world.\n');
