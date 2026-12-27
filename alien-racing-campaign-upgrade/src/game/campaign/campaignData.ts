/**
 * ALIEN RACING - Stage 1 campaign data: "ROBOT TERRITORY".
 * Pure data and types, shared by gameplay, AI, UI and tests.
 */

import type { TrackLayoutId } from '../track/trackLayout';
import type { WorldTheme } from '../environment/environment';

export type RaceId = 'race1' | 'race2' | 'race3' | 'race4' | 'race5' | 'race6';
export type RaceKind = 'tutorial' | 'qualifier' | 'boss';
export type VehicleKind = 'kart' | 'speedster' | 'monster' | 'bike' | 'truck' | 'hover' | 'trike' | 'boss';
export type UpgradeId = 'engine' | 'energy' | 'shield' | 'recovery';
export type CosmeticSlot = 'paint' | 'outfit' | 'trail';

export interface VehiclePalette {
  body: number;
  body2: number;
  accent: number;
  wheel: number;
  glow: number;
}

export interface OpponentStats {
  /** Top speed in world units / second (player cruise is about 46.8 u/s). */
  topSpeed: number;
  /** Corner speed budget; higher = corners faster. */
  cornerGrip: number;
  /** Chance of spotting an obstacle ahead. */
  awareness: number;
  /** Obstacles avoided cleanly before one deliberate lapse. */
  maxClean: number;
}

export interface OpponentSpec {
  id: string;
  name: string;
  species: string;
  personality: string;
  vehicle: VehicleKind;
  vehicleLabel: string;
  description: string;
  strength: string;
  weakness: string;
  palette: VehiclePalette;
  /** Palette overrides for the skinned driver (keys from character palettes). */
  driverPalette: Record<string, number>;
  stats: OpponentStats;
  /** Overall visual size multiplier (heavy racers are bigger, agile ones smaller). */
  scale: number;
  /** Optional alien feature attached to the driver's head. */
  crest?: 'horns' | 'antennae' | 'spikes' | 'fin' | 'none';
}

export interface StarChallenge {
  kind: 'overtakes' | 'powerups' | 'time';
  label: string;
  /** Target for overtakes / power-ups, or time limit in milliseconds for 'time'. */
  target: number;
}

export interface RaceDef {
  id: RaceId;
  order: number;
  kind: RaceKind;
  name: string;
  subtitle: string;
  description: string;
  laps: number;
  /** Regular opponents (empty for the tutorial). */
  opponents: OpponentSpec[];
  /** Boss opponent (only on the boss race). */
  boss?: OpponentSpec;
  /** Third-star challenge for qualifier races. */
  challenge?: StarChallenge;
  /** Minimum qualifying stars needed to unlock this race. */
  requiredStars?: number;
  /** First-clear technology reward. */
  techReward: number;
  styleReward: number;
  /** Circuit layout for this race (different stages, same sample-keyed systems). */
  layout: TrackLayoutId;
  /** World lighting/sky theme for this race. */
  theme: WorldTheme;
}

export interface PlayableCharacterDef {
  id: 'hero' | 'robot';
  name: string;
  title: string;
  description: string;
  abilityName: string;
  abilityDescription: string;
  /** 'start' = available from the beginning; 'boss' = unlocked by beating the Robot Showdown. */
  unlock: 'start' | 'boss';
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  blurb: string;
  perLevel: string;
}

export interface CosmeticDef {
  id: string;
  slot: CosmeticSlot;
  name: string;
  description: string;
  cost: number;
  /** Paint palette (paint slot). */
  palette?: {
    paint: number; paintDark: number; nose: number; pods: number; stripe: number; glow: number;
  };
  /** Driver palette overrides (outfit slot). */
  driverPalette?: Record<string, number>;
  /** Flame / trail colour (trail slot). */
  trail?: number;
}

