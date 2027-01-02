import * as THREE from 'three';
import { VEHICLE_SETTINGS as V } from './config/vehicleSettings';
import { CameraMode, RACE_SETTINGS, RECOVERY_SETTINGS } from './config/raceSettings';
import { buildTrackData, projectToTrack, TrackData, wrapIndex } from './track/trackData';
import { TRACK_LAYOUTS, type TrackLayoutDef } from './track/trackLayout';
import { buildTrackVisuals, TrackVisuals } from './track/trackMeshes';
import { buildObstacles, ObstacleSet } from './track/obstacles';
import { addSkyAndLighting, followSun, updateClouds, WORLD_THEMES, type WorldTheme } from './environment/environment';
import { buildTerrain } from './environment/terrain';
import { createCityTraffic, type CityTrafficSystem } from './environment/cityTraffic';
import { buildStreet, buildStreetObstacles, type StreetHandle } from './city/streetKit';
import { PowerFx, type PowerFxRacer } from './effects/powerFx';
import { CinematicVfx } from './effects/cinematicVfx';
import { PostFx, boostEmissiveMaterials } from './render/postfx';
import {
  AdaptiveResolution, perfSummary, resolveQuality, type PerfSummary, type QualityPreset, type QualityTier,
} from './config/quality';
import { createRacingEnvironment, pbrUpgrade } from './render/materials';
import { loadDailyState, PERK_BY_ID, type PerkId } from './campaign/dailyRewards';
import { createKartModel, KartModel, RaceResult } from './vehicle/kartModel';
import { createPlayerVehicle, type PlayerVehicle } from './vehicle/racerVehicle';
import { KartPhysics, KartState } from './vehicle/kartPhysics';
import { ButtonName, InputController } from './input/inputController';
import { ChaseCamera } from './camera/chaseCamera';
import { LapTracker } from './racing/lapTracker';
import { RivalRacer } from './racing/rivalRacer';
import { PowerGateSystem } from './powerups/powerGate';
import { PlayerPowerUps } from './powerups/playerPowerUps';
import { PulseMineField } from './powerups/pulseMine';
import { POWERUP, PlayerPowerUp, powerPoolForRace, powerUpName, STARTER_POWER_UPS } from './powerups/powerupTypes';
import { decideAiPowerUp, pickDoubleStrikeTarget } from './powerups/aiPowerUpBrain';
import { driftIntent, cornerAhead } from './racing/assistedDrift';
import { DRIFT_STRIP_CHARGE_RATE, stripAtIndex } from './racing/driftStrips';
import { deployGeometryFor, DriverRig, RigAction } from './characters/driverRig';
import { MineDirector } from './racing/mineDirector';
import { unlockPulseMine, isPulseMineUnlocked } from './racing/progression';
import {
  createGateVisual, GateVisual, createMineVisual, MineVisual,
  createShieldVisual, ShieldVisual, createVoltVisual, VoltVisual,
  ShockwavePool, buildHandMineProp, buildWeaponProp, buildLockOnMarker, buildRocketProp, WeaponFlavor,
} from './powerups/powerupVisuals';
import { createWildlife, WildlifeSystem } from './environment/wildlife';
import { RaceEvent, RacePhase, RaceSession, RACE_INTRO_SECONDS } from './racing/raceSession';
import { AudioEngine } from './audio/audioEngine';
import { ParticleSystem } from './effects/particleSystem';
import { SkidmarkSystem } from './effects/skidmarkSystem';
import { makeCanvasTexture, makeGlowDotTexture } from './render/textures';
import { PALETTE } from './render/palette';
import { formatTime } from './racing/formatTime';
import { PlayerSettings, STEERING_SENSITIVITY_RANGE } from './config/playerSettings';
import {
  BOSS_SPEC, CampaignSave, defaultSave, equippedLook, EquippedLook, hasBeginnerPowerUps, RACE_BY_ID,
  RaceDef, RaceId, RaceKind, upgradeEffects, UpgradeEffects, CHAMPIONS, RACER_BY_ID, STAGE_BY_ID,
  type RacerDef, type SignatureAbilityId, type TrackEventKind, type StageId, SIGNATURE_ABILITIES,
} from './campaign/campaign';
import { TrackEventDirector } from './environment/trackEvents';
import { EliminationDirector } from './racing/elimination';
import { buildStandings, positionOf, type StandingInput, type StandingRow } from './racing/standings';
import { PodiumStage, type PodiumParticipant } from './cinematic/podium';
import { OpponentField, QUALIFIER_HERO_GRID_OFFSET } from './racing/opponentField';
import { createAlienVehicle, VehicleModel } from './vehicle/alienVehicles';

/** Comic-book impact word texture (WHAM!/BOOM!/POW!/ZAP!/FRIED!/SWAP!/YOINK!/WHOOP!/POP!) for hit bursts. */
function makeComicWordTexture(word: string, fill: string): THREE.CanvasTexture {
  return makeCanvasTexture(512, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.font = 'italic 900 118px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.strokeStyle = '#160a2e';
    c.lineWidth = 26;
    c.strokeText(word, w / 2, h / 2 + 6);
    c.fillStyle = fill;
    c.fillText(word, w / 2, h / 2 + 6);
  });
}

/**
 * Comic impact star: a spiked burst with an ink outline. Drawn once per colour and cached —
 * the point is a shape the eye reads in a single frame, which a round glow flash never is.
 */
const starTextures = new Map<string, THREE.CanvasTexture>();
function makeImpactStarTexture(fill: string): THREE.CanvasTexture {
  const hit = starTextures.get(fill);
  if (hit) return hit;
  const tex = makeCanvasTexture(256, 256, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const spikes = 12;
    c.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? w * 0.47 : w * 0.2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
    c.lineJoin = 'round';
    c.strokeStyle = '#160a2e';
    c.lineWidth = 16;
    c.stroke();
    c.fillStyle = fill;
    c.fill();
    // white-hot core so the star reads against a bright road
    c.beginPath();
    c.arc(cx, cy, w * 0.15, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.fill();
  });
  starTextures.set(fill, tex);
  return tex;
}

/** Physics runs at a fixed 60 Hz regardless of device frame rate. */
const FIXED_DT = 1 / 60;
/** Caps the real frame time so a stall (tab switch, GC) cannot teleport the kart. */
const MAX_FRAME_DT = 0.1;
const MAX_SUBSTEPS = 6;
/** Number of recovery points kept. */
const HISTORY_CAPACITY = 24;
/** Samples the rival starts behind the player on the grid. */
const RIVAL_GRID_OFFSET = 3;
/** Grid slots either side of the centre line. */
const HERO_GRID_LATERAL = -2.8;
const RIVAL_GRID_LATERAL = 2.8;
/** Karts closer than this touch. */
// Kart-to-kart contact box (track frame): half-lengths sum + half-widths sum.
const KT_LEN = 3.5;
const KT_WID = 1.9;

export const HERO_NAME = 'MARCUS VALE';
export const RIVAL_NAME = 'ZARNOK';

export type NitroState = 'idle' | 'charging' | 'ready' | 'active';

/** One pooled Energy Blast projectile in flight. */
interface BlastProjectile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  ownerId: string;
  /** Locked target id for homing ('' = straight flight). */
  targetId: string;
  /** Homing turn rate (rad/s). */
  turnRate: number;
  age: number;
  mesh: THREE.Group;
}

/** One pooled Double Strike rocket in flight (homing, target-locked). */
interface RocketProjectile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  ownerId: string;
  targetId: string;
  shotNumber: number;
  age: number;
  mesh: THREE.Group;
}

/** Everything the React HUD needs, produced a few times per second. */
export interface HudSnapshot {
  phase: RacePhase;
  countdown: number;
  introProgress: number;
  lap: number;
  totalLaps: number;
  lapsCompleted: number;
  currentLapMs: number;
  lastLapMs: number | null;
  bestLapMs: number | null;
  totalMs: number;
  speedKph: number;
  nitroMeter: number;
  nitroState: NitroState;
  driftTier: 0 | 1 | 2 | 3;
  drifting: boolean;
  fade: number;
  recovering: boolean;
  recoveryCount: number;
  message: string | null;
  newBest: boolean;
  steer: number;
  lapTimes: number[];
  finishTotalMs: number | null;
  cameraMode: CameraMode;
  paused: boolean;
  /** World positions of both karts for the race map. */
  heroPos: { x: number; z: number; heading: number };
  rivalPos: { x: number; z: number };
  /** Live Pulse Mines on the track (for the race map). */
  mines: Array<[number, number]>;
  /** Green PowerGate locations for the race map. */
  greenGates: Array<[number, number]>;
  /** Distance between the karts in metres (positive = hero ahead). */
  gap: number;
  /** Current 1-based place among all racers. */
  position: number;
  totalRacers: number;
  /** Campaign race identity and rules. */
  raceId: RaceId;
  raceTitle: string;
  raceSubtitle: string;
  raceKind: RaceKind;
  raceLaps: number;
  bossActive: boolean;
  heroCharacter: string;
  overtakes: number;
  powerUpsUsed: number;
  hitsTaken: number;
  tutorialCue: string | null;
  racers: Array<{ x: number; z: number; heading: number; color: string; isPlayer: boolean; isBoss: boolean; name: string }>;
  outcome: 'win' | 'lose' | null;
  heroName: string;
  rivalName: string;
  armedPerk: PerkId | null;
  armedPerkLabel: string | null;
  steeringSensitivity: number;
  /** Stored green-gate power-up in the single inventory slot. */
  heldPowerUp: PlayerPowerUp | null;
  shieldActive: boolean;
  shieldRemaining: number;
  shieldDuration: number;
  voltSurgeActive: boolean;
  voltSurgeRemaining: number;
  voltSurgeDuration: number;
  /** Size of this race's green-gate power pool (progressive unlocks). */
  powerPoolSize: number;
  /** Advanced effects currently on the player (slot feedback). */
  gravityActive: boolean;
  shrinkActive: boolean;
  eggActive: boolean;
  mineDisruptRemaining: number;
  /** Short non-blocking screen tint after a mine impact. */
  impactFlash: number;
  /** Non-zero while a comic halftone punch frame is on screen; the value changes each hit. */
  comicImpact: number;
  /** Increments each time the player takes a hit; drives the broadcast replay wipe. */
  replayWipe: number;
  /** Broadcast ticker: recent race events, newest first (capped). */
  ticker: Array<{ id: number; text: string; tone: 'up' | 'down' | 'flat' }>;
  /** Rival callout: who is talking, what they said, and how much of the timer is left. */
  rivalCallout: { id: string; name: string; text: string; life: number } | null;
  /** Nitro or volt surge running: drives the screen-speed lines. */
  boostActive: boolean;
  /** 0..1 screen flash in the casting power's colour (power-cast staging). */
  powerFlash: number;
  /** CSS colour of that flash. */
  powerFlashColor: string;
  /** Whether a green gate near the kart is currently recharging. */
  nearbyCoolingGate: number;
  /** Brief hint when the player enters a ready gate while holding a power-up. */
  slotFullHint: boolean;
  pulseMineUnlocked: boolean;
  pulseMineJustUnlocked: boolean;
  /** Earth Shockwave (hero-exclusive, once per race): available to this racer at all. */
  shockwaveAvailable: boolean;
  /** Earth Shockwave still unused this race. */
  shockwaveReady: boolean;
  shockwaveUsed: boolean;
  /** EMP Nova (robot-exclusive, once per race): available to this racer at all. */
  empNovaAvailable: boolean;
  /** EMP Nova still unused this race. */
  empNovaReady: boolean;
  empNovaUsed: boolean;
  /** Beginner four unlocked for this save. */
  beginnerUnlocked: boolean;
  /** Training Grounds session: free powers on tap, no rewards (99 laps). */
  training: boolean;
  /** Assisted drift currently steering the kart into a corner. */
  assistedDrift: boolean;
  /** Player kart is over a Blue Drift Charge Strip right now. */
  onDriftStrip: boolean;
  /** Player is mid jump-out Pulse Mine deployment. */
  deployingMine: boolean;
  /** Player Double Strike weapon sequence is running. */
  doubleStrikeActive: boolean;
  /** Kart airborne off a ramp. */
  airborne: boolean;
  /** Alien Egg parasite: steering is genuinely reversed right now. */
  controlsReversed: boolean;
  controlsReversedRemaining: number;
  /** Elimination race state. */
  eliminationActive: boolean;
  eliminationFinalists: number;
  eliminationRacersLeft: number;
  eliminationCountdown: number;
  eliminationLastPlace: string | null;
  eliminationLastVictim: string | null;
  eliminationComplete: boolean;
  eliminationStatus: string | null;
  /** The player was cut from an elimination race (a loss, never a win). */
  playerEliminated: boolean;
  /** Full classification: who came first, times, gaps and knockouts. */
  standings: StandingRow[];
  /** World event (meteor/lava/lightning...) state for the banner. */
  eventName: string;
  eventWarnIn: number | null;
  eventInHazard: boolean;
  /** Selected racer's signature ability. */
  signatureName: string;
  signatureId: SignatureAbilityId;
  signatureReady: boolean;
  signatureUsed: boolean;
  /** Stage this race belongs to. */
  stageId: StageId;
  stageName: string;
  stageOrder: number;
  /** Podium celebration is running (top three dancing). */
  podiumActive: boolean;
  podiumNames: Array<{ position: number; name: string; isPlayer: boolean }>;
  nearMisses: number;
  /** The player is driving against the circuit direction (route help). */
  wrongWay: boolean;
  /** Suggested direction to get back on route: +1 = turn right, -1 = turn left. */
  wrongWayTurn: number;
}

/** Static circuit data for the race map. */
export interface TrackMap {
  path: Array<[number, number]>;
  start: { x: number; z: number; heading: number };
  hazards: Array<[number, number]>;
  boosts: Array<[number, number]>;
}


// ---------------------------------------------------------------- module helpers

/** Samples the terrain height safely (falls back to 0 if a world has no terrain). */
function rs0(groundAt: (x: number, z: number) => number, x: number, z: number): number {
  try { return groundAt(x, z); } catch { return 0; }
}

/** The signature ability a world's champion repeatedly uses during its boss race. */
function SIGNATURE_OF_STAGE(stage: string | undefined) {
  const map: Record<string, SignatureAbilityId> = {
    robot: 'empNova', jungle: 'eggCurse', volcano: 'eruptionSlam', ice: 'cryoFreeze',
    desert: 'sandBlind', ocean: 'tidalPull', cosmic: 'gravityCollapse',
  };
  return SIGNATURE_ABILITIES[map[stage ?? 'robot'] ?? 'empNova'];
}

export class GameWorld {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly track: TrackData;
  private readonly trackVisuals: TrackVisuals;
  private readonly obstacles: ObstacleSet;
  private readonly kart: PlayerVehicle;
  private readonly heroRacer: RacerDef;
  private readonly raceDef: RaceDef;
  private readonly layoutDef: TrackLayoutDef;
  /** Training Grounds: free-power testing session (no rewards, 99 laps). */
  get training(): boolean { return (this.raceDef.id as string) === 'training'; }
  private readonly effects: UpgradeEffects;
  private readonly look: EquippedLook;
  private readonly heroCharacter: string;
  private readonly heroName: string;
  private readonly opponentField: OpponentField;
  private opponentModels: VehicleModel[] = [];
  private opponentShadows: THREE.Mesh[] = [];
  private bossActive = false;
  private totalRacers = 1;
  private currentPlace = 1;
  private lastPlaceForOvertakes = 1;
  private finalPosition = 1;
  private rivalFinished = false;
  private rivalFinishTime: number | null = null;
  /** Seconds left before an eliminated player's race is closed out. */
  private playerOutTimer = 0;
  private overtakes = 0;
  private tutorialSteered = false;
  private tutorialDrifted = false;
  private readonly rivalKart: KartModel;
  private readonly rival: RivalRacer;
  private rivalLap: LapTracker | null = null;
  private rivalLaps = 0;
  private readonly physics = new KartPhysics();
  private readonly input = new InputController();
  private readonly chase: ChaseCamera;
  private readonly audio = new AudioEngine();
  private readonly particles: ParticleSystem;
  private readonly skidmarks: SkidmarkSystem;
  private readonly wildlife: WildlifeSystem;
  private readonly cityTraffic: CityTrafficSystem;
  private readonly vfx: CinematicVfx;
  private readonly powerFx: PowerFx;
  private street: StreetHandle | null = null;
  private streetProps: StreetHandle | null = null;
  private readonly postFx: PostFx | null;
  private readonly armedPerk: PerkId | null;
  private machRingTimer = 0;
  private readonly powerGates: PowerGateSystem;
  private readonly playerPowerUps = new PlayerPowerUps();
  private readonly mines = new PulseMineField();
  private readonly mineDirector = new MineDirector();
  private readonly gateVisuals: GateVisual[];
  private readonly mineVisualPool: MineVisual[] = [];
  private readonly shockwaves: ShockwavePool;
  /** Pooled explosion flash sprites (additive glow that pops and fades). */
  private readonly flashPool: Array<{ sprite: THREE.Sprite; age: number; life: number; maxScale: number }> = [];
  /** Pooled comic-book impact word sprites (WHAM!/BOOM!/POW!/ZAP!/FRIED!). */
  private readonly comicPool: Array<{ sprite: THREE.Sprite; age: number; baseY: number }> = [];
  private comicTextures: THREE.CanvasTexture[] = [];
  /** Pooled comic impact stars (spiked bursts with an ink outline) for the big hits. */
  private readonly starPool: Array<{ sprite: THREE.Sprite; age: number; life: number; size: number; spin: number }> = [];
  /** Advanced powers (M8): live Alien Egg props, shrink durations, black holes, decoys, UFO. */
  private readonly m8EggFx = new Map<string, { phase: 'attached' | 'creature'; t: number; prop: THREE.Group }>();
  private readonly m8ShrinkDur = new Map<string, number>();
  private readonly m8BlackHoles: Array<{ active: boolean; t: number; x: number; y: number; z: number; group: THREE.Group; ring: THREE.Mesh; affected: Set<string> }> = [];
  private readonly m8Decoys: Array<{ ownerId: string; t: number; clones: THREE.Group[] }> = [];
  private m8Ufo: { active: boolean; targetId: string; t: number; dropped: boolean; group: THREE.Group; beam: THREE.Mesh } | null = null;
  private readonly opponentBaseScales: number[] = [];
  /** Finish-line confetti celebration (win only). */
  private confettiTimer = 0;
  private confettiAcc = 0;
  private finishCelebrated = false;
  /** R0-Z1K taunt flavour in the boss race. */
  private bossTauntCooldown = 0;
  private bossWasAhead = false;
  private readonly shieldVisual: ShieldVisual;
  private readonly voltVisual: VoltVisual;
  private readonly rivalVoltVisual: VoltVisual;
  private readonly handMineProp: THREE.Group;
  private readonly heroHandMineProp: THREE.Group;
  private readonly heroWeaponProp: THREE.Group;
  private readonly bossWeaponProp: THREE.Group;
  private readonly beginnerUnlocked: boolean;
  /** Per-racer deploy sides for AI mine animations (towards road centre). */
  private readonly aiDeploySide = new Map<string, number>();
  /** Per-opponent hand-mine and weapon props (parallel to opponentModels). */
  private opponentHandMines: THREE.Group[] = [];
  private opponentWeapons: THREE.Group[] = [];
  /** Racer ids whose mine plant point was crossed this step (planted in render). */
  private readonly pendingPlantIds: string[] = [];
  /** Player jump-out mine deployment state (null when seated normally). */
  private playerDeploy: { t: number; side: number; planted: boolean } | null = null;
  /** Player Double Strike sequence state (null when idle). */
  private playerStrike: { elapsed: number; targetId: string; shots: number; recoil: number } | null = null;
  /** Player over a drift strip this frame (HUD + audio edge). */
  private playerOnStrip = false;
  /** Player was airborne last frame (landing-dust edge detection). */
  private wasAirborne = false;
  /** Double Strike / deploy camera blend 0..1 (eased in and out). */
  private strikeCamBlend = 0;
  private readonly camLookSm = new THREE.Vector3();
  /** Double Strike rockets (pooled). */
  private readonly rockets: RocketProjectile[] = [];
  /** Lock-on reticle shown over the current strike target. */
  private readonly lockOn: { group: THREE.Group; setColor(hex: number): void };
  /** Recoil spike per racer id (decays in render). */
  private readonly strikeRecoil = new Map<string, number>();
  private impactFlashTimer = 0;
  /**
   * Power-cast staging: a short hit-stop, a screen flash in the power's colour and a
   * fixed-cost sequence of world effects. Powers used to fire 18 sparks and a 0.3 s sprite
   * 40 m away, which nobody could see; the cast is now an event the camera, the screen and
   * the HUD all acknowledge.
   */
  private castFreeze = 0;
  private powerFlashTimer = 0;
  private powerFlashColor = 0xffffff;
  private powerFlashPeak = 0.5;
  /** Victim of the last power cast: drives a marker that rides above them while it lasts. */
  private powerHitMarker: { id: string; t: number; color: number } | null = null;
  /**
   * In-race rival callout (phase 2 of the visual plan): a rival's face plus one line of
   * personality when something happens between them and the player. The roster of opponents is
   * anonymous without it — you are racing coloured machines, not characters.
   */
  private rivalCallout: { id: string; name: string; text: string; ttl: number; total: number } | null = null;
  /** Halftone punch frame on the biggest hits (phase 2 comic impact layer). */
  /** Proactive taunts: a rival within a couple of kart lengths behind you talks first. */
  private rivalTauntCooldown = 6;
  /** Broadcast layer: counter bumped when the player takes a hit (drives the replay wipe). */
  private replayWipeSeq = 0;
  private tickerItems: Array<{ id: number; text: string; tone: 'up' | 'down' | 'flat' }> = [];
  private tickerSeq = 0;
  private tickerCooldown = 0;
  /** Set by an elimination so the place change it causes is not credited as an overtake. */
  private suppressPlaceCredit = false;
  private comicImpactTimer = 0;
  private comicImpactSeq = 0;
  private slotFullHintTimer = 0;
  private pulseMineJustUnlocked = false;
  /** Earth Shockwave: consumed for the rest of this race once used. */
  private shockwaveUsed = false;
  /** EMP Nova (R0-Z1K-exclusive, once per race): the player-robot's charge is spent. */
  private empUsed = false;
  /** Boss R0-Z1K's own EMP Nova charge (separate from the player-robot's). */
  private bossEmpUsed = false;
  private assistedDriftActive = false;
  /** Sustained wrong-way driving (route help, never used for penalties). */
  private wrongWayTime = 0;
  private wrongWay = false;
  private wrongWayTurn = 0;
  /** Guards start() so one mounted world can never begin the same race twice. */
  private startConsumed = false;
  /** Energy Blast projectiles (pooled missile meshes, target-locked homing flight). */
  private readonly projectiles: BlastProjectile[] = [];
  /** Energy Blast carry show (grab missile from rear rack, lift, fire): player + per-AI. */
  private blastCarryPlayer: { t: number; fired: boolean; targetId: string | null } | null = null;
  private readonly blastCarries = new Map<string, { t: number; fired: boolean; targetId: string | null }>();
  /** Pooled carried-missile props (player, boss, one shared AI slot). */
  private readonly carryProps: THREE.Group[] = [];
  private readonly tmpCarryVec = new THREE.Vector3();
  /** Plasma Shield bubbles for AI racers (5 opponents + boss). */
  private readonly aiShieldVisuals: ShieldVisual[] = [];
  /** Instrumentation counters used by automated tests. */
  readonly stats = {
    gateCollections: 0, voltActivations: 0, shieldActivations: 0, minesPlanted: 0, mineHitsTaken: 0,
    minesAbsorbed: 0, cheated: false, blastActivations: 0, blastHits: 0, blastHitsTaken: 0,
    blastAbsorbed: 0, mineActivations: 0, aiMineHits: 0, aiPowerUpsUsed: 0, shockwavesUsed: 0, shockwaveHits: 0, empNovasUsed: 0, empNovaHits: 0, bossEmpUses: 0,
    doubleStrikeActivations: 0, doubleStrikeHits: 0, doubleStrikeHitsTaken: 0, aiDoubleStrikes: 0,
    nitroActivations: 0, nitroCollected: 0, flipsCompleted: 0, nearMisses: 0,
    gravityFlips: 0, shrinkRays: 0, alienEggs: 0, blackHoles: 0, bodySwaps: 0, ufoAbductions: 0, cloneDecoysUsed: 0,
  };
  private readonly session = new RaceSession();
  /** Elimination race rules (only active on 'elimination' races). */
  private readonly elimination = new EliminationDirector({ checkpointSeconds: 20, finalists: 3, graceSeconds: 4, tieEpsilon: 0.35 });
  private readonly eliminatedIds = new Set<string>();
  private readonly nearMissCooldowns = new Map<string, number>();
  private eliminationStatusText: string | null = null;
  private eliminationStatusTimer = 0;
  /** Per-world signature environmental event. */
  private readonly trackEvents: TrackEventDirector;
  private groundAt: (x: number, z: number) => number = () => 0;
  private hazardCooldown = 0;
  /** Boss signature ability cooldown (repeats during the boss race with a fair cooldown). */
  private bossAbilityCooldown = 0;
  /** Podium celebration stage (built when the race finishes). */
  private podiumStage: PodiumStage | null = null;
  private podiumActive = false;
  private podiumTime = 0;
  private podiumNames: Array<{ position: number; name: string; isPlayer: boolean }> = [];
  /** Signature ability used this race (player). */
  private signatureUsed = false;
  private debugSimMs = 0;
  private debugRenderMs = 0;
  /** Attract mode: the landing-page showcase drives the kart itself. */
  private attractMode = false;
  private attractScript: PlayerPowerUp[] = ['voltSurge', 'pulseMine', 'energyBlast', 'plasmaShield', 'doubleStrike', 'alienEgg', 'gravityFlip'];
  private attractIndex = 0;
  private attractTimer = 4.5;
  private showcaseCaption: string | null = null;
  private showcaseCaptionTimer = 0;
  private readonly shadow: THREE.Mesh;
  private readonly rivalShadow: THREE.Mesh;
  private lapTracker: LapTracker | null = null;
  private steerSensitivity = 1;

  private rafId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private clock = 0;
  private simTime = 0;
  private kartIndex = 0;
  private stuckTime = 0;
  private overturnTime = 0;
  private historyTimer = 0;
  private history: Array<{ index: number; time: number }> = [];
  private recovering = false;
  private recoveryStage: 'out' | 'in' = 'out';
  private recoveryT = 0;
  private recoveryTarget = 0;
  private recoveryCount = 0;
  private pendingSparks = 0;
  private rivalSparks = 0;
  private contactTimer = 0;
  /** Resolved render budget for this device (see config/quality.ts). */
  private qualityPreset!: QualityPreset;
  private qualityTier: QualityTier = 'medium';
  private adaptiveResolution: AdaptiveResolution | null = null;
  private readonly frameTimes: number[] = [];
  private qualityDetected: QualityTier = 'medium';
  private perf: PerfSummary = perfSummary([]);
  private lastFrameStart = 0;
  private finishTime = 0;
  private readonly finishLook = new THREE.Vector3();
  private message: string | null = null;
  private messageTimer = 0;
  private newBest = false;
  private paused = false;
  private disposed = false;
  private readonly upVector = new THREE.Vector3();
  private readonly onResize = () => this.resize();
  private readonly onPowerKey = (e: KeyboardEvent) => {
    if (e.code === 'KeyE' || e.code === 'KeyQ') {
      e.preventDefault();
      if (!e.repeat) this.activatePowerUp();
    } else if (e.code === 'KeyR') {
      e.preventDefault();
      if (!e.repeat) this.activateSignature();
    }
  };

