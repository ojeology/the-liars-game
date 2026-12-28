import { TrackData, wrapIndex } from '../track/trackData';
import { ALL_ORDINARY_POWER_UPS, BEGINNER_POWER_UPS, PlayerPowerUp, POWERUP } from './powerupTypes';

/**
 * PowerGate placements around Nebula Sprint.
 *
 * GREEN gates award one random ordinary power-up from the active beginner pool and can be
 * used by the human hero AND the AI racers under exactly the same rules (one held item,
 * manual activation, shared gate cooldown). RED gates (alien attack technology) sit along
 * the outer edge; during the beta Marcus may collect a Pulse Mine from them into the
 * ordinary slot so he can test the physical bomb deployment himself.
 */
export interface GateSpec {
  id: string;
  category: 'green' | 'red';
  /** Centreline sample index. */
  sample: number;
  /** Lateral offset of the lane centre (positive = track-right). */
  lateral: number;
  /** Half-width of the opening between the gate's pylons. */
  halfWidth: number;
}

export const GATE_SPECS: readonly GateSpec[] = [
  { id: 'green-1', category: 'green', sample: 145, lateral: 0, halfWidth: 5.2 },
  { id: 'green-2', category: 'green', sample: 250, lateral: -2.4, halfWidth: 4.2 },
  { id: 'green-3', category: 'green', sample: 620, lateral: -1.0, halfWidth: 4.3 },
  { id: 'green-4', category: 'green', sample: 800, lateral: 2.6, halfWidth: 3.9 },

  // Red attack gates: alien technology. Beta rule: Marcus may draw a Pulse Mine here.
  { id: 'red-1', category: 'red', sample: 196, lateral: 6.3, halfWidth: 2.3 },
  { id: 'red-2', category: 'red', sample: 456, lateral: -6.4, halfWidth: 2.3 },
  { id: 'red-3', category: 'red', sample: 745, lateral: -6.2, halfWidth: 2.3 },
];

function emptyAwardCounts(): Record<PlayerPowerUp, number> {
  const counts = {} as Record<PlayerPowerUp, number>;
  for (const k of ALL_ORDINARY_POWER_UPS) counts[k] = 0;
  return counts;
}

/** Half-depth (along the track) of the zone where a kart is "inside" a gate. */
export const GATE_DEPTH_HALF = 3.2;

export interface GateState {
  spec: GateSpec;
  /** World position of the gate centre (on the track surface). */
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Remaining cooldown in seconds, 0 when ready. Belongs to the GATE, not a racer. */
  cooldownRemaining: number;
  /** Collection glow timer (decays to 0 after collection). */
  glow: number;
  /** Recharge-count up to finish animation timer. */
  readyFlash: number;
  /** Racers currently inside the gate footprint (blocks re-collection on stay). */
  inside: Set<string>;
}

export type CollectResult =
  | { outcome: 'awarded'; gateId: string; powerUp: PlayerPowerUp }
  | { outcome: 'full'; gateId: string }
  | { outcome: 'cooling'; gateId: string };

/**
 * Gate rules, pure of rendering so they can be verified directly:
 *  - green gates award one random power-up from the active pool (the two starter abilities
 *    during Race 1, all four beginner power-ups after the collection unlocks);
 *  - player and AI collect on identical terms: one held item, gate stays ready when full;
 *  - red gates award Marcus a Pulse Mine during the beta (same slot/cooldown rules),
 *    and Earth Shockwave is never awarded by any gate;
 *  - cooldown (5s) is stored on the gate and blocks every racer until it reaches 0;
 *  - a kart must leave the gate footprint before it can collect from it again;
 *  - if a racer's slot is full, they pass through with no reward and the gate stays ready
 *    for someone whose slot is free (consistent rule, never overwrites).
 */
export class PowerGateSystem {
  readonly gates: GateState[];
  private readonly random: () => number;
  /** The reward pool this system draws from (starter pair or the full beginner four). */
  readonly pool: readonly PlayerPowerUp[];
  /** Distribution counters, handy for diagnostics. */
  awardedCounts: Record<PlayerPowerUp, number> = emptyAwardCounts();

  /** Seconds a used green gate takes to recharge (upgradable via Energy Core). */
  readonly cooldownSeconds: number;

  constructor(track: TrackData, random: () => number = Math.random, specs: readonly GateSpec[] = GATE_SPECS, cooldownSeconds: number = POWERUP.gate_cooldown, pool: readonly PlayerPowerUp[] = BEGINNER_POWER_UPS) {
    this.random = random;
    this.cooldownSeconds = cooldownSeconds;
    this.pool = pool.length ? pool : BEGINNER_POWER_UPS;
    this.gates = specs.map((spec) => {
      const i = wrapIndex(spec.sample, track.count);
      const p = track.points[i];
      return {
        spec,
        x: p.x + track.rightX[i] * spec.lateral,
        y: p.y,
        z: p.z + track.rightZ[i] * spec.lateral,
        heading: track.headings[i],
        cooldownRemaining: 0,
        glow: 0,
        readyFlash: 0,
        inside: new Set<string>(),
      };
    });
  }