export interface CampaignSave {
  version: 1;
  techParts: number;
  styleTokens: number;
  upgrades: Record<UpgradeId, number>;
  cosmetics: {
    owned: string[];
    equipped: { paint: string; outfit: string; trail: string };
  };
  characters: string[];
  selectedCharacter: 'hero' | 'robot';
  races: Partial<Record<RaceId, RaceSave>>;
  bossDefeated: boolean;
  stageCompleted: boolean;
  /**
   * True once the four beginner power-ups (Energy Blast, Pulse Mine, Plasma Shield,
   * Volt Surge) are unlocked for PowerGate collection. Granted by completing Race 1
   * (First Contact); existing saves that already finished Race 1 migrate automatically.
   */
  beginnerPowerUpsUnlocked: boolean;
}

export interface RaceSave {
  stars: number;
  completed: boolean;
  bestTimeMs: number | null;
  bestPosition: number | null;
  firstClear: boolean;
  podiumRewarded: boolean;
  thirdStarRewarded: boolean;
}

/** Runtime performance of one race attempt, used for stars and rewards. */
export interface RacePerformance {
  finished: boolean;
  /** 1-based finishing position. */
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  overtakes: number;
  powerUpsUsed: number;
  hitsTaken: number;
}

export const CAMPAIGN_STORAGE_KEY = 'alienRacing.campaign.v1';
export const TOTAL_QUALIFYING_STARS = 13;
export const BOSS_STAR_REQUIREMENT = 9;
export const UPGRADE_MAX_LEVEL = 5;
export const UPGRADE_COSTS: readonly number[] = [15, 40, 90, 200, 450];

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  { id: 'engine', name: 'Engine', blurb: 'Punchier acceleration and a higher controlled top speed.', perLevel: '+3% acceleration, +1.2% top speed' },
  { id: 'energy', name: 'Energy Core', blurb: 'Green PowerGates recharge faster and Volt Surge lasts longer.', perLevel: 'Gate cooldown -0.3s, Volt Surge +0.08s' },
  { id: 'shield', name: 'Plasma Shield', blurb: 'Plasma Shield stays active longer.', perLevel: '+0.5s shield duration' },
  { id: 'recovery', name: 'Recovery System', blurb: 'Shorter disruption and more speed kept after a Pulse Mine hit.', perLevel: '-0.15s disruption, +5% speed kept' },
];

export const CHARACTER_DEFS: Record<'hero' | 'robot', PlayableCharacterDef> = {
  hero: {
    id: 'hero', name: 'Marcus Vale', title: 'Earth Racer', unlock: 'start',
    description: 'A street racer from Earth driving Vanguard-1, the kart he built himself. Balanced, reliable and quick out of trouble.',
    abilityName: 'Earth Grit', abilityDescription: 'Recovers from Pulse Mine hits faster than anyone (-15% disruption).',
  },
  robot: {
    id: 'robot', name: 'R0-Z1K', title: 'Robot Champion', unlock: 'boss',
    description: 'The fallen champion of Robot Territory, now racing under your colours in his armoured battle machine.',
    abilityName: 'Champion Core', abilityDescription: 'Starts every race with a free Plasma Shield loaded — plus his signature EMP Nova (once per race) that fries nearby rivals, wiping their shields, held powers and speed.',
  },
};

