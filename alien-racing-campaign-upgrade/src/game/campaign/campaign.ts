/**
 * ALIEN RACING — campaign rules.
 *
 * Pure logic on top of the data in worldData.ts: stars, gating, rewards, unlocks,
 * upgrades, cosmetics and the persisted save (version 2, seven worlds). Nothing here
 * touches the DOM, so every rule is unit-testable in Node.
 *
 * The unlock rule (the bug the player reported): finishing a stage's BOSS race grants
 * that world's champion racer AND vehicle exactly once, into `save.characters`, and the
 * garage, garage selection and gameplay all read from that one list.
 */

import {
  CAMPAIGN_STORAGE_KEY, CHARACTER_DEFS, CHAMPIONS, COSMETICS, COSMETIC_SLOT_LABEL, LEGACY_STORAGE_KEY,
  RACER_BY_ID, RACERS, RACE_BY_ID, RACE_DEFS, SIGNATURE_ABILITIES, STAGE_BY_ID, STAGE_DEFS, STAGE_ORDER,
  TRAINING_RACE_DEF, UPGRADE_COSTS, UPGRADE_DEFS, UPGRADE_MAX_LEVEL, UPGRADE_TUNING, WORLD_EVENTS, racesOfStage, stageMaxStars,
  vehiclesForRacer,
  type CampaignSaveShape, type CosmeticSlot, type RaceDef, type RaceId, type RacePerformance, type RaceSave,
  type SignatureAbility, type StageId, type UpgradeId,
} from './worldData';

export type {
  CampaignSaveShape, CosmeticSlot, RaceDef, RaceId, RacePerformance, RaceSave, StageId, UpgradeId,
} from './worldData';
export type { CampaignSaveShape as CampaignSave } from './worldData';
export {
  CAMPAIGN_STORAGE_KEY, CHARACTER_DEFS, CHAMPIONS, COSMETICS, COSMETIC_SLOT_LABEL, LEGACY_STORAGE_KEY,
  RACER_BY_ID, RACERS, RACE_BY_ID, RACE_DEFS, SIGNATURE_ABILITIES, STAGE_BY_ID, STAGE_DEFS, STAGE_ORDER,
  TRAINING_RACE_DEF, UPGRADE_COSTS, UPGRADE_DEFS, UPGRADE_MAX_LEVEL, UPGRADE_TUNING, WORLD_EVENTS, racesOfStage, stageMaxStars,
  vehiclesForRacer,
};
export type { RacerDef, StageDef, SignatureAbility, SignatureAbilityId, OpponentSpec, VehicleKind, TrackEventKind } from './worldData';

/** Cosmetic slots, in the order the shop shows them. */
export const COSMETIC_SLOTS: readonly CosmeticSlot[] = ['paint', 'outfit', 'trail'];

/** Robot Territory star gate (kept for call sites that only know Stage 1). */
export const BOSS_STAR_REQUIREMENT = STAGE_BY_ID.robot.bossStarRequirement;
export const TOTAL_QUALIFYING_STARS = RACE_DEFS.filter((r) => r.kind !== 'boss')
  .reduce((sum, r) => sum + (r.kind === 'tutorial' ? 1 : 3), 0);
export { NEXT_TERRITORY_PREVIEW } from './worldData';
export type { RaceKind } from './worldData';

/** Compatibility exports (Robot Champion spec, rival roster, playable racer list). */
export { BOSS_SPEC, OPPONENT_ROSTER, ROBOT_REWARD_ID, PLAYABLE_RACERS } from './campaignData';

// ---------------------------------------------------------------- stars

export interface StarResult {
  /** Stars earned on this attempt (0..3). */
  total: number;
  /** Finished the race at all. */
  finish: boolean;
  /** Top-three finish. */
  podium: boolean;
  /** The race's own challenge. */
  challenge: boolean;
  /** One line per star, in the order they are earned. */
  lines: string[];
}

