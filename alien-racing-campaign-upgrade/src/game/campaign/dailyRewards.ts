/**
 * ALIEN RACING — Daily Spin, Streak Bonuses, Daily Missions & Consumable Perks.
 *
 * Recovered from `alien-racing-visual-overhaul.zip` (RewardsView.tsx + campaign.ts)
 * and expanded with a 7-day Daily Spin streak track + real race-validated Daily Missions.
 * Stored separately under `alienRacing.daily.v1` so existing CampaignSave v2 files remain
 * 100% compatible without migration risk.
 */

export type PerkId = 'turboStart' | 'shieldWall' | 'coinMagnet' | 'gripKing' | 'overcharge' | 'guardian';

export interface PerkDef {
  id: PerkId;
  name: string;
  icon: string;
  blurb: string;
  cost: number;
  color: string;
}

export const PERK_DEFS: readonly PerkDef[] = [
  { id: 'turboStart', name: 'Turbo Start', icon: '🚀', blurb: 'Begin the race with a Nitro Boost already banked and ready to fire.', cost: 18, color: '#ff9a2e' },
  { id: 'shieldWall', name: 'Shield Wall', icon: '🛡️', blurb: 'Start wrapped in a Plasma Shield for the opening scramble.', cost: 18, color: '#3be8ff' },
  { id: 'coinMagnet', name: 'Coin Magnet', icon: '🧲', blurb: '+60% Tech Parts from your finishing payout this race.', cost: 22, color: '#ffd23f' },
  { id: 'gripKing', name: 'Grip King', icon: '🏎️', blurb: '+4% top speed and sharper acceleration for one full race.', cost: 24, color: '#b6ff3b' },
  { id: 'overcharge', name: 'Overcharge', icon: '⚡', blurb: 'PowerGates recharge faster and Volt Surge lasts longer.', cost: 20, color: '#59f3ff' },
  { id: 'guardian', name: 'Guardian', icon: '💠', blurb: 'Longer shields and shorter disruption from Pulse Mines.', cost: 20, color: '#c86bff' },
];

export const PERK_BY_ID: Record<PerkId, PerkDef> = Object.fromEntries(
  PERK_DEFS.map((p) => [p.id, p]),
) as Record<PerkId, PerkDef>;

export interface SpinReward {
  label: string;
  color: string;
  tech?: number;
  style?: number;
  perk?: PerkId;
  jackpot?: boolean;
}

/** Eight-segment Daily Spin prize wheel (recovered verbatim from alien-racing-visual-overhaul.zip). */
export const SPIN_WHEEL: readonly SpinReward[] = [
  { label: '+40 Tech', color: '#2de2e6', tech: 40 },
  { label: '+8 Style', color: '#ff6bd9', style: 8 },
  { label: 'Turbo Start', color: '#ff9a2e', perk: 'turboStart' },
  { label: '+120 Tech', color: '#b6ff3b', tech: 120 },
  { label: '+18 Style', color: '#ffd23f', style: 18 },
  { label: 'Shield Wall', color: '#3be8ff', perk: 'shieldWall' },
  { label: '+25 Tech', color: '#9d6bff', tech: 25 },
  { label: 'JACKPOT', color: '#ff4054', tech: 250, style: 25, perk: 'coinMagnet', jackpot: true },
];

export const EXTRA_SPIN_COST = 20;

export interface StreakReward {
  day: number;
  label: string;
  tech: number;
  style: number;
  perk?: PerkId;
}

export const STREAK_REWARDS: readonly StreakReward[] = [
  { day: 1, label: '+20 Tech', tech: 20, style: 0 },
  { day: 2, label: '+5 Style', tech: 0, style: 5 },
  { day: 3, label: 'Turbo Start', tech: 15, style: 0, perk: 'turboStart' },
  { day: 4, label: '+50 Tech', tech: 50, style: 0 },
  { day: 5, label: '+12 Style', tech: 0, style: 12 },
  { day: 6, label: 'Grip King', tech: 30, style: 5, perk: 'gripKing' },
  { day: 7, label: 'MEGA +150 Tech', tech: 150, style: 20, perk: 'coinMagnet' },
];

export interface DailyMissionDef {
  id: 'finish2' | 'podium1' | 'powerups4';
  title: string;
  description: string;
  target: number;
  techReward: number;
  styleReward: number;
}

export const DAILY_MISSIONS: readonly DailyMissionDef[] = [
  { id: 'finish2', title: 'Track Time', description: 'Complete 2 races (any world)', target: 2, techReward: 45, styleReward: 6 },
  { id: 'podium1', title: 'Podium Hunter', description: 'Finish top 3 in a race', target: 1, techReward: 55, styleReward: 8 },
  { id: 'powerups4', title: 'Power Tactician', description: 'Trigger 4 power-ups in races', target: 4, techReward: 40, styleReward: 10 },
];

