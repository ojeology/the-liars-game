import { POWERUP } from './powerupTypes';

export interface MineState {
  id: number;
  x: number;
  y: number;
  z: number;
  /** Heading of the track at planting, for orienting the housing. */
  heading: number;
  active: boolean;
  /** Seconds since it was planted. */
  age: number;
  /** True for one frame on the moment it is armed. */
  justPlanted: boolean;
  /** Plant glow factor used by the warning ring animation. */
  armFlash: number;
}

export type MineEvent =
  | { type: 'hit'; mineId: number; racerId: string; x: number; y: number; z: number }
  | { type: 'absorbed'; mineId: number; racerId: string; x: number; y: number; z: number }
  | { type: 'expired'; mineId: number; x: number; y: number; z: number };

export interface KartCheckTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  /** True while the kart's Plasma Shield is up. */
  shielded: boolean;
  /** Mine immunity window after a hit so one mine never double-hits the same kart. */
  immune?: boolean;
}

/**
 * Pulse Mines on the road. Pure logic so placement, lifetime and impacts are testable.
 *  - Placed on the track surface and stays exactly where it was placed.
 *  - Pulses visibly while armed until triggered or until it expires after its lifetime.
 *  - Shielded karts absorb the mine harmlessly (the mine is consumed); unshielded karts
 *    receive a `hit` event that disrupts speed and steering for a short while.
 */
export class PulseMineField {
  readonly mines: MineState[] = [];
  private nextId = 1;

  reset(): void {
    this.mines.length = 0;
    this.nextId = 1;
  }

  /** Places a new Pulse Mine at a point on the road surface. */
  plant(x: number, y: number, z: number, heading: number): MineState {
    // Keep the active list small for mobile: recycle the oldest already-inactive entry.
    const live = this.mines.filter((m) => m.active);
    if (live.length >= POWERUP.mine_max_live) {
      const oldest = live[0];
      oldest.active = false;
    }
    const existing = this.mines.find((m) => !m.active);
    if (existing) {
      Object.assign(existing, { x, y, z, heading, active: true, age: 0, justPlanted: true, armFlash: 1 });
      return existing;
    }
    const m: MineState = { id: this.nextId++, x, y, z, heading, active: true, age: 0, justPlanted: true, armFlash: 1 };
    this.mines.push(m);
    return m;
  }

  activeCount(): number {
    let n = 0;
    for (const m of this.mines) if (m.active) n++;
    return n;
  }

  update(dt: number, targets: KartCheckTarget[]): MineEvent[] {
    const events: MineEvent[] = [];
    const hitsDone = new Set<string>();
    for (const m of this.mines) {
      m.justPlanted = false;
      if (!m.active) continue;
      m.age += dt;
      m.armFlash = Math.max(0, m.armFlash - dt * 2);
      if (m.age >= POWERUP.mine_lifetime) {
        m.active = false;
        events.push({ type: 'expired', mineId: m.id, x: m.x, y: m.y, z: m.z });
        continue;
      }
      for (const t of targets) {
        if (t.immune || hitsDone.has(t.id)) continue;
        const dx = t.x - m.x, dz = t.z - m.z;
        if (dx * dx + dz * dz > POWERUP.mine_hit_radius * POWERUP.mine_hit_radius) continue;
        if (Math.abs(t.y - m.y) > POWERUP.mine_height_tolerance) continue;
        m.active = false;
        hitsDone.add(t.id);
        if (t.shielded) {
          events.push({ type: 'absorbed', mineId: m.id, racerId: t.id, x: m.x, y: m.y, z: m.z });
        } else {
          events.push({ type: 'hit', mineId: m.id, racerId: t.id, x: m.x, y: m.y, z: m.z });
        }
        break;
      }
    }
    return events;
  }
}
