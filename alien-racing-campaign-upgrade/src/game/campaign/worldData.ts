/**
 * ALIEN RACING — seven-world campaign data.
 *
 * Pure data and types shared by gameplay, AI, UI and tests. Nothing here renders or
 * reads storage, so every rule below is unit-testable in Node.
 *
 * Structure:
 *   STAGE_DEFS[7]  — one per world, each with its own circuit layout, sky theme,
 *                    environmental event, champion (boss), racer reward and races.
 *   RACE_DEFS[]    — every campaign race in global order (6 in Robot Territory where
 *                    the story starts with a solo tutorial, 5 in every other world).
 *   RACERS         — playable racers: Marcus plus the seven champions.
 *
 * Every stage ends with an ELIMINATION race followed by its BOSS race. Beating the
 * boss unlocks that world's champion as a selectable racer with their own machine.
 */

import type { TrackLayoutId } from '../track/trackLayout';
import type { WorldTheme } from '../environment/environment';

// ---------------------------------------------------------------- basic types

export type StageId = 'robot' | 'jungle' | 'volcano' | 'ice' | 'desert' | 'ocean' | 'cosmic';
/** Campaign race ids are stable strings ('race1'.. for Robot Territory, '<stage>q1'.. elsewhere). */
export type RaceId = string;
export type RaceKind = 'tutorial' | 'qualifier' | 'elimination' | 'boss';
export type VehicleKind = 'kart' | 'speedster' | 'monster' | 'bike' | 'truck' | 'hover' | 'trike' | 'boss' | 'mech' | 'star';
export type UpgradeId = 'engine' | 'energy' | 'shield' | 'recovery';
export type CosmeticSlot = 'paint' | 'outfit' | 'trail';
export type CrestKind =
  | 'horns' | 'antennae' | 'spikes' | 'fin' | 'none'
  // champion-only silhouettes
  | 'crown' | 'tentacles' | 'crystal' | 'mandibles' | 'plumes' | 'orbit' | 'visor';

export interface VehiclePalette {
  body: number;
  body2: number;
  accent: number;
  wheel: number;
  glow: number;
}

export interface OpponentStats {
  /** Top speed in world units / second (the player's stock cruise is about 46.8 u/s). */
  topSpeed: number;
  /** Corner speed budget; higher = corners faster. */
  cornerGrip: number;
  /** Chance of spotting an obstacle ahead. */
  awareness: number;
  /** Obstacles avoided cleanly before one deliberate lapse. */
  maxClean: number;
}

/** Body proportions for a driver, applied to the shared skinned rig. */
export interface CharacterBuild {
  /** Head size multiplier (1 = default driver). */
  head?: number;
  /** Torso width/depth multiplier. */
  torso?: number;
  /** Torso height multiplier. */
  height?: number;
  /** Arm length multiplier. */
  arms?: number;
  /** Leg length multiplier. */
  legs?: number;
  /** Whole-body scale on top of the vehicle scale. */
  overall?: number;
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
  /** Alien feature attached to the driver's head / vehicle. */
  crest?: CrestKind;
  /** Body proportions (champions differ in silhouette, not just colour). */
  build?: CharacterBuild;
}

/** Signature abilities. Player racers use theirs once per race; bosses repeat theirs. */
export type SignatureAbilityId =
  | 'earthShockwave' | 'empNova' | 'eggCurse' | 'eruptionSlam' | 'cryoFreeze'
  | 'sandBlind' | 'tidalPull' | 'gravityCollapse';

export interface SignatureAbility {
  id: SignatureAbilityId;
  name: string;
  description: string;
  /** Seconds between repeated boss uses during a boss race. */
  bossCooldown: number;
  /** Radius / range in metres (effect-specific). */
  range: number;
}

export interface StarChallenge {
  kind: 'overtakes' | 'powerups' | 'time' | 'survive';
  label: string;
  /** Target for overtakes / power-ups / survivors, or a time limit in ms for 'time'. */
  target: number;
}

export interface RaceDef {
  id: RaceId;
  /** Global order across the whole campaign (1..N). */
  order: number;
  /** Order inside its own stage (1..6). */
  stageOrder: number;
  stage: StageId;
  kind: RaceKind;
  name: string;
  subtitle: string;
  description: string;
  laps: number;
  opponents: OpponentSpec[];
  boss?: OpponentSpec;
  challenge?: StarChallenge;
  /** Minimum stars needed (stage-local for normal races, cumulative for stage entry). */
  requiredStars?: number;
  techReward: number;
  styleReward: number;
  layout: TrackLayoutId;
  theme: WorldTheme;
  /** The stage's signature environmental event (used by the track event director). */
  event: TrackEventKind;
  /** Elimination races: how many racers must still be running at the end. */
  finalists?: number;
}

export type TrackEventKind = 'meteor' | 'lava' | 'lightning' | 'iceCrack' | 'sandstorm' | 'current' | 'cosmicRift';

export interface TrackEventSpec {
  kind: TrackEventKind;
  name: string;
  description: string;
  /** Telegraphed warning lead time in seconds. */
  warnSeconds: number;
  /** How long the hazard zone stays dangerous. */
  hazardSeconds: number;
  /** Share of speed kept when caught in the hazard. */
  speedKeep: number;
  /** Colour used by the warning beacons, particles and HUD banner. */
  color: number;
}

// ---------------------------------------------------------------- racers

export interface RacerUnlock {
  /** 'start' = available immediately; otherwise the stage whose champion must be beaten. */
  kind: 'start' | 'stage';
  stage?: StageId;
}

export interface RacerDef {
  id: string;
  name: string;
  title: string;
  species: string;
  description: string;
  ability: SignatureAbility;
  unlock: RacerUnlock;
  vehicle: VehicleKind;
  vehicleLabel: string;
  vehicleTagline: string;
  palette: VehiclePalette;
  driverPalette: Record<string, number>;
  crest: CrestKind;
  scale: number;
  build: CharacterBuild;
  /** Accent colour for garage cards and unlock banners. */
  accent: number;
}

export interface StageDef {
  id: StageId;
  order: number;
  /** World name shown on the campaign map ("ROBOT TERRITORY"). */
  name: string;
  /** Circuit name ("Ironworks Loop"). */
  circuit: string;
  tagline: string;
  description: string;
  theme: WorldTheme;
  layout: TrackLayoutId;
  /** Cumulative stars needed BEFORE this stage can be entered (0 for stage 1). */
  starRequirement: number;
  /** Stars needed inside this stage before its boss race unlocks. */
  bossStarRequirement: number;
  champion: OpponentSpec;
  /** Racer unlocked by winning this stage's boss race. */
  rewardRacerId: string;
  /** Shortcut sign label(s) used by the track furniture. */
  shortcut: string;
  event: TrackEventKind;
  accent: number;
  races: RaceDef[];
}

// ---------------------------------------------------------------- signatures

export const SIGNATURE_ABILITIES: Record<SignatureAbilityId, SignatureAbility> = {
  earthShockwave: {
    id: 'earthShockwave', name: 'Earth Shockwave', range: 24, bossCooldown: 99,
    description: 'Once per race, slam the track and blow every nearby rival sideways with a shockwave.',
  },
  empNova: {
    id: 'empNova', name: 'EMP Nova', range: 30, bossCooldown: 12,
    description: 'Once per race, fire an electromagnetic pulse that fries nearby rivals: shields, held powers and speed.',
  },
  eggCurse: {
    id: 'eggCurse', name: 'Brood Curse', range: 45, bossCooldown: 11,
    description: 'Once per race, hurl an Alien Egg at the nearest rival and reverse their steering when it hatches.',
  },
  eruptionSlam: {
    id: 'eruptionSlam', name: 'Eruption Slam', range: 28, bossCooldown: 10,
    description: 'Once per race, erupt the road under nearby rivals, launching them and burning their speed.',
  },
  cryoFreeze: {
    id: 'cryoFreeze', name: 'Cryo Freeze', range: 40, bossCooldown: 9,
    description: 'Once per race, freeze the rivals ahead so their controls go heavy and their speed drops.',
  },
  sandBlind: {
    id: 'sandBlind', name: 'Sand Blind', range: 46, bossCooldown: 10,
    description: 'Once per race, blind every rival in range with a sand burst that scrambles their steering.',
  },
  tidalPull: {
    id: 'tidalPull', name: 'Tidal Pull', range: 34, bossCooldown: 10,
    description: 'Once per race, open a crushing current that drags nearby rivals backwards along the track.',
  },
  gravityCollapse: {
    id: 'gravityCollapse', name: 'Gravity Collapse', range: 44, bossCooldown: 11,
    description: 'Once per race, collapse gravity around the rivals ahead and slam them back to the road.',
  },
};

// ---------------------------------------------------------------- shared palette helper

const palette = (body: number, body2: number, accent: number, wheel: number, glow: number): VehiclePalette => ({ body, body2, accent, wheel, glow });