export interface DailyState {
  version: 1;
  lastSpinDay: string | null;
  spinCount: number;
  streakDay: number;
  lastStreakDay: string | null;
  perkInventory: Record<PerkId, number>;
  armedPerk: PerkId | null;
  missionDay: string;
  missionProgress: Record<DailyMissionDef['id'], number>;
  missionClaimed: Record<DailyMissionDef['id'], boolean>;
  achievements: string[];
}

export const DAILY_STORAGE_KEY = 'alienRacing.daily.v1';

export function todayKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function yesterdayKey(now: Date = new Date()): string {
  const prev = new Date(now.getTime() - 86_400_000);
  return todayKey(prev);
}

export function defaultDailyState(now: Date = new Date()): DailyState {
  return {
    version: 1,
    lastSpinDay: null,
    spinCount: 0,
    streakDay: 0,
    lastStreakDay: null,
    perkInventory: {
      turboStart: 1,
      shieldWall: 1,
      coinMagnet: 0,
      gripKing: 0,
      overcharge: 0,
      guardian: 0,
    },
    armedPerk: null,
    missionDay: todayKey(now),
    missionProgress: { finish2: 0, podium1: 0, powerups4: 0 },
    missionClaimed: { finish2: false, podium1: false, powerups4: false },
    achievements: [],
  };
}

function getStore(): Storage | null {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage ?? null
      : null;
  } catch {
    return null;
  }
}