  reset(): void {
    for (const g of this.gates) {
      g.cooldownRemaining = 0;
      g.glow = 0;
      g.readyFlash = 0;
      g.inside.clear();
    }
    this.awardedCounts = emptyAwardCounts();
  }

  update(dt: number): void {
    for (const g of this.gates) {
      if (g.cooldownRemaining > 0) {
        g.cooldownRemaining = Math.max(0, g.cooldownRemaining - dt);
        if (g.cooldownRemaining < 0.0005) g.cooldownRemaining = 0;
        if (g.cooldownRemaining === 0) g.readyFlash = 0.8;
      }
      if (g.readyFlash > 0) g.readyFlash = Math.max(0, g.readyFlash - dt);
      if (g.glow > 0) g.glow = Math.max(0, g.glow - dt * 1.8);
    }
  }

  /** True while the gate is available (not cooling down). */
  isReady(gate: GateState): boolean {
    return gate.cooldownRemaining <= 0;
  }

  /** Integer shown above the gate during cooldown: 5, 4, 3, 2, 1 (0 when ready). */
  countdownNumber(gate: GateState): number {
    return gate.cooldownRemaining > 0 ? Math.min(Math.ceil(this.cooldownSeconds), Math.ceil(gate.cooldownRemaining - 1e-6)) : 0;
  }

  /** Ground-truth geometry check for whether a point lies inside a gate's lane. */
  inGateZone(gate: GateState, x: number, z: number): boolean {
    const dx = x - gate.x, dz = z - gate.z;
    const fx = Math.sin(gate.heading), fz = Math.cos(gate.heading);
    // Right-hand side vector for heading h: (-cos h, 0, sin h)
    const rx = -fz, rz = fx;
    const along = dx * fx + dz * fz;
    const across = dx * rx + dz * rz;
    return Math.abs(along) <= GATE_DEPTH_HALF && Math.abs(across) <= gate.spec.halfWidth + 0.4;
  }

  /**
   * Evaluates one racer at a position against every gate. Returns any awards that happened
   * for THIS call (for the player, `held` is whether the player's inventory slot is occupied).
   */
  evaluateRacer(
    racerId: string,
    x: number,
    z: number,
    slotFull: boolean,
  ): CollectResult[] {
    const events: CollectResult[] = [];
    for (const gate of this.gates) {
      const inside = this.inGateZone(gate, x, z);
      if (!inside) {
        gate.inside.delete(racerId);
        continue;
      }
      if (gate.inside.has(racerId)) continue; // Already inside: cannot collect again until leaving.
      gate.inside.add(racerId);

      if (gate.spec.category === 'red') {
        // Beta bomb-testing rule: Marcus may take a Pulse Mine from a red attack gate
        // into the ordinary single slot (never overwriting a held power-up, sharing the
        // gate's own cooldown). AI racers do not draw from red gates.
        if (racerId !== 'player') continue;
        if (!this.isReady(gate)) {
          events.push({ outcome: 'cooling', gateId: gate.spec.id });
          continue;
        }
        if (slotFull) {
          events.push({ outcome: 'full', gateId: gate.spec.id });
          continue;
        }
        gate.cooldownRemaining = this.cooldownSeconds;
        gate.glow = 1;
        this.awardedCounts.pulseMine += 1;
        events.push({ outcome: 'awarded', gateId: gate.spec.id, powerUp: 'pulseMine' });
        continue;
      }

      // Green gate: cooldown is shared by the gate itself, for any racer.
      if (!this.isReady(gate)) {
        if (racerId === 'player') events.push({ outcome: 'cooling', gateId: gate.spec.id });
        continue;
      }
      // Player and AI opponents collect from green gates under the same rules.
      if (slotFull) {
        // Slot is occupied: pass through cleanly without overwriting; gate stays ready.
        if (racerId === 'player') events.push({ outcome: 'full', gateId: gate.spec.id });
        continue;
      }

      const powerUp: PlayerPowerUp = this.pool[Math.floor(this.random() * this.pool.length) % this.pool.length];
      gate.cooldownRemaining = this.cooldownSeconds;
      gate.glow = 1;
      this.awardedCounts[powerUp] += 1;
      events.push({ outcome: 'awarded', gateId: gate.spec.id, powerUp });
    }
    return events;
  }

  /** Beta rule: red gates are open to Marcus for Pulse Mine testing (false = not locked). */
  redGatePlayerLocked(): boolean {
    return false;
  }
}
