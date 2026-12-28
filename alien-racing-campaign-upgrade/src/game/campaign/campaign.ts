import {
  CAMPAIGN_STORAGE_KEY, CHARACTER_DEFS, COSMETIC_BY_ID, COSMETICS, COSMETIC_SLOTS, RACE_BY_ID, RACE_DEFS,
  RaceDef, RaceId, RacePerformance, RaceSave, UPGRADE_COSTS, UPGRADE_MAX_LEVEL, UpgradeId, CampaignSave, CosmeticDef, CosmeticSlot,
  BOSS_STAR_REQUIREMENT, BOSS_SPEC, TOTAL_QUALIFYING_STARS } from './campaignData';

export {
  BOSS_STAR_REQUIREMENT, BOSS_SPEC, CHARACTER_DEFS, COSMETIC_BY_ID, COSMETICS, COSMETIC_SLOTS, RACE_BY_ID, RACE_DEFS,
  NEXT_TERRITORY_PREVIEW, TOTAL_QUALIFYING_STARS, UPGRADE_COSTS, UPGRADE_DEFS, UPGRADE_MAX_LEVEL,
} from './campaignData';
export type { CampaignSave, CosmeticDef, CosmeticSlot, RaceDef, RaceId, RaceKind, RacePerformance, RaceSave, UpgradeId } from './campaignData';

export interface StarResult {
  total: number;
  finish: boolean;
  podium: boolean;
  challenge: boolean;
  lines: string[];
}

/** Computes how many stars a race performance earns (0..3). Race 1 and the boss award no standard stars. */
export function starsFor(race: RaceDef, perf: RacePerformance): StarResult {
  if (!perf.finished) return { total: 0, finish: false, podium: false, challenge: false, lines: [] };
  if (race.kind === 'tutorial') {
    return { total: 1, finish: true, podium: false, challenge: false, lines: ['Finish the solo run'] };
  }
  if (race.kind === 'boss') {
    return { total: 0, finish: true, podium: false, challenge: false, lines: [] };
  }
  const lines: string[] = ['Finish the race'];
  const finish = true;
  const podium = perf.position <= 3;
  if (podium) lines.push('Finish in the top three');
  let challenge = false;
  if (race.challenge) {
    const c = race.challenge;
    challenge = c.kind === 'overtakes' ? perf.overtakes >= c.target : c.kind === 'powerups' ? perf.powerUpsUsed >= c.target : perf.raceTimeMs <= c.target;
    if (challenge) lines.push(c.label);
  }
  return { total: 1 + (podium ? 1 : 0) + (challenge ? 1 : 0), finish, podium, challenge, lines };
}

export function qualifyingStars(save: CampaignSave): number {
  let sum = 0;
  for (const id of ['race1', 'race2', 'race3', 'race4', 'race5'] as RaceId[]) sum += save.races[id]?.stars ?? 0;
  return sum;
}

export function isRaceCompleted(save: CampaignSave, id: RaceId): boolean {
  if (id === 'race6') return save.bossDefeated;
  return save.races[id]?.completed === true;
}

/** Races unlock strictly in order; the Robot Showdown also needs 9 qualifying stars. */
export function isRaceUnlocked(save: CampaignSave, id: RaceId): boolean {
  const race = RACE_BY_ID[id];
  if (race.order === 1) return true;
  const prev = RACE_DEFS.find((r) => r.order === race.order - 1);
  if (!prev || !isRaceCompleted(save, prev.id)) return false;
  if (id === 'race6') return qualifyingStars(save) >= BOSS_STAR_REQUIREMENT;
  return true;
}

/** The next race the player should attempt (first unlocked race not yet completed). */
export function nextOpenRace(save: CampaignSave): RaceId | null {
  for (const r of RACE_DEFS) if (isRaceUnlocked(save, r.id) && !isRaceCompleted(save, r.id)) return r.id;
  return null;
}

export interface RewardGrant {
  tech: number;
  style: number;
  lines: string[];
  unlockedCharacter?: 'robot';
  stageCompleted?: boolean;
}

export function emptyGrant(): RewardGrant {
  return { tech: 0, style: 0, lines: [] };
}