/** Builds a driver palette from four key colours (the skinned rig's palette keys). */
function driverPalette(skin: number, suit: number, trim: number, dark: number): Record<string, number> {
  return {
    LightBrown: skin, Skin: skin, Skin_Darker: skin, White: suit, Red_Dark: dark,
    Eyebrows: dark, Hair: dark, LightBlue: dark,
    // Robot / suit palettes used by the shared rig:
    K_Blue: suit, K_Metal: trim, K_Beige: trim, K_Metal_Dark: dark, K_Skin: skin, K_DarkBrown: dark, C_Gold: trim,
    SciFi_Light: trim, SciFi_Main: suit, SciFi_MainDark: dark, SciFi_Light_Accent: trim,
  };
}

// ---------------------------------------------------------------- travelling rivals (Robot Territory roster, reused)

const VEXIL: OpponentSpec = {
  id: 'vexil', name: 'VEXIL', species: 'Crystal Cantor', personality: 'Precise alien', vehicle: 'kart', vehicleLabel: 'Crystal Sprint Kart',
  description: 'A crystalline alien who hums in harmony with his engine. Smooth, calm and relentless.',
  strength: 'Very precise, consistent laps', weakness: 'Rarely takes risks',
  palette: palette(0x6bd9ff, 0x1f4a8a, 0xff6bd9, 0x141a30, 0x8df0ff),
  driverPalette: driverPalette(0x8de6ff, 0xffffff, 0xff6bd9, 0x10203e),
  stats: { topSpeed: 44.7, cornerGrip: 51, awareness: 0.94, maxClean: 15 }, scale: 0.97, crest: 'none',
};

const GRUMBOL: OpponentSpec = {
  id: 'grumbol', name: 'GRUMBOL', species: 'Crag Titan', personality: 'Heavy alien', vehicle: 'monster', vehicleLabel: 'Monster Truck',
  description: 'A living landslide in a monster truck. Grumbol does not swerve for anyone.',
  strength: 'Enormous grip and road presence; hard to overtake', weakness: 'Slow to build speed',
  palette: palette(0xb5651d, 0x5c3a21, 0xffd23f, 0x22160f, 0xff8a2b),
  driverPalette: driverPalette(0xc98a44, 0xf4ead2, 0xffd23f, 0x2a1508),
  stats: { topSpeed: 43.5, cornerGrip: 50, awareness: 0.93, maxClean: 17 }, scale: 1.35, crest: 'horns',
  build: { torso: 1.24, height: 0.92, head: 1.1, arms: 1.15 },
};

const THRUM: OpponentSpec = {
  id: 'thrum', name: 'THRUM', species: 'Hive Drummer', personality: 'Armoured alien', vehicle: 'truck', vehicleLabel: 'Alien Racing Truck',
  description: 'Thrum drives a six-wheeled cargo hauler the Hive built for war and adapted for racing.',
  strength: 'Stable, strong and steady at every corner', weakness: 'Mid-pack pace',
  palette: palette(0xd8413b, 0x3a2a2a, 0xffd23f, 0x1a1414, 0xffd23f),
  driverPalette: driverPalette(0xd8a06b, 0xffe0a8, 0xffd23f, 0x3a2a1a),
  stats: { topSpeed: 43.8, cornerGrip: 54, awareness: 0.98, maxClean: 18 }, scale: 1.28, crest: 'spikes',
  build: { torso: 1.18, height: 1.02 },
};

const SKITTER: OpponentSpec = {
  id: 'skitter', name: 'SKITTER', species: 'Mantis Scout', personality: 'Agile alien', vehicle: 'bike', vehicleLabel: 'Alien Motorcycle',
  description: 'Four arms, two wheels and a reflex speed that borders on cheating.',
  strength: 'Razor-sharp cornering', weakness: 'Lightweight; loses speed when bumped',
  palette: palette(0x27d6c4, 0x123a4a, 0xff7a1f, 0x101820, 0x8dfff5),
  driverPalette: driverPalette(0x27d6c4, 0xffffff, 0xff7a1f, 0x04262c),
  stats: { topSpeed: 43.3, cornerGrip: 58, awareness: 0.9, maxClean: 14 }, scale: 0.92, crest: 'mandibles',
  build: { arms: 1.2, legs: 0.94, head: 0.92 },
};

const BLOOP: OpponentSpec = {
  id: 'bloop', name: 'BLOOP', species: 'Urel Hovermind', personality: 'Tactical alien', vehicle: 'hover', vehicleLabel: 'Compact Hover Vehicle',
  description: 'Bloop has never touched a road. He floats, thinks and picks the line you least expect.',
  strength: 'Tough to read and unaffected by rough ground', weakness: 'Average top speed',
  palette: palette(0x9d6bff, 0x3b1f7a, 0x2de2e6, 0x1a1030, 0x2de2e6),
  driverPalette: driverPalette(0x9d6bff, 0xeaf0ff, 0x2de2e6, 0x1b0f3a),
  stats: { topSpeed: 44.2, cornerGrip: 51, awareness: 0.97, maxClean: 15 }, scale: 0.95, crest: 'antennae',
  build: { head: 1.28, torso: 0.9, height: 0.88 },
};

const ZIPPIT: OpponentSpec = {
  id: 'zippit', name: 'ZIPPIT', species: 'Nektar Sprite', personality: 'Speed alien', vehicle: 'speedster', vehicleLabel: 'Lightweight Speedster',
  description: 'A hyperactive sprite who lives for the launch. If he gets a clean start, he is gone.',
  strength: 'Huge acceleration and a very high top speed', weakness: 'Twitchy in tight corners',
  palette: palette(0x9be22b, 0x1ba8a0, 0xff3ea5, 0x1c1530, 0xd7ff38),
  driverPalette: driverPalette(0x7ed957, 0xffffff, 0xff3ea5, 0x234d12),
  stats: { topSpeed: 45.4, cornerGrip: 44, awareness: 0.95, maxClean: 16 }, scale: 0.9, crest: 'antennae',
  build: { height: 0.86, torso: 0.88, legs: 0.96 },
};

const TRIJAX: OpponentSpec = {
  id: 'trijax', name: 'TRI-JAX', species: 'Rotor Trickster', personality: 'Unpredictable alien', vehicle: 'trike', vehicleLabel: 'Three-Wheeled Special',
  description: 'Three wheels, two different lines and a grin that says he is about to do something silly.',
  strength: 'Changes line constantly; hard to plan around', weakness: 'Inconsistent pace',
  palette: palette(0xffb52e, 0x7a3a1a, 0x8dffb0, 0x1d1420, 0xffe04a),
  driverPalette: driverPalette(0xe0a05a, 0xfff6dd, 0x8dffb0, 0x3a2410),
  stats: { topSpeed: 44.4, cornerGrip: 49, awareness: 0.9, maxClean: 12 }, scale: 0.94, crest: 'fin',
  build: { arms: 1.1, head: 1.05 },
};

const POGO: OpponentSpec = {
  id: 'pogo', name: 'POGO', species: 'Spore Jumper', personality: 'Bouncy alien', vehicle: 'kart', vehicleLabel: 'Bubble Pod Kart',
  description: 'A tiny alien in an oversized helmet who bounces through the pack with infectious enthusiasm.',
  strength: 'Surprisingly quick off the line', weakness: 'Easily startled in traffic',
  palette: palette(0xff6bd9, 0x7a1f5a, 0xd7ff38, 0x1c1020, 0xff8ae6),
  driverPalette: driverPalette(0xff8ae6, 0xffffff, 0xd7ff38, 0x3a0f2c),
  stats: { topSpeed: 44.0, cornerGrip: 53, awareness: 0.88, maxClean: 12 }, scale: 0.85, crest: 'antennae',
  build: { head: 1.45, height: 0.8, torso: 1.05, legs: 0.82 },
};

// ---------------------------------------------------------------- world rivals (two new per world)

const KLANK: OpponentSpec = {
  id: 'klank9', name: 'KLANK-9', species: 'Scrap Sorter', personality: 'Grumpy industrial', vehicle: 'trike', vehicleLabel: 'Scrap Trike',
  description: 'A recycling droid that welds spare parts onto itself mid-race. Every lap it looks worse and drives better.',
  strength: 'Bullet-proof through contact', weakness: 'Slow to change direction',
  palette: palette(0x8f9bb0, 0x353b48, 0xffc02e, 0x16181f, 0xffc02e),
  driverPalette: driverPalette(0xadb5c6, 0x8f9bb0, 0xffc02e, 0x1d2130),
  stats: { topSpeed: 44.3, cornerGrip: 47, awareness: 0.91, maxClean: 15 }, scale: 1.06, crest: 'mandibles',
  build: { torso: 1.14, arms: 1.2, head: 0.92 },
};