/** Stars for one attempt: finish, podium, challenge (tutorial and boss races pay 0-1). */
export function starsFor(race: RaceDef, perf: RacePerformance): StarResult {
  const finish = perf.finished === true && perf.position > 0;
  if (race.kind === 'boss') {
    const won = finish && perf.position === 1;
    return { total: 0, finish: won, podium: won, challenge: won, lines: ['Beat the champion'] };
  }
  const podium = finish && perf.position <= 3;
  if (race.kind === 'tutorial') {
    return { total: finish ? 1 : 0, finish, podium, challenge: finish, lines: ['Finish the solo run'] };
  }
  if (race.kind === 'elimination') {
    const survived = finish;
    // If you finished you were not the racer cut at the checkpoint.
    const notLast = survived;
    return {
      total: (survived ? 1 : 0) + (notLast ? 1 : 0) + (survived && perf.position === 1 ? 1 : 0),
      finish: survived,
      podium: notLast,
      challenge: survived && perf.position === 1,
      lines: ['Survive the elimination', 'Never be last at a checkpoint', 'Win the elimination'],
    };
  }
  // A challenge star is only ever paid on a finished race.
  const challenge = finish && challengeMet(race, perf);
  return {
    total: (finish ? 1 : 0) + (podium ? 1 : 0) + (challenge ? 1 : 0),
    finish,
    podium,
    challenge,
    lines: ['Finish the race', 'Finish in the top three', race.challenge?.label ?? 'Complete the challenge'],
  };
}

function challengeMet(race: RaceDef, perf: RacePerformance): boolean {
  const c = race.challenge;
  if (!c) return false;
  if (c.kind === 'overtakes') return perf.overtakes >= c.target;
  if (c.kind === 'powerups') return perf.powerUpsUsed >= c.target;
  if (c.kind === 'time') return perf.finished && perf.raceTimeMs > 0 && perf.raceTimeMs <= c.target;
  if (c.kind === 'survive') return perf.finished;
  return false;
}

/** Stars banked in one stage. */
export function stageStars(save: CampaignSaveShape, stage: StageId): number {
  return racesOfStage(stage).reduce((sum, r) => sum + (save.races[r.id]?.stars ?? 0), 0);
}

/** Stars banked in every stage before this one (the campaign-wide gate). */
export function starsBeforeStage(save: CampaignSaveShape, stage: StageId): number {
  const order = STAGE_BY_ID[stage]?.order ?? 1;
  return STAGE_DEFS.filter((s) => s.order < order).reduce((sum, s) => sum + stageStars(save, s.id), 0);
}

/** Stars earned anywhere in the campaign (what the HUD shows). */
export function totalStars(save: CampaignSaveShape): number {
  return STAGE_DEFS.reduce((sum, s) => sum + stageStars(save, s.id), 0);
}

/** Qualifying stars: everything except boss races (kept for older call sites). */
export function qualifyingStars(save: CampaignSaveShape): number {
  return RACE_DEFS.filter((r) => r.kind !== 'boss').reduce((sum, r) => sum + (save.races[r.id]?.stars ?? 0), 0);
}

// ---------------------------------------------------------------- gating

export function stageUnlocked(save: CampaignSaveShape, stage: StageId): boolean {
  const def = STAGE_BY_ID[stage];
  if (!def) return false;
  if (def.order === 1) return true;
  return starsBeforeStage(save, stage) >= def.starRequirement;
}

export function stageCompleted(save: CampaignSaveShape, stage: StageId): boolean {
  return (save.completedStages ?? []).includes(stage);
}

export function isRaceCompleted(save: CampaignSaveShape, id: RaceId): boolean {
  return save.races[id]?.completed === true;
}

/**
 * A race is unlocked when its stage is unlocked, the race before it in the same stage is
 * complete, and (for bosses) the stage's own star minimum is met.
 */
export function isRaceUnlocked(save: CampaignSaveShape, id: RaceId): boolean {
  const race = RACE_BY_ID[id];
  if (!race) return false;
  if (!stageUnlocked(save, race.stage)) return false;
  const stageRaces = racesOfStage(race.stage);
  const idx = stageRaces.findIndex((r) => r.id === id);
  if (idx > 0 && !isRaceCompleted(save, stageRaces[idx - 1].id)) return false;
  if (race.kind === 'boss') {
    const need = race.requiredStars ?? STAGE_BY_ID[race.stage].bossStarRequirement;
    if (stageStars(save, race.stage) < need) return false;
  }
  return true;
}