/**
 * Applies a finished race to a save COPY and returns the reward actually earned on this attempt.
 * First-clear, podium and third-star rewards are paid once; stars only ever improve.
 */
export function applyRaceResult(input: CampaignSave, raceId: RaceId, perf: RacePerformance): { save: CampaignSave; grant: RewardGrant; starsBefore: number; starsAfter: number } {
  const save: CampaignSave = structuredCloneSafe(input);
  const race = RACE_BY_ID[raceId];
  const grant = emptyGrant();
  // Training Grounds (and any non-campaign id): never mutate campaign progress or pay rewards.
  if (!race) return { save, grant, starsBefore: qualifyingStars(save), starsAfter: qualifyingStars(save) };
  const cur: RaceSave = save.races[raceId] ?? { stars: 0, completed: false, bestTimeMs: null, bestPosition: null, firstClear: false, podiumRewarded: false, thirdStarRewarded: false };
  const starsBefore = cur.stars;
  if (!perf.finished) return { save, grant, starsBefore, starsAfter: starsBefore };

  if (race.kind === 'boss') {
    if (perf.position === 1) {
      const finishCoins = finishCoinsFor(perf);
      grant.tech += finishCoins;
      if (!cur.firstClear) {
        grant.tech += race.techReward;
        grant.style += race.styleReward;
        grant.lines.push(`Robot Champion defeated · +${race.techReward + finishCoins} Tech Parts, +${race.styleReward} Style Tokens`);
        if (!save.characters.includes('robot')) { save.characters.push('robot'); grant.unlockedCharacter = 'robot'; grant.lines.push('R0-Z1K unlocked as a playable racer'); }
        save.bossDefeated = true;
        if (!save.stageCompleted) { save.stageCompleted = true; grant.stageCompleted = true; grant.lines.push('Robot Territory completed'); }
        cur.firstClear = true;
      } else grant.lines.push(`Champion defeated again · +${finishCoins} Tech Parts finish coins`);
      cur.completed = true;
      cur.bestTimeMs = minNullable(cur.bestTimeMs, perf.raceTimeMs);
      cur.bestPosition = minNullable(cur.bestPosition, perf.position);
      save.races[raceId] = cur;
      save.techParts += grant.tech;
      save.styleTokens += grant.style;
    }
    return { save, grant, starsBefore, starsAfter: cur.stars };
  }

  const starsRes = starsFor(race, perf);
  // Every finish pays a small position-based coin payout (the modern kart-racer
  // way); the big first-clear / podium / third-star bonuses stay one-time only.
  const finishCoins = finishCoinsFor(perf);
  grant.tech += finishCoins;
  grant.lines.push(`Race finish · +${finishCoins} Tech Parts`);
  if (race.kind === 'tutorial') {
    if (!cur.firstClear) {
      grant.tech += race.techReward;
      grant.lines.push(`First Contact cleared · +${race.techReward} Tech Parts`);
      cur.firstClear = true;
    }
    // Completing Race 1 unlocks the full beginner power-up collection (all four at once).
    if (!save.beginnerPowerUpsUnlocked) {
      save.beginnerPowerUpsUnlocked = true;
      grant.lines.push('Beginner power-ups unlocked: Energy Blast · Pulse Mine · Plasma Shield · Volt Surge');
    }
  } else {
    if (!cur.firstClear) {
      grant.tech += race.techReward;
      grant.lines.push(`Race cleared · +${race.techReward} Tech Parts`);
      cur.firstClear = true;
    }
    if (starsRes.podium && !cur.podiumRewarded) {
      grant.tech += 25;
      grant.lines.push('Top three finish · +25 Tech Parts');
      cur.podiumRewarded = true;
    }
    if (starsRes.total >= 3 && !cur.thirdStarRewarded) {
      grant.tech += 20;
      grant.style += 5;
      grant.lines.push('Third star earned · +20 Tech Parts, +5 Style Tokens');
      cur.thirdStarRewarded = true;
    }
  }
  cur.stars = Math.max(cur.stars, starsRes.total);
  cur.completed = true;
  cur.bestTimeMs = minNullable(cur.bestTimeMs, perf.raceTimeMs);
  cur.bestPosition = minNullable(cur.bestPosition, perf.position);
  save.races[raceId] = cur;
  save.techParts += grant.tech;
  save.styleTokens += grant.style;
  return { save, grant, starsBefore, starsAfter: cur.stars };
}