export const OPPONENT_ROSTER: Record<string, OpponentSpec> = {
  zippit: {
    id: 'zippit', name: 'ZIPPIT', species: 'Nektar Sprite', personality: 'Speed alien', vehicle: 'speedster', vehicleLabel: 'Lightweight Speedster',
    description: 'A hyperactive sprite who lives for the launch. If he gets a clean start, he is gone.',
    strength: 'Huge acceleration and a very high top speed', weakness: 'Twitchy in tight corners',
    palette: { body: 0x9be22b, body2: 0x1ba8a0, accent: 0xff3ea5, wheel: 0x1c1530, glow: 0xd7ff38 },
    driverPalette: { LightBrown: 0x7ed957, Skin: 0x9be22b, White: 0xffffff, Red_Dark: 0x1e6b5a, Skin_Darker: 0x5fae2a, Eyebrows: 0x234d12, Hair: 0x2b5a1a, LightBlue: 0x132030 },
    stats: { topSpeed: 45.4, cornerGrip: 44, awareness: 0.95, maxClean: 16 }, scale: 0.9, crest: 'antennae',
  },
  grumbol: {
    id: 'grumbol', name: 'GRUMBOL', species: 'Crag Titan', personality: 'Heavy alien', vehicle: 'monster', vehicleLabel: 'Monster Truck',
    description: 'A living landslide in a monster truck. Grumbol does not swerve for anyone.',
    strength: 'Enormous grip and road presence; hard to overtake', weakness: 'Slow to build speed',
    palette: { body: 0xb5651d, body2: 0x5c3a21, accent: 0xffd23f, wheel: 0x22160f, glow: 0xff8a2b },
    driverPalette: { LightBrown: 0xc98a44, Skin: 0xc98a44, White: 0xf4ead2, Red_Dark: 0x5a3b1d, Skin_Darker: 0x9a6a32, Eyebrows: 0x2a1508, Hair: 0x3a2412, LightBlue: 0x2b1a0f },
    stats: { topSpeed: 43.5, cornerGrip: 50, awareness: 0.93, maxClean: 17 }, scale: 1.35, crest: 'horns',
  },
  skitter: {
    id: 'skitter', name: 'SKITTER', species: 'Mantis Scout', personality: 'Agile alien', vehicle: 'bike', vehicleLabel: 'Alien Motorcycle',
    description: 'Four arms, two wheels and a reflex speed that borders on cheating.',
    strength: 'Razor-sharp cornering', weakness: 'Lightweight; loses speed when bumped',
    palette: { body: 0x27d6c4, body2: 0x123a4a, accent: 0xff7a1f, wheel: 0x101820, glow: 0x8dfff5 },
    driverPalette: { LightBrown: 0x27d6c4, Skin: 0x27d6c4, White: 0xffffff, Red_Dark: 0x0f3a44, Skin_Darker: 0x169a8a, Eyebrows: 0x04262c, Hair: 0x0c4d57, LightBlue: 0x0b2229 },
    stats: { topSpeed: 43.3, cornerGrip: 58, awareness: 0.9, maxClean: 14 }, scale: 0.92, crest: 'none',
  },
  bloop: {
    id: 'bloop', name: 'BLOOP', species: 'Urel Hovermind', personality: 'Tactical alien', vehicle: 'hover', vehicleLabel: 'Compact Hover Vehicle',
    description: 'Bloop has never touched a road. He floats, thinks and picks the line you least expect.',
    strength: 'Tough to read and unaffected by rough ground', weakness: 'Average top speed',
    palette: { body: 0x9d6bff, body2: 0x3b1f7a, accent: 0x2de2e6, wheel: 0x1a1030, glow: 0x2de2e6 },
    driverPalette: { LightBrown: 0x9d6bff, Skin: 0x9d6bff, White: 0xeaf0ff, Red_Dark: 0x3b1f7a, Skin_Darker: 0x6f43c9, Eyebrows: 0x1b0f3a, Hair: 0x2e1a5c, LightBlue: 0x1c1240 },
    stats: { topSpeed: 44.2, cornerGrip: 51, awareness: 0.97, maxClean: 15 }, scale: 0.95, crest: 'antennae',
  },
  thrum: {
    id: 'thrum', name: 'THRUM', species: 'Hive Drummer', personality: 'Armoured alien', vehicle: 'truck', vehicleLabel: 'Alien Racing Truck',
    description: 'Thrum drives a six-wheeled cargo hauler that the Hive built for war and adapted for racing.',
    strength: 'Stable, strong and steady at every corner', weakness: 'Mid-pack pace',
    palette: { body: 0xd8413b, body2: 0x3a2a2a, accent: 0xffd23f, wheel: 0x1a1414, glow: 0xffd23f },
    driverPalette: { LightBrown: 0x7a8a3a, Skin: 0x8aa04a, White: 0xefe2c0, Red_Dark: 0x3a2a2a, Skin_Darker: 0x647a32, Eyebrows: 0x22200f, Hair: 0x464f22, LightBlue: 0x2b2a20 },
    stats: { topSpeed: 43.8, cornerGrip: 54, awareness: 0.98, maxClean: 18 }, scale: 1.28, crest: 'spikes',
  },
  trijax: {
    id: 'trijax', name: 'TRI-JAX', species: 'Rotor Trickster', personality: 'Unpredictable alien', vehicle: 'trike', vehicleLabel: 'Three-Wheeled Special',
    description: 'Three wheels, two different lines and a grin that says he is about to do something silly.',
    strength: 'Changes line constantly; hard to plan around', weakness: 'Inconsistent pace',
    palette: { body: 0xffb52e, body2: 0x7a3a1a, accent: 0x8dffb0, wheel: 0x1d1420, glow: 0xffe04a },
    driverPalette: { LightBrown: 0xffb52e, Skin: 0xe0a05a, White: 0xfff6dd, Red_Dark: 0x5a3a22, Skin_Darker: 0xb87836, Eyebrows: 0x3a2410, Hair: 0x7a3a1a, LightBlue: 0x281a12 },
    stats: { topSpeed: 44.4, cornerGrip: 49, awareness: 0.9, maxClean: 12 }, scale: 0.94, crest: 'fin',
  },
  vexil: {
    id: 'vexil', name: 'VEXIL', species: 'Crystal Cantor', personality: 'Precise alien', vehicle: 'kart', vehicleLabel: 'Crystal Sprint Kart',
    description: 'A crystalline alien who hums in harmony with his engine. Smooth, calm and relentless.',
    strength: 'Very precise, consistent laps', weakness: 'Rarely takes risks',
    palette: { body: 0x6bd9ff, body2: 0x1f4a8a, accent: 0xff6bd9, wheel: 0x141a30, glow: 0x8df0ff },
    driverPalette: { LightBrown: 0x6bd9ff, Skin: 0x8de6ff, White: 0xffffff, Red_Dark: 0x1f4a8a, Skin_Darker: 0x4a9ed0, Eyebrows: 0x10203e, Hair: 0x2b6fb0, LightBlue: 0x142442 },
    stats: { topSpeed: 44.7, cornerGrip: 51, awareness: 0.94, maxClean: 15 }, scale: 0.97, crest: 'none',
  },
  pogo: {
    id: 'pogo', name: 'POGO', species: 'Spore Jumper', personality: 'Bouncy alien', vehicle: 'kart', vehicleLabel: 'Bubble Pod Kart',
    description: 'A tiny alien in an oversized helmet who bounces through the pack with infectious enthusiasm.',
    strength: 'Surprisingly quick off the line', weakness: 'Easily startled in traffic',
    palette: { body: 0xff6bd9, body2: 0x7a1f5a, accent: 0xd7ff38, wheel: 0x1c1020, glow: 0xff8ae6 },
    driverPalette: { LightBrown: 0xff6bd9, Skin: 0xff8ae6, White: 0xffffff, Red_Dark: 0x7a1f5a, Skin_Darker: 0xc24aa0, Eyebrows: 0x3a0f2c, Hair: 0x8a2f6b, LightBlue: 0x2a0f24 },
    stats: { topSpeed: 44.0, cornerGrip: 53, awareness: 0.88, maxClean: 12 }, scale: 0.85, crest: 'antennae',
  },
};