const BOLTRIX: OpponentSpec = {
  id: 'boltrix', name: 'BOLTRIX', species: 'Welding Drone', personality: 'Spark-happy alien', vehicle: 'hover', vehicleLabel: 'Spark Hover',
  description: 'A welding drone that never lifts its visor. Leaves a trail of hot sparks wherever it floats.',
  strength: 'Hovers over rough ground and kerbs', weakness: 'Fragile when hit',
  palette: palette(0xffa02e, 0x4a2210, 0x2de2e6, 0x1a1410, 0x59f3ff),
  driverPalette: driverPalette(0xffc98a, 0x4a2210, 0x59f3ff, 0x2a1409),
  stats: { topSpeed: 44.9, cornerGrip: 50, awareness: 0.95, maxClean: 13 }, scale: 0.93, crest: 'visor',
  build: { head: 1.15, torso: 0.92 },
};

const SPORRA: OpponentSpec = {
  id: 'sporra', name: 'SPORRA', species: 'Spore Hunter', personality: 'Patient predator', vehicle: 'bike', vehicleLabel: 'Pollen Bike',
  description: 'She tracks rivals by their engine heat and strikes on the exit of every corner.',
  strength: 'Explosive corner exits', weakness: 'Struggles in long straights',
  palette: palette(0x5be08a, 0x1c3a24, 0xb6ff3b, 0x101a12, 0xd7ff38),
  driverPalette: driverPalette(0x5be08a, 0xeaffd8, 0xb6ff3b, 0x1c3a24),
  stats: { topSpeed: 44.1, cornerGrip: 57, awareness: 0.92, maxClean: 14 }, scale: 0.91, crest: 'plumes',
  build: { head: 1.2, legs: 1.1, torso: 0.94 },
};

const LASHVINE: OpponentSpec = {
  id: 'lashvine', name: 'LASHVINE', species: 'Vine Brute', personality: 'Territorial alien', vehicle: 'monster', vehicleLabel: 'Root Crawler',
  description: 'A walking thicket that grew itself a chassis. It lassos rivals with vines when they try to pass.',
  strength: 'Huge grip and road presence', weakness: 'Very slow to accelerate',
  palette: palette(0x3f8f4a, 0x1d3a1f, 0xa4ff5a, 0x121a12, 0xa4ff5a),
  driverPalette: driverPalette(0x4f9a56, 0xdbffcc, 0xa4ff5a, 0x1d3a1f),
  stats: { topSpeed: 43.4, cornerGrip: 52, awareness: 0.94, maxClean: 17 }, scale: 1.4, crest: 'tentacles',
  build: { torso: 1.3, height: 0.9, arms: 1.3 },
};

const CINDRAX: OpponentSpec = {
  id: 'cindrax', name: 'CINDRAX', species: 'Ash Treader', personality: 'Volcanic alien', vehicle: 'speedster', vehicleLabel: 'Ember Speeder',
  description: 'Born in a lava tube, Cindrax races as if the ground is always about to open up.',
  strength: 'Highest top speed in the volcanic world', weakness: 'Wild in slow corners',
  palette: palette(0xff5a1f, 0x3a1208, 0xffd23f, 0x1a0d08, 0xffb02e),
  driverPalette: driverPalette(0xff8a4a, 0x2a1208, 0xffd23f, 0x3a1208),
  stats: { topSpeed: 45.6, cornerGrip: 45, awareness: 0.93, maxClean: 15 }, scale: 0.92, crest: 'horns',
  build: { head: 0.94, arms: 1.08 },
};

const FUMAREL: OpponentSpec = {
  id: 'fumarel', name: 'FUMAREL', species: 'Smoke Priest', personality: 'Mystic alien', vehicle: 'trike', vehicleLabel: 'Censer Trike',
  description: 'Fumarel burns incense that hides the racing line behind him. Following him is a gamble.',
  strength: 'Impossible to read on corner entries', weakness: 'Low grip when braking',
  palette: palette(0x8a5ad8, 0x2a1a3a, 0xff9a2e, 0x141018, 0xc08aff),
  driverPalette: driverPalette(0xb08ae0, 0x2a1a3a, 0xff9a2e, 0x1c1226),
  stats: { topSpeed: 44.0, cornerGrip: 51, awareness: 0.96, maxClean: 16 }, scale: 0.96, crest: 'plumes',
  build: { height: 1.08, torso: 0.94 },
};

const SKIVVA: OpponentSpec = {
  id: 'skivva', name: 'SKIVVA', species: 'Rime Skater', personality: 'Ice-cold alien', vehicle: 'bike', vehicleLabel: 'Frost Bike',
  description: 'Skivva never brakes. She simply chooses a smaller radius than physics should allow.',
  strength: 'Cornering grip nobody else can match', weakness: 'Loses top speed on straights',
  palette: palette(0x9fe8ff, 0x1c3a52, 0xffffff, 0x101a22, 0xd7f7ff),
  driverPalette: driverPalette(0x9fe8ff, 0xffffff, 0x8df0ff, 0x1c3a52),
  stats: { topSpeed: 43.6, cornerGrip: 60, awareness: 0.93, maxClean: 14 }, scale: 0.9, crest: 'crystal',
  build: { head: 1.1, legs: 1.14, torso: 0.9 },
};

const HOARL: OpponentSpec = {
  id: 'hoarl', name: 'HOARL', species: 'Rime Bulwark', personality: 'Immovable alien', vehicle: 'truck', vehicleLabel: 'Icebreaker Hauler',
  description: 'A glacier with an engine. Hoarl plows through obstacles that stop everyone else.',
  strength: 'Ignores track obstacles', weakness: 'Slow and wide in the tunnels',
  palette: palette(0xdff4ff, 0x3a6a8a, 0x2de2e6, 0x18242c, 0x8df0ff),
  driverPalette: driverPalette(0xdff4ff, 0x3a6a8a, 0x2de2e6, 0x1a2c38),
  stats: { topSpeed: 43.7, cornerGrip: 55, awareness: 0.97, maxClean: 18 }, scale: 1.3, crest: 'crown',
  build: { torso: 1.28, height: 1.04, arms: 1.18 },
};

const SIRRAC: OpponentSpec = {
  id: 'sirrac', name: 'SIRRAC', species: 'Dune Raider', personality: 'Reckless alien', vehicle: 'trike', vehicleLabel: 'Sand Trike',
  description: 'Rides the dunes sideways and dares anyone to follow his line.',
  strength: 'Unbelievable in loose sand', weakness: 'Snaps over the kerbs',
  palette: palette(0xe8c05a, 0x6a4a1a, 0xff6b3a, 0x1f1810, 0xffd98a),
  driverPalette: driverPalette(0xe8c05a, 0xfff1cf, 0xff6b3a, 0x3a2a12),
  stats: { topSpeed: 44.6, cornerGrip: 50, awareness: 0.9, maxClean: 13 }, scale: 0.95, crest: 'horns',
  build: { arms: 1.12, head: 1.02 },
};

const GAZEROTH: OpponentSpec = {
  id: 'gazeroth', name: 'GAZEROTH', species: 'Storm Oracle', personality: 'Uncanny alien', vehicle: 'hover', vehicleLabel: 'Mirage Hover',
  description: 'Gazeroth hovers above the sand, reading the race two corners ahead of everyone else.',
  strength: 'Best awareness in the desert', weakness: 'Lacks straight-line punch',
  palette: palette(0xc8a6ff, 0x3a2a5a, 0xffe04a, 0x1a1424, 0xe0c8ff),
  driverPalette: driverPalette(0xc8a6ff, 0x2a1f3a, 0xffe04a, 0x1a1424),
  stats: { topSpeed: 43.9, cornerGrip: 53, awareness: 0.99, maxClean: 19 }, scale: 0.94, crest: 'orbit',
  build: { head: 1.3, height: 1.06, torso: 0.86 },
};

const CURRAK: OpponentSpec = {
  id: 'currak', name: 'CURRAK', species: 'Tide Lancer', personality: 'Graceful alien', vehicle: 'hover', vehicleLabel: 'Current Rider',
  description: 'Surfs the pressure currents of the trench and cuts through turns like water.',
  strength: 'Carries huge speed through flowing corners', weakness: 'Struggles to stop',
  palette: palette(0x2ea8ff, 0x103a5a, 0x7dfff0, 0x0e1a24, 0x7dfff0),
  driverPalette: driverPalette(0x2ea8ff, 0xe0f7ff, 0x7dfff0, 0x103a5a),
  stats: { topSpeed: 44.8, cornerGrip: 54, awareness: 0.95, maxClean: 15 }, scale: 0.93, crest: 'fin',
  build: { arms: 1.16, legs: 1.06, torso: 0.92 },
};

const ABYSSEEL: OpponentSpec = {
  id: 'abysseel', name: 'ABYSSEEL', species: 'Trench Lurker', personality: 'Silent alien', vehicle: 'monster', vehicleLabel: 'Pressure Crawler',
  description: 'Something with too many joints and a chassis built from a sunken hauler.',
  strength: 'Heavy, planted and hard to move', weakness: 'Wide turning circle',
  palette: palette(0x1f8a8a, 0x0e2a3a, 0x8dffb0, 0x0e1418, 0x8dffb0),
  driverPalette: driverPalette(0x1f8a8a, 0xd8fff0, 0x8dffb0, 0x0e2a3a),
  stats: { topSpeed: 43.5, cornerGrip: 51, awareness: 0.93, maxClean: 17 }, scale: 1.38, crest: 'tentacles',
  build: { torso: 1.26, arms: 1.35, head: 1.1 },
};