/** Why a race is locked (shown in the hub), or null when it is open. */
export function raceLockReason(save: CampaignSaveShape, id: RaceId): string | null {
  const race = RACE_BY_ID[id];
  if (!race) return 'Unknown race';
  const def = STAGE_BY_ID[race.stage];
  if (!stageUnlocked(save, race.stage)) {
    const need = def.starRequirement - starsBeforeStage(save, race.stage);
    return `Earn ${need} more star${need === 1 ? '' : 's'} to unlock ${def.name} (${starsBeforeStage(save, race.stage)}/${def.starRequirement}★)`;
  }
  const stageRaces = racesOfStage(race.stage);
  const idx = stageRaces.findIndex((r) => r.id === id);
  if (idx > 0 && !isRaceCompleted(save, stageRaces[idx - 1].id)) return `Complete ${stageRaces[idx - 1].name} first`;
  if (race.kind === 'boss') {
    const need = race.requiredStars ?? def.bossStarRequirement;
    const have = stageStars(save, race.stage);
    if (have < need) return `Earn ${need - have} more star${need - have === 1 ? '' : 's'} in ${def.name} (${have}/${need}★)`;
  }
  return null;
}

/** The next race the player should run (first unlocked, incomplete race). */
export function nextOpenRace(save: CampaignSaveShape): RaceId | null {
  for (const race of RACE_DEFS) {
    if (isRaceUnlocked(save, race.id) && !isRaceCompleted(save, race.id)) return race.id;
  }
  return null;
}

// ---------------------------------------------------------------- rewards

export interface RewardGrant {
  tech: number;
  style: number;
  lines: string[];
  /** Racer ids unlocked by this result (empty on replays). */
  unlockedRacers: string[];
  /** Stage completed by this result, if any. */
  completedStage?: StageId;
  /** Stars gained on this attempt (0..3). */
  starsGained: number;
}

export function emptyGrant(): RewardGrant {
  return { tech: 0, style: 0, lines: [], unlockedRacers: [], starsGained: 0 };
}