/** The Robot Champion, R0-Z1K. Only appears in the Robot Showdown. */
export const BOSS_SPEC: OpponentSpec = {
  id: 'robot-champion', name: 'R0-Z1K', species: 'Robot Champion', personality: 'Boss', vehicle: 'boss', vehicleLabel: 'Champion Battle Machine',
  description: 'The undefeated champion of Robot Territory. A stolen Shield Core and an endless supply of Pulse Mines make him the most dangerous racer on the planet.',
  strength: 'Cheats the start with a Volt Surge and scatters Pulse Mines', weakness: 'His machine is heavy and slow to recover after a hit',
  palette: { body: 0x8b93a8, body2: 0x2a2f45, accent: 0xff2438, wheel: 0x16181f, glow: 0xff4054 },
  driverPalette: { K_Blue: 0x8b93a8, K_Metal: 0xd9dee8, K_Beige: 0xff4054, K_Metal_Dark: 0x2a2f45, K_Skin: 0xadb5c6, K_DarkBrown: 0x1d2130, C_Gold: 0xd9dee8, Skin: 0xb8c0d0 },
  stats: { topSpeed: 44.5, cornerGrip: 50, awareness: 0.92, maxClean: 13 }, scale: 1.1, crest: 'spikes',
};

const opp = (id: string) => OPPONENT_ROSTER[id];