const NOVARI: OpponentSpec = {
  id: 'novari', name: 'NOVARI', species: 'Comet Herald', personality: 'Blazing alien', vehicle: 'speedster', vehicleLabel: 'Comet Sled',
  description: 'Novari races with a live comet core in the boot. Every lap is a launch.',
  strength: 'Fastest machine on the station ring', weakness: 'Brakes like a comet too',
  palette: palette(0xffe04a, 0x3a2a6a, 0x59f3ff, 0x12101e, 0xfff08a),
  driverPalette: driverPalette(0xffe04a, 0xfff8d8, 0x59f3ff, 0x2a1f4a),
  stats: { topSpeed: 45.9, cornerGrip: 46, awareness: 0.94, maxClean: 14 }, scale: 0.91, crest: 'plumes',
  build: { height: 0.92, legs: 1.05, head: 0.96 },
};

const QUASARION: OpponentSpec = {
  id: 'quasarion', name: 'QUASARION', species: 'Rift Colossus', personality: 'Cosmic titan', vehicle: 'truck', vehicleLabel: 'Rift Hauler',
  description: 'A colossus that tows a folded piece of space behind it, bending the road as it passes.',
  strength: 'Massive presence, never rattled', weakness: 'Needs room to turn',
  palette: palette(0x9a5aff, 0x22103a, 0xff6bd9, 0x120c1c, 0xc8a6ff),
  driverPalette: driverPalette(0x9a5aff, 0xf0e0ff, 0xff6bd9, 0x22103a),
  stats: { topSpeed: 44.2, cornerGrip: 56, awareness: 0.98, maxClean: 18 }, scale: 1.32, crest: 'crystal',
  build: { torso: 1.3, height: 1.08, arms: 1.2 },
};

// ---------------------------------------------------------------- champions (stage bosses)

const CHAMPION_ROBOT: OpponentSpec = {
  id: 'r0-z1k', name: 'R0-Z1K', species: 'Robot Champion', personality: 'Boss', vehicle: 'mech', vehicleLabel: 'Champion Battle Machine',
  description: 'The undefeated champion of Robot Territory. A stolen Shield Core and an endless supply of Pulse Mines make him the most dangerous racer on the planet.',
  strength: 'Cheats the start with a Volt Surge and scatters Pulse Mines', weakness: 'His machine is heavy and slow to recover after a hit',
  palette: palette(0x8b93a8, 0x2a2f45, 0xff2438, 0x16181f, 0xff4054),
  driverPalette: driverPalette(0xadb5c6, 0x8b93a8, 0xd9dee8, 0x1d2130),
  stats: { topSpeed: 44.5, cornerGrip: 50, awareness: 0.92, maxClean: 13 }, scale: 1.12, crest: 'spikes',
  build: { torso: 1.18, arms: 1.1, head: 0.96 },
};

const CHAMPION_JUNGLE: OpponentSpec = {
  id: 'vesper-bloom', name: 'VESPER BLOOM', species: 'Verdant Broodmother', personality: 'Boss', vehicle: 'hover', vehicleLabel: 'Brood Blossom',
  description: 'The mother of the jungle canopy. She carries a nest of eggs in her hover cradle and throws them at anyone who takes the lead.',
  strength: 'Alien Eggs reverse a rival\'s steering for a whole corner', weakness: 'Her cradle is slow out of hairpins',
  palette: palette(0x7cff6b, 0x1e4a2a, 0xff4fd8, 0x121a14, 0xd7ff38),
  driverPalette: driverPalette(0x7cff6b, 0x1e4a2a, 0xff4fd8, 0x1e4a2a),
  stats: { topSpeed: 44.6, cornerGrip: 53, awareness: 0.95, maxClean: 15 }, scale: 1.16, crest: 'tentacles',
  build: { head: 1.3, torso: 0.92, arms: 1.25, legs: 1.1 },
};

const CHAMPION_VOLCANO: OpponentSpec = {
  id: 'magmara', name: 'MAGMARA', species: 'Caldera Tyrant', personality: 'Boss', vehicle: 'truck', vehicleLabel: 'Magma Furnace Hauler',
  description: 'A molten tyrant who cracks open the road behind her. The longer a race runs, the hotter her trail burns.',
  strength: 'Eruption Slam launches anyone within three kart lengths', weakness: 'Cooling vents make her slow for a moment after each eruption',
  palette: palette(0xff3b1f, 0x2a0d06, 0xffc02e, 0x1a0a06, 0xff7a2e),
  driverPalette: driverPalette(0xff6b2e, 0x2a0d06, 0xffc02e, 0x2a0d06),
  stats: { topSpeed: 44.4, cornerGrip: 52, awareness: 0.94, maxClean: 16 }, scale: 1.34, crest: 'horns',
  build: { torso: 1.3, height: 1.04, arms: 1.2 },
};

const CHAMPION_ICE: OpponentSpec = {
  id: 'frostmaw-krell', name: 'FROSTMAW KRELL', species: 'Glacier Warden', personality: 'Boss', vehicle: 'monster', vehicleLabel: 'Glacier Maw',
  description: 'Krell has never lost a race on ice. He freezes the line ahead of him and drives it like a personal highway.',
  strength: 'Cryo Freeze slows every rival ahead of him', weakness: 'His thaw takes a moment, leaving his flanks open',
  palette: palette(0x8df0ff, 0x1c3a52, 0xffffff, 0x101a22, 0xd7f7ff),
  driverPalette: driverPalette(0x8df0ff, 0x1c3a52, 0xffffff, 0x1c3a52),
  stats: { topSpeed: 44.1, cornerGrip: 56, awareness: 0.95, maxClean: 17 }, scale: 1.38, crest: 'crown',
  build: { torso: 1.34, height: 1.02, arms: 1.24, head: 1.06 },
};

const CHAMPION_DESERT: OpponentSpec = {
  id: 'duneka-rai', name: 'DUNEKA RAI', species: 'Sandstorm Sultan', personality: 'Boss', vehicle: 'speedster', vehicleLabel: 'Mirage Blade',
  description: 'A desert warlord in a blade-thin speeder. He hides in the sandstorm he creates and reappears ahead of you.',
  strength: 'Sand Blind scrambles rival steering', weakness: 'Light machine: contact upsets him badly',
  palette: palette(0xffd98a, 0x6a4a1a, 0xff6b3a, 0x1f1810, 0xfff1cf),
  driverPalette: driverPalette(0xffd98a, 0x6a4a1a, 0xff6b3a, 0x6a4a1a),
  stats: { topSpeed: 45.2, cornerGrip: 48, awareness: 0.96, maxClean: 14 }, scale: 0.98, crest: 'plumes',
  build: { height: 1.1, torso: 0.9, arms: 1.14 },
};

const CHAMPION_OCEAN: OpponentSpec = {
  id: 'nerida-abyss', name: 'NERIDA ABYSS', species: 'Trench Sovereign', personality: 'Boss', vehicle: 'bike', vehicleLabel: 'Abyss Lance',
  description: 'Sovereign of the trench. She rides a pressure lance and drags rivals back into the deep with her tidal pull.',
  strength: 'Tidal Pull hauls rivals backwards along the track', weakness: 'Fragile when caught in contact',
  palette: palette(0x59f3ff, 0x0e2a3a, 0xff4fd8, 0x0e1418, 0x9dffff),
  driverPalette: driverPalette(0x59f3ff, 0x0e2a3a, 0xff4fd8, 0x0e2a3a),
  stats: { topSpeed: 44.9, cornerGrip: 55, awareness: 0.96, maxClean: 15 }, scale: 0.94, crest: 'fin',
  build: { head: 1.18, legs: 1.12, torso: 0.9 },
};

const CHAMPION_COSMIC: OpponentSpec = {
  id: 'astra-vorn', name: 'ASTRA VORN', species: 'Cosmic Overlord', personality: 'Boss', vehicle: 'star', vehicleLabel: 'Sovereign Star-Frame',
  description: 'The undefeated overlord of the Cosmic Frontier. He bends gravity itself and has never finished second.',
  strength: 'Gravity Collapse slams every rival ahead of him', weakness: 'His star-frame needs a long straight to recharge',
  palette: palette(0xffd23f, 0x2a1a5a, 0xff4fd8, 0x120c1c, 0xfff08a),
  driverPalette: driverPalette(0xffd23f, 0x2a1a5a, 0xff4fd8, 0x2a1a5a),
  stats: { topSpeed: 45.4, cornerGrip: 54, awareness: 0.98, maxClean: 17 }, scale: 1.2, crest: 'orbit',
  build: { height: 1.16, torso: 1.1, head: 1.08, arms: 1.12 },
};