/** Small position-based Tech Part payout for every finish (big one-time bonuses stay separate). */
function finishCoinsFor(perf: RacePerformance): number {
  return perf.position <= 1 ? 20 : perf.position === 2 ? 14 : perf.position === 3 ? 10 : perf.position === 4 ? 6 : 5;
}

function minNullable(a: number | null, b: number): number {
  return a === null || b < a ? b : a;
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

// ---------------------------------------------------------------- upgrades

export interface UpgradeEffects {
  topSpeedMul: number;
  accelMul: number;
  gateCooldown: number;
  voltDuration: number;
  shieldDuration: number;
  startShield: boolean;
  mineDisrupt: number;
  mineSpeedKeep: number;
}

/** Gameplay effects of the player's saved upgrades and chosen character. */
export function upgradeEffects(save: CampaignSave, characterId: string = save.selectedCharacter): UpgradeEffects {
  const lv = (id: UpgradeId) => Math.max(0, Math.min(UPGRADE_MAX_LEVEL, Math.floor(save.upgrades[id] ?? 0)));
  const robot = characterId === 'robot';
  return {
    topSpeedMul: 1 + 0.012 * lv('engine'),
    accelMul: 1 + 0.03 * lv('engine'),
    gateCooldown: Math.max(3.5, 5 - 0.3 * lv('energy')),
    voltDuration: 2 + 0.08 * lv('energy'),
    shieldDuration: 4 + 0.5 * lv('shield') + (robot ? 1.0 : 0),
    startShield: robot,
    mineDisrupt: Math.max(1.4, 2.6 - 0.28 * lv('recovery')) * (robot ? 1 : 0.85),
    mineSpeedKeep: Math.min(0.5, 0.32 + 0.03 * lv('recovery')),
  };
}

/** Levels 4 and 5 are star-gated (like level-gated unlocks in Beach Buggy Racing 2):
 *  Level 4 needs 6 total stars, Level 5 needs 10 — you cannot buy your way to maxed. */
export const UPGRADE_STAR_REQUIREMENTS: Record<number, number> = { 4: 6, 5: 10 };

/** Total stars earned across every race in the save. */
export function totalStars(save: CampaignSave): number {
  return Object.values(save.races).reduce((a, r) => a + (r?.stars ?? 0), 0);
}

export function upgradeCost(nextLevel: number): number | null {
  return nextLevel >= 1 && nextLevel <= UPGRADE_MAX_LEVEL ? UPGRADE_COSTS[nextLevel - 1] : null;
}

/** Buys one upgrade level. Returns ok=false with a reason when not possible. */
export function buyUpgrade(input: CampaignSave, id: UpgradeId): { save: CampaignSave; ok: boolean; reason?: string } {
  const save = structuredCloneSafe(input);
  const level = save.upgrades[id] ?? 0;
  const cost = upgradeCost(level + 1);
  if (cost === null) return { save: input, ok: false, reason: 'Already at maximum level' };
  const requiredStars = UPGRADE_STAR_REQUIREMENTS[level + 1] ?? 0;
  if (totalStars(save) < requiredStars) return { save: input, ok: false, reason: `Level ${level + 1} needs ${requiredStars} stars — you have ${totalStars(save)}` };
  if (save.techParts < cost) return { save: input, ok: false, reason: 'Not enough Tech Parts' };
  save.techParts -= cost;
  save.upgrades[id] = level + 1;
  return { save, ok: true };
}

// ---------------------------------------------------------------- cosmetics

export function cosmeticsBySlot(slot: CosmeticSlot): CosmeticDef[] {
  return COSMETICS.filter((c) => c.slot === slot);
}

/** Buys a cosmetic with Style Tokens. */
export function buyCosmetic(input: CampaignSave, id: string): { save: CampaignSave; ok: boolean; reason?: string } {
  const def = COSMETIC_BY_ID[id];
  const save = structuredCloneSafe(input);
  if (!def) return { save: input, ok: false, reason: 'Unknown item' };
  if (save.cosmetics.owned.includes(id)) return { save: input, ok: false, reason: 'Already owned' };
  if (save.styleTokens < def.cost) return { save: input, ok: false, reason: 'Not enough Style Tokens' };
  save.styleTokens -= def.cost;
  save.cosmetics.owned.push(id);
  return { save, ok: true };
}

/** Equips an owned cosmetic in its slot. */
export function equipCosmetic(input: CampaignSave, id: string): { save: CampaignSave; ok: boolean; reason?: string } {
  const def = COSMETIC_BY_ID[id];
  const save = structuredCloneSafe(input);
  if (!def) return { save: input, ok: false, reason: 'Unknown item' };
  if (!save.cosmetics.owned.includes(id)) return { save: input, ok: false, reason: 'Not owned yet' };
  save.cosmetics.equipped[def.slot] = id;
  return { save, ok: true };
}

/** Unequips a slot back to its default item. */
export function unequipCosmetic(input: CampaignSave, slot: CosmeticSlot): { save: CampaignSave; ok: boolean } {
  const save = structuredCloneSafe(input);
  const def = cosmeticsBySlot(slot).find((c) => c.cost === 0) ?? cosmeticsBySlot(slot)[0];
  save.cosmetics.equipped[slot] = def.id;
  return { save, ok: true };
}

export function selectCharacter(input: CampaignSave, id: string): { save: CampaignSave; ok: boolean } {
  if (!CHARACTER_DEFS[id as 'hero' | 'robot'] || !input.characters.includes(id)) return { save: input, ok: false };
  const save = structuredCloneSafe(input);
  save.selectedCharacter = id as 'hero' | 'robot';
  return { save, ok: true };
}

export interface EquippedLook {
  characterId: 'hero' | 'robot';
  paint: NonNullable<CosmeticDef['palette']>;
  trail: number;
  driverPalette?: Record<string, number>;
}

/** Resolves the equipped cosmetics into usable looks for the game world. */
export function equippedLook(save: CampaignSave): EquippedLook {
  const characterId = save.selectedCharacter;
  const charDef = CHARACTER_DEFS[characterId];
  const paintDef = COSMETIC_BY_ID[save.cosmetics.equipped.paint];
  const outfitDef = COSMETIC_BY_ID[save.cosmetics.equipped.outfit];
  const trailDef = COSMETIC_BY_ID[save.cosmetics.equipped.trail];
  const paint = paintDef?.palette ?? COSMETIC_BY_ID['paint-magenta'].palette!;
  const trail = trailDef?.trail ?? 0x2de2e6;
  let driverPalette: Record<string, number> | undefined;
  if (charDef.id === 'hero') {
    if (outfitDef?.driverPalette) driverPalette = { ...outfitDef.driverPalette };
  } else {
    driverPalette = { ...BOSS_SPEC.driverPalette };
    if (outfitDef?.driverPalette) {
      driverPalette = {
        ...driverPalette,
        K_Blue: outfitDef.driverPalette.SciFi_Main ?? driverPalette.K_Blue,
        K_Metal: outfitDef.driverPalette.SciFi_Light ?? driverPalette.K_Metal,
        K_Metal_Dark: outfitDef.driverPalette.SciFi_MainDark ?? driverPalette.K_Metal_Dark,
        K_Beige: outfitDef.driverPalette.SciFi_Light_Accent ?? driverPalette.K_Beige,
      };
    }
  }
  return { characterId, paint, trail, driverPalette };
}

// ---------------------------------------------------------------- save / load

export function defaultSave(): CampaignSave {
  return {
    version: 1, techParts: 0, styleTokens: 0,
    upgrades: { engine: 0, energy: 0, shield: 0, recovery: 0 },
    cosmetics: { owned: COSMETICS.filter((c) => c.cost === 0).map((c) => c.id), equipped: { paint: 'paint-magenta', outfit: 'outfit-vanguard', trail: 'trail-cyan' } },
    characters: ['hero'], selectedCharacter: 'hero',
    races: {}, bossDefeated: false, stageCompleted: false,
    beginnerPowerUpsUnlocked: false,
  };
}

/** True when the beginner collection is unlocked (explicit flag created by the Race 1 clear). */
export function hasBeginnerPowerUps(save: CampaignSave): boolean {
  return save.beginnerPowerUpsUnlocked === true;
}

function storage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return null;
    return globalThis.localStorage ?? null;
  } catch { return null; }
}