  constructor(container: HTMLElement, settings: PlayerSettings, raceDef: RaceDef = RACE_BY_ID.race1, save: CampaignSave = defaultSave()) {
    this.container = container;
    this.raceDef = raceDef;
    // Recover & apply armed Daily Spin Perk (single-race tactical boost!).
    const daily = loadDailyState();
    this.armedPerk = this.training ? null : daily.armedPerk;
    const baseEff = upgradeEffects(save);
    this.effects = {
      ...baseEff,
      topSpeedMul: baseEff.topSpeedMul * (this.armedPerk === 'gripKing' ? 1.04 : 1.0),
      accelMul: baseEff.accelMul * (this.armedPerk === 'gripKing' ? 1.06 : 1.0),
      gateCooldown: this.armedPerk === 'overcharge' ? Math.max(2.5, baseEff.gateCooldown - 0.8) : baseEff.gateCooldown,
      voltDuration: this.armedPerk === 'overcharge' ? baseEff.voltDuration + 0.65 : baseEff.voltDuration,
      shieldDuration: this.armedPerk === 'guardian' ? baseEff.shieldDuration + 1.5 : baseEff.shieldDuration,
      mineDisrupt: this.armedPerk === 'guardian' ? Math.max(0.8, baseEff.mineDisrupt * 0.65) : baseEff.mineDisrupt,
    };
    this.look = equippedLook(save);
    this.heroCharacter = this.look.characterId;
    this.heroRacer = RACER_BY_ID[this.heroCharacter] ?? RACER_BY_ID.hero;
    this.heroName = this.heroRacer.name;
    // Beginner collection: all four after Race 1 (migrated saves included); the starter
    // pair (Shield + Volt) during Race 1 itself.
    this.beginnerUnlocked = hasBeginnerPowerUps(save) || save.races?.race1?.completed === true;

    // Render budget first: everything below is sized from it.
    const { preset, adaptive, detected } = resolveQuality(settings.quality, this.deviceHints());
    this.qualityPreset = preset;
    this.qualityTier = preset.tier;
    this.qualityDetected = detected;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.setClearColor(PALETTE.skyTop);
    // Shadows: map size and count come from the quality preset (0 = no shadows at all).
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = preset.shadowMapSize >= 2048 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.adaptiveResolution = adaptive
      ? new AdaptiveResolution({ minScale: preset.minRenderScale, maxScale: 1, targetMs: 1000 / 60 })
      : null;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    // Custom sky + neon strip PMREM reflection studio so hulls gleam like real arcade supercars!
    this.scene.environment = createRacingEnvironment(this.renderer, this.raceDef.theme);
    this.scene.environmentIntensity = 0.85;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.layoutDef = TRACK_LAYOUTS[this.raceDef.layout];
    this.track = buildTrackData(this.raceDef.layout);
    this.opponentField = new OpponentField(this.track, this.layoutDef.obstacles);
    this.physics.setUpgrades(this.effects.topSpeedMul, this.effects.accelMul);
    // Per-race world theme: each race reads as a different place (beach tutorial,
    // alien day, sunset dusk, neon night, Robot Territory forge).
    const worldTheme: WorldTheme = this.raceDef.theme;
    // Rolling heightfield terrain the circuit is carved through; the road bank
    // strips, pillars and every scenery system sit on its heights.
    const terrain = buildTerrain(this.track, worldTheme, this.scene);
    // The verge glows in the world's own vivid colour, so each circuit has its own light.
    this.trackVisuals = buildTrackVisuals(this.track, this.raceDef.layout, terrain.heightAt, WORLD_THEMES[worldTheme].lake);
    this.scene.add(this.trackVisuals.group);
    // The road receives shadows; karts, obstacles and scenery cast them.
    this.trackVisuals.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
    });
    addSkyAndLighting(this.scene, worldTheme);
    // Remove the alien ringed planet: the sky reads as a city sky now.
    this.scene.children.filter((o) => o.type === 'Group' && o.position.distanceTo(new THREE.Vector3(-260, 310, -680)) < 1).forEach((o) => this.scene.remove(o));
    // Modern American street: sidewalks, towers, lamps, signals, crosswalks and industry.
    this.street = buildStreet(this.scene, this.track, worldTheme, terrain.heightAt);
    // World-specific landmarks: refineries, canopy giants, lava rivers, ice arches,
    // desert ruins, ocean domes and the orbital station ring.
    // (alien landmark scenery replaced by the street kit above)
    // The stage's signature environmental event (meteors, eruptions, storms...).
    this.trackEvents = new TrackEventDirector(this.scene, this.track, (raceDef.event ?? 'lightning') as TrackEventKind);
    this.groundAt = terrain.heightAt;

    // The player drives the selected racer's own machine: Marcus's Vanguard-1 kart or a
    // champion's battle vehicle (built by the same builder as their boss car).
    this.kart = createPlayerVehicle(this.heroRacer, {
      paint: this.look.paint,
      trail: this.look.trail,
      driverPalette: this.look.driverPalette,
    });
    // Upgrade player vehicle to metallic clearcoat lacquer + stronger emissive blooms + bolder scale!
    pbrUpgrade(this.kart.root);
    boostEmissiveMaterials(this.kart.root, 2.2);
    this.kart.root.scale.multiplyScalar(1.16);

    const stageChampion = CHAMPIONS[raceDef.stage as StageId] ?? BOSS_SPEC;
    this.rivalKart = createKartModel({
      driver: 'alien', theme: 'rival', plateNumber: '00',
      palette: { paint: stageChampion.palette.body, paintDark: stageChampion.palette.body2, nose: stageChampion.palette.accent, pods: stageChampion.palette.body2, stripe: stageChampion.palette.glow, glow: stageChampion.palette.glow, flame: stageChampion.palette.glow },
      driverPalette: stageChampion.driverPalette,
    });
    pbrUpgrade(this.rivalKart.root);
    boostEmissiveMaterials(this.rivalKart.root, 2.2);
    this.rivalKart.root.scale.setScalar(1.22);
    this.rivalKart.root.visible = false;
    for (const k of [this.kart, this.rivalKart]) {
      // Only the solid parts cast shadows: glass, flames and glows are skipped.
      k.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !((m.material as THREE.Material).transparent)) m.castShadow = true;
      });
      this.scene.add(k.root);
    }
    this.obstacles = buildObstacles(this.track, this.layoutDef.obstacles);
    this.obstacles.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.scene.add(this.obstacles.group);
    // Road-works props (jersey barriers, dumpsters) sit on the same collision footprint.
    this.obstacles.group.visible = false;
    this.streetProps = buildStreetObstacles(this.scene, this.track, this.layoutDef.obstacles);
    this.rival = new RivalRacer(this.track, {
      startIndex: this.gridIndex() - RIVAL_GRID_OFFSET,
      racingLine: RIVAL_GRID_LATERAL,
      obstacles: this.layoutDef.obstacles,
    });

    this.shadow = this.makeShadow(1.9);
    this.rivalShadow = this.makeShadow(1.9);

    this.particles = new ParticleSystem(this.scene, makeGlowDotTexture());
    this.skidmarks = new SkidmarkSystem(this.scene);
    this.wildlife = createWildlife(this.scene, this.track, { density: this.qualityPreset.wildlifeDensity });
    // Alive modern city skyscrapers, neon billboards & moving multi-lane traffic framing the circuit!
    this.cityTraffic = createCityTraffic(this.scene, this.track, worldTheme, { density: this.qualityPreset.propDensity });
    // Pooled 3D cinematic VFX: geodesic shock domes, chain lightning, beams, Mach rings & debris!
    this.vfx = new CinematicVfx(this.scene);
    this.powerFx = new PowerFx(this.scene);
    // PostFx initializes immediately after ChaseCamera is created below.
    this.powerGates = new PowerGateSystem(this.track, Math.random, undefined, this.training ? 1.5 : this.effects.gateCooldown, (this.beginnerUnlocked || this.training) ? powerPoolForRace(this.raceDef.id) : STARTER_POWER_UPS);
    this.playerPowerUps.shieldDuration = this.effects.shieldDuration;
    this.gateVisuals = this.powerGates.gates.map((g) => {
      const v = createGateVisual(g);
      this.scene.add(v.group);
      return v;
    });
    for (let i = 0; i < POWERUP.mine_max_live; i++) {
      const mv = createMineVisual();
      this.scene.add(mv.group);
      this.mineVisualPool.push(mv);
    }
    this.shockwaves = new ShockwavePool(this.scene);
    // Explosion flash sprites + comic-book impact words (pooled, zero per-hit allocation).
    {
      const flashTex = makeGlowDotTexture();
      for (let i = 0; i < 5; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.visible = false;
        this.scene.add(sp);
        this.flashPool.push({ sprite: sp, age: 1, life: 0.32, maxScale: 6 });
      }
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeImpactStarTexture('#ffffff'), transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
        sp.visible = false;
        sp.renderOrder = 200; // above beams and domes: the star is the headline shape
        this.scene.add(sp);
        this.starPool.push({ sprite: sp, age: 1, life: 0.5, size: 10, spin: 0 });
      }
      const words: Array<[string, string]> = [['WHAM!', '#ff4054'], ['BOOM!', '#ff9a2e'], ['POW!', '#ffd23f'], ['ZAP!', '#59f3ff'], ['FRIED!', '#b28cff'], ['SWAP!', '#ffd23f'], ['YOINK!', '#7dff8a'], ['WHOOP!', '#b28cff'], ['POP!', '#ff6bd9']];
      this.comicTextures = words.map(([w, c]) => makeComicWordTexture(w, c));
      for (let i = 0; i < 8; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
        sp.visible = false;
        sp.renderOrder = 60;
        sp.scale.set(6.6, 3.3, 1);
        this.scene.add(sp);
        this.comicPool.push({ sprite: sp, age: 99, baseY: 0 });
      }
    }
    this.initM8Visuals();
    this.shieldVisual = createShieldVisual(this.scene);
    this.voltVisual = createVoltVisual(this.scene, this.look.trail);
    this.rivalVoltVisual = createVoltVisual(this.scene, 0xb6ff3b);
    this.handMineProp = buildHandMineProp();
    this.handMineProp.position.set(0, 0.12, 0.05);
    this.handMineProp.visible = false;
    this.rivalKart.driver?.bone('Hand.R').add(this.handMineProp);
    // Marcus carries his own hand mine for the physical jump-out deployment.
    this.heroHandMineProp = buildHandMineProp();
    this.heroHandMineProp.position.set(0, 0.12, 0.05);
    this.heroHandMineProp.visible = false;
    this.kart.driver?.bone('Hand.R').add(this.heroHandMineProp);
    // Double Strike weapons, matched to each driver's identity.
    this.heroWeaponProp = buildWeaponProp('bazooka', 0xffa02e);
    this.bossWeaponProp = buildWeaponProp('cannon', 0xff4058);
    this.bossWeaponProp.scale.setScalar(1.25);
    this.attachWeaponProp(this.kart.driver, this.heroWeaponProp);
    this.attachWeaponProp(this.rivalKart.driver, this.bossWeaponProp);
    this.lockOn = buildLockOnMarker();
    this.scene.add(this.lockOn.group);
    // Double Strike rocket pool.
    for (let i = 0; i < 6; i++) {
      const mesh = buildRocketProp();
      this.scene.add(mesh);
      this.rockets.push({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, ownerId: '', targetId: '', shotNumber: 0, age: 0, mesh });
    }
    // Energy Blast projectile pool + AI shield bubbles.
    for (let i = 0; i < 6; i++) {
      const grp = buildRocketProp();
      grp.scale.setScalar(1.35);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowDotTexture(), color: 0xff8a1f, transparent: true, opacity: 0.8, depthWrite: false }));
      halo.scale.set(2.8, 2.8, 1);
      grp.add(halo);
      grp.visible = false;
      this.scene.add(grp);
      this.projectiles.push({ active: false, x: 0, y: -50, z: 0, vx: 0, vz: 0, ownerId: '', targetId: '', turnRate: 0, age: 0, mesh: grp });
      this.aiShieldVisuals.push(createShieldVisual(this.scene));
    }
    for (let i = 0; i < 3; i++) {
      const prop = buildRocketProp();
      prop.scale.setScalar(1.35);
      prop.visible = false;
      this.scene.add(prop);
      this.carryProps.push(prop);
    }
    window.addEventListener('keydown', this.onPowerKey);

    this.chase = new ChaseCamera(this.aspect());
    // HDR Bloom + Speed-driven Chromatic Aberration + Warm Boost Tint (with safe fallback on software WebGL).
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || window.innerWidth < 900;
    let fx: PostFx | null = null;
    try {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      fx = new PostFx(this.renderer, this.scene, this.chase.camera, w, h, isMobile);
    } catch {
      fx = null;
    }
    this.renderer.info.autoReset = false;
    this.postFx = fx;
    if (fx) {
      fx.setBloomEnabled(this.qualityPreset.postFx && this.qualityTier !== 'low');
      fx.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    }
    this.applyParticleScale(this.qualityPreset.particleScale);
    this.chase.setMode(settings.cameraMode);
    this.setSteeringSensitivity(settings.steeringSensitivity);
    this.audio.setMuted(settings.sfxMuted);
    this.audio.setMusicMuted(settings.musicMuted);

    this.input.attach();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    this.resize();

    this.placeKartAt(this.gridIndex(), HERO_GRID_LATERAL);
    this.rival.reset(this.rival.index);
    this.lastTime = performance.now();
    const dbg = (globalThis as unknown as { __AR_DEBUG?: boolean }).__AR_DEBUG;
    if (dbg) (globalThis as unknown as { __arWorld?: GameWorld }).__arWorld = this;
    this.rafId = requestAnimationFrame(this.frame);
  }

  /** Mounts a weapon prop on the driver's chest so torso twist carries the aim. */
  private attachWeaponProp(driver: DriverRig | null, prop: THREE.Group): void {
    prop.visible = false;
    if (!driver) return;
    prop.position.set(0.34, 0.24, 0.16);
    driver.bone('Chest').add(prop);
  }

  /** Weapon flavour per vehicle category (cannon for heavy machines, gun otherwise). */
  private weaponFlavorFor(kind: string): WeaponFlavor {
    return kind === 'monster' || kind === 'truck' || kind === 'boss' ? 'cannon' : 'gun';
  }

  private makeShadow(radius: number): THREE.Mesh {
    const geo = new THREE.CircleGeometry(radius, 16);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ color: 0x0a0014, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    this.scene.add(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------- public API

  /** Circuit outline, start line, hazards and nitro canisters for the on-screen map. */
  getMap(): TrackMap {
    const t = this.track;
    const path: Array<[number, number]> = [];
    for (let i = 0; i < t.count; i += 6) path.push([t.points[i].x, t.points[i].z]);
    return {
      path,
      start: { x: t.points[0].x, z: t.points[0].z, heading: t.headings[0] },
      hazards: this.obstacles.instances.map((o) => [o.x, o.z]),
      boosts: this.trackVisuals.nitroPickups.map((b) => [b.position.x, b.position.z]),
    };
  }

  /** Signed distance along the track from the rival to the hero (positive = hero ahead). */
  private gapToRival(): number {
    if (!this.lapTracker || !this.rivalLap) return 0;
    return (this.lapTracker.getProgress() - this.rivalLap.getProgress()) * this.track.spacing;
  }

  /** Starts the race: grid introduction, countdown, then GO. Call from a user gesture. */
  start(): void {
    // One mounted world begins its race exactly once; duplicate start calls are ignored.
    if (this.startConsumed) return;
    this.startConsumed = true;
    this.audio.unlock();
    this.paused = false;
    this.resetRace();
  }

  restart(): void {
    this.startConsumed = true;
    this.audio.unlock();
    this.paused = false;
    this.resetRace();
  }

  manualRecover(): void {
    if (this.session.phase !== 'racing' && this.session.phase !== 'countdown') return;
    this.beginRecovery('manual');
  }

  setButton(name: ButtonName, pressed: boolean): void {
    this.input.setButton(name, pressed);
  }

  playUiClick(): void {
    this.audio.unlock();
    this.audio.playUiClick();
  }

  setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  isMuted(): boolean {
    return this.audio.isMuted();
  }

  setMusicMuted(muted: boolean): void {
    this.audio.setMusicMuted(muted);
  }

  isMusicMuted(): boolean {
    return this.audio.isMusicMuted();
  }

  setSteeringSensitivity(value: number): void {
    const v = Math.min(STEERING_SENSITIVITY_RANGE.max, Math.max(STEERING_SENSITIVITY_RANGE.min, value));
    this.steerSensitivity = v;
  }

  setCameraMode(mode: CameraMode): void {
    this.chase.setMode(mode);
  }

  cycleCameraMode(): CameraMode {
    return this.chase.cycleMode();
  }

  togglePause(): boolean {
    this.paused = !this.paused;
    if (this.paused) this.input.releaseAll();
    return this.paused;
  }

  isPaused(): boolean {
    return this.paused;
  }

  private triggerHaptic(pattern: number[] = [20]): void {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
    } catch {
      // Haptics are optional.
    }
  }

  private bossName(): string {
    return this.raceDef.boss?.name ?? RIVAL_NAME;
  }

  private buildRacerMarkers(): HudSnapshot['racers'] {
    const st = this.physics.state;
    const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
    const list: HudSnapshot['racers'] = [{ x: st.x, z: st.z, heading: st.heading, color: '#ff8a1f', isPlayer: true, isBoss: false, name: this.heroName }];
    for (const e of this.opponentField.entries) list.push({ x: e.racer.state.x, z: e.racer.state.z, heading: e.racer.state.heading, color: hex(e.spec.palette.body), isPlayer: false, isBoss: false, name: e.spec.name });
    if (this.bossActive) list.push({ x: this.rival.state.x, z: this.rival.state.z, heading: this.rival.state.heading, color: '#ff4058', isPlayer: false, isBoss: true, name: this.bossName() });
    return list;
  }

  getHud(): HudSnapshot {
    const st = this.physics.state;
    const phase = this.session.phase;
    const nitroMeter = st.nitroActive
      ? st.nitroDuration > 0
        ? st.nitroRemaining / st.nitroDuration
        : 0
      : st.driftCharge;

    let nitroState: NitroState = 'idle';
    if (st.nitroActive) nitroState = 'active';
    else if (st.driftCharge >= V.drift_boost_threshold) nitroState = 'ready';
    else if (st.driftCharge > 0) nitroState = 'charging';

    const gap = this.nearestGap();
    const place = this.session.phase === 'finished' ? this.finalPosition : this.currentPlace;

    return {
      phase,
      countdown: Math.max(0, Math.ceil(this.session.countdownRemaining)),
      introProgress: phase === 'intro' ? 1 - this.session.introRemaining / RACE_INTRO_SECONDS : 0,
      lap: this.session.displayLap(),
      totalLaps: this.session.totalLaps,
      lapsCompleted: this.session.lapsCompleted,
      currentLapMs: phase === 'racing' ? this.session.currentLapMs() : 0,
      lastLapMs: this.session.lastLapMs,
      bestLapMs: this.session.bestLapMs,
      totalMs: phase === 'racing' ? this.session.raceTime * 1000 : this.session.finishTotalMs ?? 0,
      speedKph: Math.round(Math.max(0, st.forwardSpeed) * 3.6),
      nitroMeter: Math.min(1, Math.max(0, nitroMeter)),
      nitroState,
      driftTier: st.driftTier,
      drifting: st.drifting,
      fade: this.fadeAmount(),
      recovering: this.recovering,
      recoveryCount: this.recoveryCount,
      message: this.message,
      newBest: this.newBest,
      steer: st.steer,
      lapTimes: this.session.lapTimes.slice(),
      finishTotalMs: this.session.finishTotalMs,
      cameraMode: this.chase.getMode(),
      paused: this.paused,
      heroPos: { x: st.x, z: st.z, heading: st.heading },
      rivalPos: { x: this.rival.state.x, z: this.rival.state.z },
      mines: this.mines.mines.filter((m) => m.active).map((m) => [m.x, m.z] as [number, number]),
      greenGates: this.greenGatePoints,
      gap,
      position: place,
      totalRacers: this.totalRacers,
      raceId: this.raceDef.id,
      raceTitle: this.raceDef.name,
      raceSubtitle: this.raceDef.subtitle,
      raceKind: this.raceDef.kind,
      raceLaps: this.raceDef.laps,
      bossActive: this.bossActive,
      heroCharacter: this.heroCharacter,
      overtakes: this.overtakes,
      powerUpsUsed: this.stats.shieldActivations + this.stats.voltActivations + this.stats.blastActivations + this.stats.mineActivations + this.stats.doubleStrikeActivations + this.stats.gravityFlips + this.stats.shrinkRays + this.stats.alienEggs + this.stats.blackHoles + this.stats.bodySwaps + this.stats.ufoAbductions + this.stats.cloneDecoysUsed,
      hitsTaken: this.stats.mineHitsTaken,
      tutorialCue: this.tutorialCueText(),
      racers: this.buildRacerMarkers(),
      outcome: this.session.outcome,
      heroName: this.heroName,
      rivalName: this.raceDef.boss?.name ?? this.raceDef.opponents[0]?.name ?? '',
      armedPerk: this.armedPerk,
      armedPerkLabel: this.armedPerk ? `${PERK_BY_ID[this.armedPerk].icon} ${PERK_BY_ID[this.armedPerk].name}` : null,
      steeringSensitivity: this.steerSensitivity,
      heldPowerUp: this.playerPowerUps.held,
      shieldActive: this.playerPowerUps.shieldActive,
      shieldRemaining: this.playerPowerUps.shieldRemaining,
      shieldDuration: this.playerPowerUps.shieldDuration,
      voltSurgeActive: this.physics.state.voltSurgeActive,
      voltSurgeRemaining: this.physics.state.voltSurgeRemaining,
      voltSurgeDuration: this.physics.state.voltSurgeDuration || POWERUP.volt_duration,
      powerPoolSize: this.powerGates.pool.length,
      gravityActive: this.physics.state.gravityRemaining > 0,
      shrinkActive: this.physics.state.shrinkRemaining > 0,
      comicImpact: this.comicImpactTimer > 0 ? this.comicImpactSeq : 0,
      replayWipe: this.replayWipeSeq,
      ticker: this.tickerItems,
      rivalCallout: this.rivalCallout
        ? { id: this.rivalCallout.id, name: this.rivalCallout.name, text: this.rivalCallout.text, life: Math.max(0, this.rivalCallout.ttl / this.rivalCallout.total) }
        : null,
      boostActive: this.physics.state.nitroActive || this.physics.state.voltSurgeActive,
      eggActive: this.m8EggFx.has('player'),
      mineDisruptRemaining: this.physics.state.mineDisruptRemaining,
      impactFlash: this.impactFlashTimer > 0 ? Math.min(0.24, this.impactFlashTimer * 0.7) : 0,
      powerFlash: this.powerFlashTimer > 0 ? Math.min(1, this.powerFlashTimer / 0.55) * this.powerFlashPeak : 0,
      powerFlashColor: `#${this.powerFlashColor.toString(16).padStart(6, '0')}`,
      nearbyCoolingGate: this.nearbyCoolingSeconds(),
      slotFullHint: this.slotFullHintTimer > 0,
      pulseMineUnlocked: isPulseMineUnlocked(),
      pulseMineJustUnlocked: this.pulseMineJustUnlocked,
      shockwaveAvailable: this.heroCharacter === 'hero',
      shockwaveReady: this.heroCharacter === 'hero' && !this.shockwaveUsed,
      shockwaveUsed: this.shockwaveUsed,
      empNovaAvailable: this.heroCharacter === 'robot',
      empNovaUsed: this.empUsed,
      empNovaReady: this.heroCharacter === 'robot' && !this.empUsed,
      beginnerUnlocked: this.beginnerUnlocked,
      training: this.training,
      assistedDrift: this.assistedDriftActive,
      onDriftStrip: this.playerOnStrip,
      deployingMine: this.playerDeploy !== null,
      doubleStrikeActive: this.playerStrike !== null,
      airborne: st.airborne,
      // Alien Egg parasite: the HUD shows a loud "CONTROLS REVERSED" warning.
      controlsReversed: st.steerReversedRemaining > 0,
      controlsReversedRemaining: st.steerReversedRemaining,
      // Elimination race state.
      eliminationActive: this.raceDef.kind === 'elimination',
      eliminationFinalists: this.elimination.config.finalists,
      eliminationRacersLeft: this.raceDef.kind === 'elimination'
        ? this.eliminationEntries().filter((e) => !e.eliminated).length
        : this.totalRacers,
      eliminationCountdown: this.elimination.timeToCheckpoint,
      eliminationLastPlace: (() => {
        if (this.raceDef.kind !== 'elimination') return null;
        const last = EliminationDirector.lastPlace(this.eliminationEntries());
        return last ? this.racerLabel(last.id) : null;
      })(),
      eliminationLastVictim: this.elimination.lastEliminated ? this.racerLabel(this.elimination.lastEliminated.id) : null,
      eliminationComplete: this.elimination.complete,
      eliminationStatus: this.eliminationStatusText,
      playerEliminated: this.eliminatedIds.has('player'),
      standings: this.classification,
      // Environmental event banner.
      eventName: this.trackEvents.hudState().name,
      eventWarnIn: this.trackEvents.hudState().warnIn,
      eventInHazard: this.trackEvents.hudState().inHazard,
      // Signature ability of the selected racer.
      signatureName: this.heroRacer.ability.name,
      signatureId: this.signatureId,
      signatureReady: !this.signatureConsumed,
      signatureUsed: this.signatureConsumed,
      stageId: this.raceDef.stage,
      stageName: STAGE_BY_ID[this.raceDef.stage]?.name ?? '',
      stageOrder: STAGE_BY_ID[this.raceDef.stage]?.order ?? 1,
      podiumActive: this.podiumActive,
      podiumNames: this.podiumNames.slice(),
      nearMisses: this.stats.nearMisses,
      wrongWay: this.wrongWay,
      wrongWayTurn: this.wrongWayTurn,
    };
  }

  /** Diagnostics for the perf harness: scene complexity + the last frame's timings. */
  getDebugStats(): { drawCalls: number; triangles: number; geometries: number; textures: number; meshes: number; lastSimMs: number; lastRenderMs: number } {
    let meshes = 0;
    this.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      meshes,
      lastSimMs: this.debugSimMs,
      lastRenderMs: this.debugRenderMs,
    };
  }

  /** Live racers for the power-up effects layer (player, AI field and champion). */
  private powerFxRacers(): PowerFxRacer[] {
    const st = this.physics.state;
    const list: PowerFxRacer[] = [{
      id: 'player', x: st.x, y: st.y, z: st.z, heading: st.heading,
      shield: this.playerPowerUps.shieldActive, volt: st.voltSurgeActive,
      boost: st.nitroActive || st.manualBoostActive, exhaustZ: -2.95,
    }];
    for (const e of this.opponentField.entries) {
      if (this.eliminatedIds.has(e.spec.id)) continue;
      const rs = e.racer.state;
      list.push({
        id: e.spec.id, x: rs.x, y: rs.y, z: rs.z, heading: rs.heading,
        shield: e.racer.shielded, volt: (rs as { voltSurgeActive?: boolean }).voltSurgeActive ?? false, boost: false,
      });
    }
    if (this.bossActive) {
      const rs = this.rival.state;
      list.push({ id: 'boss', x: rs.x, y: rs.y, z: rs.z, heading: rs.heading, shield: this.rival.shielded, volt: this.rival.voltActive, boost: false });
    }
    return list;
  }

  dispose(): void {
    this.disposePodium();
    this.trackEvents.dispose();
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    this.input.detach();
    this.audio.dispose();
    this.particles.dispose();
    this.skidmarks.dispose();
    this.wildlife.dispose();
    this.cityTraffic.dispose();
    this.vfx.dispose();
    this.powerFx.dispose();
    this.street?.dispose();
    this.streetProps?.dispose();
    this.postFx?.dispose();
    this.clearOpponentModels();
    this.opponentField.clear();
    window.removeEventListener('keydown', this.onPowerKey);
    this.gateVisuals.forEach((v) => v.dispose());
    this.kart.dispose();
    this.rivalKart.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Green PowerGate positions (for the race map). */
  get greenGatePoints(): Array<[number, number]> {
    return this.powerGates.gates.filter((g) => g.spec.category === 'green').map((g) => [g.x, g.z] as [number, number]);
  }

  /**
   * Manual activation of the player's stored green-gate power-up.
   * Only runs on an explicit call (button press or E/Q key). Never auto-fires.
   */
  activatePowerUp(): boolean {
    if (this.paused || this.session.phase !== 'racing' || this.recovering) return false;
    if (this.playerDeploy || this.playerStrike) return false;
    // Double Strike never burns the slot without a valid locked target.
    let strikeTargetId: string | null = null;
    if (this.playerPowerUps.held === 'doubleStrike') {
      strikeTargetId = this.pickPlayerStrikeTarget();
      if (!strikeTargetId) {
        this.showMessage('DOUBLE STRIKE: NO TARGET IN RANGE', 1.4);
        return false;
      }
    }
    // Targeted advanced powers never burn the slot without a valid target ahead.
    let m8TargetId: string | null = null;
    const heldKind = this.playerPowerUps.held;
    if (heldKind === 'gravityFlip' || heldKind === 'shrinkRay' || heldKind === 'alienEgg' || heldKind === 'bodySwap' || heldKind === 'ufoAbduction') {
      const range = heldKind === 'gravityFlip' ? POWERUP.gravity_flip_range
        : heldKind === 'shrinkRay' ? POWERUP.shrink_range
        : heldKind === 'alienEgg' ? POWERUP.alien_egg_range
        : heldKind === 'bodySwap' ? POWERUP.body_swap_range
        : POWERUP.ufo_range;
      m8TargetId = this.m8TargetAhead('player', range, heldKind === 'bodySwap');
      if (heldKind === 'bodySwap' && m8TargetId) {
        const tr = this.resolveRacer(m8TargetId);
        const pIdx = projectToTrack(this.track, this.physics.state.x, this.physics.state.z, this.kartIndex).index;
        const n = this.track.count;
        if (!this.training && (!tr || tr.index < 55 || tr.index > n - 55 || pIdx < 55 || pIdx > n - 55)) m8TargetId = null; // training: swap anywhere
      }
      if (!m8TargetId) {
        this.showMessage(`${powerUpName(heldKind).toUpperCase()}: NO TARGET IN RANGE`, 1.4);
        return false;
      }
      if (heldKind === 'alienEgg' && this.m8EggFx.has(m8TargetId)) {
        this.showMessage('ALIEN EGG: ALREADY ON THAT KART!', 1.4);
        return false;
      }
      if (heldKind === 'ufoAbduction' && this.m8Ufo?.active) {
        this.showMessage('UFO BUSY!', 1.4);
        return false;
      }
    }
    const ev = this.playerPowerUps.activate();
    if (!ev || ev.type !== 'activated') return false;
    const st = this.physics.state;
    if (ev.powerUp === 'plasmaShield') {
      this.stats.shieldActivations += 1;
      this.audio.playShieldActivate();
      this.shockwaves.spawn(st.x, st.y - V.ride_height, st.z, 0x3be8ff, 6.5, 0.45);
      this.vfx.spawnDome(st.x, st.y, st.z, 0x3be8ff, 0xffffff, 7.5, 0.65);
      this.powerFx.nova(st.x, st.y + 1.0, st.z, 0x3be8ff, 9, 0.7);
      this.showMessage('PLASMA SHIELD ON!', 1.2);
      this.triggerHaptic([25, 20, 25]);
    } else if (ev.powerUp === 'voltSurge') {
      this.stats.voltActivations += 1;
      this.physics.triggerVoltSurge(this.effects.voltDuration, V.maximum_speed * this.effects.topSpeedMul * 1.24);
      this.audio.playVoltSurge();
      this.shockwaves.spawn(st.x, st.y - V.ride_height, st.z, 0x59f3ff, 9.5, 0.55);
      this.vfx.spawnMachRing(st.x, st.y + 1.1, st.z, st.heading, 0x59f3ff, 0.55);
      this.powerFx.nova(st.x, st.y + 1.0, st.z, 0xffd23f, 14, 0.85);
      this.vfx.spawnLightning(st.x - 4, st.y + 9, st.z, st.x, st.y + 1.2, st.z, 0x59f3ff, 0.45, 1.5);
      this.vfx.spawnLightning(st.x + 4, st.y + 9, st.z, st.x, st.y + 1.2, st.z, 0xffd23f, 0.45, 1.5);
      this.showMessage('VOLT SURGE!', 1.2);
      this.triggerHaptic([25, 15, 25]);
    } else if (ev.powerUp === 'nitro') {
      this.stats.nitroActivations += 1;
      this.physics.triggerManualBoost(POWERUP.nitro_duration, POWERUP.nitro_boost_strength);
      this.audio.playNitro();
      this.shockwaves.spawn(st.x, st.y - V.ride_height, st.z, 0xffb02e, 9, 0.5);
      this.powerFx.nova(st.x, st.y + 1.0, st.z, 0xff9a2e, 16, 0.9);
      this.vfx.spawnMachRing(st.x, st.y + 1.1, st.z, st.heading, 0xff9a2e, 0.52);
      this.vfx.spawnMachRing(st.x - Math.sin(st.heading) * 2.8, st.y + 1.1, st.z - Math.cos(st.heading) * 2.8, st.heading, 0xffd23f, 0.48);
      this.vfx.spawnDebris(st.x - Math.sin(st.heading) * 2, st.y + 0.5, st.z - Math.cos(st.heading) * 2, 0xffb02e, 10, 12);
      this.showMessage('NITRO BOOST!', 1.2);
      this.triggerHaptic([30, 20, 40]);
    } else if (ev.powerUp === 'energyBlast') {
      this.stats.blastActivations += 1;
      const target = this.nearestRivalAhead(st, this.kartIndex, POWERUP.blast_range);
      this.blastCarryPlayer = { t: 0, fired: false, targetId: target ? this.idForState(target.state) : null };
      this.showMessage(target ? 'ENERGY BLAST FIRED!' : 'ENERGY BLAST!', 1.2);
      this.triggerHaptic([25, 15, 25]);
    } else if (ev.powerUp === 'doubleStrike') {
      this.stats.doubleStrikeActivations += 1;
      if (strikeTargetId) {
        this.playerStrike = { elapsed: 0, targetId: strikeTargetId, shots: 0, recoil: 0 };
        this.audio.playLockOn();
        this.showMessage('DOUBLE STRIKE LOCKED ON!', 1.4);
      }
      this.triggerHaptic([25, 15, 25]);
    } else if (ev.powerUp === 'gravityFlip') {
      this.stats.gravityFlips += 1;
      if (m8TargetId) this.m8ApplyGravityFlip(m8TargetId);
      this.showMessage('GRAVITY FLIP!', 1.2);
      this.triggerHaptic([35, 20, 35]);
    } else if (ev.powerUp === 'shrinkRay') {
      this.stats.shrinkRays += 1;
      if (m8TargetId) this.m8ApplyShrink(m8TargetId);
      this.showMessage('SHRINK RAY!', 1.2);
      this.triggerHaptic([35, 20, 35]);
    } else if (ev.powerUp === 'alienEgg') {
      this.stats.alienEggs += 1;
      if (m8TargetId) this.m8ApplyAlienEgg(m8TargetId);
      this.showMessage('ALIEN EGG FIRED!', 1.2);
      this.triggerHaptic([30, 20, 30]);
    } else if (ev.powerUp === 'pocketBlackHole') {
      this.stats.blackHoles += 1;
      this.m8SpawnBlackHole('player');
    } else if (ev.powerUp === 'cloneDecoys') {
      this.stats.cloneDecoysUsed += 1;
      this.m8SpawnDecoys('player');
    } else if (ev.powerUp === 'bodySwap') {
      this.stats.bodySwaps += 1;
      if (m8TargetId) this.m8BodySwap('player', m8TargetId);
    } else if (ev.powerUp === 'ufoAbduction') {
      this.stats.ufoAbductions += 1;
      if (m8TargetId) this.m8ApplyUfo(m8TargetId);
      this.showMessage('UFO INCOMING!', 1.2);
    } else {
      // pulseMine: Marcus physically jumps out, plants the bomb and jumps back in.
      this.stats.mineActivations += 1;
      this.startPlayerMineDeploy();
      this.showMessage('JUMPING OUT — PLANTING MINE!', 1.3);
      this.triggerHaptic([25, 15, 25]);
    }
    return true;
  }

  /** Chooses the side of the road centre Marcus hops out on (local +X = track-left). */
  private startPlayerMineDeploy(): void {
    const st = this.physics.state;
    const proj = projectToTrack(this.track, st.x, st.z, this.kartIndex);
    this.playerDeploy = { t: 0, side: proj.lateral >= 0 ? 1 : -1, planted: false };
  }

  /** Advances the player's deployment / Double Strike sequences (called per sim step). */
  private advancePlayerSequences(dt: number): void {
    if (this.playerDeploy) {
      const d = this.playerDeploy;
      const prev = d.t;
      d.t = Math.min(1, d.t + dt / POWERUP.player_mine_deploy_seconds);
      if (!d.planted && prev < POWERUP.mine_plant_point && d.t >= POWERUP.mine_plant_point) {
        d.planted = true;
        this.pendingPlantIds.push('player');
      }
      if (d.t >= 1) this.playerDeploy = null;
    }
    if (this.playerStrike) {
      const s = this.playerStrike;
      s.elapsed += dt;
      s.recoil = Math.max(0, s.recoil - dt * 3.2);
      if (s.shots === 0 && s.elapsed >= POWERUP.double_strike_shot_1) {
        s.shots = 1;
        s.recoil = 1;
        this.fireRocket('player', this.physics.state, s.targetId, 1);
      } else if (s.shots === 1 && s.elapsed >= POWERUP.double_strike_shot_2) {
        s.shots = 2;
        s.recoil = 1;
        this.fireRocket('player', this.physics.state, s.targetId, 2);
      }
      if (s.elapsed >= POWERUP.double_strike_seconds) this.playerStrike = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Advanced abilities (M8): Gravity Flip, Shrink Ray, Alien Egg, Pocket Black
  // Hole, Clone Decoys, Body Swap and UFO Abduction. Shared by player and AI
  // under identical rules: one slot, manual activation, Plasma Shield absorbs
  // the targeted ones, nobody is ever permanently disabled.
  // ---------------------------------------------------------------------------

  /** Builds the pooled M8 visuals (UFO + two black holes) once per race world. */
  private initM8Visuals(): void {
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 16), new THREE.MeshBasicMaterial({ color: 0x050208 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.22, 10, 36), new THREE.MeshBasicMaterial({ color: 0xc86bff }));
      ring.rotation.x = Math.PI / 2.4;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.1, 8, 32), new THREE.MeshBasicMaterial({ color: 0x2de2e6 }));
      ring2.rotation.x = Math.PI / 1.7;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowDotTexture(), color: 0x9d6bff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(8, 8, 1);
      group.add(core, ring, ring2, glow);
      group.scale.setScalar(1.45);
      group.visible = false;
      this.scene.add(group);
      this.m8BlackHoles.push({ active: false, t: 0, x: 0, y: 0, z: 0, group, ring, affected: new Set<string>() });
    }
    const ufo = this.buildUfoProp();
    ufo.group.scale.setScalar(1.35);
    ufo.group.visible = false;
    this.scene.add(ufo.group);
    this.m8Ufo = { active: false, targetId: '', t: 0, dropped: false, group: ufo.group, beam: ufo.beam };
  }

  private buildUfoProp(): { group: THREE.Group; beam: THREE.Mesh } {
    const group = new THREE.Group();
    const hullMat = new THREE.MeshLambertMaterial({ color: 0xb8c4d8 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.5, 0.55, 24), hullMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7dff8a, emissive: 0x1d5a2a }));
    dome.position.y = 0.25;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.14, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.22;
    group.add(disc, dome, rim);
    for (let i = 0; i < 6; i++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff4054 : 0x2de2e6 }));
      const a = (i / 6) * Math.PI * 2;
      lamp.position.set(Math.cos(a) * 2.0, -0.3, Math.sin(a) * 2.0);
      group.add(lamp);
    }
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.9, 6.4, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x9dffb0, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    );
    beam.position.y = -3.4;
    beam.visible = false;
    group.add(beam);
    return { group, beam };
  }

  /** Alien Egg prop that rides on the victim's kart until it hatches. */
  private buildEggProp(): THREE.Group {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), new THREE.MeshLambertMaterial({ color: 0xd8ffd0 }));
    shell.scale.set(1, 1.28, 1);
    g.add(shell);
    const spotMat = new THREE.MeshLambertMaterial({ color: 0x7ed957 });
    for (const [x, y, z] of [[-0.25, 0.34, 0.45], [0.34, -0.1, 0.45], [0.1, 0.5, 0.38], [-0.38, -0.2, 0.42]] as Array<[number, number, number]>) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), spotMat);
      spot.position.set(x, y, z);
      g.add(spot);
    }
    // Glowing fissure ring: the tell that it is about to open. Pulsed in advanceM8Effects.
    const fissure = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.055, 6, 22),
      new THREE.MeshBasicMaterial({ color: 0x9dff5c, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    fissure.rotation.x = Math.PI / 2;
    fissure.position.y = 0.06;
    fissure.name = 'egg-fissure';
    g.add(fissure);
    return g;
  }

  /** The hatched creature: a wobbly little alien clinging to the victim's kart. */
  private buildCreatureProp(): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x7ed957 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), bodyMat);
    body.scale.set(1, 0.85, 1.1);
    g.add(body);
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 6), bodyMat);
      stalk.position.set(sx * 0.18, 0.48, 0.18);
      stalk.rotation.z = sx * -0.25;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      eye.position.set(sx * 0.28, 0.72, 0.2);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0x14142a }));
      pupil.position.set(sx * 0.28, 0.74, 0.31);
      g.add(stalk, eye, pupil);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 3, 8), bodyMat);
      arm.position.set(sx * 0.5, 0.05, 0.1);
      arm.rotation.z = sx * 1.1;
      g.add(arm);
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14), new THREE.MeshBasicMaterial({ color: 0x5a1020 }));
    mouth.position.set(0, -0.05, 0.44);
    g.add(mouth);
    return g;
  }

  private disposePropTree(root: THREE.Object3D): void {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((m) => m.dispose());
    });
    root.removeFromParent();
  }

  /** Clears every live M8 effect (race reset). Removed props are disposed; clones share geometry and are only detached. */
  private clearM8Effects(): void {
    for (const fx of this.m8EggFx.values()) this.disposePropTree(fx.prop);
    this.m8EggFx.clear();
    this.m8ShrinkDur.clear();
    for (const h of this.m8BlackHoles) { h.active = false; h.group.visible = false; h.affected.clear(); }
    for (const d of this.m8Decoys) for (const c of d.clones) c.removeFromParent();
    this.m8Decoys.length = 0;
    if (this.m8Ufo) { this.m8Ufo.active = false; this.m8Ufo.group.visible = false; this.m8Ufo.beam.visible = false; this.m8Ufo.targetId = ''; }
    this.kart.root.scale.setScalar(1);
    this.rivalKart.root.scale.setScalar(1.12);
  }

  private m8ModelRoot(id: string): THREE.Object3D | null {
    if (id === 'player') return this.kart.root;
    if (id === 'boss') return this.rivalKart.root;
    const m = /^opp-(\d+)$/.exec(id);
    if (m) return this.opponentModels[Number(m[1])]?.root ?? null;
    return null;
  }

  private m8IsShielded(id: string): boolean {
    if (id === 'player') return this.playerPowerUps.shieldActive;
    return this.findAiRacer(id)?.shielded ?? false;
  }

  /** Plasma Shield absorbs a targeted advanced power and discharges. */
  private m8TryAbsorb(id: string): boolean {
    if (id === 'player') {
      if (!this.playerPowerUps.tryAbsorb()) return false;
      const st = this.physics.state;
      this.spawnFlash(st.x, st.y + 0.4, st.z, 0x3be8ff, 7, 0.3);
      this.audio.playShieldAbsorb();
      this.showMessage('SHIELD BLOCKED IT!', 1.4);
      this.triggerHaptic([25, 20, 25]);
      return true;
    }
    const racer = this.findAiRacer(id);
    if (!racer || !racer.absorbShield()) return false;
    const rs = racer.state;
    this.burstSparks(rs.x, rs.y, rs.z, 0x3be8ff, 18, 11);
    this.spawnFlash(rs.x, rs.y + 0.4, rs.z, 0x3be8ff, 6, 0.3);
    if (Math.hypot(rs.x - this.physics.state.x, rs.z - this.physics.state.z) < 55) this.audio.playShieldAbsorb();
    return true;
  }

  /** Nearest racer ahead of `fromId` within range (optionally skipping shielded targets). */
  private m8TargetAhead(fromId: string, range: number, skipShielded = false): string | null {
    const from = this.resolveRacer(fromId);
    if (!from) return null;
    let bestAlong = Infinity;
    let best: string | null = null;
    for (const id of ['player', ...this.allAiRacers().map((r) => r.id)]) {
      if (id === fromId) continue;
      if (skipShielded && this.m8IsShielded(id)) continue;
      const r = this.resolveRacer(id);
      if (!r) continue;
      const { along, across } = this.relativeOffsets(from.index, from.state.x, from.state.z, r.state.x, r.state.z);
      if (along > 3 && along <= range && Math.abs(across) < 14 && along < bestAlong) {
        bestAlong = along;
        best = id;
      }
    }
    return best;
  }

  /** A lateral that keeps a swapped/dropped kart clear of any obstacle at that sample. */
  private m8SafeLateral(index: number, lateral: number): number {
    const n = this.track.count;
    let lat = Math.max(-7.5, Math.min(7.5, lateral));
    for (const ob of this.layoutDef.obstacles) {
      let d = ob.sample - index;
      d = (((d + n / 2) % n) + n) % n - n / 2;
      const alongM = d * this.track.spacing;
      if (Math.abs(alongM) < ob.radius + 3.4 && Math.abs(lat - ob.lateral) < ob.radius + 2.4) {
        lat = Math.max(-7.5, Math.min(7.5, ob.lateral + (lat >= ob.lateral ? 1 : -1) * (ob.radius + 2.7)));
      }
    }
    return lat;
  }

  /** World point at a fractional centreline sample and lateral offset. */
  private m8TrackPoint(samplesFloat: number, lateral: number): { x: number; y: number; z: number; heading: number; index: number } {
    const n = this.track.count;
    const wrapped = (((samplesFloat % n) + n) % n);
    const i = Math.floor(wrapped) % n;
    const j = (i + 1) % n;
    const f = wrapped - Math.floor(wrapped);
    const a = this.track.points[i], b = this.track.points[j];
    return {
      x: a.x + (b.x - a.x) * f + this.track.rightX[i] * lateral,
      y: a.y + (b.y - a.y) * f,
      z: a.z + (b.z - a.z) * f + this.track.rightZ[i] * lateral,
      heading: this.track.headings[i],
      index: i,
    };
  }

  private m8NearPlayer(id: string, dist = 60): boolean {
    const r = this.resolveRacer(id);
    if (!r) return false;
    const st = this.physics.state;
    return Math.hypot(r.state.x - st.x, r.state.z - st.z) < dist;
  }

  /** Gravity Flip on a target: shield may absorb; otherwise they float, then slam. */
  private m8ApplyGravityFlip(targetId: string): boolean {
    const r = this.resolveRacer(targetId);
    if (!r) return false;
    if (this.m8TryAbsorb(targetId)) return true;
    if (targetId === 'player') {
      this.physics.applyGravityFlip();
      this.impactFlashTimer = 0.45;
      this.chase.shake(0.45);
      this.kart.reactImpact(6);
      this.audio.playGravityFlip();
      this.showMessage('GRAVITY FLIP! YOU ARE FLOATING!', 1.6);
      this.triggerHaptic([40, 30, 40]);
    } else {
      const racer = this.findAiRacer(targetId);
      if (!racer) return false;
      racer.applyGravityFlip();
      if (this.m8NearPlayer(targetId)) this.audio.playGravityFlip();
    }
    this.burstSparks(r.state.x, r.state.y + 0.5, r.state.z, 0xb28cff, 22, 10);
    this.spawnFlash(r.state.x, r.state.y + 0.6, r.state.z, 0xb28cff, 7, 0.32);
    this.vfx.spawnGravityVortex(r.state.x, r.state.y + 0.5, r.state.z, 0xb28cff, 1.8);
    if (this.m8NearPlayer(targetId, 55)) this.spawnComic(7, r.state.x, r.state.y, r.state.z);
    return true;
  }

  /** Shows a rival's face and one line of attitude for a couple of seconds. */
  private callRival(id: string, text: string, seconds = 3.2): void {
    if (!id || id === 'player') return;
    // Racer ids are 'player' | 'boss' | 'opp-<index>'; the spec carries the identity.
    const m = /^opp-(\d+)$/.exec(id);
    const boss = this.raceDef.boss;
    const spec = m ? this.opponentField.entries[Number(m[1])]?.spec : id === 'boss' ? boss : undefined;
    const name = spec?.name ?? id.toUpperCase();
    // The HUD resolves portraits by id, so pass the *spec* id (champion ids have artwork; the
    // internal 'boss'/'opp-n' ids do not).
    const portraitKey = spec?.id ?? id;
    // Never stack callouts: the newest line wins, which keeps the screen readable.
    this.rivalCallout = { id: portraitKey, name, text, ttl: seconds, total: seconds };
  }

  /**
   * Broadcast ticker: one line of race commentary, newest first. Cheap by design — a short
   * array and a single CSS-transform marquee, no per-frame work. Only racing laps produce
   * lines, so the countdown and results screens stay quiet.
   */
  private pushTicker(text: string, tone: 'up' | 'down' | 'flat' = 'flat'): void {
    if (this.session.phase !== 'racing') return;
    // Position can flap while the pack is nose-to-tail. Repeat lines are dropped, and
    // place-change lines are rate-limited, so the feed reads as commentary, not noise.
    if (this.tickerItems[0]?.text === text) return;
    if (tone !== 'flat') {
      if (this.tickerCooldown > 0) return;
      this.tickerCooldown = 1.2;
    }
    this.tickerSeq += 1;
    this.tickerItems.unshift({ id: this.tickerSeq, text, tone });
    if (this.tickerItems.length > 8) this.tickerItems.length = 8;
  }

  /**
   * Shared power-cast staging: hit-stop, screen flash, camera kick, a thick two-tone beam,
   * expanding shockwave rings and a comic word that is always drawn (previously it was
   * distance-gated, so the shots that mattered most — the distant hits — had no word at all).
   *
   * Everything here is pooled or fixed-cost, so it stays inside the Low preset's budget.
   */
  private stagePowerCast(
    targetId: string,
    color: number,
    word: number,
    opts: { beamRadius?: number; shake?: number; flashPeak?: number; ringRadius?: number; freeze?: number; domeColor?: number; taunt?: string; label?: string } = {},
  ): void {
    const r = this.resolveRacer(targetId);
    if (!r) return;
    const fromY = this.physics.state.y + 1.15;
    const toY = r.state.y + 1.0;
    // 1. lock + cast: the world drops to 15% speed and the screen washes in the power colour.
    this.castFreeze = Math.max(this.castFreeze, opts.freeze ?? 0.1);
    this.powerFlashTimer = 0.55;
    this.powerFlashColor = color;
    this.powerFlashPeak = opts.flashPeak ?? 0.55;
    this.chase.shake(opts.shake ?? 0.55);
    this.triggerHaptic([40, 25, 40]);
    // 2. connection: thick outer beam + white-hot core, both longer-lived than a shot.
    this.vfx.spawnBeam(this.physics.state.x, fromY, this.physics.state.z, r.state.x, toY, r.state.z, color, opts.beamRadius ?? 1.15, 0.9);
    this.vfx.spawnBeam(this.physics.state.x, fromY, this.physics.state.z, r.state.x, toY, r.state.z, 0xffffff, (opts.beamRadius ?? 1.15) * 0.4, 0.65);
    // 3. impact: three staggered shockwaves centred on the victim.
    this.vfx.spawnMachRing(r.state.x, r.state.y + 0.9, r.state.z, r.state.heading, color, 0.55);
    this.vfx.spawnDome(r.state.x, r.state.y + 0.8, r.state.z, color, opts.domeColor ?? 0xffffff, opts.ringRadius ?? 22, 0.8);
    this.spawnFlash(r.state.x, r.state.y + 0.8, r.state.z, color, 14, 0.5);
    this.spawnStar(r.state.x, r.state.y + 1.2, r.state.z, color, 17, 0.6);
    this.burstSparks(r.state.x, r.state.y + 0.5, r.state.z, color, 30, 13, 0.7);
    // 4. the word, at any distance — this is the "I hit that one" beat.
    this.spawnComic(word, r.state.x, r.state.y, r.state.z);
    if (targetId === 'player') this.replayWipeSeq += 1;
    this.comicImpactTimer = 0.22;
    this.comicImpactSeq += 1;
    this.powerHitMarker = { id: targetId, t: 5.0, color };
    // The victim reacts, in their own voice, while their kart is still sparking.
    this.callRival(targetId, opts.taunt ?? 'HEY!');
    if (opts.label) {
      this.pushTicker(
        targetId === 'player' ? `${opts.label} — YOU ARE HIT` : `${this.racerLabel(targetId)} ${opts.label === 'ALIEN EGG' ? 'EGGED' : 'ZAPPED'}`,
        targetId === 'player' ? 'down' : 'up',
      );
    }
    void this.showMessage;
  }

  /** Shrink Ray on a target: tiny + slow for a few seconds. */
  private m8ApplyShrink(targetId: string): boolean {
    const r = this.resolveRacer(targetId);
    if (!r) return false;
    if (this.m8TryAbsorb(targetId)) return true;
    if (targetId === 'player') {
      this.physics.applyShrink();
      this.m8ShrinkDur.set('player', POWERUP.shrink_seconds);
      this.impactFlashTimer = 0.35;
      this.chase.shake(0.35);
      this.audio.playShrinkRay();
      this.showMessage('SHRUNK! YOU ARE TINY!', 1.5);
      this.triggerHaptic([30, 20, 30]);
    } else {
      const racer = this.findAiRacer(targetId);
      if (!racer) return false;
      racer.applyShrink();
      this.m8ShrinkDur.set(targetId, POWERUP.shrink_seconds);
      if (this.m8NearPlayer(targetId)) this.audio.playShrinkRay();
    }
    // Staged cast: hit-stop, screen flash, thick beam, shockwaves, always-on ZAP! word.
    this.stagePowerCast(targetId, 0xff6bd9, 3, { beamRadius: 1.15, ringRadius: 20, flashPeak: 0.6, taunt: 'WHO TURNED OUT THE LIGHTS?', label: 'SHRINK RAY' });
    return true;
  }

  /** Alien Egg attached to a target's kart (hatches in advanceM8Effects). */
  private m8ApplyAlienEgg(targetId: string): boolean {
    const r = this.resolveRacer(targetId);
    const root = this.m8ModelRoot(targetId);
    if (!r || !root || this.m8EggFx.has(targetId)) return false;
    if (this.m8TryAbsorb(targetId)) return true;
    const prop = this.buildEggProp();
    // Cockpit-sized, not a prop on the bumper: it has to be legible at racing distance.
    prop.position.set(0, 2.55, -0.55);
    prop.scale.setScalar(2.0);
    root.add(prop);
    this.m8EggFx.set(targetId, { phase: 'attached', t: POWERUP.alien_egg_attach_seconds, prop });
    if (targetId === 'player') {
      this.audio.playEggAttach();
      this.chase.shake(0.3);
      this.showMessage('ALIEN EGG ATTACHED — IT IS WIGGLING…', 1.6);
      this.triggerHaptic([25, 30, 25]);
    } else if (this.m8NearPlayer(targetId)) {
      this.audio.playEggAttach();
    }
    if (this.m8NearPlayer(targetId, 55)) this.spawnComic(8, r.state.x, r.state.y, r.state.z);
    this.stagePowerCast(targetId, 0x9dff5c, 0, { beamRadius: 1.0, ringRadius: 16, flashPeak: 0.5, taunt: 'GET IT OFF ME!', label: 'ALIEN EGG' });
    return true;
  }

  /** Pocket Black Hole dropped ahead of the owner's racing line. */
  private m8SpawnBlackHole(ownerId: string): boolean {
    const hole = this.m8BlackHoles.find((h) => !h.active);
    const from = this.resolveRacer(ownerId);
    if (!hole || !from) return false;
    const lat = ownerId === 'player'
      ? Math.max(-3.5, Math.min(3.5, projectToTrack(this.track, from.state.x, from.state.z, from.index).lateral))
      : Math.max(-3.5, Math.min(3.5, this.findAiRacer(ownerId)?.lateral ?? 0));
    const pt = this.m8TrackPoint(from.index + 14 / this.track.spacing, lat);
    hole.active = true;
    hole.t = 0;
    hole.x = pt.x;
    hole.y = pt.y + 2.1;
    hole.z = pt.z;
    hole.affected.clear();
    hole.group.position.set(pt.x, pt.y + 2.1, pt.z);
    hole.group.visible = true;
    if (ownerId === 'player') {
      this.audio.playBlackHole();
      this.showMessage('POCKET BLACK HOLE!', 1.4);
      this.triggerHaptic([35, 25, 35]);
    } else if (this.m8NearPlayer(ownerId)) {
      this.audio.playBlackHole();
    }
    if (this.m8NearPlayer(ownerId, 55)) this.spawnComic(7, pt.x, pt.y, pt.z);
    return true;
  }

  /** Three visual copies of the owner's vehicle racing alongside the real one. */
  private m8SpawnDecoys(ownerId: string): boolean {
    const root = this.m8ModelRoot(ownerId);
    if (!root) return false;
    for (let i = this.m8Decoys.length - 1; i >= 0; i--) {
      if (this.m8Decoys[i].ownerId === ownerId) {
        for (const c of this.m8Decoys[i].clones) c.removeFromParent();
        this.m8Decoys.splice(i, 1);
      }
    }
    const clones: THREE.Group[] = [];
    for (let k = 0; k < 3; k++) {
      const clone = root.clone(true) as THREE.Group;
      clone.traverse((o) => { (o as THREE.Mesh).castShadow = false; });
      clone.visible = true;
      this.scene.add(clone);
      clones.push(clone);
    }
    this.m8Decoys.push({ ownerId, t: 0, clones });
    if (ownerId === 'player') {
      this.audio.playClones();
      this.showMessage('CLONE DECOYS!', 1.3);
      this.triggerHaptic([25, 15, 25]);
    } else if (this.m8NearPlayer(ownerId)) {
      this.audio.playClones();
    }
    return true;
  }

  /** Drops a racer back along the track to a safe, obstacle-clear spot (UFO payoff). */
  private m8DropBack(id: string, metres: number): void {
    const backSamples = metres / this.track.spacing;
    if (id === 'player') {
      const st = this.physics.state;
      const proj = projectToTrack(this.track, st.x, st.z, this.kartIndex);
      if (proj.index < 75) return;
      const dest = proj.index - backSamples;
      const pt = this.m8TrackPoint(dest, this.m8SafeLateral(Math.floor(dest), proj.lateral));
      this.physics.teleportTo(pt.x, pt.z, pt.heading, Math.max(8, st.forwardSpeed * 0.5));
      this.kartIndex = pt.index;
      this.burstSparks(pt.x, pt.y + 0.4, pt.z, 0x9dffb0, 16, 8);
    } else {
      const racer = this.findAiRacer(id);
      if (!racer || racer.index < 75) return;
      const dest = racer.progressFloat - backSamples;
      racer.teleportTo(dest, this.m8SafeLateral(Math.floor(dest), racer.lateral));
      racer.setCruiseSpeed(Math.max(8, racer.state.forwardSpeed * 0.5));
      this.burstSparks(racer.state.x, racer.state.y + 0.4, racer.state.z, 0x9dffb0, 12, 7);
    }
  }

  /** UFO Abduction on a target (one at a time; shield may absorb). */
  private m8ApplyUfo(targetId: string): boolean {
    if (!this.m8Ufo || this.m8Ufo.active) return false;
    const r = this.resolveRacer(targetId);
    if (!r) return false;
    if (this.m8TryAbsorb(targetId)) return true;
    this.m8Ufo.active = true;
    this.m8Ufo.targetId = targetId;
    this.m8Ufo.t = 0;
    this.m8Ufo.dropped = false;
    this.m8Ufo.group.visible = true;
    this.m8Ufo.beam.visible = false;
    if (targetId === 'player') {
      this.audio.playUfo();
      this.showMessage('UFO ABDUCTION!', 1.6);
      this.impactFlashTimer = 0.4;
      this.triggerHaptic([40, 30, 40]);
    } else if (this.m8NearPlayer(targetId)) {
      this.audio.playUfo();
    }
    return true;
  }

  /** Extra model lift while the UFO beam holds this racer (0 when not abducted). */
  private m8UfoLiftFor(id: string): number {
    const u = this.m8Ufo;
    if (!u || !u.active || u.targetId !== id || u.t < 0.55 || u.t > 1.65) return 0;
    return Math.sin(Math.PI * ((u.t - 0.55) / 1.1)) * 3.4;
  }

  /** Body Swap: exchange track positions (and speeds) with a rival ahead. */
  private m8BodySwap(aId: string, bId: string): boolean {
    const n = this.track.count;
    const ra = this.resolveRacer(aId);
    const rb = this.resolveRacer(bId);
    if (!ra || !rb) return false;
    const nearLine = ra.index < 55 || ra.index > n - 55 || rb.index < 55 || rb.index > n - 55;
    if (nearLine && !this.training) return false; // training: swap anywhere, it's for testing
    this.vfx.spawnPortal(ra.state.x, ra.state.y + 1.2, ra.state.z, 0x2de2e6, 0xffd23f, 0.95);
    this.vfx.spawnPortal(rb.state.x, rb.state.y + 1.2, rb.state.z, 0xff3ea5, 0x2de2e6, 0.95);
    this.vfx.spawnLightning(ra.state.x, ra.state.y + 1.2, ra.state.z, rb.state.x, rb.state.y + 1.2, rb.state.z, 0x2de2e6, 0.65, 1.4);
    // Capture both placements before either kart moves.
    const capA = aId === 'player'
      ? { prog: projectToTrack(this.track, ra.state.x, ra.state.z, ra.index).index, lat: projectToTrack(this.track, ra.state.x, ra.state.z, ra.index).lateral, speed: ra.state.forwardSpeed }
      : { prog: (this.findAiRacer(aId)?.progressFloat ?? ra.index), lat: this.findAiRacer(aId)?.lateral ?? 0, speed: ra.state.forwardSpeed };
    const capB = bId === 'player'
      ? { prog: projectToTrack(this.track, rb.state.x, rb.state.z, rb.index).index, lat: projectToTrack(this.track, rb.state.x, rb.state.z, rb.index).lateral, speed: rb.state.forwardSpeed }
      : { prog: (this.findAiRacer(bId)?.progressFloat ?? rb.index), lat: this.findAiRacer(bId)?.lateral ?? 0, speed: rb.state.forwardSpeed };
    const place = (id: string, cap: { prog: number; lat: number; speed: number }) => {
      const lat = this.m8SafeLateral(Math.floor(cap.prog), cap.lat);
      if (id === 'player') {
        const pt = this.m8TrackPoint(cap.prog, lat);
        this.physics.teleportTo(pt.x, pt.z, pt.heading, Math.max(8, cap.speed));
        this.kartIndex = pt.index;
      } else {
        const racer = this.findAiRacer(id);
        if (racer) {
          racer.teleportTo(cap.prog, lat);
          racer.setCruiseSpeed(Math.max(8, cap.speed));
        }
      }
    };
    place(aId, capB);
    place(bId, capA);
    // Brief confusion wobble for both drivers.
    if (aId === 'player') this.physics.applyBlastDisruption(0.7, 0.92);
    if (bId === 'player') this.physics.applyBlastDisruption(0.7, 0.92);
    const racerA = this.findAiRacer(aId); if (racerA) racerA.applyImpact(0.7, 0.92);
    const racerB = this.findAiRacer(bId); if (racerB) racerB.applyImpact(0.7, 0.92);
    for (const id of [aId, bId]) {
      const r = this.resolveRacer(id);
      if (!r) continue;
      this.spawnFlash(r.state.x, r.state.y + 0.5, r.state.z, 0xffd23f, 11, 0.35);
      this.burstSparks(r.state.x, r.state.y + 0.4, r.state.z, 0xffd23f, 26, 11);
      this.shockwaves.spawn(r.state.x, r.state.y - V.ride_height, r.state.z, 0xffd23f, 10, 0.55);
      if (this.m8NearPlayer(id, 60)) this.spawnComic(5, r.state.x, r.state.y, r.state.z);
    }
    this.audio.playBodySwap();
    if (aId === 'player' || bId === 'player') {
      this.showMessage('BODY SWAP!', 1.4);
      this.triggerHaptic([30, 20, 30]);
    }
    return true;
  }

  /** Shrink scale factor from a racer's shrink timer (pop-in / pop-out edges). */
  private m8ShrinkScaleFor(remaining: number, duration: number): number {
    if (remaining <= 0 || duration <= 0) return 1;
    const inF = Math.min(1, (duration - remaining) / 0.35);
    const outF = Math.min(1, remaining / 0.35);
    const f = Math.max(0, Math.min(inF, outF));
    return POWERUP.shrink_scale + (1 - POWERUP.shrink_scale) * f;
  }

  /** Advances Alien Egg lifecycles, black-hole pulls, decoy expiry and the UFO show. */
  private advanceM8Effects(dt: number): void {
    // Alien Eggs: attached -> hatched creature -> creature hops off.
    for (const [id, fx] of [...this.m8EggFx.entries()]) {
      fx.t -= dt;
      const r = this.resolveRacer(id);
      if (!r) { this.disposePropTree(fx.prop); this.m8EggFx.delete(id); continue; }
      if (fx.phase === 'attached') {
        // Wobble the egg and pulse the fissures faster as the hatch approaches.
        const elapsed = Math.max(0, POWERUP.alien_egg_attach_seconds - fx.t);
        const urgency = Math.min(1, elapsed / POWERUP.alien_egg_attach_seconds);
        fx.prop.rotation.z = Math.sin(elapsed * (8 + urgency * 22)) * (0.06 + urgency * 0.16);
        fx.prop.rotation.y += dt * (1.2 + urgency * 5);
        const fissure = fx.prop.getObjectByName('egg-fissure');
        if (fissure) {
          const mat = (fissure as THREE.Mesh).material as THREE.MeshBasicMaterial;
          mat.opacity = 0.45 + 0.55 * Math.abs(Math.sin(elapsed * (7 + urgency * 20)));
          fissure.scale.setScalar(1 + urgency * 0.18);
        }
        if (urgency > 0.75 && Math.random() < dt * 12) {
          this.burstSparks(r.state.x, r.state.y + 2.2, r.state.z, 0x9dff5c, 2, 4, 0.35);
        }
      }
      if (fx.phase === 'attached' && fx.t <= 0) {
        fx.phase = 'creature';
        fx.t = POWERUP.alien_egg_creature_seconds;
        this.disposePropTree(fx.prop);
        const creature = this.buildCreatureProp();
        creature.position.set(0.55, 2.6, -0.45);
        creature.scale.setScalar(1.35);
        creature.rotation.y = 0.4;
        (this.m8ModelRoot(id))?.add(creature);
        fx.prop = creature;
        if (id === 'player') {
          this.physics.applyEggCreatureDisruption();
          this.audio.playEggHatch();
          this.chase.shake(0.45);
          this.impactFlashTimer = 0.35;
          this.showMessage('THE EGG HATCHED! IT GRABBED YOUR STEERING!', 1.7);
          this.triggerHaptic([40, 25, 40]);
        } else {
          this.findAiRacer(id)?.applyEggCreature();
          if (this.m8NearPlayer(id)) this.audio.playEggHatch();
        }
        this.burstSparks(r.state.x, r.state.y + 1, r.state.z, 0xb6ff3b, 34, 14, 0.8);
        this.spawnFlash(r.state.x, r.state.y + 1.2, r.state.z, 0x9dff5c, 16, 0.5);
        this.vfx.spawnDome(r.state.x, r.state.y + 1, r.state.z, 0x9dff5c, 0xffffff, 18, 0.7);
      } else if (fx.phase === 'creature' && fx.t <= 0) {
        this.disposePropTree(fx.prop);
        this.m8EggFx.delete(id);
        this.burstSparks(r.state.x, r.state.y + 0.8, r.state.z, 0xb6ff3b, 12, 7);
        if (id === 'player') this.showMessage('THE CREATURE LET GO!', 1.2);
      }
    }
    // Pocket Black Holes: pull nearby unshielded karts, then expel them spinning.
    for (const hole of this.m8BlackHoles) {
      if (!hole.active) continue;
      hole.t += dt;
      hole.group.rotation.y += dt * 3.2;
      hole.ring.rotation.z += dt * 6;
      const pulse = 1.3 + Math.sin(hole.t * 10) * 0.12;
      hole.group.scale.setScalar(pulse);
      for (const id of ['player', ...this.allAiRacers().map((x) => x.id)]) {
        const r = this.resolveRacer(id);
        if (!r) continue;
        const dx = hole.x - r.state.x, dz = hole.z - r.state.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= POWERUP.black_hole_radius || dist < 0.01 || this.m8IsShielded(id)) continue;
        hole.affected.add(id);
        const strength = 1 - dist / POWERUP.black_hole_radius;
        const dirX = dx / dist, dirZ = dz / dist;
        const idx = r.index;
        const tx = this.track.tangentX[idx], tz = this.track.tangentZ[idx];
        const rx = this.track.rightX[idx], rz = this.track.rightZ[idx];
        const alongC = dirX * tx + dirZ * tz;
        const latC = dirX * rx + dirZ * rz;
        const pull = 4 + 9 * strength;
        if (id === 'player') {
          const st = this.physics.state;
          st.lateralSpeed += latC * pull * dt * 2.4;
          st.x += dirX * pull * dt * 0.45;
          st.z += dirZ * pull * dt * 0.45;
          st.forwardSpeed = Math.max(0, st.forwardSpeed - 4 * strength * dt);
          if (Math.random() < 0.5) this.particles.emit(hole.x + (Math.random() - 0.5) * 4, hole.y, hole.z + (Math.random() - 0.5) * 4, -dirX * 6, 1, -dirZ * 6, 0.4, 0.62, 0.42, 1);
        } else {
          const racer = this.findAiRacer(id);
          if (racer) racer.pullAlong((alongC * pull * dt) / this.track.spacing, latC * pull * dt * 0.8);
        }
      }
      if (hole.t >= POWERUP.black_hole_seconds) {
        hole.active = false;
        hole.group.visible = false;
        for (const id of hole.affected) {
          const r = this.resolveRacer(id);
          if (!r || this.m8IsShielded(id)) continue;
          if (Math.hypot(hole.x - r.state.x, hole.z - r.state.z) > POWERUP.black_hole_radius + 6) continue;
          if (id === 'player') {
            this.physics.applyBlastDisruption(0.6, 0.8);
            this.chase.shake(0.45);
            this.impactFlashTimer = 0.35;
            this.audio.playRocketHit();
            this.showMessage('BLACK HOLE SPAT YOU OUT!', 1.4);
          } else {
            this.findAiRacer(id)?.applyImpact(0.6, 0.75, true);
          }
        }
        hole.affected.clear();
        if (this.m8NearPlayer('player', 40)) this.spawnComic(1, hole.x, hole.y, hole.z);
      }
    }
    // Clone Decoys expiry.
    for (let i = this.m8Decoys.length - 1; i >= 0; i--) {
      const d = this.m8Decoys[i];
      d.t += dt;
      if (d.t >= POWERUP.clone_seconds) {
        const r = this.resolveRacer(d.ownerId);
        if (r) this.burstSparks(r.state.x, r.state.y + 0.6, r.state.z, 0x2de2e6, 14, 8);
        for (const c of d.clones) c.removeFromParent();
        this.m8Decoys.splice(i, 1);
      }
    }
    // UFO Abduction show: swoop in, beam + lift, drop back, fly away.
    const u = this.m8Ufo;
    if (u && u.active) {
      u.t += dt;
      const r = this.resolveRacer(u.targetId);
      if (!r) {
        u.active = false;
        u.group.visible = false;
        u.beam.visible = false;
      } else {
        const ts = r.state;
        const fx = Math.sin(ts.heading), fz = Math.cos(ts.heading);
        if (u.t < 0.55) {
          const k = u.t / 0.55;
          u.group.position.set(ts.x - fx * 16 * (1 - k), ts.y + 11 - 4.8 * k, ts.z - fz * 16 * (1 - k));
          u.beam.visible = false;
        } else if (u.t < 1.65) {
          u.group.position.set(ts.x, ts.y + 6.2, ts.z);
          u.beam.visible = true;
          (u.beam.material as THREE.MeshBasicMaterial).opacity = 0.44 + Math.sin(u.t * 28) * 0.12;
          if (!u.dropped && u.t >= 1.45) {
            u.dropped = true;
            this.m8DropBack(u.targetId, POWERUP.ufo_drop_back_m);
            const after = this.resolveRacer(u.targetId);
            if (after && this.m8NearPlayer(u.targetId, 60)) this.spawnComic(6, after.state.x, after.state.y, after.state.z);
            if (u.targetId === 'player') {
              this.showMessage('UFO DROPPED YOU BACK!', 1.5);
              this.chase.shake(0.5);
              this.impactFlashTimer = 0.4;
            }
          }
        } else {
          const k = Math.min(1, (u.t - 1.65) / 0.7);
          u.group.position.set(ts.x + fx * 22 * k, ts.y + 6.2 + 7 * k, ts.z + fz * 22 * k);
          u.beam.visible = false;
          if (u.t >= 2.35) {
            u.active = false;
            u.group.visible = false;
            u.targetId = '';
          }
        }
        u.group.rotation.y = ts.heading;
      }
    }
  }

  /** Keeps decoy clones glued to their owner's racing line (called per render). */
  private m8UpdateDecoyPositions(): void {
    const offsets: Array<[number, number]> = [[-3.6, -1], [3.6, -1], [0, 11]];
    for (const d of this.m8Decoys) {
      const r = this.resolveRacer(d.ownerId);
      if (!r) continue;
      const root = this.m8ModelRoot(d.ownerId);
      const baseScale = root?.scale.x ?? 1;
      const fade = d.t > POWERUP.clone_seconds - 0.5 ? Math.max(0.05, (POWERUP.clone_seconds - d.t) / 0.5) : 1;
      const rx = this.track.rightX[r.index], rz = this.track.rightZ[r.index];
      const fx = Math.sin(r.state.heading), fz = Math.cos(r.state.heading);
      d.clones.forEach((clone, k) => {
        const [lat, along] = offsets[k];
        clone.position.set(r.state.x + rx * lat + fx * along, r.state.y, r.state.z + rz * lat + fz * along);
        clone.rotation.set(0, r.state.heading, 0, 'YXZ');
        clone.scale.setScalar(Math.max(0.05, baseScale * fade));
      });
    }
  }

  /**
   * EARTH SHOCKWAVE - the human hero's exclusive signature ability.
   * Separate from the ordinary slot: own button (and R key), once per race, never
   * collectible from PowerGates, never given to AI racers. Affects only rivals
   * inside POWERUP.shockwave_radius; shields absorb it (and discharge).
   */
  /** Training Grounds only: load any power into the slot for free testing (replaces whatever is held). */
  grantTrainingPower(kind: PlayerPowerUp): boolean {
    if (!this.training) return false;
    this.playerPowerUps.held = kind;
    return true;
  }

  /** Training Grounds only: re-arm the once-per-race special (Earth Shockwave / EMP Nova). */
  resetTrainingSpecial(): void {
    if (!this.training) return;
    this.shockwaveUsed = false;
    this.empUsed = false;
  }

  activateShockwave(): boolean {
    if (this.paused || this.session.phase !== 'racing' || this.recovering) return false;
    if (this.heroCharacter !== 'hero') return false;
    if (this.shockwaveUsed) return false;
    if (this.playerDeploy || this.playerStrike) return false;
    this.shockwaveUsed = true;
    this.stats.shockwavesUsed += 1;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    this.audio.playShockwave();
    this.shockwaves.spawn(st.x, gy, st.z, 0xffd23f, POWERUP.shockwave_radius, 0.85);
    this.shockwaves.spawn(st.x, gy + 0.4, st.z, 0x2de2e6, POWERUP.shockwave_radius * 0.62, 0.6);
    this.vfx.spawnDome(st.x, gy, st.z, 0xffd23f, 0x2de2e6, POWERUP.shockwave_radius * 0.9, 0.95);
    this.powerFx.nova(st.x, gy + 0.6, st.z, 0xffd23f, POWERUP.shockwave_radius * 1.25, 1.1);
    this.vfx.spawnDebris(st.x, gy + 0.8, st.z, 0xffd23f, 16, 18);
    this.chase.shake(0.5);
    this.triggerHaptic([60, 40, 80]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > POWERUP.shockwave_radius) continue;
      if (r.racer.absorbShield()) {
        this.burstSparks(rs.x, rs.y, rs.z, 0x3be8ff, 16, 10);
        continue;
      }
      r.racer.applyImpact(POWERUP.shockwave_disrupt_seconds, POWERUP.shockwave_speed_keep);
      this.burstSparks(rs.x, rs.y, rs.z, 0xffd23f, 20, 12);
      hits += 1;
    }
    this.stats.shockwaveHits += hits;
    this.showMessage(hits > 0 ? `EARTH SHOCKWAVE! ${hits} RIVAL${hits === 1 ? '' : 'S'} HIT!` : 'EARTH SHOCKWAVE!', 1.8);
    return true;
  }

  /**
   * EMP NOVA - R0-Z1K's robot-exclusive signature ability (playable robot only).
   * Separate from the ordinary slot: own button (and R key), once per race, never
   * collectible from PowerGates. Rivals inside POWERUP.emp_radius have their shields,
   * held powers and Volt Surge wiped and are spun/slowed; shields do NOT absorb it.
   */
  activateEmpNova(): boolean {
    if (this.paused || this.session.phase !== 'racing' || this.recovering) return false;
    if (this.heroCharacter !== 'robot') return false;
    if (this.empUsed) return false;
    if (this.playerDeploy || this.playerStrike) return false;
    this.empUsed = true;
    this.stats.empNovasUsed += 1;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    this.audio.playEmpNova();
    this.shockwaves.spawn(st.x, gy, st.z, 0xb28cff, POWERUP.emp_radius, 0.7);
    this.shockwaves.spawn(st.x, gy + 0.4, st.z, 0x59f3ff, POWERUP.emp_radius * 0.62, 0.55);
    this.vfx.spawnDome(st.x, gy, st.z, 0xb28cff, 0x59f3ff, POWERUP.emp_radius * 0.85, 0.85);
    this.powerFx.nova(st.x, gy + 0.6, st.z, 0xb28cff, POWERUP.emp_radius * 1.1, 1.0);
    this.vfx.spawnLightning(st.x - 10, gy + 12, st.z, st.x, gy + 1.5, st.z, 0x59f3ff, 0.55, 1.8);
    this.vfx.spawnLightning(st.x + 10, gy + 12, st.z, st.x, gy + 1.5, st.z, 0xb28cff, 0.55, 1.8);
    this.chase.shake(0.45);
    this.triggerHaptic([50, 30, 70]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > POWERUP.emp_radius) continue;
      r.racer.applyEmpHit();
      this.burstSparks(rs.x, rs.y, rs.z, 0xb28cff, 26, 14);
      this.spawnComic(4, rs.x, rs.y, rs.z);
      this.spawnFlash(rs.x, rs.y + 0.4, rs.z, 0xb28cff, 7, 0.3);
      hits += 1;
    }
    this.stats.empNovaHits += hits;
    this.showMessage(hits > 0 ? `EMP NOVA! ${hits} RIVAL${hits === 1 ? '' : 'S'} FRIED!` : 'EMP NOVA!', 1.8);
    return true;
  }

  /** Boss R0-Z1K fires his own EMP Nova (once per race) when the hero gets close. */
  private maybeBossEmpNova(phase: string): void {
    if (!this.bossActive || this.bossEmpUsed || this.heroCharacter === 'robot') return;
    if (phase !== 'racing' || this.recovering || this.session.raceTime < 4) return;
    if (this.rival.isDeployingMine || this.rival.strikeElapsed >= 0) return;
    const st = this.physics.state;
    const rs = this.rival.state;
    if (Math.hypot(rs.x - st.x, rs.z - st.z) > POWERUP.emp_boss_trigger_range) return;
    this.bossEmpUsed = true;
    this.stats.bossEmpUses += 1;
    const gy = rs.y - V.ride_height;
    this.audio.playEmpNova();
    this.shockwaves.spawn(rs.x, gy, rs.z, 0xb28cff, POWERUP.emp_radius, 0.7);
    this.shockwaves.spawn(rs.x, gy + 0.4, rs.z, 0x59f3ff, POWERUP.emp_radius * 0.62, 0.55);
    this.chase.shake(0.45);
    this.triggerHaptic([60, 30, 60]);
    // Hero systems fried: stored power, shield and Volt Surge wiped, sequences cancelled.
    this.playerPowerUps.held = null;
    this.playerPowerUps.shieldActive = false;
    this.playerPowerUps.shieldRemaining = 0;
    this.physics.state.voltSurgeRemaining = 0;
    this.physics.state.voltSurgeActive = false;
    this.playerDeploy = null;
    this.playerStrike = null;
    this.blastCarryPlayer = null;
    this.physics.applyRocketDisruption(POWERUP.emp_disrupt_seconds, POWERUP.emp_speed_keep, true);
    this.impactFlashTimer = 0.5;
    this.spawnComic(3, st.x, st.y, st.z);
    this.spawnFlash(st.x, st.y + 0.4, st.z, 0xb28cff, 9, 0.35);
    this.showMessage('EMP NOVA! R0-Z1K FRIED YOUR SYSTEMS!', 1.8);
  }

  // ---------------------------------------------------------------- combat helpers

  /** All AI-controlled racers on track with stable ids (opponents + boss when active). */
  private allAiRacers(): Array<{ id: string; racer: RivalRacer }> {
    const out: Array<{ id: string; racer: RivalRacer }> = [];
    this.opponentField.entries.forEach((e, i) => out.push({ id: `opp-${i}`, racer: e.racer }));
    if (this.bossActive) out.push({ id: 'boss', racer: this.rival });
    return out;
  }

  private findAiRacer(id: string): RivalRacer | null {
    return this.allAiRacers().find((r) => r.id === id)?.racer ?? null;
  }

  /** Resolves any racer id ('player' | 'boss' | 'opp-i') to its state, driver and track index. */
  private resolveRacer(id: string): { state: KartState; driver: DriverRig | null; index: number } | null {
    if (id === 'player') return { state: this.physics.state, driver: this.kart.driver, index: this.kartIndex };
    if (id === 'boss') return { state: this.rival.state, driver: this.rivalKart.driver, index: this.rival.index };
    const m = /^opp-(\d+)$/.exec(id);
    if (m) {
      const i = Number(m[1]);
      const e = this.opponentField.entries[i];
      if (e) return { state: e.racer.state, driver: this.opponentModels[i]?.driver ?? null, index: e.racer.index };
    }
    return null;
  }

  private resolveRacerState(id: string): KartState | null {
    return this.resolveRacer(id)?.state ?? null;
  }

  /** Double Strike target for an AI shooter: ahead preferred, nearby behind allowed. */
  private pickStrikeTargetFor(shooterId: string, from: KartState, index: number): string | null {
    const candidates: Array<{ id: string; along: number; across: number }> = [];
    const consider = (cid: string, s: KartState) => {
      if (cid === shooterId) return;
      const { along, across } = this.relativeOffsets(index, from.x, from.z, s.x, s.z);
      candidates.push({ id: cid, along, across });
    };
    consider('player', this.physics.state);
    for (const r of this.allAiRacers()) consider(r.id, r.racer.state);
    return pickDoubleStrikeTarget(candidates);
  }

  /** Double Strike target for Marcus (uses his current projected track index). */
  private pickPlayerStrikeTarget(): string | null {
    const st = this.physics.state;
    const idx = projectToTrack(this.track, st.x, st.z, this.kartIndex).index;
    return this.pickStrikeTargetFor('player', st, idx);
  }

  /** Fires one Double Strike rocket from the shooter's raised weapon (muzzle flash + report). */
  private fireRocket(ownerId: string, from: KartState, targetId: string, shotNumber: number): void {
    const r = this.rockets.find((q) => !q.active);
    if (!r) return;
    const target = this.resolveRacerState(targetId);
    const fx = Math.sin(from.heading), fz = Math.cos(from.heading);
    const lx = Math.cos(from.heading), lz = -Math.sin(from.heading);
    let dx = fx, dz = fz;
    if (target) {
      dx = target.x - from.x;
      dz = target.z - from.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
    }
    r.active = true;
    r.age = 0;
    r.ownerId = ownerId;
    r.targetId = targetId;
    r.shotNumber = shotNumber;
    r.x = from.x + fx * 2.0 + lx * 0.35;
    r.z = from.z + fz * 2.0 + lz * 0.35;
    r.y = from.y + 1.15;
    r.vx = dx * POWERUP.rocket_speed;
    r.vz = dz * POWERUP.rocket_speed;
    r.vy = 0;
    r.mesh.visible = true;
    r.mesh.position.set(r.x, r.y, r.z);
    // Muzzle flash at the weapon.
    this.burstSparks(r.x, r.y, r.z, 0xffa02e, 10, 6);
    this.shockwaves.spawn(r.x, r.y, r.z, 0xffa02e, 3.6, 0.3);
    const nearPlayer = ownerId === 'player' || Math.hypot(from.x - this.physics.state.x, from.z - this.physics.state.z) < 60;
    if (nearPlayer) this.audio.playRocketLaunch();
  }

  /** Pops a pooled additive flash sprite at a point (explosion cores, EMP hits). */
  private spawnFlash(x: number, y: number, z: number, color: number, maxScale: number, life = 0.32): void {
    const f = this.flashPool.find((p) => p.age >= p.life) ?? this.flashPool[0];
    if (!f) return;
    f.age = 0;
    f.life = life;
    f.maxScale = maxScale * 1.35;
    f.sprite.position.set(x, y, z);
    (f.sprite.material as THREE.SpriteMaterial).color.setHex(color);
    f.sprite.visible = true;
  }

  /**
   * Spawns a comic impact star: a spiked burst that pops to full size in ~80 ms and spins out.
   * Used on the hits that deserve a shape as well as a colour (powers, eliminations, boss hits).
   */
  private spawnStar(x: number, y: number, z: number, colorHex: number, size = 10, life = 0.5): void {
    const item = this.starPool.find((p) => p.age >= p.life) ?? this.starPool[0];
    if (!item) return;
    const css = `#${colorHex.toString(16).padStart(6, '0')}`;
    const mat = item.sprite.material as THREE.SpriteMaterial;
    mat.map = makeImpactStarTexture(css);
    mat.opacity = 1;
    mat.needsUpdate = true;
    item.sprite.position.set(x, y, z);
    item.sprite.visible = true;
    item.age = 0;
    item.life = life;
    item.size = size;
    item.spin = Math.random() < 0.5 ? 1 : -1;
  }

  /** Bursts a comic-book impact word (0 WHAM! · 1 BOOM! · 2 POW! · 3 ZAP! · 4 FRIED!) at a point. */
  private spawnComic(word: number, x: number, y: number, z: number): void {
    const c = this.comicPool.find((p) => p.age >= 1.5) ?? this.comicPool[0];
    if (!c) return;
    c.age = 0;
    c.baseY = y;
    const mat = c.sprite.material as THREE.SpriteMaterial;
    mat.map = this.comicTextures[word];
    mat.opacity = 1;
    mat.needsUpdate = true;
    c.sprite.position.set(x, y + 2.9, z);
    c.sprite.visible = true;
  }

  /** Advances flash/comic sprite pools, finish confetti and the win trigger. */
  private updateEffectPools(dt: number): void {
    for (const st of this.starPool) {
      if (st.age >= st.life) { st.sprite.visible = false; continue; }
      st.age += dt;
      const t = Math.min(1, st.age / st.life);
      // A hit you take yourself lands centimetres from the lens, where a fixed world size
      // covers the whole screen. The star is therefore capped by camera distance: still a
      // punch at close range, never a blind-out.
      const cam = this.chase.camera.position;
      const camDist = Math.hypot(st.sprite.position.x - cam.x, st.sprite.position.y - cam.y, st.sprite.position.z - cam.z);
      const capped = Math.min(st.size, Math.max(1.4, camDist * 0.34));
      // Pop out fast, then drift back and fade: a comic burst, not a glow.
      const scale = capped * (0.35 + 0.9 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5));
      st.sprite.scale.set(scale, scale, 1);
      (st.sprite.material as THREE.SpriteMaterial).opacity = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
      st.sprite.material.rotation += dt * 1.6 * st.spin;
    }
    for (const f of this.flashPool) {
      if (f.age >= f.life) { f.sprite.visible = false; continue; }
      f.age += dt;
      const t = Math.min(1, f.age / f.life);
      const fcp = this.chase.camera.position;
      const fDist = Math.hypot(f.sprite.position.x - fcp.x, f.sprite.position.y - fcp.y, f.sprite.position.z - fcp.z);
      const sc = f.maxScale * (0.3 + 0.7 * t) * THREE.MathUtils.clamp(fDist / 14, 0.35, 1.5);
      f.sprite.scale.set(sc, sc, 1);
      (f.sprite.material as THREE.SpriteMaterial).opacity = 0.95 * (1 - t);
    }
    for (const c of this.comicPool) {
      if (c.age >= 1.5) { c.sprite.visible = false; continue; }
      c.age += dt;
      const t = c.age / 1.5;
      const pop = c.age < 0.18 ? 0.6 + (c.age / 0.18) * 0.55 : Math.max(1, 1.15 - (c.age - 0.18) * 0.4);
      // Keep words comic-sized but never camera-filling when a rival is spun up close.
      const cp = this.chase.camera.position;
      const camDist = Math.hypot(c.sprite.position.x - cp.x, c.sprite.position.y - cp.y, c.sprite.position.z - cp.z);
      const distF = THREE.MathUtils.clamp(camDist / 15, 0.9, 2.15);
      c.sprite.scale.set(6.6 * pop * distF, 3.3 * pop * distF, 1);
      c.sprite.position.y = c.baseY + 2.9 + t * 2.2;
      const nearFade = THREE.MathUtils.clamp((camDist - 1.5) / 2, 0, 1);
      (c.sprite.material as THREE.SpriteMaterial).opacity = (t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1) * nearFade;
    }
    if (!this.finishCelebrated && this.session.phase === 'finished') {
      this.finishCelebrated = true;
      if (this.finalPosition === 1) { this.confettiTimer = 3.2; this.confettiAcc = 0; }
    }
    if (this.confettiTimer > 0) {
      this.confettiTimer -= dt;
      this.confettiAcc += dt;
      const st = this.physics.state;
      const palette: Array<[number, number, number]> = [[1, 0.25, 0.55], [0.18, 0.89, 0.9], [1, 0.82, 0.25], [0.71, 1, 0.23], [0.62, 0.42, 1]];
      while (this.confettiAcc > 0.09) {
        this.confettiAcc -= 0.09;
        for (let k = 0; k < 22; k++) {
          const col = palette[(Math.random() * palette.length) | 0];
          this.particles.emit(
            st.x + (Math.random() - 0.5) * 3.5, st.y + 1.4, st.z + (Math.random() - 0.5) * 3.5,
            (Math.random() - 0.5) * 8, 5 + Math.random() * 7, (Math.random() - 0.5) * 8,
            1.1 + Math.random() * 0.9, col[0], col[1], col[2],
          );
        }
      }
    }
  }

  /** R0-Z1K trash-talk in the boss race: taunts while he leads, outrage when passed. */
  private updateBossTaunts(dt: number): void {
    this.bossTauntCooldown -= dt;
    const gap = this.gapToRival();
    if (gap < -25) this.bossWasAhead = true;
    if (this.session.phase !== 'racing' || this.session.raceTime < 5 || this.bossTauntCooldown > 0) return;
    if (this.bossWasAhead && gap > 8) {
      this.bossWasAhead = false;
      this.bossTauntCooldown = 16;
      this.showMessage('R0-Z1K: "IMPOSSIBLE! CHALLENGE PROTOCOL!"', 1.8);
    } else if (gap < -25 && Math.random() < dt * 0.045) {
      this.bossTauntCooldown = 16;
      const lines = ['R0-Z1K: "OBSOLETE."', 'R0-Z1K: "IS THAT ALL?"', 'R0-Z1K: "PREDICTION: YOU LOSE."', 'R0-Z1K: "YOUR KART IS SLOW."'];
      this.showMessage(lines[(Math.random() * lines.length) | 0], 1.8);
    }
  }

  /** Big layered explosion shared by rocket hits (sparks, debris, rings, core flash). */
  private explodeRocket(x: number, y: number, z: number): void {
    this.burstSparks(x, y, z, 0xff8a2b, 62, 20, 0.7);
    this.burstSparks(x, y, z, 0xffd23f, 34, 13, 0.6);
    this.burstSparks(x, y, z, 0xfff3d6, 20, 9, 0.45); // white-hot core flash
    this.burstSparks(x, y, z, 0x6b5a7a, 18, 8, 0.95); // dark debris/smoke flecks
    this.shockwaves.spawn(x, y, z, 0xff8a2b, 14, 0.65);
    this.shockwaves.spawn(x, y, z, 0xff4054, 9, 0.5);
    this.shockwaves.spawn(x, y + 0.3, z, 0xffffff, 5, 0.32);
    this.vfx.spawnDome(x, y, z, 0xff4054, 0xffd23f, 12, 0.72);
    this.powerFx.nova(x, y + 0.6, z, 0xff8a2b, 18, 0.85);
    this.vfx.spawnDebris(x, y + 0.6, z, 0xff8a2b, 14, 17);
    this.spawnFlash(x, y + 0.5, z, 0xffb52e, 9.5, 0.3);
  }

  /** Advances Double Strike rockets: gentle homing onto the locked target, then impact. */
  private updateRockets(dt: number): void {
    const st = this.physics.state;
    for (const r of this.rockets) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age > POWERUP.rocket_lifetime) {
        r.active = false; r.mesh.visible = false;
        continue;
      }
      const target = this.resolveRacerState(r.targetId);
      if (target) {
        const dxT = target.x - r.x, dzT = target.z - r.z;
        const distT = Math.hypot(dxT, dzT) || 1;
        const closing = (target.vx * dxT + target.vz * dzT) / distT;
        const tHit = distT / Math.max(25, POWERUP.rocket_speed - closing);
        const aimX = target.x + target.vx * tHit * 0.9;
        const aimY = target.y - V.ride_height + 1.15;
        const aimZ = target.z + target.vz * tHit * 0.9;
        let dx = aimX - r.x, dy = aimY - r.y, dz = aimZ - r.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        dx /= len; dy /= len; dz /= len;
        const k = 1 - Math.exp(-3.0 * dt);
        r.vx += (dx * POWERUP.rocket_speed - r.vx) * k;
        r.vy += (dy * POWERUP.rocket_speed - r.vy) * k;
        r.vz += (dz * POWERUP.rocket_speed - r.vz) * k;
        const sp = Math.hypot(r.vx, r.vy, r.vz) || 1;
        r.vx = (r.vx / sp) * POWERUP.rocket_speed;
        r.vy = (r.vy / sp) * POWERUP.rocket_speed;
        r.vz = (r.vz / sp) * POWERUP.rocket_speed;
      }
      const prevX = r.x, prevY = r.y, prevZ = r.z;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.mesh.position.set(r.x, r.y, r.z);
      r.mesh.lookAt(r.x + r.vx, r.y + r.vy, r.z + r.vz);
      if (Math.random() < 0.75) {
        this.particles.emit(r.x, r.y, r.z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2 - 0.5, (Math.random() - 0.5) * 2, 0.35, 1.0, 0.62, 0.18);
      }
      // Brief spawn grace only (rocket leaves the muzzle); longer values let
      // point-blank shots against slow/close targets fly straight through.
      if (r.age < 0.04 || !target) continue;
      const groundY = target.y - V.ride_height + 1.15;
      const segX = r.x - prevX, segZ = r.z - prevZ;
      const segLenSq = segX * segX + segZ * segZ || 1e-6;
      const u = Math.min(1, Math.max(0, ((target.x - prevX) * segX + (target.z - prevZ) * segZ) / segLenSq));
      const hitX = prevX + segX * u, hitZ = prevZ + segZ * u;
      const hitY = prevY + (r.y - prevY) * u;
      if (Math.hypot(hitX - target.x, hitZ - target.z) >= POWERUP.rocket_hit_radius || Math.abs(hitY - groundY) > 3.4) continue;
      r.active = false; r.mesh.visible = false;
      this.explodeRocket(target.x, groundY, target.z);
      if (r.targetId === 'player') {
        if (this.playerPowerUps.tryAbsorb()) {
          this.stats.blastAbsorbed += 1;
          this.audio.playShieldAbsorb();
          this.spawnFlash(st.x, st.y - 0.2, st.z, 0x3be8ff, 6, 0.3);
          this.showMessage('SHIELD BLOCKED IT!', 1.4);
          this.triggerHaptic([25, 20, 25]);
        } else {
          this.physics.applyRocketDisruption();
          this.stats.doubleStrikeHitsTaken += 1;
          this.impactFlashTimer = 0.5;
          this.audio.playRocketHit();
          this.chase.shake(0.62);
          this.kart.reactImpact(9);
          this.spawnComic(0, st.x, st.y, st.z);
          this.showMessage('ROCKET HIT!', 1.4);
          this.triggerHaptic([50, 30, 50]);
        }
      } else {
        const racer = this.findAiRacer(r.targetId);
        if (racer) {
          if (racer.absorbShield()) {
            this.burstSparks(target.x, target.y, target.z, 0x3be8ff, 18, 11);
            if (Math.hypot(target.x - st.x, target.z - st.z) < 50) this.audio.playShieldAbsorb();
          } else {
            racer.applyRocketHit();
            if (Math.hypot(target.x - st.x, target.z - st.z) < 55) this.spawnComic(1, target.x, target.y, target.z);
            if (r.ownerId === 'player') {
              this.stats.doubleStrikeHits += 1;
              this.showMessage(r.shotNumber === 2 ? 'DOUBLE STRIKE — DIRECT HIT AGAIN!' : 'DOUBLE STRIKE HIT!', 1.4);
              this.triggerHaptic([35, 20, 35]);
              this.chase.shake(0.2);
              this.spawnFlash(target.x, target.y + 0.4, target.z, 0xffa02e, 9, 0.3);
            } else if (Math.hypot(target.x - st.x, target.z - st.z) < 50) {
              this.audio.playRocketHit();
            }
          }
        }
      }
    }
  }

  /** Along/across offsets of `other` relative to a racer at `index` (metres). */
  private relativeOffsets(index: number, fromX: number, fromZ: number, otherX: number, otherZ: number): { along: number; across: number } {
    const i = wrapIndex(index, this.track.count);
    const dx = otherX - fromX, dz = otherZ - fromZ;
    return {
      along: dx * this.track.tangentX[i] + dz * this.track.tangentZ[i],
      across: dx * this.track.rightX[i] + dz * this.track.rightZ[i],
    };
  }

  /** Nearest rival state ahead of the given racer (within range and lane), else null. */
  private nearestRivalAhead(from: KartState, index: number, range: number): { state: KartState } | null {
    let best: KartState | null = null;
    let bestAlong = Infinity;
    const consider = (s: KartState) => {
      if (s === from) return;
      const { along, across } = this.relativeOffsets(index, from.x, from.z, s.x, s.z);
      if (along > 2 && along < range && Math.abs(across) < 9 && along < bestAlong) { bestAlong = along; best = s; }
    };
    consider(this.physics.state);
    for (const e of this.opponentField.entries) consider(e.racer.state);
    if (this.bossActive) consider(this.rival.state);
    return best ? { state: best } : null;
  }

  /** Sparks burst helper shared by combat effects. */
  private burstSparks(x: number, y: number, z: number, colorHex: number, count: number, power: number, life = 0.55): void {
    const c = new THREE.Color(colorHex);
    // Quality tiers scale every burst (a low-tier phone still gets readable hits, just fewer).
    const scaled = Math.max(1, Math.round(count * this.particleBudget));
    for (let k = 0; k < scaled; k++) {
      this.particles.emit(
        x, y + 0.4, z,
        (Math.random() - 0.5) * power * 2, Math.random() * power, (Math.random() - 0.5) * power * 2,
        life, c.r, c.g, c.b,
      );
    }
  }

  /** Plants a Pulse Mine on the road just behind a kart (player and non-boss AI). */
  private plantMineBehind(ownerId: string, st: KartState): boolean {
    const fx = Math.sin(st.heading), fz = Math.cos(st.heading);
    const bx = st.x - fx * 3.4, bz = st.z - fz * 3.4;
    const proj = projectToTrack(this.track, bx, bz, this.kartIndex);
    const lat = Math.max(-6.2, Math.min(6.2, proj.lateral));
    const i = proj.index;
    const mx = this.track.points[i].x + this.track.rightX[i] * lat;
    const mz = this.track.points[i].z + this.track.rightZ[i] * lat;
    this.mines.plant(mx, this.track.points[i].y, mz, this.track.headings[i]);
    this.stats.minesPlanted += 1;
    const nearPlayer = ownerId === 'player' || Math.hypot(mx - this.physics.state.x, mz - this.physics.state.z) < 45;
    if (nearPlayer) {
      this.audio.playMineDeploy();
      this.shockwaves.spawn(mx, this.track.points[i].y, mz, 0xff4054, 5.5, 0.4);
      // Plant impact dust: tan dirt kicked up by the planting hand + hot sparks.
      this.burstSparks(mx, this.track.points[i].y + 0.25, mz, 0xc9a06a, 10, 3.5);
      this.burstSparks(mx, this.track.points[i].y + 0.25, mz, 0xff8a2b, 5, 5);
    }
    return true;
  }

  /**
   * Fires an Energy Blast projectile. Aimed with lead prediction at the target but
   * flown straight - a moving or jinking rival can dodge, so hits are never guaranteed.
   */
  /** Stable id for a racer state reference (for blast target locks). */
  private idForState(s: KartState): string | null {
    if (s === this.physics.state) return 'player';
    if (this.bossActive && s === this.rival.state) return 'boss';
    const i = this.opponentField.entries.findIndex((e) => e.racer.state === s);
    return i >= 0 ? `opp-${i}` : null;
  }

  /** Nearest rival ahead of an AI shooter within blast range (fresh lock at launch). */
  private nearestAheadForAi(ownerId: string, from: KartState): { id: string; state: KartState } | null {
    const racer = this.findAiRacer(ownerId);
    if (!racer) return null;
    let bestId: string | null = null;
    let bestState: KartState | null = null;
    let bestAlong = Infinity;
    const consider = (cid: string, s: KartState) => {
      if (cid === ownerId || s === from) return;
      const { along, across } = this.relativeOffsets(racer.index, from.x, from.z, s.x, s.z);
      if (along > 2 && along < POWERUP.blast_range && Math.abs(across) < 12 && along < bestAlong) { bestAlong = along; bestId = cid; bestState = s; }
    };
    consider('player', this.physics.state);
    for (const r of this.allAiRacers()) consider(r.id, r.racer.state);
    return bestState && bestId ? { id: bestId, state: bestState } : null;
  }

  /** Driver rig for a racer id (carried-missile hand tracking). */
  private driverForId(ownerId: string) {
    if (ownerId === 'player') return this.kart.driver;
    if (ownerId === 'boss') return this.rivalKart.driver;
    const m = /^opp-(\d+)$/.exec(ownerId);
    return m ? this.opponentModels[Number(m[1])]?.driver ?? null : null;
  }

  /** Shooter state for a racer id. */
  private stateForId(ownerId: string): KartState | null {
    return ownerId === 'player' ? this.physics.state : this.resolveRacerState(ownerId);
  }

  /** Recoil spike for a carry sequence just after launch. */
  private carryRecoilFor(c: { t: number; fired: boolean }): number {
    if (!c.fired) return 0;
    const since = c.t - POWERUP.blast_carry_seconds * POWERUP.blast_launch_point;
    return Math.max(0, 1 - since / 0.22);
  }

  /** Bearing of a target relative to a shooter's heading (carry aim poses / prop aim). */
  private aimYawFor(from: KartState, targetId: string | null): number {
    if (!targetId) return 0;
    const ts = this.resolveRacerState(targetId);
    if (!ts) return 0;
    let yaw = Math.atan2(ts.x - from.x, ts.z - from.z) - from.heading;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;
    return yaw;
  }

  /** Launches a carried blast missile from the driver's hand with a fresh lock. */
  private launchBlast(ownerId: string, isPlayerShot: boolean): void {
    const from = this.stateForId(ownerId);
    if (!from) return;
    let target: KartState | null = null;
    let targetId: string | null = null;
    if (isPlayerShot) {
      const t = this.nearestRivalAhead(from, this.kartIndex, POWERUP.blast_range);
      if (t) { target = t.state; targetId = this.idForState(t.state); }
    } else {
      const res = this.nearestAheadForAi(ownerId, from);
      if (res) { target = res.state; targetId = res.id; }
    }
    const muzzle = { x: from.x + Math.sin(from.heading) * 1.6, y: from.y + 1.5, z: from.z + Math.cos(from.heading) * 1.6 };
    const rig = this.driverForId(ownerId);
    if (rig) {
      rig.bone('Hand.R').getWorldPosition(this.tmpCarryVec);
      muzzle.x = this.tmpCarryVec.x; muzzle.y = this.tmpCarryVec.y; muzzle.z = this.tmpCarryVec.z;
    }
    this.fireBlast(ownerId, from, targetId, target, isPlayerShot, muzzle);
  }

  /** Advances Energy Blast carry shows: grab from the rack, lift, fire, settle (player + AI). */
  private advanceBlastCarries(dt: number): void {
    if (!this.blastCarryPlayer && this.carryProps[0]) this.carryProps[0].visible = false;
    const dur = POWERUP.blast_carry_seconds;
    const stepCarry = (ownerId: string, c: { t: number; fired: boolean; targetId: string | null }, isPlayerShot: boolean): boolean => {
      c.t += dt;
      const p = c.t / dur;
      const from = this.stateForId(ownerId);
      if (!from) c.t = dur;
      if (from) {
        if (isPlayerShot) {
          const t = this.nearestRivalAhead(from, this.kartIndex, POWERUP.blast_range);
          c.targetId = t ? this.idForState(t.state) : c.targetId;
        } else {
          const res = this.nearestAheadForAi(ownerId, from);
          if (res) c.targetId = res.id;
        }
      }
      if (!c.fired && p >= POWERUP.blast_launch_point) {
        c.fired = true;
        this.launchBlast(ownerId, isPlayerShot);
      }
      const propIndex = ownerId === 'player' ? 0 : ownerId === 'boss' ? 1 : 2;
      const prop = this.carryProps[propIndex];
      if (prop && from && !c.fired) {
        const H = from.heading, sH = Math.sin(H), cH = Math.cos(H);
        let x: number, y: number, z: number;
        const rig = this.driverForId(ownerId);
        if (p < 0.3 || !rig) {
          const lx = 0.35, lz = -1.9;
          x = from.x + lx * cH + lz * sH;
          z = from.z - lx * sH + lz * cH;
          y = from.y + 1.05;
        } else {
          rig.bone('Hand.R').getWorldPosition(this.tmpCarryVec);
          x = this.tmpCarryVec.x; y = this.tmpCarryVec.y; z = this.tmpCarryVec.z;
        }
        prop.position.set(x, y, z);
        const dir = H + this.aimYawFor(from, c.targetId);
        prop.lookAt(x + Math.sin(dir), y, z + Math.cos(dir));
        prop.visible = true;
      } else if (prop) {
        prop.visible = false;
      }
      return p >= 1;
    };
    if (this.blastCarryPlayer && stepCarry('player', this.blastCarryPlayer, true)) this.blastCarryPlayer = null;
    for (const [id, c] of [...this.blastCarries]) {
      if (stepCarry(id, c, false)) this.blastCarries.delete(id);
    }
  }

  private fireBlast(ownerId: string, from: KartState, targetId: string | null, target: KartState | null, isPlayerShot: boolean, muzzle?: { x: number; y: number; z: number }): void {
    const p = this.projectiles.find((q) => !q.active);
    if (!p) return;
    let dx = Math.sin(from.heading), dz = Math.cos(from.heading);
    if (target) {
      const dist = Math.hypot(target.x - from.x, target.z - from.z);
      const tHit = dist / POWERUP.blast_speed;
      const aimX = target.x + target.vx * tHit * 0.85;
      const aimZ = target.z + target.vz * tHit * 0.85;
      const err = isPlayerShot ? 0.8 : 2.6;
      dx = aimX + (Math.random() - 0.5) * err * 2 - from.x;
      dz = aimZ + (Math.random() - 0.5) * err * 2 - from.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
    }
    p.active = true;
    p.age = 0;
    p.ownerId = ownerId;
    p.targetId = targetId ?? '';
    p.turnRate = isPlayerShot ? POWERUP.blast_turn_player : POWERUP.blast_turn_ai;
    p.x = muzzle ? muzzle.x : from.x + dx * 2.2;
    p.z = muzzle ? muzzle.z : from.z + dz * 2.2;
    p.y = muzzle ? muzzle.y : from.y + 0.5;
    p.vx = dx * POWERUP.blast_speed;
    p.vz = dz * POWERUP.blast_speed;
    p.mesh.visible = true;
    const nearPlayer = ownerId === 'player' || Math.hypot(from.x - this.physics.state.x, from.z - this.physics.state.z) < 55;
    if (nearPlayer) this.audio.playEnergyBlast();
  }

  /** Advances projectiles and resolves hits (shield absorb / disruption). */
  private updateProjectiles(dt: number): void {
    const st = this.physics.state;
    // Lock-on reticle over the active Double Strike target (the player's own first).
    {
      let lockTarget: KartState | null = null;
      let lockColor = 0xff3040;
      if (this.playerStrike) {
        lockTarget = this.resolveRacerState(this.playerStrike.targetId);
      } else {
        for (const r of this.allAiRacers()) {
          if (!r.racer.isStriking) continue;
          const ts = this.resolveRacerState(r.racer.strikeTargetId);
          if (ts && Math.hypot(ts.x - st.x, ts.z - st.z) < 75) { lockTarget = ts; lockColor = 0xffa02e; break; }
        }
      }
      if (lockTarget) {
        const g = this.lockOn.group;
        g.visible = true;
        this.lockOn.setColor(lockColor);
        g.position.set(lockTarget.x, lockTarget.y + 2.9, lockTarget.z);
        g.lookAt(this.chase.camera.position);
        g.rotateZ(this.clock * 1.8);
        g.scale.setScalar(1 + Math.sin(this.clock * 9) * 0.1);
      } else {
        this.lockOn.group.visible = false;
      }
    }
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.targetId && p.turnRate > 0) {
        const ts = this.resolveRacerState(p.targetId);
        if (ts) {
          const desired = Math.atan2(ts.x + ts.vx * 0.18 - p.x, ts.z + ts.vz * 0.18 - p.z);
          const cur = Math.atan2(p.vx, p.vz);
          let diff = desired - cur;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = p.turnRate * dt;
          const na = cur + THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
          p.vx = Math.sin(na) * POWERUP.blast_speed;
          p.vz = Math.cos(na) * POWERUP.blast_speed;
          const ty = ts.y + 0.6;
          p.y += THREE.MathUtils.clamp(ty - p.y, -3.2 * dt, 3.2 * dt);
        }
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.age > POWERUP.blast_lifetime) { p.active = false; p.mesh.visible = false; continue; }
      // Player target
      if (p.ownerId !== 'player' && p.age > 0.12) {
        if (Math.hypot(p.x - st.x, p.z - st.z) < POWERUP.blast_hit_radius && Math.abs(p.y - st.y) < POWERUP.blast_height_tolerance) {
          p.active = false; p.mesh.visible = false;
          if (this.playerPowerUps.tryAbsorb()) {
            this.stats.blastAbsorbed += 1;
            this.audio.playShieldAbsorb();
            this.shockwaves.spawn(p.x, p.y, p.z, 0x3be8ff, 9, 0.5);
            this.burstSparks(p.x, p.y, p.z, 0x3be8ff, 18, 10);
            this.showMessage('SHIELD BLOCKED IT!', 1.4);
            this.triggerHaptic([25, 20, 25]);
          } else {
            this.physics.applyBlastDisruption();
            this.stats.blastHitsTaken += 1;
            this.impactFlashTimer = 0.45;
            this.audio.playBlastHit();
            this.burstSparks(p.x, p.y, p.z, 0xffa02e, 52, 20);
            this.shockwaves.spawn(p.x, p.y, p.z, 0xffa02e, 11, 0.55);
            this.spawnFlash(p.x, p.y + 0.4, p.z, 0xffa02e, 11, 0.35);
            this.spawnComic(2, p.x, p.y, p.z);
            this.chase.shake(0.5);
            this.kart.reactImpact(7);
            this.showMessage('ENERGY BLAST HIT!', 1.4);
            this.triggerHaptic([40, 30, 40]);
          }
          continue;
        }
      }
      // AI targets
      for (const r of this.allAiRacers()) {
        if (r.id === p.ownerId || p.age < 0.12) continue;
        const rs = r.racer.state;
        if (Math.hypot(p.x - rs.x, p.z - rs.z) >= POWERUP.blast_hit_radius) continue;
        if (Math.abs(p.y - rs.y) >= POWERUP.blast_height_tolerance) continue;
        p.active = false; p.mesh.visible = false;
        if (r.racer.absorbShield()) {
          this.burstSparks(rs.x, rs.y, rs.z, 0x3be8ff, 16, 10);
          if (Math.hypot(rs.x - st.x, rs.z - st.z) < 45) this.audio.playShieldAbsorb();
        } else {
          r.racer.applyImpact(POWERUP.blast_disrupt_seconds, POWERUP.blast_speed_keep);
          this.burstSparks(rs.x, rs.y, rs.z, 0xffa02e, 40, 17);
          if (Math.hypot(rs.x - st.x, rs.z - st.z) < 60) this.spawnComic(2, rs.x, rs.y, rs.z);
          if (p.ownerId === 'player') {
            this.stats.blastHits += 1;
            this.showMessage('DIRECT HIT!', 1.3);
            this.triggerHaptic([35, 20, 35]);
            this.chase.shake(0.22);
            this.spawnFlash(rs.x, rs.y + 0.4, rs.z, 0xffa02e, 9, 0.3);
          } else if (Math.hypot(rs.x - st.x, rs.z - st.z) < 45) {
            this.audio.playBlastHit();
          }
        }
        break;
      }
    }
  }

  /**
   * AI power-up collection and situational activation. Every AI racer collects from
   * green gates and decides with the same pure brain (defend when threatened, attack
   * in range, boost when behind/overtaking, mine when chased) under the same
   * one-held-item rule and an activation cooldown - no unlimited spam.
   */
  private updateAiPowerUps(): void {
    if (this.session.phase !== 'racing') return;
    if (this.training) return; // Training Grounds: rivals never use powers against the learner.
    const st = this.physics.state;
    const racers = this.allAiRacers();
    // All world positions for situation reads (player first).
    const everyone: KartState[] = [st, ...racers.map((r) => r.racer.state)];
    for (const { id, racer } of racers) {
      const rs = racer.state;
      // Collection: identical gate rules to the player.
      for (const r of this.powerGates.evaluateRacer(id, rs.x, rs.z, racer.heldPowerUp !== null)) {
        if (r.outcome === 'awarded' && racer.heldPowerUp === null) {
          racer.heldPowerUp = r.powerUp;
          if (Math.hypot(rs.x - st.x, rs.z - st.z) < 45) {
            this.audio.playGateCollect();
            this.showMessage(`${id === 'boss' ? this.bossName() : 'RIVAL'} GOT ${powerUpName(r.powerUp).toUpperCase()}!`, 1.3);
          }
        }
      }
      // Rivals bank canisters from the same racing line (manual activation via the brain).
      if (racer.heldPowerUp === null) {
        for (const pk of this.trackVisuals.nitroPickups) {
          if (!pk.active) continue;
          const pdx = rs.x - pk.position.x;
          const pdz = rs.z - pk.position.z;
          if (pdx * pdx + pdz * pdz < pk.radius * pk.radius) {
            racer.heldPowerUp = 'nitro';
            pk.active = false;
            pk.takenAt = this.clock;
            pk.mesh.visible = false;
            break;
          }
        }
      }
      if (!racer.heldPowerUp) continue;
      // Situation: nearest ahead/behind in this racer's track frame.
      let ahead: number | null = null;
      let behind: number | null = null;
      for (const o of everyone) {
        if (o === rs) continue;
        const { along } = this.relativeOffsets(racer.index, rs.x, rs.z, o.x, o.z);
        if (along > 2) ahead = ahead === null ? along : Math.min(ahead, along);
        else if (along < -2) behind = behind === null ? -along : Math.min(behind, -along);
      }
      // Incoming fire: an enemy blast flying towards this racer.
      let underFire = false;
      for (const p of this.projectiles) {
        if (!p.active || p.ownerId === id) continue;
        const dx = rs.x - p.x, dz = rs.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 32 || dist < 1e-3) continue;
        const dot = (dx * p.vx + dz * p.vz) / (dist * Math.hypot(p.vx, p.vz));
        if (dot > 0.65) { underFire = true; break; }
      }
      const playerAhead = this.relativeOffsets(this.kartIndex, st.x, st.z, rs.x, rs.z).along;
      const choice = decideAiPowerUp({
        held: racer.heldPowerUp,
        rivalAhead: ahead,
        rivalBehind: behind,
        underFire,
        shielded: racer.shielded,
        voltActive: racer.voltRemaining > 0,
        deployingMine: racer.isDeployingMine,
        doubleStrikeAhead: ahead,
        doubleStrikeBehind: behind,
        striking: racer.isStriking,
        metresBehindPlayer: -playerAhead,
        onStraight: cornerAhead(this.track, racer.index).cornerSign === 0,
        cooldownReady: racer.aiCooldown <= 0,
      });
      if (!choice || choice !== racer.heldPowerUp) continue;
      racer.heldPowerUp = null;
      racer.aiCooldown = POWERUP.ai_activation_cooldown;
      this.stats.aiPowerUpsUsed += 1;
      this.executeAiPowerUp(id, racer, choice, ahead);
    }
  }

  /** Visible, audible execution of an AI activation. */
  private executeAiPowerUp(id: string, racer: RivalRacer, kind: PlayerPowerUp, _rivalAhead: number | null): void {
    const rs = racer.state;
    const st = this.physics.state;
    const nearPlayer = Math.hypot(rs.x - st.x, rs.z - st.z) < 55;
    if (kind === 'plasmaShield') {
      racer.activateShield(POWERUP.shield_duration);
      this.shockwaves.spawn(rs.x, rs.y - V.ride_height, rs.z, 0x3be8ff, 6.5, 0.45);
      if (nearPlayer) this.audio.playShieldActivate();
    } else if (kind === 'voltSurge') {
      racer.triggerAiVolt(POWERUP.volt_duration);
      this.burstSparks(rs.x, rs.y, rs.z, 0x59f3ff, 14, 9);
      if (nearPlayer) this.audio.playVoltSurge();
    } else if (kind === 'nitro') {
      racer.triggerNitroBoost(POWERUP.nitro_duration);
      this.burstSparks(rs.x, rs.y, rs.z, 0xffb02e, 12, 9);
      if (nearPlayer) this.audio.playNitro();
    } else if (kind === 'pulseMine') {
      // Every AI racer physically jumps out and plants the mine (boss included).
      this.startAiMineDeploy(id, racer);
    } else if (kind === 'doubleStrike') {
      const targetId = this.pickStrikeTargetFor(id, rs, racer.index);
      if (targetId && racer.startDoubleStrike(targetId)) {
        racer.aiCooldown = POWERUP.ai_double_strike_cooldown;
        this.stats.aiDoubleStrikes += 1;
        this.strikeRecoil.set(id, 0);
        if (nearPlayer) {
          this.audio.playLockOn();
          this.showMessage(`${id === 'boss' ? this.bossName() : 'RIVAL'} LOCKED ON!`, 1.3);
        }
      }
    } else if (kind === 'gravityFlip') {
      const t = this.m8TargetAhead(id, POWERUP.gravity_flip_range);
      if (t) this.m8ApplyGravityFlip(t);
    } else if (kind === 'shrinkRay') {
      const t = this.m8TargetAhead(id, POWERUP.shrink_range);
      if (t) this.m8ApplyShrink(t);
    } else if (kind === 'alienEgg') {
      const t = this.m8TargetAhead(id, POWERUP.alien_egg_range);
      if (t && !this.m8EggFx.has(t)) this.m8ApplyAlienEgg(t);
    } else if (kind === 'bodySwap') {
      const t = this.m8TargetAhead(id, POWERUP.body_swap_range, true);
      if (t) this.m8BodySwap(id, t);
    } else if (kind === 'ufoAbduction') {
      const t = this.m8TargetAhead(id, POWERUP.ufo_range);
      if (t) this.m8ApplyUfo(t);
    } else if (kind === 'pocketBlackHole') {
      this.m8SpawnBlackHole(id);
    } else if (kind === 'cloneDecoys') {
      this.m8SpawnDecoys(id);
    } else {
      // energyBlast: carry show first (grab the missile, lift, fire with a fresh lock).
      const initialTarget = this.nearestAheadForAi(id, rs);
      this.blastCarries.set(id, { t: 0, fired: false, targetId: initialTarget?.id ?? null });
    }
  }

  /** Seconds left on a green gate the kart is touching right now (0 if none). */
  private nearbyCoolingSeconds(): number {
    const st = this.physics.state;
    for (const g of this.powerGates.gates) {
      if (g.spec.category !== 'green' || g.cooldownRemaining <= 0) continue;
      if (this.powerGates.inGateZone(g, st.x, st.z)) return g.cooldownRemaining;
    }
    return 0;
  }

  // ---------------------------------------------------------------- race flow

  private gridIndex(): number {
    return wrapIndex(this.track.count - RACE_SETTINGS.grid_offset_samples, this.track.count);
  }

  private resetRace(): void {
    const kind = this.raceDef.kind;
    const heroOffset = kind === 'qualifier' || kind === 'elimination' ? QUALIFIER_HERO_GRID_OFFSET : RACE_SETTINGS.grid_offset_samples;
    const grid = wrapIndex(this.track.count - heroOffset, this.track.count);
    this.session.beginIntro(this.raceDef.laps, kind === 'boss');
    this.lapTracker = new LapTracker(this.track, grid, heroOffset);
    this.bossActive = kind === 'boss';
    this.rivalKart.root.visible = this.bossActive;
    this.rivalLap = null;
    this.rivalLaps = 0;
    this.rivalFinished = false;
    this.rivalFinishTime = null;
    this.playerOutTimer = 0;
    if (this.bossActive) {
      const rivalStart = wrapIndex(grid - RIVAL_GRID_OFFSET, this.track.count);
      this.rival.reset(rivalStart);
      this.rival.lateral = RIVAL_GRID_LATERAL;
      this.rivalLap = new LapTracker(this.track, rivalStart, this.track.count - rivalStart);
    } else {
      this.rival.reset(grid);
    }
    // Qualifying races: rivals start ahead in a staggered grid, so overtaking is required.
    const gridField = kind === 'qualifier' || kind === 'elimination' ? this.raceDef.opponents : [];
    this.opponentField.build(gridField, grid, 20260 + this.raceDef.order * 97);
    this.buildOpponentModels();
    this.totalRacers = 1 + this.opponentField.count + (this.bossActive ? 1 : 0);
    this.currentPlace = kind === 'qualifier' || kind === 'elimination' ? this.totalRacers : 1;
    this.lastPlaceForOvertakes = this.currentPlace;
    this.finalPosition = this.currentPlace;
    this.overtakes = 0;

    this.recovering = false;
    this.history = [];
    this.stuckTime = 0;
    this.overturnTime = 0;
    this.historyTimer = 0;
    this.newBest = false;
    this.message = null;
    this.messageTimer = 0;
    this.pendingSparks = 0;
    this.rivalSparks = 0;
    this.contactTimer = 0;
    this.placeKartAt(grid, HERO_GRID_LATERAL);
    this.input.releaseAll();
    this.particles.clear();
    this.skidmarks.clear();
    this.powerGates.reset();
    this.playerPowerUps.reset();
    this.playerPowerUps.shieldDuration = this.effects.shieldDuration;
    // Robot Champion character ability: start every race with one free Plasma Shield.
    if (this.effects.startShield) this.playerPowerUps.held = 'plasmaShield';
    // Armed Daily Spin Perks: Turbo Start banks Nitro; Shield Wall activates opening barrier!
    if (this.armedPerk === 'turboStart') {
      this.playerPowerUps.held = 'nitro';
    } else if (this.armedPerk === 'shieldWall') {
      this.playerPowerUps.shieldActive = true;
      this.playerPowerUps.shieldRemaining = this.effects.shieldDuration;
    }
    this.mines.reset();
    this.mineDirector.reset();
    this.shockwaves.clear();
    this.playerDeploy = null;
    this.playerStrike = null;
    this.pendingPlantIds.length = 0;
    this.aiDeploySide.clear();
    this.strikeRecoil.clear();
    this.clearM8Effects();
    this.playerOnStrip = false;
    this.strikeCamBlend = 0;
    this.lockOn.group.visible = false;
    for (const r of this.rockets) { r.active = false; r.mesh.visible = false; }
    this.impactFlashTimer = 0;
    this.confettiTimer = 0;
    this.confettiAcc = 0;
    this.finishCelebrated = false;
    this.bossTauntCooldown = 0;
    this.bossWasAhead = false;
    for (const f of this.flashPool) f.age = f.life;
    for (const c of this.comicPool) c.age = 99;
    this.slotFullHintTimer = 0;
    this.tickerItems.length = 0;
    this.tickerCooldown = 0;
    this.pulseMineJustUnlocked = false;
    this.handMineProp.visible = false;
    this.heroHandMineProp.visible = false;
    this.heroWeaponProp.visible = false;
    this.bossWeaponProp.visible = false;
    this.tutorialSteered = false;
    this.tutorialDrifted = false;
    this.rivalVoltVisual.update(false, 0, 0, 0, 0);
    this.voltVisual.update(false, 0, 0, 0, 0);
    // Signature abilities (Earth Shockwave / EMP Nova) re-arm every race; projectiles and AI hands clear.
    this.shockwaveUsed = false;
    this.empUsed = false;
    this.bossEmpUsed = false;
    // Seven-world additions: elimination, world events, signature ability, podium.
    this.elimination.reset();
    this.eliminatedIds.clear();
    this.nearMissCooldowns.clear();
    this.eliminationStatusText = null;
    this.eliminationStatusTimer = 0;
    this.bossAbilityCooldown = 6;
    this.hazardCooldown = 0;
    this.signatureUsed = false;
    this.wrongWayTime = 0;
    this.wrongWay = false;
    this.wrongWayTurn = 0;
    this.disposePodium();
    if (this.attractMode) {
      this.session.phase = 'racing';
      this.session.introRemaining = 0;
      this.session.countdownRemaining = 0;
    }
    this.assistedDriftActive = false;
    for (const p of this.projectiles) { p.active = false; p.mesh.visible = false; }
    Object.assign(this.stats, {
      gateCollections: 0, voltActivations: 0, shieldActivations: 0, minesPlanted: 0, mineHitsTaken: 0,
      minesAbsorbed: 0, cheated: false, blastActivations: 0, blastHits: 0, blastHitsTaken: 0,
      blastAbsorbed: 0, mineActivations: 0, aiMineHits: 0, aiPowerUpsUsed: 0, shockwavesUsed: 0, shockwaveHits: 0, empNovasUsed: 0, empNovaHits: 0, bossEmpUses: 0,
      doubleStrikeActivations: 0, doubleStrikeHits: 0, doubleStrikeHitsTaken: 0, aiDoubleStrikes: 0,
    gravityFlips: 0, shrinkRays: 0, alienEggs: 0, blackHoles: 0, bodySwaps: 0, ufoAbductions: 0, cloneDecoysUsed: 0,
    });
    if (this.bossActive) this.audio.playBossAlarm();
  }

  private clearOpponentModels(): void {
    for (const m of this.opponentModels) m.dispose();
    this.opponentModels = [];
    this.opponentBaseScales.length = 0;
    for (const prop of [...this.opponentHandMines, ...this.opponentWeapons]) {
      prop.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((mt) => mt.dispose());
      });
      prop.removeFromParent();
    }
    this.opponentHandMines = [];
    this.opponentWeapons = [];
    for (const sh of this.opponentShadows) {
      this.scene.remove(sh);
      sh.geometry.dispose();
      (sh.material as THREE.Material).dispose();
    }
    this.opponentShadows = [];
  }

  private buildOpponentModels(): void {
    this.clearOpponentModels();
    for (const e of this.opponentField.entries) {
      const vm = createAlienVehicle(e.spec);
      pbrUpgrade(vm.root);
      boostEmissiveMaterials(vm.root, 2.0);
      vm.root.scale.multiplyScalar(1.15);
      vm.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.material && !(m.material as THREE.Material).transparent) m.castShadow = true;
      });
      this.scene.add(vm.root);
      this.opponentModels.push(vm);
      this.opponentBaseScales.push(vm.root.scale.x || 1);
      this.opponentShadows.push(this.makeShadow(1.75));
      // Universal deployment + Double Strike props for this racer.
      const handMine = buildHandMineProp();
      handMine.position.set(0, 0.12, 0.05);
      handMine.visible = false;
      vm.driver?.bone('Hand.R').add(handMine);
      this.opponentHandMines.push(handMine);
      const flavor = this.weaponFlavorFor(e.spec.vehicle);
      const weapon = buildWeaponProp(flavor, e.spec.palette.glow);
      if (flavor === 'cannon') weapon.scale.setScalar(1.35);
      this.attachWeaponProp(vm.driver ?? null, weapon);
      this.opponentWeapons.push(weapon);
    }
  }

  /** Positions of all racers (hero first) for the traffic-awareness lists. */
  private racerSnapshot(): Array<{ x: number; z: number; speed: number }> {
    const st = this.physics.state;
    const arr = [{ x: st.x, z: st.z, speed: st.forwardSpeed }];
    for (const e of this.opponentField.entries) arr.push({ x: e.racer.state.x, z: e.racer.state.z, speed: e.racer.state.forwardSpeed });
    if (this.bossActive) arr.push({ x: this.rival.state.x, z: this.rival.state.z, speed: this.rival.state.forwardSpeed });
    return arr;
  }

  /**
   * Every racer as the classification sees it (identity data included so the podium can
   * reuse the exact same order the results table shows).
   */
  private racerRecords(): Array<StandingInput & { racerDef?: RacerDef; spec?: import('./campaign/campaignData').OpponentSpec; accent: number }> {
    const cutOrder = new Map<string, number>();
    this.elimination.eliminatedOrder.forEach((id, i) => cutOrder.set(id, i + 1));
    const playerOut = this.eliminatedIds.has('player');
    const playerFinished = this.session.phase === 'finished' && !playerOut
      && this.session.lapsCompleted >= this.session.totalLaps;
    const rows: Array<StandingInput & { racerDef?: RacerDef; spec?: import('./campaign/campaignData').OpponentSpec; accent: number }> = [{
      id: 'player',
      name: this.heroName,
      isPlayer: true,
      progress: this.lapTracker?.getProgress() ?? 0,
      finished: playerFinished,
      timeMs: playerFinished ? this.session.finishTotalMs : null,
      finishOrder: 0,
      eliminated: playerOut,
      eliminationOrder: cutOrder.get('player') ?? 0,
      lapsCompleted: this.session.lapsCompleted,
      racerDef: this.heroRacer,
      accent: this.heroRacer.palette.glow,
    }];
    this.opponentField.entries.forEach((e, i) => rows.push({
      id: `opp-${i}`,
      name: e.spec.name,
      isPlayer: false,
      progress: this.opponentField.progressOf(e),
      finished: e.finished,
      timeMs: e.finished ? e.finishTime * 1000 : null,
      finishOrder: e.finishOrder,
      eliminated: this.eliminatedIds.has(`opp-${i}`),
      eliminationOrder: cutOrder.get(`opp-${i}`) ?? 0,
      lapsCompleted: e.lapsDone,
      spec: e.spec,
      accent: e.spec.palette.glow,
    }));
    if (this.bossActive) {
      rows.push({
        id: 'boss',
        name: this.bossName(),
        isPlayer: false,
        progress: this.rivalLap?.getProgress() ?? 0,
        finished: this.rivalFinished,
        timeMs: this.rivalFinished && this.rivalFinishTime !== null ? this.rivalFinishTime * 1000 : null,
        finishOrder: 0,
        eliminated: this.eliminatedIds.has('boss'),
        eliminationOrder: cutOrder.get('boss') ?? 0,
        lapsCompleted: this.rivalLaps,
        spec: this.raceDef.boss,
        accent: this.raceDef.boss?.palette.glow ?? 0xff4058,
      });
    }
    return rows;
  }

  /** The results table: who came first, their times, gaps and who got knocked out. */
  get classification(): StandingRow[] {
    return buildStandings(this.racerRecords(), { kind: this.raceDef.kind, totalLaps: this.raceDef.laps });
  }

  /** Live standings: counts every racer whose progress is ahead of the hero. */
  private updateStandings(): void {
    if (this.session.phase === 'finished') return;
    const score = this.lapTracker ? this.lapTracker.getProgress() : 0;
    let ahead = 0;
    this.opponentField.entries.forEach((e, i) => {
      if (this.eliminatedIds.has(`opp-${i}`)) return;
      if (this.opponentField.progressOf(e) > score + 0.5) ahead++;
    });
    if (this.bossActive && this.rivalLap) { if (this.rivalFinished || this.rivalLap.getProgress() > score + 0.5) ahead++; }
    const place = Math.max(1, Math.min(this.totalRacers, 1 + ahead));
    const suppress = this.suppressPlaceCredit;
    this.suppressPlaceCredit = false;
    if (this.session.phase === 'racing') {
      if (suppress) {
        // Losing a rival to elimination moves you up the order, but nobody was passed.
        this.lastPlaceForOvertakes = place;
      } else if (place < this.lastPlaceForOvertakes) {
        this.overtakes += this.lastPlaceForOvertakes - place;
        // Name the racer who was just passed, not a generic "overtake" flash.
        const passed = this.opponentField.entries
          .map((e, i) => ({ e, i, gap: score - this.opponentField.progressOf(e) }))
          .filter((x) => !this.eliminatedIds.has(`opp-${x.i}`) && x.gap >= 0 && x.gap < 0.02)
          .sort((a, b) => a.gap - b.gap)[0];
        if (passed) this.callRival(`opp-${passed.i}`, 'NICE MOVE...', 2.2);
        const who = passed ? (this.opponentField.entries[passed.i]?.spec.name ?? null) : null;
        if (place === 1) this.pushTicker(`LEAD CHANGE — ${this.heroName} TO P1`, 'up');
        else this.pushTicker(who ? `YOU TAKE P${place} — ${who} PASSED` : `YOU TAKE P${place}`, 'up');
      } else if (place > this.lastPlaceForOvertakes) {
        // Losing a place: name the racer who went past, so the feed explains the drop.
        const passedBy = this.opponentField.entries
          .map((e, i) => ({ e, i, gap: this.opponentField.progressOf(e) - score }))
          .filter((x) => !this.eliminatedIds.has(`opp-${x.i}`) && x.gap > 0 && x.gap < 0.03)
          .sort((a, b) => a.gap - b.gap)[0];
        const who = passedBy ? (this.opponentField.entries[passedBy.i]?.spec.name ?? null) : this.bossActive ? this.bossName() : null;
        if (this.lastPlaceForOvertakes === 1) this.pushTicker(`LEAD CHANGE — ${who ?? 'A RIVAL'} TAKES P1`, 'down');
        else this.pushTicker(who ? `${who} PASSES YOU — P${place}` : `YOU DROP TO P${place}`, 'down');
      }
      this.lastPlaceForOvertakes = place;
    }
    this.currentPlace = place;
    if (this.raceDef.kind === 'elimination') {
      // Elimination places follow the knockout table, not raw distance: an eliminated
      // racer is always behind every survivor.
      const live = positionOf(this.classification, 'player');
      if (live > 0) this.currentPlace = live;
    }
  }

  /** Signed gap in metres to the nearest racer in the standings order. */
  private nearestGap(): number {
    if (this.raceDef.kind === 'tutorial' || this.session.phase === 'finished') return 0;
    const me = this.lapTracker ? this.lapTracker.getProgress() : 0;
    const others: number[] = [];
    for (const e of this.opponentField.entries) others.push(e.finished ? this.raceDef.laps * this.track.count + 1e5 - e.finishOrder : e.lap.getProgress());
    if (this.bossActive && this.rivalLap) others.push(this.rivalFinished ? this.raceDef.laps * this.track.count + 1e5 : this.rivalLap.getProgress());
    if (!others.length) return 0;
    if (this.currentPlace === 1) {
      const behind = Math.max(...others.filter((x) => x <= me + 0.5));
      return Number.isFinite(behind) ? Math.max(0, (me - behind) * this.track.spacing) : 0;
    }
    const above = others.filter((x) => x > me + 0.5);
    return above.length ? -Math.max(0, (Math.min(...above) - me) * this.track.spacing) : 0;
  }

  private updateTutorial(state: KartState, input: { steer: number }): void {
    if (Math.abs(input.steer) > 0.35) this.tutorialSteered = true;
    if (state.drifting) this.tutorialDrifted = true;
  }

  private tutorialCueText(): string | null {
    if (this.raceDef.kind !== 'tutorial' || this.session.phase !== 'racing') return null;
    if (!this.tutorialSteered) return 'STEER: hold ◀ or ▶ to follow the track';
    if (!this.tutorialDrifted) return 'BLUE STRIP: steer into the corner over it — drifting charges your boost';
    if (this.stats.gateCollections === 0) return 'GREEN GATE: drive through for a power-up';
    if (this.playerPowerUps.held) return 'TAP the power-up slot on the left to use it';
    if (this.heroCharacter === 'hero' && !this.shockwaveUsed) return 'GOLD button / R key: EARTH SHOCKWAVE — once per race!';
    if (this.heroCharacter === 'robot' && !this.empUsed) return 'VIOLET button / R key: EMP NOVA — fry nearby rivals once per race!';
    return 'Follow the track through the START/FINISH gate';
  }

  private handleEvent(e: RaceEvent): void {
    switch (e.type) {
      case 'countdown':
        this.audio.playCountdown(e.value);
        this.triggerHaptic([15]);
        break;
      case 'cheat':
        if (!this.bossActive) break;
        this.stats.cheated = true;
        this.rival.startCheatSurge();
        this.audio.playVoltSurge();
        this.showMessage(`${this.bossName()} CHEATS! VOLT SURGE!`, 2.0);
        this.triggerHaptic([30, 20, 40]);
        break;
      case 'go':
        this.audio.playGo();
        this.showMessage('GO!', 1.0);
        this.triggerHaptic([40]);
        break;
      case 'lap':
        this.audio.playLap(e.isBest);
        if (e.isBest) this.newBest = true;
        this.showMessage(`LAP ${e.lapNumber}  ${formatTime(e.lapMs)}${e.isBest ? '  NEW BEST!' : ''}`, 2.5);
        this.pushTicker(`LAP ${e.lapNumber} — ${formatTime(e.lapMs)}${e.isBest ? ' · FASTEST' : ''}`, 'flat');
        this.triggerHaptic([30, 40, 50]);
        break;
      case 'finish': {
        // The classification decides the place, exactly as the results table will show it.
        // An eliminated player is never a winner here.
        const playerOut = this.eliminatedIds.has('player');
        const finalPosition = this.raceDef.kind === 'tutorial' ? 1 : Math.max(1, positionOf(this.classification, 'player'));
        this.currentPlace = finalPosition;
        this.finalPosition = finalPosition;
        const won = playerOut ? false : this.raceDef.kind === 'elimination' ? true : finalPosition === 1;
        if (this.bossActive && won) {
          this.pulseMineJustUnlocked = unlockPulseMine();
          this.audio.playFinish();
          this.showMessage(`${this.bossName()} DEFEATED!`, 5);
          this.triggerHaptic([50, 60, 80]);
        } else if (this.bossActive) {
          this.audio.playDefeat();
          this.showMessage(`${this.bossName()} WINS THIS ONE`, 4);
          this.triggerHaptic([120]);
        } else if (won) {
          this.audio.playFinish();
          this.showMessage(this.raceDef.kind === 'tutorial' ? 'FIRST CONTACT COMPLETE!' : 'WINNER!', 4);
          this.triggerHaptic([50, 60, 80]);
        } else {
          this.audio.playFinish();
          this.showMessage(`FINISHED ${ordinal(finalPosition)}`, 3.5);
          this.triggerHaptic([40, 40, 60]);
        }
        this.session.outcome = won ? 'win' : 'lose';
        // Victory celebration: the real top three dance on the podium. An eliminated player
        // gets no celebration.
        if (!playerOut) this.startPodium();
        break;
      }
    }
  }

  private showMessage(text: string, seconds: number): void {
    this.message = text;
    this.messageTimer = seconds;
  }


  // ================================================================ SIGNATURE ABILITIES
  // Every playable racer has one signature ability (once per race). Marcus slams the
  // ground, R0-Z1K fires an EMP, the jungle champion throws an egg, and so on. A world's
  // boss uses the SAME ability repeatedly, on a fair cooldown, telegraphed by a callout.

  /** The selected racer's signature ability id. */
  get signatureId(): SignatureAbilityId { return this.heroRacer.ability.id; }

  /** True when the once-per-race signature has already been used. */
  get signatureConsumed(): boolean {
    if (this.signatureId === 'earthShockwave') return this.shockwaveUsed;
    if (this.signatureId === 'empNova') return this.empUsed;
    return this.signatureUsed;
  }

  /** Fires the selected racer's signature ability (button / R key / touch). */
  activateSignature(): boolean {
    switch (this.signatureId) {
      case 'earthShockwave': return this.activateShockwave();
      case 'empNova': return this.activateEmpNova();
      case 'eggCurse': return this.activateEggCurse();
      case 'eruptionSlam': return this.activateEruptionSlam();
      case 'cryoFreeze': return this.activateCryoFreeze();
      case 'sandBlind': return this.activateSandBlind();
      case 'tidalPull': return this.activateTidalPull();
      case 'gravityCollapse': return this.activateGravityCollapse();
      default: return false;
    }
  }

  /** Shared guard for the champion signatures. */
  private beginSignature(): boolean {
    if (this.paused || this.session.phase !== 'racing' || this.recovering) return false;
    if (this.signatureConsumed) return false;
    if (this.playerDeploy || this.playerStrike) return false;
    this.signatureUsed = true;
    return true;
  }

  /** Brood Curse: an Alien Egg is hurled at the nearest rival and reverses its steering. */
  private activateEggCurse(): boolean {
    if (!this.beginSignature()) return false;
    const target = this.nearestAiAhead(SIGNATURE_ABILITIES.eggCurse.range);
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    this.audio.playEggAttach();
    this.shockwaves.spawn(st.x, gy, st.z, 0x7cff6b, 18, 0.6);
    this.chase.shake(0.3);
    this.triggerHaptic([30, 25, 30]);
    if (target) {
      this.m8ApplyAlienEgg(target);
      this.showMessage('BROOD CURSE! THEIR STEERING IS REVERSED!', 1.9);
    } else {
      this.showMessage('BROOD CURSE — NO TARGET IN RANGE', 1.4);
    }
    return true;
  }

  /** Eruption Slam: the road erupts under nearby rivals and launches them. */
  private activateEruptionSlam(): boolean {
    if (!this.beginSignature()) return false;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    const radius = SIGNATURE_ABILITIES.eruptionSlam.range;
    this.audio.playShockwave();
    this.shockwaves.spawn(st.x, gy, st.z, 0xff7a2e, radius, 0.8);
    this.shockwaves.spawn(st.x, gy + 0.5, st.z, 0xffd23f, radius * 0.6, 0.55);
    this.chase.shake(0.55);
    this.triggerHaptic([60, 40, 80]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > radius) continue;
      if (r.racer.absorbShield()) continue;
      r.racer.applyImpact(2.6, 0.3, true);
      this.burstSparks(rs.x, rs.y, rs.z, 0xff7a2e, 22, 13);
      this.spawnComic(1, rs.x, rs.y, rs.z);
      hits += 1;
    }
    this.showMessage(hits > 0 ? `ERUPTION SLAM! ${hits} RIVAL${hits === 1 ? '' : 'S'} LAUNCHED!` : 'ERUPTION SLAM!', 1.8);
    return true;
  }

  /** Cryo Freeze: rivals around the player lose speed and control. */
  private activateCryoFreeze(): boolean {
    if (!this.beginSignature()) return false;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    const radius = SIGNATURE_ABILITIES.cryoFreeze.range;
    this.audio.playShrinkRay();
    this.shockwaves.spawn(st.x, gy, st.z, 0x8df0ff, radius, 0.7);
    this.chase.shake(0.3);
    this.triggerHaptic([25, 20, 25]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > radius) continue;
      if (r.racer.absorbShield()) continue;
      r.racer.applyImpact(2.2, 0.5);
      this.burstSparks(rs.x, rs.y, rs.z, 0x8df0ff, 18, 10);
      hits += 1;
    }
    this.showMessage(hits > 0 ? `CRYO FREEZE! ${hits} RIVAL${hits === 1 ? '' : 'S'} ICED!` : 'CRYO FREEZE!', 1.8);
    return true;
  }

  /** Sand Blind: every rival in range has its steering scrambled by blowing sand. */
  private activateSandBlind(): boolean {
    if (!this.beginSignature()) return false;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    const radius = SIGNATURE_ABILITIES.sandBlind.range;
    this.audio.playEggHatch();
    this.shockwaves.spawn(st.x, gy, st.z, 0xe8c05a, radius, 0.75);
    this.chase.shake(0.35);
    this.triggerHaptic([30, 30, 40]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > radius) continue;
      if (r.racer.absorbShield()) continue;
      // Sand-blinded drivers correct the wrong way: their steering is inverted briefly.
      r.racer.applyEggCreature(2.6);
      this.burstSparks(rs.x, rs.y, rs.z, 0xe8c05a, 16, 9);
      hits += 1;
    }
    this.showMessage(hits > 0 ? `SAND BLIND! ${hits} RIVAL${hits === 1 ? '' : 'S'} LOST THE LINE!` : 'SAND BLIND!', 1.8);
    return true;
  }

  /** Tidal Pull: rivals nearby are dragged backwards along the track. */
  private activateTidalPull(): boolean {
    if (!this.beginSignature()) return false;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    const radius = SIGNATURE_ABILITIES.tidalPull.range;
    this.audio.playBlackHole();
    this.shockwaves.spawn(st.x, gy, st.z, 0x59f3ff, radius, 0.8);
    this.chase.shake(0.4);
    this.triggerHaptic([35, 25, 45]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > radius) continue;
      if (r.racer.absorbShield()) continue;
      r.racer.pullAlong(-22 / this.track.spacing, 0);
      r.racer.bumpSpeed(-6);
      this.burstSparks(rs.x, rs.y, rs.z, 0x59f3ff, 20, 11);
      hits += 1;
    }
    this.showMessage(hits > 0 ? `TIDAL PULL! ${hits} RIVAL${hits === 1 ? '' : 'S'} DRAGGED BACK!` : 'TIDAL PULL!', 1.8);
    return true;
  }

  /** Gravity Collapse: rivals nearby are slammed into the air and dropped. */
  private activateGravityCollapse(): boolean {
    if (!this.beginSignature()) return false;
    const st = this.physics.state;
    const gy = st.y - V.ride_height;
    const radius = SIGNATURE_ABILITIES.gravityCollapse.range;
    this.audio.playEmpNova();
    this.shockwaves.spawn(st.x, gy, st.z, 0xc8a6ff, radius, 0.75);
    this.chase.shake(0.5);
    this.triggerHaptic([45, 35, 60]);
    let hits = 0;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      if (Math.hypot(rs.x - st.x, rs.z - st.z) > radius) continue;
      if (r.racer.absorbShield()) continue;
      r.racer.applyGravityFlip();
      this.burstSparks(rs.x, rs.y, rs.z, 0xc8a6ff, 22, 12);
      this.spawnComic(4, rs.x, rs.y, rs.z);
      hits += 1;
    }
    this.showMessage(hits > 0 ? `GRAVITY COLLAPSE! ${hits} RIVAL${hits === 1 ? '' : 'S'} SLAMMED!` : 'GRAVITY COLLAPSE!', 1.8);
    return true;
  }

  /** Nearest AI rival within `range` metres (used by champion signatures). */
  private nearestAiAhead(range: number): string | null {
    const st = this.physics.state;
    let best: { id: string; d: number } | null = null;
    for (const r of this.allAiRacers()) {
      const rs = r.racer.state;
      const d = Math.hypot(rs.x - st.x, rs.z - st.z);
      if (d > range) continue;
      if (!best || d < best.d) best = { id: r.id, d };
    }
    return best?.id ?? null;
  }

  /**
   * Boss signature ability. Every world champion repeats its own ability during the boss
   * race with a fair cooldown and a loud callout, so the fight has a rhythm the player can
   * read and dodge. The player's own signature stays once-per-race.
   */
  private updateBossSignature(dt: number, phase: string): void {
    if (!this.bossActive || phase !== 'racing' || this.recovering) return;
    const ability = this.raceDef.boss ? SIGNATURE_OF_STAGE(this.raceDef.stage) : null;
    if (!ability) return;
    this.bossAbilityCooldown = Math.max(0, this.bossAbilityCooldown - dt);
    if (this.bossAbilityCooldown > 0) return;
    if (this.session.raceTime < 6) return;
    if (this.rival.isDeployingMine) return;
    const st = this.physics.state;
    const rs = this.rival.state;
    if (Math.hypot(rs.x - st.x, rs.z - st.z) > ability.range * 1.35) return;
    // Robot Territory keeps its bespoke once-per-race EMP Nova on top of this loop.
    if (ability.id === 'empNova') return;
    this.bossAbilityCooldown = ability.bossCooldown;
    this.applySignatureToPlayer(ability.id, rs);
    this.showMessage(`${this.bossName()}: ${ability.name.toUpperCase()}!`, 1.6);
  }

  /** Applies a boss signature to the player. */
  private applySignatureToPlayer(id: SignatureAbilityId, from: { x: number; y: number; z: number }): void {
    const st = this.physics.state;
    this.spawnFlash(from.x, from.y + 0.6, from.z, 0xffffff, 7, 0.3);
    switch (id) {
      case 'eggCurse':
        this.m8ApplyAlienEgg('player');
        break;
      case 'eruptionSlam':
        this.shockwaves.spawn(st.x, rs0(this.groundAt, st.x, st.z) + 0.4, st.z, 0xff7a2e, 20, 0.7);
        this.physics.applyRocketDisruption(2.4, 0.34, true);
        this.spawnComic(1, st.x, st.y, st.z);
        break;
      case 'cryoFreeze':
        this.physics.applyBlastDisruption(2.6, 0.5);
        break;
      case 'sandBlind':
        this.physics.applyBlastDisruption(2.2, 0.42);
        this.physics.applyReversalOnly(1.6);
        break;
      case 'tidalPull': {
        const back = Math.round(20 / this.track.spacing);
        const target = this.track.points[wrapIndex(this.kartIndex - back, this.track.count)];
        this.physics.teleportTo(target.x, target.z, st.heading, Math.max(6, st.forwardSpeed * 0.5));
        this.chase.shake(0.4);
        break;
      }
      case 'gravityCollapse':
        this.physics.applyGravityFlip();
        this.spawnComic(4, st.x, st.y, st.z);
        break;
      default:
        break;
    }
    this.impactFlashTimer = 0.3;
    this.triggerHaptic([40, 30, 50]);
  }

  // ================================================================ ENVIRONMENTAL EVENTS

  /** Advances the world's signature hazard and applies its speed cost fairly. */
  private updateEnvironmentEvents(dt: number, driving: boolean): void {
    const st = this.physics.state;
    const lat = projectToTrack(this.track, st.x, st.z, this.kartIndex).lateral;
    this.trackEvents.update(dt, {
      racing: this.session.phase === 'racing',
      playerSample: this.kartIndex,
      playerLateral: lat,
      groundAt: this.groundAt,
    });
    const hazardMul = this.trackEvents.speedMultiplierAt(this.kartIndex, lat);
    if (driving && hazardMul < 1 && this.hazardCooldown <= 0) {
      this.physics.capSpeed(Math.max(10, st.forwardSpeed * hazardMul));
      this.chase.shake(0.25);
      this.impactFlashTimer = 0.25;
      this.burstSparks(st.x, st.y + 0.5, st.z, this.trackEvents.hudState().color, 12, 8);
      this.hazardCooldown = 1.2;
      this.showMessage(`${this.trackEvents.hudState().name.toUpperCase()}!`, 1.2);
      this.triggerHaptic([25, 20]);
    }
    this.hazardCooldown = Math.max(0, this.hazardCooldown - dt);
  }

  // ================================================================ ELIMINATION RACE

  /** Advances the elimination countdown and knocks out the last-place racer. */
  private updateElimination(dt: number, driving: boolean): void {
    if (this.raceDef.kind !== 'elimination') return;
    const tick = this.elimination.update(dt, this.eliminationEntries(), { racing: driving, raceTime: this.session.raceTime });
    for (const id of tick.eliminated) this.applyElimination(id);
    if (tick.skipped === 'tie') {
      this.eliminationStatusText = 'TOO CLOSE TO CALL — NOBODY OUT';
      this.eliminationStatusTimer = 2;
    }
    // Being cut ends the race for the player: nobody wants to watch the field finish
    // without them. A short beat then the classification screen takes over.
    if (this.eliminatedIds.has('player') && this.session.phase === 'racing') {
      this.playerOutTimer -= dt;
      if (this.playerOutTimer <= 0) {
        this.showMessage('ELIMINATED — RACE OVER', 2.5);
        for (const e of this.session.finish('lose')) this.handleEvent(e);
        return;
      }
    }
    if (tick.complete && this.session.phase === 'racing') {
      const playerOut = this.eliminatedIds.has('player');
      this.showMessage(playerOut ? 'ELIMINATED — RACE OVER' : 'FINAL THREE — YOU SURVIVED!', 2.5);
      for (const e of this.session.finish(playerOut ? 'lose' : 'win')) this.handleEvent(e);
    }
    if (this.eliminationStatusTimer > 0) {
      this.eliminationStatusTimer = Math.max(0, this.eliminationStatusTimer - dt);
      if (this.eliminationStatusTimer === 0) this.eliminationStatusText = null;
    }
  }

  /** Live elimination table (player + AI field), progress in centreline samples. */
  private eliminationEntries(): Array<{ id: string; progress: number; eliminated: boolean; isPlayer: boolean }> {
    const out: Array<{ id: string; progress: number; eliminated: boolean; isPlayer: boolean }> = [{
      id: 'player',
      progress: this.lapTracker?.getProgress() ?? 0,
      eliminated: this.eliminatedIds.has('player'),
      isPlayer: true,
    }];
    this.opponentField.entries.forEach((e, i) => {
      out.push({ id: `opp-${i}`, progress: this.opponentField.progressOf(e), eliminated: this.eliminatedIds.has(`opp-${i}`), isPlayer: false });
    });
    if (this.bossActive && this.rivalLap) {
      out.push({ id: 'boss', progress: this.rivalLap.getProgress(), eliminated: this.eliminatedIds.has('boss'), isPlayer: false });
    }
    return out;
  }

  /** Applies one elimination: drama, model parked off the racing line, standings updated. */
  private applyElimination(id: string): void {
    if (this.eliminatedIds.has(id)) return;
    this.eliminatedIds.add(id);
    this.suppressPlaceCredit = true;
    if (id === 'player') {
      this.physics.capSpeed(0);
      this.showMessage('YOU ARE ELIMINATED!', 3);
      this.audio.playDefeat();
      this.triggerHaptic([120, 60, 120]);
      this.impactFlashTimer = 0.5;
      this.playerOutTimer = 2.4;
      return;
    }
    let state: { x: number; y: number; z: number } | null = null;
    if (id === 'boss') {
      state = this.rival.state;
      this.rival.setCruiseSpeed(0);
      this.rivalKart.root.visible = false;
    } else if (id.startsWith('opp-')) {
      const idx = Number(id.slice(4));
      const entry = this.opponentField.entries[idx];
      if (entry) {
        state = entry.racer.state;
        entry.racer.setCruiseSpeed(0);
        const model = this.opponentModels[idx];
        if (model) model.root.visible = false;
      }
    }
    if (state) {
      this.burstSparks(state.x, state.y + 0.6, state.z, 0xff4054, 26, 14);
      this.spawnFlash(state.x, state.y + 0.5, state.z, 0xff4054, 8, 0.35);
      this.spawnComic(1, state.x, state.y, state.z);
    }
    this.audio.playCollision(14);
    this.chase.shake(0.3);
    this.eliminationStatusText = `${this.racerLabel(id)} ELIMINATED!`;
    this.eliminationStatusTimer = 2.4;
    this.pushTicker(`${this.racerLabel(id)} ELIMINATED — OUT OF THE RACE`, 'flat');
    this.showMessage(this.eliminationStatusText, 2.2);
    this.triggerHaptic([40, 30, 60]);
  }

  /** Display name of a racer id ('player', 'opp-2', 'boss'). */
  private racerLabel(id: string): string {
    if (id === 'player') return this.heroName;
    if (id === 'boss') return this.bossName();
    if (id.startsWith('opp-')) {
      const idx = Number(id.slice(4));
      return this.opponentField.entries[idx]?.spec.name ?? 'RIVAL';
    }
    return 'RIVAL';
  }

  /**
   * Near-miss rewards: squeezing past a rival at speed without touching charges a little
   * boost and pops a callout. It rewards brave lines without changing the physics.
   */
  private updateNearMisses(dt: number): void {
    if (this.session.phase !== 'racing') return;
    const st = this.physics.state;
    for (const r of this.allAiRacers()) {
      const cd = this.nearMissCooldowns.get(r.id) ?? 0;
      if (cd > 0) { this.nearMissCooldowns.set(r.id, cd - dt); continue; }
      const rs = r.racer.state;
      const d = Math.hypot(rs.x - st.x, rs.z - st.z);
      if (d < 2.1 || d > 4.4) continue;
      if (Math.abs(st.forwardSpeed - rs.forwardSpeed) < 5) continue;
      this.nearMissCooldowns.set(r.id, 6);
      this.stats.nearMisses += 1;
      st.driftCharge = Math.min(1, st.driftCharge + 0.16);
      this.showMessage('NEAR MISS! +BOOST CHARGE', 1.1);
      this.burstSparks((st.x + rs.x) / 2, st.y + 0.6, (st.z + rs.z) / 2, 0xb6ff3b, 8, 5);
    }
  }

  // ================================================================ PODIUM

  /** Builds the three-position podium with the real finishers and starts the celebration. */
  private startPodium(): void {
    if (this.podiumActive) return;
    const top = this.finalStandings().slice(0, 3);
    if (!top.length) return;
    const participants: PodiumParticipant[] = top.map((r, i) => ({
      position: i + 1,
      name: r.name,
      racer: r.racerDef,
      spec: r.spec,
      accent: r.accent,
      isPlayer: r.isPlayer,
    }));
    const st = this.physics.state;
    const centre = new THREE.Vector3(st.x + Math.sin(st.heading) * 9, st.y - V.ride_height, st.z + Math.cos(st.heading) * 9);
    this.podiumStage = new PodiumStage(this.scene, participants, centre, st.heading + Math.PI);
    this.podiumActive = true;
    this.podiumTime = 0;
    this.podiumNames = top.map((r, i) => ({ position: i + 1, name: r.name, isPlayer: r.isPlayer }));
    // The race karts step aside for the celebration stage.
    this.kart.root.visible = false;
    this.rivalKart.root.visible = false;
    for (const m of this.opponentModels) m.root.visible = false;
    this.shadow.visible = false;
  }

  /** Final classification (real finishers, by track progress). */
  private finalStandings(): Array<{ id: string; name: string; isPlayer: boolean; racerDef?: RacerDef; spec?: import('./campaign/campaignData').OpponentSpec; accent: number }> {
    type Row = { id: string; name: string; isPlayer: boolean; progress: number; racerDef?: RacerDef; spec?: import('./campaign/campaignData').OpponentSpec; accent: number };
    const rows: Row[] = [{
      id: 'player', name: this.heroName, isPlayer: true, progress: this.lapTracker?.getProgress() ?? 0,
      racerDef: this.heroRacer, accent: this.heroRacer.palette.glow,
    }];
    this.opponentField.entries.forEach((e, i) => rows.push({
      id: `opp-${i}`, name: e.spec.name, isPlayer: false, progress: this.opponentField.progressOf(e),
      spec: e.spec, accent: e.spec.palette.glow,
    }));
    if (this.bossActive) rows.push({
      id: 'boss', name: this.bossName(), isPlayer: false,
      progress: this.rivalFinished ? this.track.count * this.raceDef.laps + 10 : this.rivalLap?.getProgress() ?? 0,
      spec: this.raceDef.boss, accent: this.raceDef.boss?.palette.glow ?? 0xff4058,
    });
    const order = new Map(this.classification.map((r) => [r.id, r.position]));
    rows.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
    return rows.map(({ id, name, isPlayer, racerDef, spec, accent }) => ({ id, name, isPlayer, racerDef, spec, accent }));
  }

  /** Advances the podium dance and drives its camera. */
  private updatePodium(dt: number): void {
    if (!this.podiumStage) return;
    this.podiumTime += dt;
    this.podiumStage.update(dt);
    const pose = this.podiumStage.cameraPose(this.podiumTime);
    const cam = this.chase.camera;
    const k = 1 - Math.exp(-3.2 * dt);
    cam.position.lerp(pose.position, k);
    this.finishLook.lerp(pose.look, k);
    cam.lookAt(this.finishLook);
    cam.fov += (52 - cam.fov) * k;
    cam.updateProjectionMatrix();
  }

  /** Removes the podium stage (restart / dispose). */
  private disposePodium(): void {
    this.podiumStage?.dispose();
    this.podiumStage = null;
    this.podiumActive = false;
    this.podiumNames = [];
    this.kart.root.visible = true;
    this.rivalKart.root.visible = this.bossActive;
    for (const m of this.opponentModels) m.root.visible = true;
    this.shadow.visible = true;
  }

  // ================================================================ ATTRACT / SHOWCASE MODE

  /** Landing-page showcase: the world races itself and fires every power in a loop. */
  setAttractMode(enabled: boolean): void {
    this.attractMode = enabled;
    if (!enabled) return;
    this.session.phase = 'racing';
    this.session.introRemaining = 0;
    this.session.countdownRemaining = 0;
    this.attractTimer = 3.2;
  }

  isAttractMode(): boolean { return this.attractMode; }

  /** The caption currently being showcased ('UNLEASH THE BOOST', ...). */
  getShowcaseCaption(): string | null { return this.showcaseCaption; }

  private setShowcaseCaption(text: string, seconds = 3.4): void {
    this.showcaseCaption = text;
    this.showcaseCaptionTimer = seconds;
  }

  /** Drives the showcase: autopilot + one scripted power demonstration at a time. */
  private updateAttract(dt: number): void {
    if (this.showcaseCaptionTimer > 0) {
      this.showcaseCaptionTimer -= dt;
      if (this.showcaseCaptionTimer <= 0) this.showcaseCaption = null;
    }
    this.attractTimer -= dt;
    if (this.attractTimer > 0) return;
    this.attractTimer = 5.4;
    const power = this.attractScript[this.attractIndex % this.attractScript.length];
    this.attractIndex += 1;
    this.playerPowerUps.held = power;
    const caption: Record<string, string> = {
      voltSurge: 'UNLEASH THE BOOST',
      pulseMine: 'WATCH YOUR BACK',
      energyBlast: 'TAKE THE SHOT',
      plasmaShield: 'SHIELD UP',
      doubleStrike: 'DOUBLE STRIKE',
      alienEgg: 'TURN THE RACE AROUND',
      gravityFlip: 'UNLEASH EARTH SHOCKWAVE',
    };
    this.setShowcaseCaption(caption[power] ?? 'ALIEN RACING');
    this.activatePowerUp();
  }

  // ---------------------------------------------------------------- recovery

  private beginRecovery(reason: 'stuck' | 'overturned' | 'manual'): void {
    if (this.recovering) return;
    this.recovering = true;
    this.recoveryStage = 'out';
    this.recoveryT = 0;
    this.recoveryTarget = this.pickRecoveryIndex();
    this.recoveryCount += 1;
    this.stuckTime = 0;
    this.overturnTime = 0;
    const label = reason === 'stuck' ? 'STUCK - RECOVERING' : reason === 'overturned' ? 'FLIPPED - RECOVERING' : 'RESET';
    this.showMessage(label, 1.2);
    this.triggerHaptic([30]);
  }

  private pickRecoveryIndex(): number {
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (this.simTime - this.history[i].time >= RECOVERY_SETTINGS.recovery_history_delay) {
        return this.history[i].index;
      }
    }
    if (this.history.length > 0) return this.history[0].index;
    return wrapIndex(this.kartIndex - 40, this.track.count);
  }

  private updateRecovery(dt: number): void {
    if (!this.recovering) return;
    this.recoveryT += dt;
    const dur = RECOVERY_SETTINGS.fade_duration;
    if (this.recoveryStage === 'out' && this.recoveryT >= dur) {
      this.placeKartAt(this.recoveryTarget);
      this.recoveryStage = 'in';
      this.recoveryT = 0;
    } else if (this.recoveryStage === 'in' && this.recoveryT >= dur) {
      this.recovering = false;
      this.recoveryT = 0;
    }
  }

  private fadeAmount(): number {
    if (!this.recovering) return 0;
    const dur = RECOVERY_SETTINGS.fade_duration;
    return this.recoveryStage === 'out' ? Math.min(1, this.recoveryT / dur) : Math.max(0, 1 - this.recoveryT / dur);
  }

  private placeKartAt(index: number, lateral = 0): void {
    const t = this.track;
    const i = wrapIndex(index, t.count);
    this.physics.reset(t.points[i].x + t.rightX[i] * lateral, t.points[i].z + t.rightZ[i] * lateral, t.headings[i], t.points[i].y + V.ride_height);
    this.kartIndex = i;
    this.lapTracker?.resync(i);
    this.history = [];
    this.historyTimer = 0;
    this.chase.snap(this.physics.state);
  }

  // ---------------------------------------------------------------- loop

  private readonly frame = (now: number): void => {
    if (this.disposed) return;
    const rawDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    // Hit-stop: the world crawls to 15% speed for ~90 ms on a power cast, so the impact lands
    // before the cars keep moving. Simulated time only — rendering and the HUD stay real-time.
    const dt = this.castFreeze > 0 ? rawDt * 0.15 : rawDt;
    if (this.castFreeze > 0) this.castFreeze = Math.max(0, this.castFreeze - rawDt);

    if (!this.paused) {
      this.clock += dt;
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
        const ts = performance.now();
        this.simulate(FIXED_DT);
        this.debugSimMs = performance.now() - ts;
        this.accumulator -= FIXED_DT;
        steps++;
      }
      if (steps >= MAX_SUBSTEPS) this.accumulator = 0;
    }

    const t0 = performance.now();
    this.render(dt);
    this.debugRenderMs = performance.now() - t0;
    // Frame-time bookkeeping: driving adaptive resolution and the ?perf=1 overlay.
    const frameMs = this.lastFrameStart ? now - this.lastFrameStart : 0;
    this.lastFrameStart = now;
    if (frameMs > 0 && frameMs < 2000 && !document.hidden) {
      this.frameTimes.push(frameMs);
      if (this.frameTimes.length > 180) this.frameTimes.shift();
      const nextScale = this.adaptiveResolution?.sample(frameMs);
      if (nextScale !== null && nextScale !== undefined) this.applyRenderScale(nextScale);
      if (this.frameTimes.length % 15 === 0) this.perf = perfSummary(this.frameTimes);
    }
    this.rafId = requestAnimationFrame(this.frame);
  };

  /** Device hints used to choose the starting quality tier. */
  private deviceHints() {
    const gl = this.renderer?.getContext?.() as WebGLRenderingContext | null | undefined;
    let gpuRenderer = '';
    let software = false;
    try {
      const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
      if (gl && dbg) {
        gpuRenderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
        software = /swiftshader|llvmpipe|software/i.test(gpuRenderer);
      }
    } catch { /* extension blocked: fall back to the other hints */ }
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      isMobile: /Mobi|Android|iPhone|iPad/i.test(nav.userAgent || '') || Math.min(window.innerWidth, window.innerHeight) < 500,
      deviceMemory: nav.deviceMemory,
      cores: nav.hardwareConcurrency,
      dpr: window.devicePixelRatio,
      gpuRenderer,
      software,
      shortEdge: Math.min(window.innerWidth, window.innerHeight),
    };
  }

  /** Applies a new render scale to the renderer and the post stack. */
  private applyRenderScale(scale: number): void {
    const ratio = Math.max(0.5, Math.min(this.qualityPreset.maxPixelRatio, (window.devicePixelRatio || 1) * scale, this.qualityPreset.maxPixelRatio * scale));
    this.renderer.setPixelRatio(ratio);
    this.postFx?.setPixelRatio(ratio);
    this.resize();
  }

  /** Live quality/perf numbers for the ?perf=1 overlay and for portal QA evidence. */
  getPerfStats(): {
    tier: QualityTier; detected: QualityTier; renderScale: number; postFx: boolean; shadows: boolean;
    drawCalls: number; triangles: number; renderMs: number; summary: PerfSummary;
  } {
    const info = this.renderer.info;
    return {
      tier: this.qualityTier,
      detected: this.qualityDetected,
      renderScale: this.renderer.getPixelRatio(),
      postFx: Boolean(this.postFx) && this.qualityPreset.postFx,
      shadows: this.renderer.shadowMap.enabled,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      renderMs: this.debugRenderMs,
      summary: this.perf,
    };
  }

  /** Changes quality mid-session (Settings → Quality). */
  setQuality(choice: 'auto' | QualityTier): void {
    const { preset, adaptive, detected } = resolveQuality(choice, this.deviceHints());
    this.qualityPreset = preset;
    this.qualityTier = preset.tier;
    this.qualityDetected = detected;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.applyParticleScale(preset.particleScale);
    this.postFx?.setBloomEnabled(preset.postFx);
    this.adaptiveResolution = adaptive
      ? new AdaptiveResolution({ minScale: preset.minRenderScale, maxScale: 1, targetMs: 1000 / 60 }, 1)
      : null;
    this.frameTimes.length = 0;
    this.resize();
  }

  /** Particle budget: every burst is scaled, so a low-tier phone still gets readable hits. */
  private particleBudget = 1;
  private applyParticleScale(scale: number): void {
    this.particleBudget = Math.max(0.2, scale);
  }
  get particleScale(): number { return this.particleBudget; }

  private capPlayerSpeed(v: number): void {
    const st = this.physics.state;
    st.forwardSpeed = v;
    st.vx = Math.sin(st.heading) * v;
    st.vz = Math.cos(st.heading) * v;
  }

  /**
   * Auto-drive steering for the deployment/weapon shows: follows the centreline
   * with gentle centring, steers around obstacles and slows before ramps instead
   * of launching off them. The kart never stops and never leaves the road.
   */
  private autoDriveSteer(st: KartState, index: number): { steer: number; brake: boolean } {
    const t = this.track;
    const proj = projectToTrack(t, st.x, st.z, index);
    let targetLat = Math.max(-3, Math.min(3, proj.lateral)) * 0.6;
    const tx = t.tangentX[proj.index], tz = t.tangentZ[proj.index];
    const rx = t.rightX[proj.index], rz = t.rightZ[proj.index];
    for (const ob of this.obstacles.instances) {
      const dx = ob.x - st.x, dz = ob.z - st.z;
      const along = dx * tx + dz * tz;
      if (along < 3 || along > 22) continue;
      const obLat = proj.lateral + (dx * rx + dz * rz);
      if (Math.abs(obLat - targetLat) < ob.radius + 2.2) {
        targetLat = Math.max(-6.2, Math.min(6.2, obLat + (targetLat >= obLat ? 4.2 : -4.2)));
      }
    }
    // Ramps span the whole road, so roll over them slowly instead of launching.
    let brake = false;
    for (const ramp of t.ramps) {
      if (wrapIndex(ramp.startSample - proj.index, t.count) < 30 && st.forwardSpeed > 19) brake = true;
    }
    const aheadIdx = wrapIndex(proj.index + 10, t.count);
    const px = t.points[aheadIdx].x + t.rightX[aheadIdx] * targetLat;
    const pz = t.points[aheadIdx].z + t.rightZ[aheadIdx] * targetLat;
    let e = Math.atan2(px - st.x, pz - st.z) - st.heading;
    while (e > Math.PI) e -= Math.PI * 2;
    while (e < -Math.PI) e += Math.PI * 2;
    return { steer: Math.max(-1, Math.min(1, -e * 2.2)), brake };
  }

  /** Fixed-step gameplay update: race state, physics, rival, lap detection, recovery. */
  private simulate(dt: number): void {
    this.simTime += dt;

    for (const e of this.session.update(dt)) this.handleEvent(e);

    const st = this.physics.state;
    const driving = this.session.phase === 'racing' && !this.recovering;

    this.playerPowerUps.update(dt);
    this.powerGates.update(dt);

    // --- Race opponents -------------------------------------------------------
    const phase = this.session.phase;
    if (this.bossActive) {
      // Robot Champion (boss race only): countdown cheat surge, Pulse Mine deployment and laps.
      this.rival.onDriftStrip = phase === 'racing' && stripAtIndex(this.track.count, this.rival.index, this.layoutDef.driftStrips);
      this.rival.update(dt, phase === 'racing', 1, -this.gapToRival());
      if (this.rival.justFiredShot > 0) {
        this.strikeRecoil.set('boss', 1);
        this.fireRocket('boss', this.rival.state, this.rival.strikeTargetId, this.rival.justFiredShot);
      }
      if (this.rival.justCrashed && phase === 'racing') {
        this.rivalKart.reactImpact(9);
        this.rivalSparks = 16;
        this.showMessage(`${this.bossName()} CRASHED!`, 1.6);
        const away = Math.hypot(this.rival.state.x - st.x, this.rival.state.z - st.z);
        if (away < 70) this.audio.playCollision(12 * (1 - away / 90));
      }
      if (this.rivalLap && (phase === 'racing' || phase === 'countdown')) {
        if (this.rivalLap.update(this.rival.index).lapCompleted && phase === 'racing') {
          this.rivalLaps += 1;
          if (this.rivalLaps >= this.raceDef.laps) {
            this.rivalFinished = true;
            this.rivalFinishTime = this.session.raceTime;
            for (const e of this.session.finish('lose')) this.handleEvent(e);
          }
        }
      }
      if (this.mineDirector.step(dt, {
        racing: phase === 'racing',
        raceTime: this.session.raceTime,
        playerLap: this.session.displayLap(),
        rivalLead: -this.gapToRival(),
        deploying: this.rival.isDeployingMine,
      })) {
        this.startRivalMineDeploy();
      }
      if (this.rival.justPlantedMine) this.pendingPlantIds.push('boss');
      this.maybeBossEmpNova(phase);
      this.updateBossTaunts(dt);
    } else if (this.opponentField.count > 0) {
      // Qualifying races: a field of distinct alien racers (the tutorial has none).
      for (const e of this.opponentField.entries) e.racer.onDriftStrip = phase === 'racing' && stripAtIndex(this.track.count, e.racer.index, this.layoutDef.driftStrips);
      const snapshot = this.racerSnapshot();
      this.opponentField.update(dt, phase === 'racing', this.raceDef.laps, this.session.raceTime, this.lapTracker?.getProgress() ?? 0,
        (exclude) => snapshot.filter((_, i) => i === 0 || i - 1 !== exclude));
      this.opponentField.entries.forEach((e, oi) => {
        if (e.racer.justCrashed && phase === 'racing') {
          const away = Math.hypot(e.racer.state.x - st.x, e.racer.state.z - st.z);
          if (away < 42) this.audio.playCollision(8 * (1 - away / 55));
        }
        if (e.racer.justPlantedMine) this.pendingPlantIds.push(`opp-${oi}`);
        if (e.racer.justFiredShot > 0) {
          this.strikeRecoil.set(`opp-${oi}`, 1);
          this.fireRocket(`opp-${oi}`, e.racer.state, e.racer.strikeTargetId, e.racer.justFiredShot);
        }
      });
      // Training Grounds: rivals race at FULL pace (they never use powers, so it
      // stays gentle) and can genuinely be ahead of, alongside or BEHIND the hero.
      // The first rival is a pace partner with gentle rubber-banding only: if it
      // drifts more than ~30 m away either way it adjusts pace, but it is never
      // teleported — so a boost can really catch and overtake it.
      if (this.training && phase === 'racing' && this.opponentField.entries.length > 0) {
        const pace = this.opponentField.entries[0].racer;
        const nSmp = this.track.count;
        let dSmp = ((pace.progressFloat - this.kartIndex) % nSmp + nSmp) % nSmp;
        if (dSmp > nSmp / 2) dSmp -= nSmp;
        const gap = dSmp * this.track.spacing; // + ahead of the hero, - behind
        if (gap > 30) pace.setCruiseSpeed(Math.max(8, st.forwardSpeed * 0.55));
        else if (gap < -30) pace.setCruiseSpeed(64);
        else if (gap < -12) pace.setCruiseSpeed(Math.max(pace.state.forwardSpeed, 50));
      }
    }
    if (phase === 'racing' || phase === 'countdown') this.updateStandings();
    // Elimination race: countdown, last-place warnings and knockouts.
    if (phase === 'racing' || phase === 'countdown') this.updateElimination(dt, phase === 'racing');
    // Boss signature abilities repeat on a fair cooldown.
    this.updateBossSignature(dt, phase);
    // The stage's environmental event telegraphs and fires on its own schedule.
    this.updateEnvironmentEvents(dt, phase === 'racing' && !this.recovering);
    // World hazards slow the AI on exactly the same terms as the player (fairness).
    for (const r of this.allAiRacers()) {
      const entry = r.id === 'boss' ? null : this.opponentField.entries[Number(r.id.slice(4))];
      const lateral = entry ? entry.racer.lateral : this.rival.lateral;
      r.racer.hazardSpeedFactor = this.trackEvents.speedMultiplierAt(r.racer.index, lateral);
    }
    this.updateNearMisses(dt);

    if (!this.recovering) {
      const raw = this.input.read();
      // Steering sensitivity is applied here so the physics tuning stays in one place.
      let steer = Math.max(-1, Math.min(1, raw.steer * this.steerSensitivity));
      let brake = raw.brake;
      let autoDrift = false;
      const sequenceActive = this.playerDeploy !== null || this.playerStrike !== null;
      if (driving && !sequenceActive) {
        // Button-free drifting: steering is 100% the player's own; the corner scan
        // only decides when steering INTO a corner signals the drift. Hands-off or
        // steering on a straight never drifts, so the kart never drives itself.
        const corner = cornerAhead(this.track, this.kartIndex);
        const intent = driftIntent(steer, corner, st.forwardSpeed >= 10 && !st.airborne);
        autoDrift = intent.assisting;
        this.assistedDriftActive = intent.assisting && st.drifting;
      } else if (driving && sequenceActive) {
        // Deployment/weapon show: the kart auto-drives a safe line at a capped speed.
        const auto = this.autoDriveSteer(st, this.kartIndex);
        steer = auto.steer;
        brake = auto.brake;
        this.assistedDriftActive = false;
      }
      const input = { steer, autoDrift, brake };
      // Attract mode: the showcase drives itself and demonstrates the powers.
      if (this.attractMode) {
        const auto = this.autoDriveSteer(st, this.kartIndex);
        input.steer = auto.steer;
        input.brake = auto.brake;
        this.updateAttract(dt);
      }
      this.advancePlayerSequences(dt);
      this.advanceM8Effects(dt);
      if (this.raceDef.kind === 'tutorial' && this.session.phase === 'racing') this.updateTutorial(st, input);
      const before = projectToTrack(this.track, st.x, st.z, this.kartIndex);
      const surfaceIdx = before.index;
      this.physics.step(
        dt,
        input,
        {
          lateral: before.lateral,
          rightX: this.track.rightX[surfaceIdx],
          rightZ: this.track.rightZ[surfaceIdx],
          onShoulder: Math.abs(before.lateral) > this.track.roadHalfWidth,
          surfaceY: before.y,
        },
        driving,
      );
      // Ramp jump feedback: launch whoosh and a suspension-thud landing.
      if (st.justLaunched) {
        this.audio.playAirborne();
        this.chase.shake(0.18);
      }
      if (st.justLanded) {
        this.audio.playCollision(5);
        this.chase.shake(0.3);
        this.pendingSparks = Math.min(14, this.pendingSparks + 6);
        this.triggerHaptic([20]);
      }
      if (st.stuntFlips > 0) {
        // Clean flip(s) off a ramp: trick boost + style credit.
        this.stats.flipsCompleted += st.stuntFlips;
        const label = 'BACKFLIP!'; // brake-flip: the one stunt rotation (direction kept in state)
        this.showMessage(st.stuntFlips > 1 ? `${st.stuntFlips}x ${label}` : label, 1.4);
        this.physics.triggerManualBoost(1.7, 0.34);
        this.audio.playNitro();
        this.chase.shake(0.3);
        this.triggerHaptic([30, 20, 40]);
      } else if (st.badLanding) {
        this.physics.applyBlastDisruption(0.7, 0.85);
        this.showMessage('ROUGH LANDING!', 1.1);
      }
      if (this.session.phase === 'countdown') {
        // Human hero stays on the starting grid until the official start.
        st.forwardSpeed = 0;
        st.vx = 0;
        st.vz = 0;
      }
      // Past the flag the kart rolls to a stop instead of coasting on.
      if (this.session.phase === 'finished') st.forwardSpeed *= Math.exp(-1.5 * dt);
      // During the deployment/weapon shows the kart holds a safe, capped trajectory.
      if (this.playerDeploy && st.forwardSpeed > 26) this.capPlayerSpeed(26);
      if (this.playerStrike && st.forwardSpeed > POWERUP.double_strike_auto_speed) this.capPlayerSpeed(POWERUP.double_strike_auto_speed);

      // Barrier collision constraint
      const after = projectToTrack(this.track, st.x, st.z, surfaceIdx);
      const limit = this.track.wallHalfWidth - V.collision_half_width;
      this.physics.constrainToBarrier(after.lateral, this.track.rightX[after.index], this.track.rightZ[after.index], limit);

      // Route help: if the kart keeps travelling against the circuit direction, say so.
      // This never changes the race result — it only tells the player which way to turn.
      {
        const idx = after.index;
        const speed = Math.hypot(st.vx, st.vz);
        const along = st.vx * this.track.tangentX[idx] + st.vz * this.track.tangentZ[idx];
        const racing = this.session.phase === 'racing' && !this.recovering && !this.attractMode;
        if (racing && speed > 7 && along < -speed * 0.45) {
          this.wrongWayTime += dt;
        } else {
          this.wrongWayTime = Math.max(0, this.wrongWayTime - dt * 2);
        }
        this.wrongWay = this.wrongWayTime > 1.15;
        if (this.wrongWay) {
          // Steer toward whichever side of the road makes the track direction point ahead.
          const heading = Math.atan2(st.vx, st.vz);
          const want = this.track.headings[idx];
          let diff = want - heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.wrongWayTurn = diff >= 0 ? 1 : -1;
        }
      }

      // Landing dust puff when the kart touches down after a ramp launch.
      if (this.wasAirborne && !st.airborne && st.forwardSpeed > 6) {
        this.burstSparks(st.x, st.y + 0.2, st.z, 0xc9a06a, 12, 5);
      }
      this.wasAirborne = st.airborne;

      // Blue Drift Charge Strip: driving over one banks drift-meter charge with a
      // visible pour of blue energy into the kart (AI racers collect the same way).
      const onStripNow = driving && !st.airborne && st.forwardSpeed > 4 && stripAtIndex(this.track.count, surfaceIdx, this.layoutDef.driftStrips);
      if (onStripNow) {
        this.physics.addStripCharge(dt * DRIFT_STRIP_CHARGE_RATE);
        if (!this.playerOnStrip) this.audio.playStripCharge();
        for (let k = 0; k < 2; k++) {
          const ox = (Math.random() - 0.5) * 3.4, oz = (Math.random() - 0.5) * 3.4;
          this.particles.emit(st.x + ox, st.y + 0.3 + Math.random() * 0.5, st.z + oz, -ox * 4, 2.5 + Math.random() * 2, -oz * 4, 0.45, 0.25, 0.9, 1.0);
        }
      }
      this.playerOnStrip = onStripNow;

      // Drift tyre smoke: soft grey puffs kicked up from the rear wheels while sliding.
      if (st.drifting && !st.airborne && Math.random() < 0.65) {
        const rx = Math.cos(st.heading), rz = -Math.sin(st.heading);
        for (const sideOff of [-0.62, 0.62]) {
          this.particles.emit(
            st.x - Math.sin(st.heading) * 1.7 + rx * sideOff, st.y + 0.25, st.z - Math.cos(st.heading) * 1.7 + rz * sideOff,
            (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2,
            0.65, 0.72, 0.6, 0.47,
          );
        }
      }

      // Solid obstacles: rocks and crystal pillars push the kart back and cost speed.
      for (const ob of this.obstacles.instances) {
        if (this.physics.resolveObstacle(ob.x, ob.z, ob.radius)) {
          this.pendingSparks = Math.min(14, this.pendingSparks + 4);
          this.chase.shake(0.2);
          this.kart.reactImpact(4);
        }
      }

      // Kart-to-kart contact: hero vs every opponent on track (boss or qualifying field).
      // Track-frame box test (along/lateral) so rear-ends can't phase through: karts are
      // pushed out along the smaller penetration axis, a rammed kart trades speed with the
      // rammer, and side-by-side contact shoves both karts apart. Nitro closing speeds step
      // ~1.7 m/frame, still inside the 3.5 m along-window for several frames, so the full
      // push-out each frame stops tunnelling through the middle.
      if (this.session.phase === 'racing') {
        const rivals: Array<{ racer: RivalRacer; state: KartState; bump: (v: number) => void; react?: (n: number) => void }> = [];
        if (this.bossActive) rivals.push({ racer: this.rival, state: this.rival.state, bump: (v) => this.rival.bumpSpeed(v), react: (n) => this.rivalKart.reactImpact(n) });
        for (const e of this.opponentField.entries) rivals.push({ racer: e.racer, state: e.racer.state, bump: (v) => e.racer.bumpSpeed(v) });
        const nSmp = this.track.count;
        for (const o of rivals) {
          const rs = o.state;
          const wdx = st.x - rs.x, wdz = st.z - rs.z;
          if (wdx * wdx + wdz * wdz > 25) continue;
          const rp = projectToTrack(this.track, rs.x, rs.z, after.index);
          let dSmp = rp.index - after.index;
          if (dSmp > nSmp / 2) dSmp -= nSmp; else if (dSmp < -nSmp / 2) dSmp += nSmp;
          const dAlong = dSmp * this.track.spacing; // >0: rival ahead of the hero
          const dLat = rp.lateral - after.lateral;
          if (Math.abs(dAlong) >= KT_LEN || Math.abs(dLat) >= KT_WID) continue;
          const penA = KT_LEN - Math.abs(dAlong), penL = KT_WID - Math.abs(dLat);
          const ri = after.index;
          const trx = this.track.rightX[ri], trz = this.track.rightZ[ri];
          const th = this.track.headings[ri];
          const tfx = Math.sin(th), tfz = Math.cos(th);
          const fresh = this.contactTimer <= 0;
          let closing = 0;
          if (penL <= penA) {
            const dir = dLat >= 0 ? -1 : 1; // hero pushed away from the rival
            st.x += trx * dir * penL * 0.75; st.z += trz * dir * penL * 0.75;
            o.racer.nudge(-dir * penL * 0.55);
            if (fresh) this.physics.addWorldImpulse(trx * dir * 3.4, trz * dir * 3.4);
          } else if (dAlong >= 0) {
            // Hero rear-ends the rival: hero checks up, rival is shoved forward.
            st.x -= tfx * penA * 0.85; st.z -= tfz * penA * 0.85;
            closing = st.forwardSpeed - rs.forwardSpeed;
            if (closing > 0) {
              this.physics.capSpeed(Math.max(6, st.forwardSpeed - closing * 0.6));
              if (fresh) o.bump(closing * 0.25);
            }
          } else {
            // Rival rear-ends the hero: hero is pushed on, rival checks up.
            st.x += tfx * penA * 0.85; st.z += tfz * penA * 0.85;
            closing = rs.forwardSpeed - st.forwardSpeed;
            if (closing > 0) {
              if (fresh) {
                this.physics.addWorldImpulse(tfx * closing * 0.22, tfz * closing * 0.22);
                o.bump(-closing * 0.35);
              }
            }
          }
          if (fresh) {
            this.contactTimer = 0.5;
            this.audio.playCollision(5);
            this.kart.reactImpact(4);
            o.react?.(4);
            this.pendingSparks = Math.min(14, this.pendingSparks + 5);
            this.triggerHaptic([18]);
            if (Math.abs(closing) > 16) this.spawnComic(0, st.x, st.y + 0.8, st.z);
          }
        }
        this.contactTimer = Math.max(0, this.contactTimer - dt);

        // AI-to-AI contact: the field separates itself so rivals never overlap each other either.
        const field: RivalRacer[] = [];
        if (this.bossActive) field.push(this.rival);
        for (const e of this.opponentField.entries) field.push(e.racer);
        const lapLen = nSmp * this.track.spacing;
        for (let i = 0; i < field.length; i++) {
          for (let j = i + 1; j < field.length; j++) {
            const ra = field[i], rb = field[j];
            let ds = (ra.progressFloat - rb.progressFloat) * this.track.spacing; // >0: a ahead of b
            if (ds > lapLen / 2) ds -= lapLen; else if (ds < -lapLen / 2) ds += lapLen;
            const dl = ra.lateral - rb.lateral;
            const absA = Math.abs(ds), absL = Math.abs(dl);
            if (absA >= KT_LEN || absL >= KT_WID) continue;
            const pA = KT_LEN - absA, pL = KT_WID - absL;
            if (pL <= pA) {
              const dir = dl >= 0 ? 1 : -1;
              ra.nudge(dir * pL * 0.5); rb.nudge(-dir * pL * 0.5);
            } else {
              const aheadRacer = ds >= 0 ? ra : rb;
              const behindRacer = ds >= 0 ? rb : ra;
              aheadRacer.pullAlong((pA * 0.5) / this.track.spacing, 0);
              behindRacer.pullAlong((-pA * 0.5) / this.track.spacing, 0);
              behindRacer.bumpSpeed(-2.5);
              aheadRacer.bumpSpeed(1.5);
            }
          }
        }
      }

      this.kartIndex = after.index;
      st.y = after.y + V.ride_height + st.airHeight;

      // Nitro canisters: banking one fills the power slot. The boost itself fires
      // only when the player manually activates it (no more drive-over boost pads).
      for (const pk of this.trackVisuals.nitroPickups) {
        if (!pk.active) continue;
        const dx = st.x - pk.position.x;
        const dz = st.z - pk.position.z;
        if (dx * dx + dz * dz < pk.radius * pk.radius && this.playerPowerUps.held === null) {
          if (this.playerPowerUps.store('nitro').type === 'collected') {
            pk.active = false;
            pk.takenAt = this.clock;
            pk.mesh.visible = false;
            this.stats.nitroCollected += 1;
            this.audio.playNitroCollect();
            this.showMessage('NITRO BANKED - PRESS POWER TO BOOST!', 1.5);
            this.triggerHaptic([25, 15, 25]);
          }
        }
      }

      // Barrier impact feedback (sound, shake, sparks, driver jolt)
      if (st.impactSpeed > V.collision_sound_speed) {
        this.audio.playCollision(st.impactSpeed);
        this.chase.shake(Math.min(0.55, st.impactSpeed * 0.035));
        this.pendingSparks = Math.min(14, this.pendingSparks + 7);
        this.kart.reactImpact(st.impactSpeed);
        this.triggerHaptic([25]);
      }

      if (st.driftTierUp) {
        this.audio.playDriftTierUp(st.driftTier);
        this.triggerHaptic([15]);
      }

      if (st.nitroJustStarted) {
        this.audio.playNitro();
        this.chase.shake(0.48);
        const msg = st.activeNitroTier === 3 ? 'HYPER NITRO!' : st.activeNitroTier === 2 ? 'SUPER NITRO!' : 'NITRO BOOST!';
        this.showMessage(msg, 1.2);
        this.triggerHaptic([35, 30, 35]);
        // Boost is a launch, not a tint: a 50 ms world kick, a cyan screen wash, and two
        // mach rings stacked so the speed change is felt in the first frame.
        this.castFreeze = Math.max(this.castFreeze, 0.05);
        this.powerFlashTimer = 0.4;
        this.powerFlashColor = 0x2de2e6;
        this.powerFlashPeak = 0.42;
        this.vfx.spawnMachRing(st.x, st.y, st.z, st.heading, 0x2de2e6, 0.45);
        this.vfx.spawnMachRing(st.x, st.y, st.z, st.heading, 0xffffff, 0.7);
        this.burstSparks(st.x, st.y + 0.5, st.z, 0x2de2e6, 26, 13, 0.5);
      }

      // Skidmarks
      if (st.drifting || (input.brake && Math.abs(st.forwardSpeed) > 12)) {
        const leftWorld = this.kart.root.localToWorld(this.kart.rearTireLeft.clone());
        const rightWorld = this.kart.root.localToWorld(this.kart.rearTireRight.clone());
        this.skidmarks.addSegment(leftWorld, rightWorld, st.y - V.ride_height);
      } else {
        this.skidmarks.endStroke();
      }

      // Checkpoints and laps (player)
      if (this.lapTracker) {
        const lapRes = this.lapTracker.update(this.kartIndex);
        if (lapRes.checkpointPassed && !lapRes.lapCompleted) {
          this.audio.playCheckpoint();
          this.triggerHaptic([12]);
        }
        if (lapRes.lapCompleted) {
          for (const e of this.session.completeLap()) this.handleEvent(e);
        }
      }

      this.updateHealth(dt, input.brake, after.lateral);

      // Wildlife: a crossing creature can be hit; it scurries away unharmed and the kart loses speed.
      const hit = this.wildlife.update(dt, this.clock, st.x, st.z, this.kartIndex, driving);
      if (hit) {
        this.physics.applyWildlifeBump(hit.severity);
        this.audio.playCollision(9);
        this.chase.shake(0.3);
        this.kart.reactImpact(5);
        this.showMessage('WILDLIFE ON THE TRACK!', 1.4);
      }
    }

    // Green PowerGates: one random ordinary power-up (starter pair in Race 1, beginner
    // four afterwards) for the player AND the AI, under identical slot rules.
    if (this.session.phase === 'racing' && !this.recovering) {
      this.updateAiPowerUps();
      this.advanceBlastCarries(dt);
      this.updateProjectiles(dt);
      this.updateRockets(dt);
      const results = this.powerGates.evaluateRacer('player', st.x, st.z, this.playerPowerUps.held !== null);
      for (const r of results) {
        if (r.outcome === 'awarded') {
          const ev = this.playerPowerUps.store(r.powerUp);
          if (ev.type === 'collected') {
            this.stats.gateCollections += 1;
            this.audio.playGateCollect();
            const label = `GOT ${powerUpName(r.powerUp).toUpperCase()}!`;
            this.showMessage(label, 1.6);
            this.triggerHaptic([20]);
            for (const g of this.powerGates.gates) {
              if (g.spec.id === r.gateId) {
                for (let k = 0; k < 22; k++) {
                  this.particles.emit(g.x + (Math.random() - 0.5) * 6, g.y + 0.6 + Math.random() * 3, g.z + (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4, 0.8, 0.3, 1.0, 0.45);
                }
              }
            }
          }
        } else if (r.outcome === 'full') {
          this.slotFullHintTimer = 0.8;
        }
      }

      // Pulse Mines on the road: lifetime, expiry, shield absorb or impact -
      // checked against EVERY racer (player and AI under identical rules).
      const mineTargets = [{
        id: 'player',
        x: st.x,
        y: st.y - V.ride_height,
        z: st.z,
        shielded: this.playerPowerUps.shieldActive,
        immune: st.mineDisruptRemaining > 0,
      }];
      for (const r of this.allAiRacers()) {
        mineTargets.push({
          id: r.id,
          x: r.racer.state.x,
          y: r.racer.state.y - V.ride_height,
          z: r.racer.state.z,
          shielded: r.racer.shielded,
          immune: r.racer.isSpinning,
        });
      }
      const mineEvents = this.mines.update(dt, mineTargets);
      for (const me of mineEvents) {
        if (me.type === 'absorbed' && me.racerId === 'player') {
          this.playerPowerUps.tryAbsorb();
          this.stats.minesAbsorbed += 1;
          this.audio.playShieldAbsorb();
          this.shockwaves.spawn(me.x, me.y, me.z, 0x3be8ff, 11, 0.55);
          for (let k = 0; k < 28; k++) {
            this.particles.emit(me.x, me.y + 0.8, me.z, (Math.random() - 0.5) * 20, Math.random() * 9, (Math.random() - 0.5) * 20, 0.6, 0.35, 0.95, 1.0);
          }
          this.showMessage('SHIELD BLOCKED IT!', 1.6);
          this.triggerHaptic([25, 30, 25]);
        } else if (me.type === 'hit' && me.racerId === 'player') {
          this.physics.applyMineDisruption(this.effects.mineDisrupt, this.effects.mineSpeedKeep);
          this.stats.mineHitsTaken += 1;
          this.impactFlashTimer = 0.55;
          this.audio.playMineHit();
          this.shockwaves.spawn(me.x, me.y, me.z, 0xff4054, 14, 0.7);
          this.powerFx.nova(me.x, me.y + 0.8, me.z, 0xff3b5c, 22, 1.0);
          this.shockwaves.spawn(me.x, me.y, me.z, 0xffb52e, 9, 0.45);
          this.shockwaves.spawn(me.x, me.y + 0.3, me.z, 0xffffff, 6, 0.35);
          this.spawnFlash(me.x, me.y + 0.6, me.z, 0xff8a2b, 10, 0.32);
          this.spawnComic(0, me.x, me.y, me.z);
          for (let k = 0; k < 40; k++) {
            const warm = k % 3;
            this.particles.emit(
              me.x, me.y + 0.6, me.z,
              (Math.random() - 0.5) * 28, 3 + Math.random() * 11, (Math.random() - 0.5) * 28,
              0.7 + Math.random() * 0.4,
              warm === 0 ? 1 : 1, warm === 0 ? 0.85 : 0.25, warm === 2 ? 0.9 : 0.25,
            );
          }
          this.chase.shake(0.6);
          this.kart.reactImpact(8);
          this.showMessage('PULSE MINE HIT!', 1.4);
          this.triggerHaptic([50, 30, 50]);
        } else if (me.type === 'absorbed') {
          const racer = this.findAiRacer(me.racerId);
          if (racer) {
            racer.absorbShield();
            this.burstSparks(me.x, me.y + 0.6, me.z, 0x3be8ff, 20, 11);
            if (Math.hypot(me.x - st.x, me.z - st.z) < 45) this.audio.playShieldAbsorb();
          }
        } else if (me.type === 'hit') {
          const racer = this.findAiRacer(me.racerId);
          if (racer) {
            racer.applyImpact(POWERUP.mine_disrupt_seconds, POWERUP.mine_speed_keep, true);
            this.stats.aiMineHits += 1;
            this.burstSparks(me.x, me.y + 0.6, me.z, 0xff8a2b, 48, 18);
            if (Math.hypot(me.x - st.x, me.z - st.z) < 55) { this.spawnComic(1, me.x, me.y, me.z); this.spawnFlash(me.x, me.y + 0.6, me.z, 0xff8a2b, 8, 0.3); }
            this.shockwaves.spawn(me.x, me.y, me.z, 0xff4054, 12, 0.6);
            if (me.racerId === 'boss') this.rivalSparks = 18;
            if (Math.hypot(me.x - st.x, me.z - st.z) < 50) {
              this.audio.playMineHit();
              this.showMessage('RIVAL HIT A PULSE MINE!', 1.4);
            }
          }
        }
      }
    }

    if (this.impactFlashTimer > 0) this.impactFlashTimer = Math.max(0, this.impactFlashTimer - dt);
    if (this.powerFlashTimer > 0) this.powerFlashTimer = Math.max(0, this.powerFlashTimer - dt);
    if (this.comicImpactTimer > 0) this.comicImpactTimer = Math.max(0, this.comicImpactTimer - dt);
    if (this.tickerCooldown > 0) this.tickerCooldown = Math.max(0, this.tickerCooldown - dt);
    if (this.rivalCallout) {
      this.rivalCallout.ttl -= dt;
      if (this.rivalCallout.ttl <= 0) this.rivalCallout = null;
    }
    // Proactive taunts: the racer breathing down your neck talks first, on a long cooldown so it
    // never becomes chatter. Progress is in laps (1.0 = one lap), so 0.02 is a few kart lengths.
    this.rivalTauntCooldown = Math.max(0, this.rivalTauntCooldown - dt);
    if (!this.rivalCallout && !this.paused && this.session.phase === 'racing' && this.rivalTauntCooldown <= 0 && this.opponentField.entries.length) {
      const score = this.lapTracker ? this.lapTracker.getProgress() : 0;
      const behind = this.opponentField.entries
        .map((e, i) => ({ i, gap: this.opponentField.progressOf(e) - score }))
        .filter((x) => !this.eliminatedIds.has(`opp-${x.i}`) && x.gap < 0 && x.gap > -0.02)
        .sort((a, b) => b.gap - a.gap)[0];
      if (behind) {
        const lines = ['I CAN SMELL YOUR ENGINE.', "YOU'RE IN MY WAY.", 'NOT TODAY, VALE.', 'MOVE OVER!', 'NICE MIRRORS. SHAME ABOUT THE REST.'];
        this.callRival(`opp-${behind.i}`, lines[Math.floor(Math.random() * lines.length)], 2.4);
        this.rivalTauntCooldown = 14;
      }
    }
    if (this.powerHitMarker) {
      this.powerHitMarker.t -= dt;
      // A pulsing plume over the victim, so "who did I just hit" survives the 0.9 s beam.
      const m = this.powerHitMarker;
      const r = this.resolveRacer(m.id);
      if (m.t <= 0 || !r) this.powerHitMarker = null;
      else if (Math.floor(m.t / 0.25) !== Math.floor((m.t + dt) / 0.25)) {
        this.burstSparks(r.state.x, r.state.y + 2.0, r.state.z, m.color, 3, 3.5, 0.4);
      }
    }
    if (this.slotFullHintTimer > 0) this.slotFullHintTimer = Math.max(0, this.slotFullHintTimer - dt);
    this.updateRecovery(dt);
  }

  /** Starts any AI racer's jump-out mine deployment (hop side towards the road centre). */
  startAiMineDeploy(id: string, racer: RivalRacer): boolean {
    if (!racer.startMineDeploy()) return false;
    // Kart local +X points towards track-left (decreasing lateral), so pick the side that moves toward centre.
    this.aiDeploySide.set(id, racer.lateral >= 0 ? 1 : -1);
    return true;
  }

  /** Starts Zarnok's jump-out deployment (MineDirector + boss brain). */
  startRivalMineDeploy(): boolean {
    return this.startAiMineDeploy('boss', this.rival);
  }

  /** Places a Pulse Mine on the asphalt exactly where the owner's planting hand touched down. */
  private placeMineAtHandFor(ownerId: string): void {
    const resolved = this.resolveRacer(ownerId);
    if (!resolved) return;
    const { state, driver, index } = resolved;
    if (!driver) { this.plantMineBehind(ownerId, state); return; }
    const handWorld = driver.bone('Hand.R').getWorldPosition(new THREE.Vector3());
    const proj = projectToTrack(this.track, handWorld.x, handWorld.z, index);
    const lat = Math.max(-6.2, Math.min(6.2, proj.lateral));
    const i = proj.index;
    let mx = this.track.points[i].x + this.track.rightX[i] * lat;
    let mz = this.track.points[i].z + this.track.rightZ[i] * lat;
    const st = this.physics.state;
    if (ownerId !== 'player' && Math.hypot(st.x - mx, st.z - mz) < 10) {
      // Never drop a mine on top of the player: plant behind the owner instead.
      const back = projectToTrack(this.track, state.x - Math.sin(state.heading) * 3.4, state.z - Math.cos(state.heading) * 3.4, index);
      mx = this.track.points[back.index].x + this.track.rightX[back.index] * Math.max(-5, Math.min(5, back.lateral));
      mz = this.track.points[back.index].z + this.track.rightZ[back.index] * Math.max(-5, Math.min(5, back.lateral));
      if (Math.hypot(st.x - mx, st.z - mz) < 8) return;
    }
    this.mines.plant(mx, this.track.points[i].y, mz, this.track.headings[i]);
    this.stats.minesPlanted += 1;
    const nearPlayer = ownerId === 'player' || Math.hypot(mx - st.x, mz - st.z) < 48;
    if (nearPlayer) {
      this.audio.playMineDeploy();
      this.shockwaves.spawn(mx, this.track.points[i].y, mz, 0xff4054, 5.5, 0.4);
      // Plant impact dust: tan dirt kicked up by the planting hand + hot sparks.
      this.burstSparks(mx, this.track.points[i].y + 0.25, mz, 0xc9a06a, 10, 3.5);
      this.burstSparks(mx, this.track.points[i].y + 0.25, mz, 0xff8a2b, 5, 5);
    }
  }

  private updateHealth(dt: number, braking: boolean, lateral: number): void {
    const st = this.physics.state;
    this.upVector.set(0, 1, 0).applyQuaternion(this.kart.root.quaternion);
    const upY = this.upVector.y;

    if (this.session.phase !== 'racing') {
      this.stuckTime = 0;
      this.overturnTime = 0;
      return;
    }

    const stuckNow = Math.abs(st.forwardSpeed) < RECOVERY_SETTINGS.stuck_speed && !braking;
    this.stuckTime = stuckNow ? this.stuckTime + dt : 0;
    if (this.stuckTime >= RECOVERY_SETTINGS.stuck_time) {
      this.beginRecovery('stuck');
      return;
    }

    this.overturnTime = upY < 0.3 ? this.overturnTime + dt : 0;
    if (this.overturnTime >= RECOVERY_SETTINGS.overturned_time) {
      this.beginRecovery('overturned');
      return;
    }

    this.historyTimer += dt;
    if (this.historyTimer >= RECOVERY_SETTINGS.recovery_sample_interval) {
      this.historyTimer = 0;
      if (Math.abs(lateral) < this.track.roadHalfWidth && st.forwardSpeed > 4 && upY > 0.9) {
        this.history.push({ index: this.kartIndex, time: this.simTime });
        if (this.history.length > HISTORY_CAPACITY) this.history.shift();
      }
    }
  }

  /** Weapon-frame aim: converts the locked target into a vehicle-local aim yaw. */
  private weaponFrameFor(from: KartState, progress: number, targetId: string, recoil: number, carry = false) {
    const target = this.resolveRacerState(targetId);
    let aimYaw = 0;
    if (target) {
      const dx = target.x - from.x, dz = target.z - from.z;
      const lx = Math.cos(from.heading), lz = -Math.sin(from.heading);
      const localX = dx * lx + dz * lz;
      const localZ = dx * Math.sin(from.heading) + dz * Math.cos(from.heading);
      aimYaw = Math.atan2(localX, localZ);
    }
    return { p: Math.min(1, Math.max(0, progress)), aimYaw, recoil, carry: carry || undefined };
  }

  /** Per-frame presentation: transforms, effects, audio, camera and track visuals. */
  private render(dt: number): void {
    const st: KartState = this.physics.state;
    const t = this.track;
    const result: RaceResult = this.session.outcome ?? 'none';

    // Hero kart
    const i0 = wrapIndex(this.kartIndex - 1, t.count);
    const i1 = wrapIndex(this.kartIndex + 1, t.count);
    const slope = (t.points[i1].y - t.points[i0].y) / (2 * t.spacing);
    const speedFactor = Math.min(1, Math.abs(st.forwardSpeed) / V.maximum_speed);
    // The wheels stay on the road; the sprung body does the leaning (see kartModel).
    const lean = st.steer * 0.025 * speedFactor;
    if (this.podiumActive) return;
    this.kart.root.position.set(st.x, st.y + st.hopOffset + st.launchOffset + st.gravityOffset + this.m8UfoLiftFor('player'), st.z);
    this.kart.root.scale.setScalar(this.m8ShrinkScaleFor(st.shrinkRemaining, st.shrinkDuration));
    this.kart.root.rotation.set(-Math.atan(slope) + st.bodyPitch - st.airPitch, st.heading, lean + st.launchSpin + (st.gravityRemaining > 0 ? Math.sin(st.gravitySpin) * 0.4 : 0), 'YXZ');
    const heroDeploy = this.playerDeploy ? {
      p: this.playerDeploy.t,
      side: this.playerDeploy.side,
      roadWorldY: st.y - V.ride_height,
      plantAt: POWERUP.mine_plant_point,
      geo: deployGeometryFor(this.heroCharacter === 'robot' ? 'boss' : 'kart'),
    } : undefined;
    const heroWeapon = this.playerStrike
      ? this.weaponFrameFor(st, this.playerStrike.elapsed / POWERUP.double_strike_seconds, this.playerStrike.targetId, this.playerStrike.recoil)
      : this.blastCarryPlayer
        ? this.weaponFrameFor(st, this.blastCarryPlayer.t / POWERUP.blast_carry_seconds, this.blastCarryPlayer.targetId ?? '', this.carryRecoilFor(this.blastCarryPlayer), true)
        : undefined;
    this.kart.update(st, dt, this.clock, result, 0, heroDeploy, heroWeapon);
    this.heroHandMineProp.visible = !!this.playerDeploy && this.playerDeploy.t < POWERUP.mine_plant_point;
    this.heroWeaponProp.visible = !!this.playerStrike && this.playerStrike.elapsed / POWERUP.double_strike_seconds > 0.1 && this.playerStrike.elapsed / POWERUP.double_strike_seconds < 0.9;
    this.shadow.position.set(st.x, st.y - V.ride_height + 0.05, st.z);

    // Robot Champion (boss race only).
    if (this.bossActive) {
      const rs = this.rival.state;
      this.rivalKart.root.position.set(rs.x, rs.y + this.m8UfoLiftFor('boss'), rs.z);
      this.rivalKart.root.scale.setScalar(1.12 * this.m8ShrinkScaleFor(rs.shrinkRemaining, rs.shrinkDuration));
      this.rivalKart.root.rotation.set(0, rs.heading, rs.steer * -0.06, 'YXZ');
      const deployingNow = this.rival.isDeployingMine;
      this.rivalKart.update(rs, dt, this.clock, result === 'lose' ? 'win' : result === 'win' ? 'lose' : 'none', 0, deployingNow ? {
        p: this.rival.deployProgress,
        side: this.aiDeploySide.get('boss') ?? 1,
        roadWorldY: rs.y - V.ride_height,
        plantAt: POWERUP.mine_plant_point,
        geo: deployGeometryFor('boss'),
      } : undefined, this.rival.isStriking ? this.weaponFrameFor(rs, this.rival.strikeProgress, this.rival.strikeTargetId, this.strikeRecoil.get('boss') ?? 0)
        : this.blastCarries.has('boss') ? this.weaponFrameFor(rs, this.blastCarries.get('boss')!.t / POWERUP.blast_carry_seconds, this.blastCarries.get('boss')!.targetId ?? '', this.carryRecoilFor(this.blastCarries.get('boss')!), true)
        : undefined);
      this.handMineProp.visible = deployingNow && this.rival.deployProgress < POWERUP.mine_plant_point;
      this.bossWeaponProp.visible = this.rival.isStriking && this.rival.strikeProgress > 0.1 && this.rival.strikeProgress < 0.9;
      this.rivalShadow.position.set(rs.x, rs.y - V.ride_height + 0.05, rs.z);
    }

    // Qualifying opponents: distinct alien vehicles and drivers.
    for (let oi = 0; oi < this.opponentField.entries.length; oi++) {
      const e = this.opponentField.entries[oi];
      const os = e.racer.state;
      const vm = this.opponentModels[oi];
      if (!vm) continue;
      vm.root.position.set(os.x, os.y + this.m8UfoLiftFor(`opp-${oi}`), os.z);
      vm.root.scale.setScalar((this.opponentBaseScales[oi] ?? 1) * this.m8ShrinkScaleFor(e.racer.shrinkRemaining, e.racer.shrinkDuration));
      vm.root.rotation.set(0, os.heading, 0, 'YXZ');
      const action: RigAction = {};
      if (e.racer.isDeployingMine) {
        action.deploy = {
          p: e.racer.deployProgress,
          side: this.aiDeploySide.get(`opp-${oi}`) ?? 1,
          roadWorldY: os.y - V.ride_height,
          plantAt: POWERUP.mine_plant_point,
          geo: deployGeometryFor(e.spec.vehicle),
        };
      }
      if (e.racer.isStriking) {
        action.weapon = this.weaponFrameFor(os, e.racer.strikeProgress, e.racer.strikeTargetId, this.strikeRecoil.get(`opp-${oi}`) ?? 0);
      } else {
        const carry = this.blastCarries.get(`opp-${oi}`);
        if (carry) action.weapon = this.weaponFrameFor(os, carry.t / POWERUP.blast_carry_seconds, carry.targetId ?? '', this.carryRecoilFor(carry), true);
      }
      vm.update(os, dt, this.clock, 'none', action);
      const handMine = this.opponentHandMines[oi];
      if (handMine) handMine.visible = e.racer.isDeployingMine && e.racer.deployProgress < POWERUP.mine_plant_point;
      const weaponProp = this.opponentWeapons[oi];
      if (weaponProp) weaponProp.visible = e.racer.isStriking && e.racer.strikeProgress > 0.1 && e.racer.strikeProgress < 0.9;
      const sh = this.opponentShadows[oi];
      if (sh) sh.position.set(os.x, os.y - V.ride_height + 0.05, os.z);
      if (e.racer.justCrashed) {
        this.spawnCrashSparks(os.x, os.y + 0.4, os.z);
      }
    }

    this.m8UpdateDecoyPositions();
    // Plant mines exactly where each deploying driver's hand touched down, and decay recoil.
    if (this.pendingPlantIds.length) {
      for (const id of this.pendingPlantIds) this.placeMineAtHandFor(id);
      this.pendingPlantIds.length = 0;
    }
    for (const [id, v] of this.strikeRecoil) {
      const nv = Math.max(0, v - dt * 3.2);
      if (nv <= 0) this.strikeRecoil.delete(id); else this.strikeRecoil.set(id, nv);
    }

    // PowerGates, mines, shields and Volt Surge visuals.
    this.powerGates.gates.forEach((g, idx) => {
      this.gateVisuals[idx].update(g, this.clock, this.powerGates.countdownNumber(g), g.cooldownRemaining / this.powerGates.cooldownSeconds);
    });
    const liveMines = this.mines.mines.filter((m) => m.active);
    for (let i = 0; i < this.mineVisualPool.length; i++) {
      this.mineVisualPool[i].update(liveMines[i], this.clock);
    }
    this.shockwaves.update(dt);
    this.cityTraffic.update(dt, this.clock);
    this.powerFx.update(dt, this.clock, this.powerFxRacers());
    this.vfx.update(dt);
    // Sustained Mach-cone sonic rings blazing off the car while Nitro Boost or Volt Surge runs!
    const boosting = st.nitroActive || st.voltSurgeActive;
    if (boosting) {
      this.machRingTimer -= dt;
      if (this.machRingTimer <= 0) {
        this.machRingTimer = 0.19;
        const cHex = st.voltSurgeActive ? 0x59f3ff : 0xff9a2e;
        this.vfx.spawnMachRing(
          st.x - Math.sin(st.heading) * 1.4,
          st.y + 1.0,
          st.z - Math.cos(st.heading) * 1.4,
          st.heading,
          cHex,
          0.42,
        );
      }
    } else {
      this.machRingTimer = 0;
    }
    this.updateEffectPools(dt);
    this.shieldVisual.update(false, 0, st.x, st.y, st.z, this.clock);
    this.voltVisual.update(false, 0, 0, 0, 0);
    if (this.bossActive) { const rs = this.rival.state; this.rivalVoltVisual.update(this.rival.voltActive, rs.x, rs.y, rs.z, this.clock); }

    // AI shield bubbles + Energy Blast projectiles in flight.
    this.opponentField.entries.forEach((e, oi) => {
      const vis = this.aiShieldVisuals[oi];
      if (vis) vis.update(e.racer.shielded, e.racer.shieldRemaining, e.racer.state.x, e.racer.state.y, e.racer.state.z, this.clock);
    });
    if (this.bossActive) {
      const vis = this.aiShieldVisuals[5];
      if (vis) vis.update(this.rival.shielded, this.rival.shieldRemaining, this.rival.state.x, this.rival.state.y, this.rival.state.z, this.clock);
    }
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.mesh.position.set(p.x, p.y, p.z);
      this.powerFx.puff(p.x, p.y, p.z, 0x7fe8ff, 1.6, 0.4);
      if (p.active) p.mesh.lookAt(p.x + p.vx, p.y, p.z + p.vz);
      const pulse = 1 + Math.sin(this.clock * 38) * 0.25;
      p.mesh.scale.setScalar(pulse);
      if (Math.random() < 0.6) {
        this.particles.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 0.3, 1.0, 0.62, 0.18);
      }
    }

    // Electric trails for active Volt Surges.
    if (st.voltSurgeActive) this.emitVoltTrail(st);
    if (this.bossActive && this.rival.voltActive) this.emitVoltTrail(this.rival.state);
    for (const e of this.opponentField.entries) {
      if (e.racer.voltActive) this.emitVoltTrail(e.racer.state);
    }

    // Charge fed to the living verge: how hard the player is currently pushing.
    const push = Math.max(0, this.physics.state.forwardSpeed);
    this.trackVisuals.update(
      this.clock,
      Math.min(1, push / 42) * (this.physics.state.nitroActive || this.physics.state.voltSurgeActive ? 1 : 0.72),
    );
    followSun(this.scene, st.x, st.z);
    updateClouds(this.scene, dt);
    (this.scene as unknown as { __zoneUpdate?: (t: number, x: number, z: number) => void }).__zoneUpdate?.(this.clock, st.x, st.z);
    this.skidmarks.update(dt);
    this.emitEffects(st);
    this.particles.update(dt);

    this.audio.update({
      speed: st.forwardSpeed,
      maxSpeed: V.maximum_speed,
      drifting: st.drifting,
      nitroActive: st.nitroActive || st.manualBoostActive,
    });

    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.message = null;
    }

    if (this.podiumActive) {
      this.updatePodium(dt);
    } else if (this.session.phase === 'intro') {
      this.updateIntroCamera();
    } else if (this.session.phase === 'finished') {
      this.updateFinishCamera(dt);
    } else {
      this.finishTime = 0;
      this.chase.update(dt, st, this.track, this.kartIndex);
      // Brief show framing: swing wide enough to see the jump-out / weapon and the
      // target, then ease smoothly back to the normal chase view.
      const camActive = this.playerStrike !== null || this.playerDeploy !== null;
      this.strikeCamBlend += ((camActive ? 1 : 0) - this.strikeCamBlend) * Math.min(1, dt * 3.2);
      if (this.strikeCamBlend > 0.02 && this.session.phase === 'racing') {
        const cam = this.chase.camera;
        const chasePos = cam.position.clone();
        const fx = Math.sin(st.heading), fz = Math.cos(st.heading);
        const lx = Math.cos(st.heading), lz = -Math.sin(st.heading);
        let wantPos = chasePos.clone();
        let wantLook = new THREE.Vector3(st.x + fx * 6, st.y + 1.2, st.z + fz * 6);
        if (camActive) {
          const side = this.playerDeploy ? this.playerDeploy.side : 1;
          wantPos = new THREE.Vector3(
            st.x - fx * 11 + lx * side * 4.5,
            st.y + 3.4,
            st.z - fz * 11 + lz * side * 4.5,
          );
          if (this.playerStrike) {
            const ts = this.resolveRacerState(this.playerStrike.targetId);
            wantLook = ts
              ? new THREE.Vector3((st.x + ts.x) / 2, (st.y + ts.y) / 2 + 1.0, (st.z + ts.z) / 2)
              : new THREE.Vector3(st.x + fx * 4, st.y + 1.4, st.z + fz * 4);
          } else {
            wantLook = new THREE.Vector3(st.x - fx * 1.5, st.y + 1.1, st.z - fz * 1.5);
          }
        }
        cam.position.copy(chasePos.lerp(wantPos, this.strikeCamBlend));
        // Never aim at a stale world point (e.g. after a recovery teleport).
        if (this.camLookSm.lengthSq() === 0 || this.camLookSm.distanceToSquared(wantLook) > 900) this.camLookSm.copy(wantLook);
        this.camLookSm.lerp(wantLook, Math.min(1, dt * 5));
        cam.lookAt(this.camLookSm);
      }
    }
    // Dynamic speed-driven HDR Bloom + Chromatic Aberration + Warm Boost Grade + FOV punch!
    const speed01 = Math.min(1, Math.max(0, st.forwardSpeed / Math.max(1, V.maximum_speed)));
    const isBoost = st.nitroActive || st.voltSurgeActive;
    if (this.session.phase === 'racing') {
      // Being shrunk widens the lens: the road, the cones and the barriers all tower over you.
      const shrinkFov = this.physics.state.shrinkRemaining > 0 ? 16 : 0;
      const targetFov = 58 + speed01 * 8 + (isBoost ? 10 : 0) + shrinkFov;
      this.chase.camera.fov += (targetFov - this.chase.camera.fov) * Math.min(1, dt * 6);
      this.chase.camera.updateProjectionMatrix();
    }
    // Draw-call / triangle counters are accumulated across the whole frame (scene + every
    // post-FX pass), so `?perf=1` reports the real cost instead of just the last fullscreen pass.
    this.renderer.info.reset();
    if (this.postFx && this.qualityPreset.postFx) {
      this.postFx.setDynamics(speed01, isBoost, dt);
      this.postFx.render();
    } else {
      this.renderer.render(this.scene, this.chase.camera);
    }
  }

  /**
   * Full-field cinematic grid introduction: sweeps sequentially through EVERY ACTUAL participating
   * racer (all 6-7 AI opponents / stage boss + the player's chosen pilot & vehicle), then pulls
   * smoothly back to establish the wide starting grid lineup!
   */
  private updateIntroCamera(): void {
    const p = Math.min(1, Math.max(0, 1 - this.session.introRemaining / RACE_INTRO_SECONDS));
    const ease = p * p * (3 - 2 * p);
    const hero = this.physics.state;

    const lineup: Array<{ x: number; y: number; z: number }> = [];
    for (const e of this.opponentField.entries) {
      lineup.push({ x: e.racer.state.x, y: e.racer.state.y, z: e.racer.state.z });
    }
    if (this.bossActive) {
      lineup.push({ x: this.rival.state.x, y: this.rival.state.y, z: this.rival.state.z });
    }
    lineup.push({ x: hero.x, y: hero.y, z: hero.z });

    const cam = this.chase.camera;
    const baseHeading = this.track.headings[this.kartIndex] || 0;

    if (p < 0.78 && lineup.length > 0) {
      const sweepT = (p / 0.78) * (lineup.length - 1);
      const i0 = Math.floor(sweepT);
      const i1 = Math.min(lineup.length - 1, i0 + 1);
      const local = sweepT - i0;
      const s = local * local * (3 - 2 * local);
      const a = lineup[i0];
      const b = lineup[i1];
      const fx = a.x + (b.x - a.x) * s;
      const fy = a.y + (b.y - a.y) * s + 1.25;
      const fz = a.z + (b.z - a.z) * s;
      const orbit = baseHeading + 0.72 - ease * 0.9;
      cam.position.set(fx + Math.sin(orbit) * 12.5, fy + 2.8, fz + Math.cos(orbit) * 12.5);
      cam.lookAt(fx, fy, fz);
      cam.fov = 50;
      cam.updateProjectionMatrix();
    } else {
      // Wide establishing hero grid pullback straight into countdown!
      const pull = (p - 0.78) / 0.22;
      const pe = pull * pull * (3 - 2 * pull);
      const fx = hero.x;
      const fy = hero.y + 1.2;
      const fz = hero.z;
      const backX = -Math.sin(baseHeading);
      const backZ = -Math.cos(baseHeading);
      cam.position.set(
        fx + backX * (13 + pe * 6) + Math.cos(baseHeading) * (3.2 * (1 - pe)),
        fy + 2.6 + pe * 1.4,
        fz + backZ * (13 + pe * 6) - Math.sin(baseHeading) * (3.2 * (1 - pe)),
      );
      cam.lookAt(fx + Math.sin(baseHeading) * 6, fy + 0.4, fz + Math.cos(baseHeading) * 6);
      cam.fov = 54 + pe * 4;
      cam.updateProjectionMatrix();
    }
  }

  private spawnCrashSparks(x: number, y: number, z: number): void {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.emit(x, y, z, Math.cos(a) * 6, 2 + Math.random() * 4, Math.sin(a) * 6, 0.45, 1.0, 0.8, 0.3);
    }
  }

  /** After the flag the camera swings round to the hero's face, leaving room for the results. */
  private updateFinishCamera(dt: number): void {
    this.finishTime += dt;
    const st = this.physics.state;
    const k = 1 - Math.exp(-3 * dt);
    const a = st.heading + 0.5 + Math.sin(this.finishTime * 0.35) * 0.22;
    const cam = this.chase.camera;
    const want = new THREE.Vector3(st.x + Math.sin(a) * 4.6, st.y + 1.55, st.z + Math.cos(a) * 4.6);
    // Look past the hero's shoulder so he sits in the left third of the picture.
    const look = new THREE.Vector3(st.x + Math.cos(a) * 1.35, st.y + 1.0, st.z - Math.sin(a) * 1.35);
    if (this.finishTime < 0.05) this.finishLook.set(st.x, st.y + 1, st.z);
    cam.position.lerp(want, k);
    this.finishLook.lerp(look, k * 1.3);
    cam.lookAt(this.finishLook);
    cam.fov += (44 - cam.fov) * k;
    cam.updateProjectionMatrix();
  }

  private emitVoltTrail(st: KartState): void {
    const back = 1.9;
    const fx = Math.sin(st.heading), fz = Math.cos(st.heading);
    for (let k = 0; k < 5; k++) {
      const side = (Math.random() - 0.5) * 1.6;
      this.particles.emit(
        st.x - fx * back - fz * side,
        st.y + 0.25 + Math.random() * 0.9,
        st.z - fz * back + fx * side,
        -fx * 12 + (Math.random() - 0.5) * 4,
        0.8 + Math.random() * 2,
        -fz * 12 + (Math.random() - 0.5) * 4,
        0.65,
        0.35, 0.95, 1.0,
      );
    }
  }

  private emitEffects(st: KartState): void {
    const root = this.kart.root;
    const fx = Math.sin(st.heading);
    const fz = Math.cos(st.heading);
    const rnd = (r: number) => (Math.random() - 0.5) * r;

    if (st.nitroActive || st.manualBoostActive) {
      for (let k = 0; k < this.kart.exhaustPoints.length; k++) {
        const p = root.localToWorld(this.kart.exhaustPoints[k].clone());
        for (let j = 0; j < 1; j++) { // one exhaust puff per nozzle per frame (the layered flame cones carry the plume now; dense additive puffs bloomed into a white blob)
          let cr = 0.2;
          let cg = 0.9;
          let cb = 1.0;
          if (st.activeNitroTier === 3) {
            cr = 1.0;
            cg = 0.85;
            cb = 0.2;
          } else if (st.activeNitroTier === 2) {
            cr = 1.0;
            cg = 0.25;
            cb = 0.7;
          }
          this.particles.emit(
            p.x + rnd(0.2),
            p.y + rnd(0.2),
            p.z + rnd(0.2),
            -fx * 16 + rnd(2.5),
            rnd(1.8),
            -fz * 16 + rnd(2.5),
            0.45,
            cr * 0.7,
            cg * 0.7,
            cb * 0.7,
          );
        }
      }
    }

    if (st.drifting) {
      const wheels: THREE.Vector3[] = [new THREE.Vector3(-1.12, 0.4, -1.0), new THREE.Vector3(1.12, 0.4, -1.0)];
      for (const w of wheels) {
        const p = root.localToWorld(w.clone());
        let sr = 0.45;
        let sg = 0.32;
        let sb = 0.75;
        if (st.driftTier === 3) {
          sr = 1.0;
          sg = 0.88;
          sb = 0.15;
        } else if (st.driftTier === 2) {
          sr = 1.0;
          sg = 0.24;
          sb = 0.68;
        } else if (st.driftTier === 1) {
          sr = 0.18;
          sg = 0.88;
          sb = 0.95;
        }
        this.particles.emit(p.x, p.y, p.z, rnd(2.0), 1.4 + Math.random() * 1.5, rnd(2.0), 0.65, sr, sg, sb);
      }
    }

    for (let k = 0; k < 3 && this.rivalSparks > 0; k++, this.rivalSparks--) {
      const p = this.rivalKart.root.position;
      this.particles.emit(p.x, p.y + 0.6, p.z, rnd(12), 4 + Math.random() * 4, rnd(12), 0.5, 1.0, 0.8, 0.3);
    }

    if (this.pendingSparks > 0) {
      const p = root.position;
      for (let k = 0; k < 2 && this.pendingSparks > 0; k++, this.pendingSparks--) {
        this.particles.emit(p.x, p.y + 0.6, p.z, rnd(12), 4 + Math.random() * 4, rnd(12), 0.42, 1.0, 0.85, 0.25);
      }
    }
  }

  private aspect(): number {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return w / Math.max(1, h);
  }

  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.chase.setAspect(w / Math.max(1, h));
    this.postFx?.setSize(w, h);
  }
}

/** 1 -> 1st, 2 -> 2nd, 3 -> 3rd, 4 -> 4th ... */
export function ordinal(n: number): string {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`;
}