function emptyRaceSave(): RaceSave {
  return { stars: 0, completed: false, bestTimeMs: null, bestPosition: null, firstClear: false, podiumRewarded: false, thirdStarRewarded: false };
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Applies a finished race to a save COPY and returns what was actually earned.
 * First-clear, podium and third-star rewards pay once; stars only improve; unlocks are
 * de-duplicated against the save, so a champion can never be granted twice.
 */
export function applyRaceResult(
  input: CampaignSaveShape, raceId: RaceId, perf: RacePerformance,
): { save: CampaignSaveShape; grant: RewardGrant; starsBefore: number; starsAfter: number } {
  const save = structuredCloneSafe(input);
  const race = RACE_BY_ID[raceId];
  const grant = emptyGrant();
  const starsBefore = totalStars(save);
  if (!race) return { save, grant, starsBefore, starsAfter: starsBefore };

  const prev = save.races[raceId] ?? emptyRaceSave();
  const next: RaceSave = { ...prev };
  const res = starsFor(race, perf);
  const improved = res.total > prev.stars;
  // Beating a champion is the only successful boss result; losing it earns nothing at all.
  const success = perf.finished === true && (race.kind !== 'boss' || perf.position === 1);

  if (success) {
    next.completed = true;
    if (improved) {
      next.stars = res.total;
      grant.starsGained = res.total - prev.stars;
      grant.lines.push(`★ ${res.total}/${race.kind === 'boss' || race.kind === 'tutorial' ? 1 : 3} stars (${grant.starsGained > 0 ? `+${grant.starsGained}` : 'no change'})`);
    }
    if (perf.position > 0 && (next.bestPosition === null || perf.position < next.bestPosition)) next.bestPosition = perf.position;
    if (perf.raceTimeMs > 0 && (next.bestTimeMs === null || perf.raceTimeMs < next.bestTimeMs)) next.bestTimeMs = perf.raceTimeMs;
  }

  // ---- first clear: race reward
  if (!prev.firstClear && success) {
    next.firstClear = true;
    save.techParts += race.techReward;
    save.styleTokens += race.styleReward;
    grant.tech += race.techReward;
    grant.style += race.styleReward;
    grant.lines.push(`First clear: +${race.techReward} Tech${race.styleReward ? ` · +${race.styleReward} Style` : ''}`);
  }

  // ---- replays: a cleared race still pays a slice of Tech, so the garage can be finished
  // by racing rather than by grinding a race that pays nothing at all.
  if (prev.firstClear && success) {
    const replay = replayTechReward(race);
    save.techParts += replay;
    grant.tech += replay;
    grant.lines.push(`Replay: +${replay} Tech`);
  }

  // ---- podium bonus (once per race)
  if (!prev.podiumRewarded && success && perf.position > 0 && perf.position <= 3) {
    next.podiumRewarded = true;
    save.techParts += 20;
    save.styleTokens += 5;
    grant.tech += 20;
    grant.style += 5;
    grant.lines.push('Podium finish: +20 Tech · +5 Style');
  }

  // ---- third star bonus (once per race)
  if (!prev.thirdStarRewarded && success && race.kind === 'qualifier' && res.total >= 3) {
    next.thirdStarRewarded = true;
    save.styleTokens += 15;
    grant.style += 15;
    grant.lines.push('All three stars: +15 Style');
  }

  save.races[raceId] = next;

  // ---- boss win: champion + vehicle unlock (the reported Stage-3 bug)
  if (race.kind === 'boss' && success) {
    const stage = race.stage;
    if (!stageCompleted(save, stage)) {
      save.completedStages = [...(save.completedStages ?? []), stage];
      grant.completedStage = stage;
    }
    if (stage === 'robot') {
      save.bossDefeated = true;
      save.stageCompleted = true;
    }
    const rewardId = STAGE_BY_ID[stage].rewardRacerId;
    const racer = RACER_BY_ID[rewardId];
    if (racer && !save.characters.includes(rewardId)) {
      save.characters = [...save.characters, rewardId];
      grant.unlockedRacers.push(rewardId);
      grant.lines.push(`${racer.name} + ${racer.vehicleLabel} unlocked — available in the garage`);
    }
  }

  const starsAfter = totalStars(save);
  return { save, grant, starsBefore, starsAfter };
}

/** Applies a result straight to storage and returns the committed save. */
export function commitRaceResult(raceId: RaceId, perf: RacePerformance): { save: CampaignSaveShape; grant: RewardGrant; starsBefore: number; starsAfter: number } {
  const out = applyRaceResult(loadCampaign(), raceId, perf);
  saveCampaign(out.save);
  return out;
}

export function commitSave(save: CampaignSaveShape): void { saveCampaign(save); }

// ---------------------------------------------------------------- upgrades

export interface UpgradeEffects {
  topSpeedMul: number;
  /** Seconds of Plasma Shield granted at the start line. */
  startShield: number;
  accelMul: number;
  gateCooldown: number;
  voltDuration: number;
  shieldDuration: number;
  mineDisrupt: number;
  mineSpeedKeep: number;
}

export function upgradeEffects(save: CampaignSaveShape, _racerId: string = save.selectedCharacter): UpgradeEffects {
  const lv = (id: UpgradeId) => Math.max(0, Math.min(UPGRADE_MAX_LEVEL, save.upgrades[id] ?? 0));
  const T = UPGRADE_TUNING;
  return {
    topSpeedMul: 1 + T.engine.topSpeedPerLevel * lv('engine'),
    startShield: lv('shield') >= T.shield.startShieldFromLevel
      ? T.shield.startShieldBase + T.shield.startShieldPerLevel * (lv('shield') - T.shield.startShieldFromLevel)
      : 0,
    accelMul: 1 + T.engine.accelPerLevel * lv('engine'),
    gateCooldown: Math.max(T.energy.gateCooldownFloor, 6 - T.energy.gateCooldownPerLevel * lv('energy')),
    voltDuration: 3.4 + T.energy.voltPerLevel * lv('energy'),
    shieldDuration: 4 + T.shield.durationPerLevel * lv('shield'),
    mineDisrupt: Math.max(T.recovery.disruptFloor, 1.6 - T.recovery.disruptPerLevel * lv('recovery')),
    mineSpeedKeep: Math.min(T.recovery.keepCeiling, 0.55 + T.recovery.keepPerLevel * lv('recovery')),
  };
}

/** Stars required before an upgrade can be bought at `nextLevel` (levels 4 and 5). */
export const UPGRADE_STAR_REQUIREMENTS: Record<number, number> = { 3: 14, 4: 32, 5: 52 };

/** Tech paid for re-racing a race you have already cleared (25% of its first-clear reward). */
export function replayTechReward(race: { techReward: number }): number {
  return Math.max(6, Math.round(race.techReward * 0.25));
}

export function upgradeCost(nextLevel: number): number | null {
  if (nextLevel < 1 || nextLevel > UPGRADE_MAX_LEVEL) return null;
  return UPGRADE_COSTS[nextLevel - 1] ?? null;
}

export function buyUpgrade(input: CampaignSaveShape, id: UpgradeId): { save: CampaignSaveShape; ok: boolean; reason?: string } {
  const save = structuredCloneSafe(input);
  const lv = save.upgrades[id] ?? 0;
  const cost = upgradeCost(lv + 1);
  if (cost === null) return { save, ok: false, reason: `${id} is already maxed` };
  const stars = totalStars(save);
  const req = UPGRADE_STAR_REQUIREMENTS[lv + 1] ?? 0;
  if (stars < req) return { save, ok: false, reason: `Level ${lv + 1} needs ${req}★ (you have ${stars}★)` };
  if (save.techParts < cost) return { save, ok: false, reason: `Needs ${cost} Tech Parts` };
  save.techParts -= cost;
  save.upgrades[id] = lv + 1;
  return { save, ok: true };
}

// ---------------------------------------------------------------- cosmetics

export function cosmeticsBySlot(slot: CosmeticSlot) {
  return COSMETICS.filter((c) => c.slot === slot);
}

export function buyCosmetic(input: CampaignSaveShape, id: string): { save: CampaignSaveShape; ok: boolean; reason?: string } {
  const save = structuredCloneSafe(input);
  const def = COSMETICS.find((c) => c.id === id);
  if (!def) return { save, ok: false, reason: 'Unknown cosmetic' };
  if (save.cosmetics.owned.includes(id)) return { save, ok: false, reason: 'Already owned' };
  if (save.styleTokens < def.cost) return { save, ok: false, reason: `Needs ${def.cost} Style Tokens` };
  save.styleTokens -= def.cost;
  save.cosmetics.owned = [...save.cosmetics.owned, id];
  return { save, ok: true };
}

export function equipCosmetic(input: CampaignSaveShape, id: string): { save: CampaignSaveShape; ok: boolean; reason?: string } {
  const save = structuredCloneSafe(input);
  const def = COSMETICS.find((c) => c.id === id);
  if (!def) return { save, ok: false, reason: 'Unknown cosmetic' };
  if (!save.cosmetics.owned.includes(id)) return { save, ok: false, reason: 'Not owned yet' };
  save.cosmetics.equipped = { ...save.cosmetics.equipped, [def.slot]: id };
  return { save, ok: true };
}

export function unequipCosmetic(input: CampaignSaveShape, slot: CosmeticSlot): { save: CampaignSaveShape; ok: boolean } {
  const save = structuredCloneSafe(input);
  const fallback = COSMETICS.find((c) => c.slot === slot && c.cost === 0);
  if (fallback) save.cosmetics.equipped = { ...save.cosmetics.equipped, [slot]: fallback.id };
  return { save, ok: !!fallback };
}

// ---------------------------------------------------------------- racers

export function isRacerUnlocked(save: CampaignSaveShape, id: string): boolean {
  return save.characters.includes(id);
}

export function selectCharacter(input: CampaignSaveShape, id: string): { save: CampaignSaveShape; ok: boolean } {
  const save = structuredCloneSafe(input);
  if (!RACER_BY_ID[id] || !save.characters.includes(id)) return { save, ok: false };
  save.selectedCharacter = id;
  return { save, ok: true };
}

/** Marks a champion's unlock animation as seen (the garage NEW badge). */
export function markRacerSeen(input: CampaignSaveShape, id: string): CampaignSaveShape {
  const save = structuredCloneSafe(input);
  if (!save.seenRacers.includes(id)) save.seenRacers = [...save.seenRacers, id];
  return save;
}

export interface EquippedLook {
  characterId: string;
  paint: { paint: number; paintDark: number; nose: number; pods: number; stripe: number; glow: number };
  trail: number;
  driverPalette?: Record<string, number>;
}

/** Resolves the equipped cosmetics into the colours gameplay uses. */
export function equippedLook(save: CampaignSaveShape): EquippedLook {
  const paint = COSMETICS.find((c) => c.id === save.cosmetics.equipped.paint);
  const outfit = COSMETICS.find((c) => c.id === save.cosmetics.equipped.outfit);
  const trail = COSMETICS.find((c) => c.id === save.cosmetics.equipped.trail);
  const base = paint?.palette ?? { paint: 0xff2f8e, paintDark: 0xb3155f, nose: 0xffe63f, pods: 0x2de2e6, stripe: 0xffe63f, glow: 0x2de2e6 };
  return {
    characterId: save.selectedCharacter,
    paint: { ...base },
    trail: trail?.trail ?? 0xff7a2e,
    driverPalette: outfit?.driverPalette,
  };
}

// ---------------------------------------------------------------- save / load

export function defaultSave(): CampaignSaveShape {
  return {
    version: 2,
    techParts: 0,
    styleTokens: 0,
    upgrades: { engine: 0, energy: 0, shield: 0, recovery: 0 },
    cosmetics: {
      owned: COSMETICS.filter((c) => c.cost === 0).map((c) => c.id),
      equipped: { paint: 'paint-magenta', outfit: 'outfit-vanguard', trail: 'trail-cyan' },
    },
    characters: ['hero'],
    selectedCharacter: 'hero',
    races: {},
    bossDefeated: false,
    stageCompleted: false,
    completedStages: [],
    beginnerPowerUpsUnlocked: false,
    seenRacers: ['hero'],
  };
}

export function hasBeginnerPowerUps(save: CampaignSaveShape): boolean {
  return save.beginnerPowerUpsUnlocked === true;
}

function storage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return null;
    return globalThis.localStorage ?? null;
  } catch { return null; }
}