export function loadDailyState(now: Date = new Date()): DailyState {
  const base = defaultDailyState(now);
  const store = getStore();
  if (!store) return base;
  try {
    const raw = store.getItem(DAILY_STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<DailyState>;
    const day = todayKey(now);
    const sameMissionDay = p.missionDay === day;
    const merged: DailyState = {
      version: 1,
      lastSpinDay: typeof p.lastSpinDay === 'string' ? p.lastSpinDay : null,
      spinCount: Number.isFinite(p.spinCount) && (p.spinCount as number) >= 0 ? Math.floor(p.spinCount as number) : 0,
      streakDay: Number.isFinite(p.streakDay) && (p.streakDay as number) >= 0 ? Math.floor(p.streakDay as number) : 0,
      lastStreakDay: typeof p.lastStreakDay === 'string' ? p.lastStreakDay : null,
      perkInventory: { ...base.perkInventory, ...(p.perkInventory ?? {}) },
      armedPerk: p.armedPerk && PERK_BY_ID[p.armedPerk] ? p.armedPerk : null,
      missionDay: day,
      missionProgress: sameMissionDay
        ? { ...base.missionProgress, ...(p.missionProgress ?? {}) }
        : { ...base.missionProgress },
      missionClaimed: sameMissionDay
        ? { ...base.missionClaimed, ...(p.missionClaimed ?? {}) }
        : { ...base.missionClaimed },
      achievements: Array.isArray(p.achievements) ? p.achievements.filter((a) => typeof a === 'string') : [],
    };
    if (merged.armedPerk && (merged.perkInventory[merged.armedPerk] ?? 0) <= 0) {
      merged.armedPerk = null;
    }
    return merged;
  } catch {
    return base;
  }
}

export function saveDailyState(state: DailyState): void {
  const store = getStore();
  if (!store) return;
  try {
    store.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore storage quota errors */
  }
}

export function freeSpinAvailable(state: DailyState, now: Date = new Date()): boolean {
  return state.lastSpinDay !== todayKey(now);
}

export interface DailySpinOutcome {
  ok: boolean;
  free: boolean;
  index: number;
  reward: SpinReward;
  streakBonus: StreakReward | null;
  techDelta: number;
  styleDelta: number;
  nextState: DailyState;
  reason?: string;
}

/** Spins the Daily Spin wheel. Free spin once per day also awards the daily streak bonus! */
export function performDailySpin(
  input: DailyState,
  currentStyleTokens: number,
  opts: { forcedIndex?: number; now?: Date; rng?: () => number } = {},
): DailySpinOutcome {
  const now = opts.now ?? new Date();
  const today = todayKey(now);
  const free = freeSpinAvailable(input, now);
  if (!free && currentStyleTokens < EXTRA_SPIN_COST) {
    return {
      ok: false, free, index: 0, reward: SPIN_WHEEL[0], streakBonus: null,
      techDelta: 0, styleDelta: 0, nextState: input,
      reason: `Need ${EXTRA_SPIN_COST} Style Tokens for an extra spin`,
    };
  }

  const rng = opts.rng ?? Math.random;
  const index = opts.forcedIndex !== undefined
    ? Math.max(0, Math.min(SPIN_WHEEL.length - 1, opts.forcedIndex))
    : Math.floor(rng() * SPIN_WHEEL.length) % SPIN_WHEEL.length;
  const reward = SPIN_WHEEL[index];

  const next: DailyState = JSON.parse(JSON.stringify(input));
  next.spinCount += 1;
  let techDelta = reward.tech ?? 0;
  let styleDelta = (reward.style ?? 0) - (free ? 0 : EXTRA_SPIN_COST);
  if (reward.perk) next.perkInventory[reward.perk] = (next.perkInventory[reward.perk] ?? 0) + 1;

  let streakBonus: StreakReward | null = null;
  if (free) {
    next.lastSpinDay = today;
    const isConsecutive = next.lastStreakDay === yesterdayKey(now);
    next.streakDay = isConsecutive ? ((next.streakDay % 7) + 1) : 1;
    next.lastStreakDay = today;
    streakBonus = STREAK_REWARDS[next.streakDay - 1] ?? STREAK_REWARDS[0];
    techDelta += streakBonus.tech;
    styleDelta += streakBonus.style;
    if (streakBonus.perk) {
      next.perkInventory[streakBonus.perk] = (next.perkInventory[streakBonus.perk] ?? 0) + 1;
    }
  }

  if (next.spinCount >= 1 && !next.achievements.includes('first-spin')) next.achievements.push('first-spin');
  if (reward.jackpot && !next.achievements.includes('jackpot')) next.achievements.push('jackpot');
  if (next.streakDay >= 7 && !next.achievements.includes('streak-7')) next.achievements.push('streak-7');

  saveDailyState(next);
  return { ok: true, free, index, reward, streakBonus, techDelta, styleDelta, nextState: next };
}

export function armDailyPerk(input: DailyState, perkId: PerkId | null): { ok: boolean; nextState: DailyState; reason?: string } {
  const next: DailyState = JSON.parse(JSON.stringify(input));
  if (perkId === null) {
    next.armedPerk = null;
    saveDailyState(next);
    return { ok: true, nextState: next };
  }
  if ((next.perkInventory[perkId] ?? 0) <= 0) {
    return { ok: false, nextState: input, reason: 'None owned — buy one or win it on the Daily Spin!' };
  }
  next.armedPerk = perkId;
  saveDailyState(next);
  return { ok: true, nextState: next };
}

export function addBoughtPerk(input: DailyState, perkId: PerkId): DailyState {
  const next: DailyState = JSON.parse(JSON.stringify(input));
  next.perkInventory[perkId] = (next.perkInventory[perkId] ?? 0) + 1;
  saveDailyState(next);
  return next;
}

/** Consumes the armed perk after a campaign race completes. Returns the perk that was active. */
export function consumeArmedPerk(input: DailyState): { used: PerkId | null; nextState: DailyState } {
  if (!input.armedPerk) return { used: null, nextState: input };
  const next: DailyState = JSON.parse(JSON.stringify(input));
  const used = next.armedPerk!;
  next.perkInventory[used] = Math.max(0, (next.perkInventory[used] ?? 1) - 1);
  next.armedPerk = null;
  saveDailyState(next);
  return { used, nextState: next };
}

/** Records REAL race completion stats into today's Daily Missions. */
export function recordRaceForDailyMissions(
  perf: { finished: boolean; position: number; powerUpsUsed: number },
  now: Date = new Date(),
): DailyState {
  const state = loadDailyState(now);
  if (!perf.finished) return state;
  state.missionProgress.finish2 = Math.min(2, state.missionProgress.finish2 + 1);
  if (perf.position <= 3) {
    state.missionProgress.podium1 = Math.min(1, state.missionProgress.podium1 + 1);
  }
  state.missionProgress.powerups4 = Math.min(4, state.missionProgress.powerups4 + Math.max(0, perf.powerUpsUsed));
  if (!state.achievements.includes('first-finish')) state.achievements.push('first-finish');
  if (perf.position === 1 && !state.achievements.includes('first-win')) state.achievements.push('first-win');
  saveDailyState(state);
  return state;
}

export function claimDailyMission(
  input: DailyState,
  id: DailyMissionDef['id'],
): { ok: boolean; tech: number; style: number; nextState: DailyState; reason?: string } {
  const def = DAILY_MISSIONS.find((m) => m.id === id);
  if (!def) return { ok: false, tech: 0, style: 0, nextState: input, reason: 'Unknown mission' };
  if (input.missionClaimed[id]) return { ok: false, tech: 0, style: 0, nextState: input, reason: 'Already claimed today' };
  if ((input.missionProgress[id] ?? 0) < def.target) {
    return { ok: false, tech: 0, style: 0, nextState: input, reason: 'Complete the race goal first!' };
  }
  const next: DailyState = JSON.parse(JSON.stringify(input));
  next.missionClaimed[id] = true;
  saveDailyState(next);
  return { ok: true, tech: def.techReward, style: def.styleReward, nextState: next };
}