export const CHAMPIONS: Record<StageId, OpponentSpec> = {
  robot: CHAMPION_ROBOT,
  jungle: CHAMPION_JUNGLE,
  volcano: CHAMPION_VOLCANO,
  ice: CHAMPION_ICE,
  desert: CHAMPION_DESERT,
  ocean: CHAMPION_OCEAN,
  cosmic: CHAMPION_COSMIC,
};

// ---------------------------------------------------------------- playable racers

export const RACERS: readonly RacerDef[] = [
  {
    id: 'hero', name: 'Marcus Vale', title: 'Earth Racer', species: 'Human',
    description: 'A street racer from Earth driving Vanguard-1, the kart he built himself. Balanced, reliable and quick out of trouble.',
    ability: SIGNATURE_ABILITIES.earthShockwave, unlock: { kind: 'start' },
    vehicle: 'kart', vehicleLabel: 'Vanguard-1', vehicleTagline: 'Hand-built Earth kart: balanced and forgiving.',
    palette: palette(0xe2246b, 0x9c0f4a, 0x2de2e6, 0x1c1530, 0x2de2e6),
    driverPalette: driverPalette(0xf0c49b, 0xeef4ff, 0x2de2e6, 0x1a2340),
    crest: 'none', scale: 1, build: {}, accent: 0x2de2e6,
  },
  {
    id: 'robot', name: 'R0-Z1K', title: 'Robot Champion', species: 'Battle Droid',
    description: 'The fallen champion of Robot Territory, now racing under your colours in his armoured battle machine.',
    ability: SIGNATURE_ABILITIES.empNova, unlock: { kind: 'stage', stage: 'robot' },
    vehicle: 'mech', vehicleLabel: 'Champion Battle Machine', vehicleTagline: 'Armoured mech-cart with a stolen Shield Core.',
    palette: CHAMPION_ROBOT.palette, driverPalette: CHAMPION_ROBOT.driverPalette,
    crest: 'spikes', scale: 1.12, build: CHAMPION_ROBOT.build!, accent: 0xff4054,
  },
  {
    id: 'jungle', name: 'VESPER BLOOM', title: 'Verdant Broodmother', species: 'Brood Alien',
    description: 'Mother of the jungle canopy. Her hover cradle carries a nest of eggs, and she knows exactly when to throw one.',
    ability: SIGNATURE_ABILITIES.eggCurse, unlock: { kind: 'stage', stage: 'jungle' },
    vehicle: 'hover', vehicleLabel: 'Brood Blossom', vehicleTagline: 'Living hover cradle with an egg nest.',
    palette: CHAMPION_JUNGLE.palette, driverPalette: CHAMPION_JUNGLE.driverPalette,
    crest: 'tentacles', scale: 1.16, build: CHAMPION_JUNGLE.build!, accent: 0x7cff6b,
  },
  {
    id: 'volcano', name: 'MAGMARA', title: 'Caldera Tyrant', species: 'Magma Alien',
    description: 'A molten tyrant who cracks the road open behind her. Nothing on the volcanic world is hotter.',
    ability: SIGNATURE_ABILITIES.eruptionSlam, unlock: { kind: 'stage', stage: 'volcano' },
    vehicle: 'truck', vehicleLabel: 'Magma Furnace Hauler', vehicleTagline: 'Furnace hauler with vent stacks and a magma core.',
    palette: CHAMPION_VOLCANO.palette, driverPalette: CHAMPION_VOLCANO.driverPalette,
    crest: 'horns', scale: 1.34, build: CHAMPION_VOLCANO.build!, accent: 0xff7a2e,
  },
  {
    id: 'ice', name: 'FROSTMAW KRELL', title: 'Glacier Warden', species: 'Rime Alien',
    description: 'The warden of the frozen world. He freezes the racing line ahead of him and owns it.',
    ability: SIGNATURE_ABILITIES.cryoFreeze, unlock: { kind: 'stage', stage: 'ice' },
    vehicle: 'monster', vehicleLabel: 'Glacier Maw', vehicleTagline: 'Ice-plated monster truck with snow treads.',
    palette: CHAMPION_ICE.palette, driverPalette: CHAMPION_ICE.driverPalette,
    crest: 'crown', scale: 1.38, build: CHAMPION_ICE.build!, accent: 0x8df0ff,
  },
  {
    id: 'desert', name: 'DUNEKA RAI', title: 'Sandstorm Sultan', species: 'Dune Alien',
    description: 'A desert warlord in a blade-thin speeder. He races inside his own sandstorm.',
    ability: SIGNATURE_ABILITIES.sandBlind, unlock: { kind: 'stage', stage: 'desert' },
    vehicle: 'speedster', vehicleLabel: 'Mirage Blade', vehicleTagline: 'Blade-thin desert speeder with sail fins.',
    palette: CHAMPION_DESERT.palette, driverPalette: CHAMPION_DESERT.driverPalette,
    crest: 'plumes', scale: 0.98, build: CHAMPION_DESERT.build!, accent: 0xffd98a,
  },
  {
    id: 'ocean', name: 'NERIDA ABYSS', title: 'Trench Sovereign', species: 'Abyss Alien',
    description: 'Sovereign of the trench. She rides a pressure lance and drags rivals back into the deep.',
    ability: SIGNATURE_ABILITIES.tidalPull, unlock: { kind: 'stage', stage: 'ocean' },
    vehicle: 'bike', vehicleLabel: 'Abyss Lance', vehicleTagline: 'Pressure-lance bike with fin canopy.',
    palette: CHAMPION_OCEAN.palette, driverPalette: CHAMPION_OCEAN.driverPalette,
    crest: 'fin', scale: 0.94, build: CHAMPION_OCEAN.build!, accent: 0x59f3ff,
  },
  {
    id: 'cosmic', name: 'ASTRA VORN', title: 'Cosmic Overlord', species: 'Cosmic Alien',
    description: 'The undefeated overlord of the Cosmic Frontier. He bends gravity and has never finished second.',
    ability: SIGNATURE_ABILITIES.gravityCollapse, unlock: { kind: 'stage', stage: 'cosmic' },
    vehicle: 'star', vehicleLabel: 'Sovereign Star-Frame', vehicleTagline: 'Gravity-bending star-frame with an orbiting halo.',
    palette: CHAMPION_COSMIC.palette, driverPalette: CHAMPION_COSMIC.driverPalette,
    crest: 'orbit', scale: 1.2, build: CHAMPION_COSMIC.build!, accent: 0xffd23f,
  },
];

export const RACER_BY_ID: Record<string, RacerDef> = Object.fromEntries(RACERS.map((r) => [r.id, r]));
export const CHAMPION_RACER_IDS: readonly string[] = ['robot', 'jungle', 'volcano', 'ice', 'desert', 'ocean', 'cosmic'];

// ---------------------------------------------------------------- world events

export const WORLD_EVENTS: Record<TrackEventKind, TrackEventSpec> = {
  meteor: { kind: 'meteor', name: 'Meteor Shower', description: 'Burning rocks streak down onto marked track zones. Warning beacons light up two seconds before each impact.', warnSeconds: 2, hazardSeconds: 2.2, speedKeep: 0.62, color: 0xffa02e },
  lava: { kind: 'lava', name: 'Lava Eruption', description: 'Magma bursts through vents beside the racing line, leaving glowing pools across one lane.', warnSeconds: 1.8, hazardSeconds: 2.6, speedKeep: 0.55, color: 0xff4a1f },
  lightning: { kind: 'lightning', name: 'Electric Storm', description: 'Lightning strikes the industrial gantries, electrifying one side of the road for a few seconds.', warnSeconds: 1.6, hazardSeconds: 2.0, speedKeep: 0.68, color: 0x9ad8ff },
  iceCrack: { kind: 'iceCrack', name: 'Cracking Ice', description: 'Ice sheets crack open ahead of the pack, leaving a jagged hole you have to steer around.', warnSeconds: 1.8, hazardSeconds: 2.4, speedKeep: 0.6, color: 0x8df0ff },
  sandstorm: { kind: 'sandstorm', name: 'Sandstorm', description: 'A wall of sand rolls across the canyon: visibility drops and the far side of the road goes soft.', warnSeconds: 2.2, hazardSeconds: 3.0, speedKeep: 0.7, color: 0xe8c05a },
  current: { kind: 'current', name: 'Pressure Current', description: 'A cross-current sweeps the trench, shoving karts towards the outside wall.', warnSeconds: 1.6, hazardSeconds: 2.4, speedKeep: 0.72, color: 0x59f3ff },
  cosmicRift: { kind: 'cosmicRift', name: 'Cosmic Rift', description: 'A tear in space opens over the station ring and drags anything near it off line.', warnSeconds: 2.0, hazardSeconds: 2.2, speedKeep: 0.66, color: 0xc8a6ff },
};

// ---------------------------------------------------------------- stages and races

export const STAGE_ORDER: readonly StageId[] = ['robot', 'jungle', 'volcano', 'ice', 'desert', 'ocean', 'cosmic'];