function safeInt(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/**
 * Loads the campaign save, migrating a v1 (Robot Territory only) save into v2 without
 * losing progress: race ids are identical, the robot champion unlock is derived from a
 * beaten robot boss, and stars carry over.
 */
export function loadCampaign(): CampaignSaveShape {
  const base = defaultSave();
  const store = storage();
  if (!store) return base;
  try {
    const raw = store.getItem(CAMPAIGN_STORAGE_KEY) ?? store.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Record<string, unknown> & {
      upgrades?: Partial<Record<UpgradeId, number>>;
      cosmetics?: { owned?: string[]; equipped?: Partial<Record<CosmeticSlot, string>> };
      characters?: string[];
      races?: Record<RaceId, RaceSave>;
    };
    const legacyRaces = (p.races ?? {}) as Record<RaceId, RaceSave>;
    const races: Record<RaceId, RaceSave> = {};
    for (const [id, r] of Object.entries(legacyRaces)) {
      if (!RACE_BY_ID[id] || !r || typeof r !== 'object') continue;
      races[id] = {
        stars: Math.max(0, Math.min(3, Math.floor(Number(r.stars) || 0))),
        completed: r.completed === true,
        bestTimeMs: typeof r.bestTimeMs === 'number' ? r.bestTimeMs : null,
        bestPosition: typeof r.bestPosition === 'number' ? r.bestPosition : null,
        firstClear: r.firstClear === true,
        podiumRewarded: r.podiumRewarded === true,
        thirdStarRewarded: r.thirdStarRewarded === true,
      };
    }
    const legacyBossBeaten = p.bossDefeated === true || races.race6?.completed === true;
    const characters = Array.from(new Set(['hero', ...((p.characters ?? []) as string[]).filter((c) => !!RACER_BY_ID[c])]));
    if (legacyBossBeaten && !characters.includes('robot')) characters.push('robot');
    const save: CampaignSaveShape = {
      version: 2,
      techParts: safeInt(p.techParts, 0),
      styleTokens: safeInt(p.styleTokens, 0),
      upgrades: { ...base.upgrades, ...(p.upgrades ?? {}) },
      cosmetics: {
        owned: Array.from(new Set([...base.cosmetics.owned, ...(p.cosmetics?.owned ?? [])])),
        equipped: {
          paint: p.cosmetics?.equipped?.paint ?? base.cosmetics.equipped.paint,
          outfit: p.cosmetics?.equipped?.outfit ?? base.cosmetics.equipped.outfit,
          trail: p.cosmetics?.equipped?.trail ?? base.cosmetics.equipped.trail,
        },
      },
      characters,
      selectedCharacter: typeof p.selectedCharacter === 'string' && characters.includes(p.selectedCharacter) ? p.selectedCharacter : 'hero',
      races,
      bossDefeated: legacyBossBeaten,
      stageCompleted: legacyBossBeaten,
      completedStages: Array.isArray(p.completedStages)
        ? (p.completedStages as StageId[]).filter((s) => !!STAGE_BY_ID[s])
        : legacyBossBeaten ? ['robot'] : [],
      beginnerPowerUpsUnlocked: p.beginnerPowerUpsUnlocked === true || races.race1?.completed === true,
      seenRacers: Array.from(new Set(['hero', ...((p.seenRacers as string[] | undefined) ?? characters)])),
    };
    for (const id of Object.keys(save.upgrades) as UpgradeId[]) {
      save.upgrades[id] = Math.max(0, Math.min(UPGRADE_MAX_LEVEL, Math.floor(Number(save.upgrades[id]) || 0)));
    }
    save.cosmetics.owned = save.cosmetics.owned.filter((c) => !!COSMETICS.find((x) => x.id === c));
    for (const slot of ['paint', 'outfit', 'trail'] as CosmeticSlot[]) {
      const eq = save.cosmetics.equipped[slot];
      const def = COSMETICS.find((c) => c.id === eq);
      if (!def || def.slot !== slot || !save.cosmetics.owned.includes(eq)) save.cosmetics.equipped[slot] = base.cosmetics.equipped[slot];
    }
    return save;
  } catch {
    return base;
  }
}

export function saveCampaign(save: CampaignSaveShape): void {
  const store = storage();
  if (!store) return;
  try { store.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ }
}

// ---------------------------------------------------------------- UI helpers

export interface RaceProgressEntry {
  race: RaceDef;
  unlocked: boolean;
  completed: boolean;
  stars: number;
  bestPosition: number | null;
  bestTimeMs: number | null;
  lockReason: string | null;
}

export function raceProgress(save: CampaignSaveShape): RaceProgressEntry[] {
  return RACE_DEFS.map((race) => ({
    race,
    unlocked: isRaceUnlocked(save, race.id),
    completed: isRaceCompleted(save, race.id),
    stars: save.races[race.id]?.stars ?? 0,
    bestPosition: save.races[race.id]?.bestPosition ?? null,
    bestTimeMs: save.races[race.id]?.bestTimeMs ?? null,
    lockReason: raceLockReason(save, race.id),
  }));
}

export interface StageProgressEntry {
  stage: (typeof STAGE_DEFS)[number];
  unlocked: boolean;
  completed: boolean;
  stars: number;
  maxStars: number;
  requirement: number;
  starsBefore: number;
  racerUnlocked: boolean;
  races: RaceProgressEntry[];
}

export function stageProgress(save: CampaignSaveShape): StageProgressEntry[] {
  const all = raceProgress(save);
  return STAGE_DEFS.map((stage) => ({
    stage,
    unlocked: stageUnlocked(save, stage.id),
    completed: stageCompleted(save, stage.id),
    stars: stageStars(save, stage.id),
    maxStars: stageMaxStars(stage.id),
    requirement: stage.starRequirement,
    starsBefore: starsBeforeStage(save, stage.id),
    racerUnlocked: save.characters.includes(stage.rewardRacerId),
    races: all.filter((r) => r.race.stage === stage.id),
  }));
}

export function starsAvailableTotal(): number {
  return STAGE_DEFS.reduce((sum, s) => sum + stageMaxStars(s.id), 0);
}

/** Signature ability of the selected racer. */
export function racerAbility(save: CampaignSaveShape): SignatureAbility {
  return RACER_BY_ID[save.selectedCharacter]?.ability ?? SIGNATURE_ABILITIES.earthShockwave;
}

/** Champion roster for the garage (locked ones show their silhouette + unlock hint). */
export function garageRoster(save: CampaignSaveShape) {
  return RACERS.map((racer) => ({
    racer,
    unlocked: save.characters.includes(racer.id),
    isNew: save.characters.includes(racer.id) && !(save.seenRacers ?? []).includes(racer.id),
    selected: save.selectedCharacter === racer.id,
    unlockHint: racer.unlock.kind === 'start'
      ? 'Available from the start'
      : `Beat ${CHAMPIONS[racer.unlock.stage!].name} in ${STAGE_BY_ID[racer.unlock.stage!].name}`,
    vehicles: vehiclesForRacer(racer.id),
  }));
}

/** Total race count (for the landing copy). */
export const TOTAL_RACES = RACE_DEFS.length;

/** Playable-world count. */
export const TOTAL_WORLDS = STAGE_ORDER.length;

export { TRAINING_RACE_DEF as TRAINING_DEF, CHARACTER_DEFS as PLAYABLE_CHARACTERS };