export function loadCampaign(): CampaignSave {
  const base = defaultSave();
  const store = storage();
  if (!store) return base;
  try {
    const raw = store.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<CampaignSave>;
    const save: CampaignSave = {
      ...base,
      techParts: safeInt(p.techParts, 0), styleTokens: safeInt(p.styleTokens, 0),
      upgrades: { ...base.upgrades, ...(p.upgrades ?? {}) },
      cosmetics: {
        owned: Array.from(new Set([...base.cosmetics.owned, ...(p.cosmetics?.owned ?? [])])),
        equipped: {
          paint: p.cosmetics?.equipped?.paint ?? base.cosmetics.equipped.paint,
          outfit: p.cosmetics?.equipped?.outfit ?? base.cosmetics.equipped.outfit,
          trail: p.cosmetics?.equipped?.trail ?? base.cosmetics.equipped.trail,
        },
      },
      characters: Array.from(new Set(['hero', ...(p.characters ?? [])])),
      selectedCharacter: p.selectedCharacter === 'robot' && (p.characters ?? []).includes('robot') ? 'robot' : 'hero',
      races: p.races && typeof p.races === 'object' ? p.races : {},
      bossDefeated: p.bossDefeated === true, stageCompleted: p.stageCompleted === true,
      // Migration: an existing save that already completed Race 1 (First Contact, order 1)
      // receives the beginner unlock without losing any progress.
      beginnerPowerUpsUnlocked:
        p.beginnerPowerUpsUnlocked === true ||
        (p.races as Partial<Record<RaceId, RaceSave>> | undefined)?.race1?.completed === true,
    };
    for (const id of Object.keys(save.upgrades) as UpgradeId[]) save.upgrades[id] = Math.max(0, Math.min(UPGRADE_MAX_LEVEL, Math.floor(Number(save.upgrades[id]) || 0)));
    for (const owned of [...save.cosmetics.owned]) if (!COSMETIC_BY_ID[owned]) save.cosmetics.owned = save.cosmetics.owned.filter((x) => x !== owned);
    for (const slot of COSMETIC_SLOTS) {
      const eq = save.cosmetics.equipped[slot];
      const d = COSMETIC_BY_ID[eq];
      if (!d || d.slot !== slot || !save.cosmetics.owned.includes(eq)) save.cosmetics.equipped[slot] = base.cosmetics.equipped[slot];
    }
    return save;
  } catch {
    return base;
  }
}