interface StageBlueprint {
  id: StageId;
  name: string;
  circuit: string;
  tagline: string;
  description: string;
  theme: WorldTheme;
  layout: TrackLayoutId;
  starRequirement: number;
  bossStarRequirement: number;
  rewardRacerId: string;
  shortcut: string;
  accent: number;
  /** Three qualifying grids (4-5 rivals), tuned upward through the campaign. */
  grids: OpponentSpec[][];
  eliminationGrid: OpponentSpec[];
}

const Q = (
  stage: StageId, order: number, stageOrder: number, name: string, subtitle: string, description: string,
  opponents: OpponentSpec[], challenge: StarChallenge | undefined, laps: number,
  layout: TrackLayoutId, theme: WorldTheme, techReward: number,
): RaceDef => ({
  id: stage === 'robot' ? `race${stageOrder}` : `${stage}${stageOrder}`,
  order, stageOrder, stage, kind: 'qualifier', name, subtitle, description, laps,
  opponents, challenge, layout, theme, event: STAGE_EVENT[stage]!, techReward, styleReward: 0,
});

const STAGE_EVENT: Partial<Record<StageId, TrackEventKind>> = {
  robot: 'lightning', jungle: 'meteor', volcano: 'lava', ice: 'iceCrack', desert: 'sandstorm', ocean: 'current', cosmic: 'cosmicRift',
};

const BLUEPRINTS: readonly StageBlueprint[] = [
  {
    id: 'robot', name: 'ROBOT TERRITORY', circuit: 'Ironworks Loop',
    tagline: 'Where the campaign begins',
    description: 'An industrial robot city of gantries, furnaces and steel. R0-Z1K has never lost here — beat him and his battle machine is yours.',
    theme: 'robotCity', layout: 'ironworks', starRequirement: 0, bossStarRequirement: 9,
    rewardRacerId: 'robot', shortcut: 'FOUNDRY CUT', accent: 0xff4054,
    grids: [
      [ZIPPIT, SKITTER, BLOOP, TRIJAX],
      [GRUMBOL, THRUM, KLANK, VEXIL],
      [BLOOP, TRIJAX, SKITTER, BOLTRIX, POGO],
    ],
    eliminationGrid: [ZIPPIT, GRUMBOL, SKITTER, BLOOP, THRUM],
  },
  {
    id: 'jungle', name: 'ALIEN JUNGLE', circuit: 'Verdant Coil',
    tagline: 'Bioluminescent canopy',
    description: 'A bioluminescent forest of giant growth and moving vines. The Verdant Broodmother rules the canopy — and she throws her eggs at whoever leads.',
    theme: 'jungle', layout: 'verdant-coil', starRequirement: 8, bossStarRequirement: 8,
    rewardRacerId: 'jungle', shortcut: 'JUNGLE LINE', accent: 0x7cff6b,
    grids: [
      [SPORRA, SKITTER, POGO, ZIPPIT],
      [LASHVINE, SPORRA, BLOOP, VEXIL],
      [SPORRA, LASHVINE, TRIJAX, SKITTER, KLANK],
    ],
    eliminationGrid: [SPORRA, LASHVINE, SKITTER, BLOOP, ZIPPIT],
  },
  {
    id: 'volcano', name: 'VOLCANIC PLANET', circuit: 'Caldera Sprint',
    tagline: 'Lava rivers and ash',
    description: 'A climb onto the caldera rim with lava rivers below and eruptions beside the road. Magmara has turned this world into her furnace.',
    theme: 'volcano', layout: 'caldera', starRequirement: 19, bossStarRequirement: 8,
    rewardRacerId: 'volcano', shortcut: 'MAGMA VENT', accent: 0xff7a2e,
    grids: [
      [CINDRAX, GRUMBOL, THRUM, VEXIL],
      [FUMAREL, CINDRAX, BOLTRIX, GRUMBOL],
      [CINDRAX, FUMAREL, THRUM, KLANK, TRIJAX],
    ],
    eliminationGrid: [CINDRAX, FUMAREL, GRUMBOL, THRUM, VEXIL],
  },
  {
    id: 'ice', name: 'FROZEN WORLD', circuit: 'Glacier Run',
    tagline: 'Ice tunnels and whiteouts',
    description: 'A frozen world of blue glaciers, ice tunnels and cracking sheets. Frostmaw Krell has never lost a race on his own ice.',
    theme: 'ice', layout: 'glacier', starRequirement: 30, bossStarRequirement: 8,
    rewardRacerId: 'ice', shortcut: 'ICE TUNNEL', accent: 0x8df0ff,
    grids: [
      [SKIVVA, HOARL, POGO, VEXIL],
      [SKIVVA, HOARL, BLOOP, SKITTER],
      [SKIVVA, HOARL, FUMAREL, VEXIL, POGO],
    ],
    eliminationGrid: [SKIVVA, HOARL, SKITTER, BLOOP, VEXIL],
  },
  {
    id: 'desert', name: 'DESERT WASTELAND', circuit: 'Dune Canyons',
    tagline: 'Canyons, sand and ruins',
    description: 'Canyon walls, ancient alien ruins and sandstorms that swallow the road. Duneka Rai rides inside his own storm.',
    theme: 'desert', layout: 'dunes', starRequirement: 41, bossStarRequirement: 8,
    rewardRacerId: 'desert', shortcut: 'CANYON GAP', accent: 0xffd98a,
    grids: [
      [SIRRAC, GAZEROTH, TRIJAX, ZIPPIT],
      [SIRRAC, GAZEROTH, GRUMBOL, VEXIL],
      [SIRRAC, GAZEROTH, TRIJAX, KLANK, POGO],
    ],
    eliminationGrid: [SIRRAC, GAZEROTH, TRIJAX, GRUMBOL, ZIPPIT],
  },
  {
    id: 'ocean', name: 'OCEAN PLANET', circuit: 'Abyss Trench',
    tagline: 'Underwater technology',
    description: 'Pressurised domes, glowing coral and cross-currents along the trench floor. Nerida Abyss rules the deep.',
    theme: 'ocean', layout: 'abyss', starRequirement: 52, bossStarRequirement: 8,
    rewardRacerId: 'ocean', shortcut: 'TRENCH RUN', accent: 0x59f3ff,
    grids: [
      [CURRAK, ABYSSEEL, BLOOP, SKITTER],
      [CURRAK, ABYSSEEL, HOARL, THRUM],
      [CURRAK, ABYSSEEL, BLOOP, SKITTER, VEXIL],
    ],
    eliminationGrid: [CURRAK, ABYSSEEL, BLOOP, THRUM, SKITTER],
  },
  {
    id: 'cosmic', name: 'COSMIC FRONTIER', circuit: 'Station Ring',
    tagline: 'The final frontier',
    description: 'A space station ring above a collapsing star. The fastest circuit in the game, ruled by the Cosmic Overlord Astra Vorn.',
    theme: 'cosmic', layout: 'station-ring', starRequirement: 63, bossStarRequirement: 8,
    rewardRacerId: 'cosmic', shortcut: 'STATION CUT', accent: 0xffd23f,
    grids: [
      [NOVARI, QUASARION, ZIPPIT, VEXIL],
      [NOVARI, QUASARION, BLOOP, POGO],
      [NOVARI, QUASARION, ZIPPIT, TRIJAX, KLANK],
    ],
    eliminationGrid: [NOVARI, QUASARION, ZIPPIT, BLOOP, VEXIL],
  },
];