export const RACE_DEFS: readonly RaceDef[] = [
  {
    id: 'race1', layout: 'ridge', theme: 'beach', order: 1, kind: 'tutorial', name: 'First Contact', subtitle: 'Tutorial · Solo Run',
    description: 'Your first taste of the Nebula Sprint circuit. Race alone, learn the controls and cross the finish line — no pressure, no rivals.',
    laps: 2, opponents: [], techReward: 25, styleReward: 0,
  },
  {
    id: 'race2', layout: 'serpent', theme: 'alien', order: 2, kind: 'qualifier', name: 'The Pursuit', subtitle: 'Qualifier · 4 rivals',
    description: 'Four alien racers are already on the grid ahead of you. Overtake them, learn the track and chase down the leader.',
    laps: 3, opponents: [opp('zippit'), opp('skitter'), opp('bloop'), opp('trijax')],
    challenge: { kind: 'overtakes', label: 'Overtake 3 opponents', target: 3 },
    techReward: 50, styleReward: 0,
  },
  {
    id: 'race3', layout: 'serpent-m', theme: 'dusk', order: 3, kind: 'qualifier', name: 'Heavy Metal', subtitle: 'Qualifier · 4 rivals',
    description: 'Grumbol\'s monster truck and Thrum\'s armoured hauler are rolling walls. Find a way around the heavy metal.',
    laps: 3, opponents: [opp('grumbol'), opp('thrum'), opp('zippit'), opp('vexil')],
    challenge: { kind: 'powerups', label: 'Use 2 PowerGate power-ups', target: 2 },
    techReward: 50, styleReward: 0,
  },
  {
    id: 'race4', layout: 'grand', theme: 'night', order: 4, kind: 'qualifier', name: 'Alien Tactics', subtitle: 'Qualifier · 5 rivals',
    description: 'Five different machines and five different racing minds. Read their lines, use your PowerGates and out-think them.',
    laps: 3, opponents: [opp('bloop'), opp('trijax'), opp('skitter'), opp('grumbol'), opp('pogo')],
    challenge: { kind: 'time', label: 'Finish within 1:38', target: 98000 },
    techReward: 50, styleReward: 0,
  },
  {
    id: 'race5', layout: 'grand', theme: 'alien', order: 5, kind: 'qualifier', name: 'Final Qualification', subtitle: 'Qualifier · 5 rivals',
    description: 'The last gate before the champion. The fastest field in the territory, all fighting for the same prize.',
    laps: 3, opponents: [opp('zippit'), opp('grumbol'), opp('skitter'), opp('bloop'), opp('thrum')],
    challenge: { kind: 'time', label: 'Finish within 1:28', target: 88000 },
    techReward: 50, styleReward: 0,
  },
  {
    id: 'race6', layout: 'grand', theme: 'robot', order: 6, kind: 'boss', name: 'Robot Showdown', subtitle: 'Boss Race · R0-Z1K',
    description: 'The Robot Champion R0-Z1K has cheated the start, seeded the track with Pulse Mines and never lost a showdown. Beat him and his territorial crown is yours.',
    laps: 3, opponents: [], boss: BOSS_SPEC, requiredStars: BOSS_STAR_REQUIREMENT,
    techReward: 150, styleReward: 25,
  },
];

export const RACE_BY_ID: Record<RaceId, RaceDef> = Object.fromEntries(RACE_DEFS.map((r) => [r.id, r])) as Record<RaceId, RaceDef>;

/** Training Grounds: a free practice session for testing every power's visuals. Not part of campaign progression — finishing it grants nothing (see applyRaceResult guard). */
export const TRAINING_RACE_ID = 'training';
export const TRAINING_RACE_DEF: RaceDef = {
  id: TRAINING_RACE_ID as RaceId, layout: 'ridge', theme: 'alien', order: 6, kind: 'qualifier', name: 'Training Grounds', subtitle: 'Free practice · test every power',
  description: 'A pressure-free session with four rival target dummies. Tap any power in the training bar to load it into your slot, then fire it exactly as you would in a race. No rewards, no stars — just effects.',
  laps: 99, opponents: [opp('zippit'), opp('skitter'), opp('bloop'), opp('trijax')],
  techReward: 0, styleReward: 0,
};