export function saveCampaign(save: CampaignSave): void {
  const store = storage();
  if (!store) return;
  try { store.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ }
}

function safeInt(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

/** Loads, applies a race result and writes it back in one step. */
export function commitRaceResult(raceId: RaceId, perf: RacePerformance): { save: CampaignSave; grant: RewardGrant; starsBefore: number; starsAfter: number } {
  const res = applyRaceResult(loadCampaign(), raceId, perf);
  if (perf.finished) saveCampaign(res.save);
  return res;
}

export function commitSave(save: CampaignSave): void { saveCampaign(save); }

// ---------------------------------------------------------------- progress helpers for UI

export function raceProgress(save: CampaignSave): Array<{ race: RaceDef; unlocked: boolean; completed: boolean; stars: number; bestPosition: number | null; bestTimeMs: number | null }> {
  return RACE_DEFS.map((race) => ({
    race, unlocked: isRaceUnlocked(save, race.id), completed: isRaceCompleted(save, race.id),
    stars: save.races[race.id]?.stars ?? 0, bestPosition: save.races[race.id]?.bestPosition ?? null, bestTimeMs: save.races[race.id]?.bestTimeMs ?? null,
  }));
}

export function starsAvailableTotal(): number { return TOTAL_QUALIFYING_STARS; }