function buildStageRaces(bp: StageBlueprint, stageIndex: number, orderBase: number): RaceDef[] {
  const races: RaceDef[] = [];
  let order = orderBase;
  const [g1, g2, g3] = bp.grids;
  const theme = bp.theme;
  const layout = bp.layout;
  const event = STAGE_EVENT[bp.id]!;

  if (bp.id === 'robot') {
    races.push({
      id: 'race1', order: order++, stageOrder: 1, stage: bp.id, kind: 'tutorial', name: 'First Contact', subtitle: 'Tutorial · Solo Run',
      description: 'Your first taste of the Ironworks Loop. Race alone, learn the controls and cross the finish line — no pressure, no rivals.',
      laps: 2, opponents: [], layout, theme, event, techReward: 25, styleReward: 0,
    });
  }

  const qualifyingNames: Array<[string, string, string, StarChallenge]> = [
    ['The Pursuit', 'Qualifier · 4 rivals', 'Four alien racers are already on the grid ahead of you. Overtake them, learn the track and chase down the leader.', { kind: 'overtakes', label: 'Overtake 3 opponents', target: 3 }],
    ['Heavy Metal', 'Qualifier · 4 rivals', 'The heavy machines of this world are rolling walls. Find a way around them without losing your speed.', { kind: 'powerups', label: 'Use 2 PowerGate power-ups', target: 2 }],
    ['Alien Tactics', 'Qualifier · 5 rivals', 'A full field of different machines and different racing minds. Read their lines, use your PowerGates and out-think them.', { kind: 'overtakes', label: 'Overtake 4 opponents', target: 4 }],
  ];
  const gridForStage = [g1, g2, g3];
  for (let i = 0; i < 3; i++) {
    const [name, subtitle, description, challenge] = qualifyingNames[i];
    const stageOrder = races.length + 1;
    races.push(Q(bp.id, order++, stageOrder, stageNameFor(bp.id, i, name), subtitle, description, gridForStage[i], challenge, 3, layout, theme, 50));
    // The third-star time challenge scales with the stage.
    const timeTarget = 100000 - stageIndex * 2500;
    races[races.length - 1] = {
      ...races[races.length - 1],
      challenge: i === 2 ? { kind: 'time', label: `Finish within ${formatClock(timeTarget)}`, target: timeTarget } : challenge,
    };
  }

  // Elimination race: the last event before the boss.
  races.push({
    id: bp.id === 'robot' ? 'race5' : `${bp.id}4`,
    order: order++, stageOrder: races.length + 1, stage: bp.id, kind: 'elimination',
    name: 'Last Chance Elimination', subtitle: 'Elimination · last one out loses',
    description: 'Every 20 seconds the racer running last is eliminated. Survive to the final three and the boss race is yours.',
    laps: 3, opponents: bp.eliminationGrid, layout, theme, event,
    challenge: { kind: 'survive', label: 'Reach the final three', target: 3 },
    techReward: 60, styleReward: 0, finalists: 3,
  });

  // Boss race.
  races.push({
    id: bp.id === 'robot' ? 'race6' : `${bp.id}5`,
    order: order++, stageOrder: races.length + 1, stage: bp.id, kind: 'boss',
    name: `${CHAMPIONS[bp.id].name} Showdown`, subtitle: `Boss Race · ${CHAMPIONS[bp.id].name}`,
    description: `${CHAMPIONS[bp.id].name}, the ${CHAMPIONS[bp.id].species} of ${bp.name}, holds this world. Beat them and their machine is yours.`,
    laps: 3, opponents: [], boss: CHAMPIONS[bp.id], layout, theme, event,
    requiredStars: bp.bossStarRequirement, techReward: 150 + stageIndex * 25, styleReward: 25 + stageIndex * 5,
  });

  return races;
}

