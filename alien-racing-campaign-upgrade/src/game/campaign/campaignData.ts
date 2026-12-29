/**
 * ALIEN RACING — campaign data entry point.
 *
 * This file is a thin compatibility shim: the real data lives in `worldData.ts` (seven
 * worlds). Everything here is re-exported so older modules that import from
 * 'campaign/campaignData' keep working, and it must stay an `export *` shim — forking the
 * types here (a second OpponentSpec/VehicleKind universe) breaks GameWorld's type-check.
 */

export * from './worldData';

import { CHAMPIONS, RACERS, RACE_DEFS, STAGE_DEFS, type OpponentSpec, type RacerDef } from './worldData';

/** Every non-champion rival in the game, keyed by id (qualifier fields + champions). */
export const OPPONENT_ROSTER: Record<string, OpponentSpec> = (() => {
  const out: Record<string, OpponentSpec> = {};
  for (const race of RACE_DEFS) {
    for (const o of race.opponents) out[o.id] = o;
    if (race.boss) out[race.boss.id] = race.boss;
  }
  for (const id of Object.keys(CHAMPIONS) as Array<keyof typeof CHAMPIONS>) out[CHAMPIONS[id].id] = CHAMPIONS[id];
  return out;
})();

/** Robot Territory's champion (kept for call sites that predate the seven worlds). */
export const BOSS_SPEC: OpponentSpec = CHAMPIONS.robot;

/** Racer unlocked by beating Robot Territory. */
export const ROBOT_REWARD_ID = STAGE_DEFS[0].rewardRacerId;

/** Every playable racer (Marcus + the seven world champions). */
export const PLAYABLE_RACERS: readonly RacerDef[] = RACERS;

/** Champion spec for a stage id. */
export function championFor(stage: string): OpponentSpec {
  return (CHAMPIONS as Record<string, OpponentSpec>)[stage] ?? BOSS_SPEC;
}