export const NEXT_TERRITORY_PREVIEW = {
  name: 'Toxic Jungle Territory',
  tagline: 'Next territory · preview',
  description: 'A jungle world of tangled roots and acid rain, ruled by its own champion. Being prepared for a future update.',
};

export const COSMETICS: readonly CosmeticDef[] = [
  // Paint
  { id: 'paint-magenta', slot: 'paint', name: 'Vanguard Magenta', description: 'Marcus\'s original Vanguard-1 paint job.', cost: 0, palette: { paint: 0xe2246b, paintDark: 0x9c0f4a, nose: 0x2de2e6, pods: 0xb6ff3b, stripe: 0xffd23f, glow: 0x2de2e6 } },
  { id: 'paint-solar', slot: 'paint', name: 'Solar Flare', description: 'Hot orange and gold, built to be seen.', cost: 15, palette: { paint: 0xff8a1f, paintDark: 0xb3470a, nose: 0xffd23f, pods: 0xfff1c9, stripe: 0x2b1640, glow: 0xffd23f } },
  { id: 'paint-void', slot: 'paint', name: 'Void Violet', description: 'Deep purple with an electric cyan edge.', cost: 20, palette: { paint: 0x6b2bd6, paintDark: 0x38137a, nose: 0x2de2e6, pods: 0xff3ea5, stripe: 0xb6ff3b, glow: 0x2de2e6 } },
  { id: 'paint-toxic', slot: 'paint', name: 'Toxic Lime', description: 'Glow-in-the-dark lime with black trim.', cost: 25, palette: { paint: 0xb6ff3b, paintDark: 0x2a3a0f, nose: 0x1c1c1c, pods: 0xffd23f, stripe: 0x1c1c1c, glow: 0xb6ff3b } },
  // Driver outfits
  { id: 'outfit-vanguard', slot: 'outfit', name: 'Vanguard Suit', description: 'Marcus\'s standard white and blue racing suit.', cost: 0 },
  { id: 'outfit-midnight', slot: 'outfit', name: 'Midnight Racer', description: 'Midnight-blue suit with cyan piping.', cost: 15, driverPalette: { SciFi_Light: 0xbfe9ff, SciFi_MainDark: 0x0c1730, SciFi_Light_Accent: 0x2de2e6, SciFi_Main: 0x1a3d8f } },
  { id: 'outfit-solar', slot: 'outfit', name: 'Solar Flare Suit', description: 'White and orange, with a golden glow.', cost: 15, driverPalette: { SciFi_Light: 0xfff4dc, SciFi_MainDark: 0x5a2a08, SciFi_Light_Accent: 0xffd23f, SciFi_Main: 0xff8a1f } },
  { id: 'outfit-toxic', slot: 'outfit', name: 'Toxic Suit', description: 'Dark suit with radioactive green accents.', cost: 20, driverPalette: { SciFi_Light: 0xe6ffd0, SciFi_MainDark: 0x14240c, SciFi_Light_Accent: 0xb6ff3b, SciFi_Main: 0x3a7a1f } },
  // Exhaust / volt trails
  { id: 'trail-cyan', slot: 'trail', name: 'Ion Cyan', description: 'The classic blue ion wake.', cost: 0, trail: 0x2de2e6 },
  { id: 'trail-crimson', slot: 'trail', name: 'Crimson Comet', description: 'A blazing red-orange ion trail.', cost: 15, trail: 0xff5a36 },
  { id: 'trail-gold', slot: 'trail', name: 'Solar Gold', description: 'A bright golden ion wake.', cost: 15, trail: 0xffc93c },
  { id: 'trail-violet', slot: 'trail', name: 'Void Violet', description: 'A neon violet ion trail with a pink spark.', cost: 20, trail: 0xc86bff },
];

export const COSMETIC_BY_ID: Record<string, CosmeticDef> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
export const COSMETIC_SLOT_LABEL: Record<CosmeticSlot, string> = { paint: 'Kart paint', outfit: 'Driver outfit', trail: 'Ion trail' };
export const COSMETIC_SLOTS: CosmeticSlot[] = ['paint', 'outfit', 'trail'];