/** Stage-flavoured race names so the same slot never reads the same twice. */
function stageNameFor(stage: StageId, index: number, fallback: string): string {
  const names: Record<StageId, string[]> = {
    robot: ['The Pursuit', 'Heavy Metal', 'Alien Tactics'],
    jungle: ['Canopy Sprint', 'Root & Vine', 'Spore Trail'],
    volcano: ['Ash Run', 'Furnace Line', 'Rim Climb'],
    ice: ['Whiteout', 'Glacier Gate', 'Rime Trial'],
    desert: ['Dune Dash', 'Canyon Run', 'Ruins Circuit'],
    ocean: ['Trench Race', 'Coral Gate', 'Deep Current'],
    cosmic: ['Star Sprint', 'Dock Run', 'Rift Trial'],
  };
  return names[stage][index] ?? fallback;
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const ALL_RACES: RaceDef[] = [];
let orderCursor = 1;
STAGE_ORDER.forEach((id, i) => {
  const bp = BLUEPRINTS.find((b) => b.id === id)!;
  const races = buildStageRaces(bp, i, orderCursor);
  orderCursor += races.length;
  ALL_RACES.push(...races);
});

export const RACE_DEFS: readonly RaceDef[] = ALL_RACES;
export const RACE_BY_ID: Record<RaceId, RaceDef> = Object.fromEntries(ALL_RACES.map((r) => [r.id, r]));

export const STAGE_DEFS: readonly StageDef[] = BLUEPRINTS.map((bp, i) => ({
  id: bp.id,
  order: i + 1,
  name: bp.name,
  circuit: bp.circuit,
  tagline: bp.tagline,
  description: bp.description,
  theme: bp.theme,
  layout: bp.layout,
  starRequirement: bp.starRequirement,
  bossStarRequirement: bp.bossStarRequirement,
  champion: CHAMPIONS[bp.id],
  rewardRacerId: bp.rewardRacerId,
  shortcut: bp.shortcut,
  event: STAGE_EVENT[bp.id]!,
  accent: bp.accent,
  races: ALL_RACES.filter((r) => r.stage === bp.id),
}));

export const STAGE_BY_ID: Record<StageId, StageDef> = Object.fromEntries(STAGE_DEFS.map((s) => [s.id, s])) as Record<StageId, StageDef>;

export function racesOfStage(stage: StageId): RaceDef[] {
  return STAGE_BY_ID[stage]?.races ?? [];
}

/** Maximum stars available inside one stage (boss races award none). */
export function stageMaxStars(stage: StageId): number {
  return racesOfStage(stage).reduce((sum, r) => sum + (r.kind === 'boss' ? 0 : r.kind === 'tutorial' ? 1 : 3), 0);
}

/** Cumulative maximum stars available across the campaign up to and including `stage`. */
export function cumulativeMaxStars(stage: StageId): number {
  return STAGE_DEFS.filter((s) => s.order <= STAGE_BY_ID[stage].order).reduce((sum, s) => sum + stageMaxStars(s.id), 0);
}

// ---------------------------------------------------------------- optics / rewards

export const CAMPAIGN_STORAGE_KEY = 'alienRacing.campaign.v2';
/** Legacy key, read once so existing Robot Territory saves migrate. */
export const LEGACY_STORAGE_KEY = 'alienRacing.campaign.v1';

export const TRAINING_RACE_ID = 'training';
export const TOTAL_QUALIFYING_STARS = STAGE_DEFS.reduce((sum, s) => sum + stageMaxStars(s.id), 0);
export const BOSS_STAR_REQUIREMENT = STAGE_BY_ID.robot.bossStarRequirement;
export const UPGRADE_MAX_LEVEL = 5;
/**
 * Upgrade cost ladder (Tech Parts), tuned against the campaign's real income with
 * `tools/economy_sim.ts`: a clean first pass through all 36 races can buy roughly two thirds
 * of the ladder, so maxing a track is a decision and maxing all four takes deliberate replays.
 */
export const UPGRADE_COSTS: readonly number[] = [30, 80, 190, 380, 700];

export interface UpgradeDef { id: UpgradeId; name: string; blurb: string; perLevel: string }

/**
 * Upgrade tuning — the single source of truth. `upgradeEffects()` in campaign.ts reads these
 * numbers, and the garage's "per level" text is generated from them, so the shop can never
 * advertise a number the physics does not use (it used to: the card promised +3% acceleration
 * while the game applied +5%, and +0.5 s of shield while the game applied +0.4 s).
 */
export const UPGRADE_TUNING = {
  engine: { accelPerLevel: 0.05, topSpeedPerLevel: 0.022 },
  energy: { gateCooldownPerLevel: 0.35, voltPerLevel: 0.28, gateCooldownFloor: 3.2 },
  shield: { durationPerLevel: 0.4, startShieldFromLevel: 3, startShieldBase: 1.6, startShieldPerLevel: 0.3 },
  recovery: { disruptPerLevel: 0.14, keepPerLevel: 0.05, disruptFloor: 0.6, keepCeiling: 0.9 },
} as const;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const secs = (n: number) => `${n.toFixed(2).replace(/0$/, '')}s`;

export const UPGRADE_DEFS: readonly UpgradeDef[] = [
  {
    id: 'engine', name: 'Engine', blurb: 'Punchier acceleration and a higher controlled top speed.',
    perLevel: `+${pct(UPGRADE_TUNING.engine.accelPerLevel)} acceleration, +${pct(UPGRADE_TUNING.engine.topSpeedPerLevel)} top speed`,
  },
  {
    id: 'energy', name: 'Energy Core', blurb: 'Green PowerGates recharge faster and Volt Surge lasts longer.',
    perLevel: `Gate cooldown −${secs(UPGRADE_TUNING.energy.gateCooldownPerLevel)}, Volt Surge +${secs(UPGRADE_TUNING.energy.voltPerLevel)}`,
  },
  {
    id: 'shield', name: 'Plasma Shield', blurb: `Plasma Shield stays active longer. Level ${UPGRADE_TUNING.shield.startShieldFromLevel}+ also shields you off the start line.`,
    perLevel: `+${secs(UPGRADE_TUNING.shield.durationPerLevel)} shield duration`,
  },
  {
    id: 'recovery', name: 'Recovery System', blurb: 'Shorter disruption and more speed kept after a Pulse Mine hit.',
    perLevel: `−${secs(UPGRADE_TUNING.recovery.disruptPerLevel)} disruption, +${pct(UPGRADE_TUNING.recovery.keepPerLevel)} speed kept`,
  },
];

export interface PlayableCharacterDef { id: string; name: string; title: string; description: string; abilityName: string; abilityDescription: string; unlock: 'start' | 'boss' }

/** Legacy-shaped view of the racer roster (kept so older call sites keep working). */
export const CHARACTER_DEFS: Record<string, PlayableCharacterDef> = Object.fromEntries(RACERS.map((r) => [r.id, {
  id: r.id, name: r.name, title: r.title, description: r.description,
  abilityName: r.ability.name, abilityDescription: r.ability.description,
  unlock: r.unlock.kind === 'start' ? 'start' : 'boss',
}]));

export interface CosmeticDef {
  id: string; slot: CosmeticSlot; name: string; description: string; cost: number;
  palette?: { paint: number; paintDark: number; nose: number; pods: number; stripe: number; glow: number };
  driverPalette?: Record<string, number>;
  trail?: number;
}

export const COSMETICS: readonly CosmeticDef[] = [
  { id: 'paint-magenta', slot: 'paint', name: 'Vanguard Magenta', description: 'Marcus\'s original Vanguard-1 paint job.', cost: 0, palette: { paint: 0xe2246b, paintDark: 0x9c0f4a, nose: 0x2de2e6, pods: 0xb6ff3b, stripe: 0xffd23f, glow: 0x2de2e6 } },
  { id: 'paint-solar', slot: 'paint', name: 'Solar Flare', description: 'Hot orange and gold, built to be seen.', cost: 15, palette: { paint: 0xff8a1f, paintDark: 0xb3470a, nose: 0xffd23f, pods: 0xfff1c9, stripe: 0x2b1640, glow: 0xffd23f } },
  { id: 'paint-void', slot: 'paint', name: 'Void Violet', description: 'Deep purple with an electric cyan edge.', cost: 20, palette: { paint: 0x6b2bd6, paintDark: 0x38137a, nose: 0x2de2e6, pods: 0xff3ea5, stripe: 0xb6ff3b, glow: 0x2de2e6 } },
  { id: 'paint-toxic', slot: 'paint', name: 'Toxic Lime', description: 'Glow-in-the-dark lime with black trim.', cost: 25, palette: { paint: 0xb6ff3b, paintDark: 0x2a3a0f, nose: 0x1c1c1c, pods: 0xffd23f, stripe: 0x1c1c1c, glow: 0xb6ff3b } },
  { id: 'paint-frost', slot: 'paint', name: 'Glacier Pearl', description: 'Icy white with a freezing blue glow.', cost: 30, palette: { paint: 0xdff4ff, paintDark: 0x6a93ad, nose: 0x8df0ff, pods: 0xffffff, stripe: 0x2de2e6, glow: 0x8df0ff } },
  { id: 'paint-magma', slot: 'paint', name: 'Magma Core', description: 'Charred black with molten orange trim.', cost: 30, palette: { paint: 0x2a1210, paintDark: 0x120707, nose: 0xff7a2e, pods: 0xffc02e, stripe: 0xff3b1f, glow: 0xff7a2e } },
  { id: 'outfit-vanguard', slot: 'outfit', name: 'Vanguard Suit', description: 'Marcus\'s standard white and blue racing suit.', cost: 0 },
  { id: 'outfit-midnight', slot: 'outfit', name: 'Midnight Racer', description: 'Midnight-blue suit with cyan piping.', cost: 15, driverPalette: { SciFi_Light: 0xbfe9ff, SciFi_MainDark: 0x0c1730, SciFi_Light_Accent: 0x2de2e6, SciFi_Main: 0x1a3d8f } },
  { id: 'outfit-solar', slot: 'outfit', name: 'Solar Flare Suit', description: 'White and orange, with a golden glow.', cost: 15, driverPalette: { SciFi_Light: 0xfff4dc, SciFi_MainDark: 0x5a2a08, SciFi_Light_Accent: 0xffd23f, SciFi_Main: 0xff8a1f } },
  { id: 'outfit-toxic', slot: 'outfit', name: 'Toxic Suit', description: 'Dark suit with radioactive green accents.', cost: 20, driverPalette: { SciFi_Light: 0xe6ffd0, SciFi_MainDark: 0x14240c, SciFi_Light_Accent: 0xb6ff3b, SciFi_Main: 0x3a7a1f } },
  { id: 'trail-cyan', slot: 'trail', name: 'Ion Cyan', description: 'The classic blue ion wake.', cost: 0, trail: 0x2de2e6 },
  { id: 'trail-crimson', slot: 'trail', name: 'Crimson Comet', description: 'A blazing red-orange ion trail.', cost: 15, trail: 0xff5a36 },
  { id: 'trail-gold', slot: 'trail', name: 'Solar Gold', description: 'A bright golden ion wake.', cost: 15, trail: 0xffc93c },
  { id: 'trail-violet', slot: 'trail', name: 'Void Violet', description: 'A neon violet ion trail with a pink spark.', cost: 20, trail: 0xc86bff },
  { id: 'trail-jungle', slot: 'trail', name: 'Spore Trail', description: 'A green bioluminescent wake.', cost: 20, trail: 0x7cff6b },
];

export const COSMETIC_BY_ID: Record<string, CosmeticDef> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
export const COSMETIC_SLOT_LABEL: Record<CosmeticSlot, string> = { paint: 'Kart paint', outfit: 'Driver outfit', trail: 'Ion trail' };
export const COSMETIC_SLOTS: CosmeticSlot[] = ['paint', 'outfit', 'trail'];

export const TRAINING_RACE_DEF: RaceDef = {
  id: TRAINING_RACE_ID, order: 999, stageOrder: 99, stage: 'robot', kind: 'qualifier', name: 'Training Grounds', subtitle: 'Free practice · test every power',
  description: 'A pressure-free session with four rival target dummies. Tap any power in the training bar to load it into your slot, then fire it exactly as you would in a race. No rewards, no stars — just effects.',
  laps: 99, opponents: [ZIPPIT, SKITTER, BLOOP, TRIJAX], layout: 'ridge', theme: 'alien', event: 'lightning',
  techReward: 0, styleReward: 0,
};

export const NEXT_TERRITORY_PREVIEW = {
  name: 'Cosmic Frontier',
  tagline: 'Final world',
  description: 'The station ring above a collapsing star, where Astra Vorn waits.',
};

// ---------------------------------------------------------------- save & performance shapes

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

/** Persisted campaign save (version 2 = seven worlds). */
export interface CampaignSaveShape {
  version: 2;
  techParts: number;
  styleTokens: number;
  upgrades: Record<UpgradeId, number>;
  cosmetics: { owned: string[]; equipped: { paint: string; outfit: string; trail: string } };
  /** Unlocked racer ids ('hero' always present). */
  characters: string[];
  selectedCharacter: string;
  races: Record<RaceId, RaceSave>;
  /** Legacy Robot Territory flags (kept for older call sites / analytics). */
  bossDefeated: boolean;
  stageCompleted: boolean;
  /** Every stage whose boss has been beaten. */
  completedStages: StageId[];
  beginnerPowerUpsUnlocked: boolean;
  /** Racers whose unlock has already been shown in the garage. */
  seenRacers: string[];
}

/** The machine(s) a racer brings to the garage. Every world champion has their own. */
/**
 * Garage specs for every racer, 0-100, shown in the garage so players can compare
 * machines before unlocking them. These are the same numbers the AI champion uses
 * (they feed `championSpecFor`), so what the garage advertises is what races.
 */
export interface RacerSpecs {
  /** Top speed (0-100). */
  speed: number;
  /** Acceleration out of corners (0-100). */
  accel: number;
  /** Cornering grip (0-100). */
  grip: number;
  /** Mass: heavy machines resist contact but turn in later (0-100). */
  weight: number;
}

export const RACER_SPECS: Record<string, RacerSpecs> = {
  hero: { speed: 64, accel: 70, grip: 66, weight: 55 },
  robot: { speed: 58, accel: 52, grip: 78, weight: 88 },
  jungle: { speed: 66, accel: 74, grip: 62, weight: 54 },
  volcano: { speed: 70, accel: 58, grip: 60, weight: 94 },
  ice: { speed: 62, accel: 66, grip: 86, weight: 80 },
  desert: { speed: 84, accel: 78, grip: 58, weight: 40 },
  ocean: { speed: 78, accel: 72, grip: 74, weight: 34 },
  cosmic: { speed: 88, accel: 86, grip: 82, weight: 62 },
};

export const SPEC_LABELS: Record<keyof RacerSpecs, string> = {
  speed: 'Top speed',
  accel: 'Acceleration',
  grip: 'Cornering',
  weight: 'Weight',
};

/** Specs for any racer id, falling back to a neutral machine. */
export function specsForRacer(racerId: string): RacerSpecs {
  return RACER_SPECS[racerId] ?? { speed: 60, accel: 60, grip: 60, weight: 60 };
}

export function vehiclesForRacer(racerId: string): Array<{ id: string; kind: VehicleKind; label: string; racerId: string; tagline: string }> {
  const racer = RACERS.find((r) => r.id === racerId);
  if (!racer) return [];
  return [{ id: `${racer.id}-machine`, kind: racer.vehicle, label: racer.vehicleLabel, racerId: racer.id, tagline: racer.vehicleTagline }];
}
