import { PlayerPowerUp, POWERUP } from './powerupTypes';

/**
 * Situational AI decision-making for the five beginner power-ups.
 * Pure function of the racing situation so the same rules can be unit-tested:
 * the AI never fires just because it can - it reacts to who is near, who is
 * threatening and whether an overtake is on.
 */
export interface AiSituation {
  /** The power-up currently held (null = slot empty, nothing to decide). */
  held: PlayerPowerUp | null;
  /** Distance (m) to the nearest rival directly ahead in racing terms (null = none). */
  rivalAhead: number | null;
  /** Distance (m) to the nearest rival directly behind (null = none). */
  rivalBehind: number | null;
  /** True when an enemy projectile is travelling towards this racer. */
  underFire: boolean;
  /** True when this racer already has a Plasma Shield up. */
  shielded: boolean;
  /** True while this racer is already Volt Surging. */
  voltActive: boolean;
  /** True while a mine deployment animation is running. */
  deployingMine: boolean;
  /** Metres this racer is behind the player (positive = behind; used for catch-up boosts). */
  metresBehindPlayer: number;
  /** True on a long straight where a boost cannot throw the kart off line. */
  onStraight: boolean;
  /** Seconds since this racer last activated any power-up. */
  cooldownReady: boolean;
  /** Metres to the nearest valid Double Strike target ahead (defaults to rivalAhead). */
  doubleStrikeAhead?: number | null;
  /** Metres to the nearest valid Double Strike target behind (defaults to rivalBehind). */
  doubleStrikeBehind?: number | null;
  /** True while this racer's own Double Strike weapon sequence is already running. */
  striking?: boolean;
}

/** One rival considered as a Double Strike target, in the shooter's track frame. */
export interface StrikeCandidate {
  id: string;
  /** Metres ahead of the shooter (negative = behind). */
  along: number;
  /** Metres across from the shooter's line. */
  across: number;
}

/**
 * Picks the Double Strike target: a valid rival AHEAD is preferred (nearest first);
 * if none is ahead, the nearest valid rival BEHIND may be engaged. Never returns a
 * target outside the strike ranges, so a weapon sequence never fires into empty road.
 */
export function pickDoubleStrikeTarget(
  candidates: readonly StrikeCandidate[],
  rangeAhead: number = POWERUP.double_strike_range_ahead,
  rangeBehind: number = POWERUP.double_strike_range_behind,
): string | null {
  let bestAhead: StrikeCandidate | null = null;
  let bestBehind: StrikeCandidate | null = null;
  for (const c of candidates) {
    if (c.along > 2 && c.along <= rangeAhead && Math.abs(c.across) < 16) {
      if (!bestAhead || c.along < bestAhead.along) bestAhead = c;
    } else if (c.along < -2 && c.along >= -rangeBehind && Math.abs(c.across) < 16) {
      if (!bestBehind || Math.abs(c.along) < Math.abs(bestBehind.along)) bestBehind = c;
    }
  }
  return (bestAhead ?? bestBehind)?.id ?? null;
}

/**
 * Picks the power-up to activate right now, or null to keep holding it.
 * Priorities: defend when threatened, attack when someone is in range,
 * boost when falling behind or when an overtake is available.
 */
export function decideAiPowerUp(s: AiSituation): PlayerPowerUp | null {
  if (!s.held || !s.cooldownReady) return null;
  const held = s.held;

  if (held === 'plasmaShield') {
    if (s.shielded) return null;
    // Someone closing from behind or shots inbound: raise the shield now.
    if (s.underFire) return 'plasmaShield';
    if (s.rivalBehind !== null && s.rivalBehind < 20) return 'plasmaShield';
    return null;
  }

  if (held === 'energyBlast') {
    // Only fire at a rival that is actually within engagement range ahead.
    if (s.rivalAhead !== null && s.rivalAhead > 6 && s.rivalAhead < 52 && !s.deployingMine) return 'energyBlast';
    return null;
  }

  if (held === 'pulseMine') {
    // Drop behind when a rival is chasing close; pointless into empty road.
    if (s.deployingMine) return null;
    if (s.rivalBehind !== null && s.rivalBehind > 5 && s.rivalBehind < 30) return 'pulseMine';
    return null;
  }

  if (held === 'doubleStrike') {
    // Fire only with a real target in range: prefer ahead, allow nearby behind.
    if (s.striking || s.deployingMine) return null;
    const aheadDs = s.doubleStrikeAhead ?? s.rivalAhead;
    const behindDs = s.doubleStrikeBehind ?? s.rivalBehind;
    if (aheadDs !== null && aheadDs > 2 && aheadDs <= POWERUP.double_strike_range_ahead) return 'doubleStrike';
    if (behindDs !== null && behindDs > 2 && behindDs <= POWERUP.double_strike_range_behind) return 'doubleStrike';
    return null;
  }

  if (held === 'voltSurge') {
    if (s.voltActive) return null;
    const fallingBehind = s.metresBehindPlayer > 28;
    const overtaking = s.rivalAhead !== null && s.rivalAhead < 16 && s.onStraight;
    const escaping = s.rivalBehind !== null && s.rivalBehind < 12;
    if (fallingBehind || overtaking || escaping) return 'voltSurge';
    return null;
  }

  if (held === 'nitro') {
    // Banked nitro fires on straights: to overtake, escape a chaser, or chase the pack.
    if (!s.onStraight || s.deployingMine || s.striking) return null;
    const overtaking = s.rivalAhead !== null && s.rivalAhead < 42;
    const escaping = s.rivalBehind !== null && s.rivalBehind < 14;
    if (overtaking || escaping || s.metresBehindPlayer > 16) return 'nitro';
    return null;
  }

  // Advanced abilities: only with a real target / real reason, never on reflex spam.
  if (held === 'gravityFlip') {
    if (s.deployingMine || s.striking || s.shielded) return null;
    if (s.rivalAhead !== null && s.rivalAhead > 4 && s.rivalAhead <= POWERUP.gravity_flip_range) return 'gravityFlip';
    return null;
  }
  if (held === 'shrinkRay') {
    if (s.deployingMine || s.striking) return null;
    if (s.rivalAhead !== null && s.rivalAhead > 3 && s.rivalAhead <= POWERUP.shrink_range) return 'shrinkRay';
    return null;
  }
  if (held === 'alienEgg') {
    if (s.deployingMine || s.striking) return null;
    if (s.rivalAhead !== null && s.rivalAhead > 3 && s.rivalAhead <= POWERUP.alien_egg_range) return 'alienEgg';
    return null;
  }
  if (held === 'bodySwap') {
    if (s.deployingMine || s.striking) return null;
    if (s.rivalAhead !== null && s.rivalAhead > 4 && s.rivalAhead <= POWERUP.body_swap_range) return 'bodySwap';
    return null;
  }
  if (held === 'ufoAbduction') {
    if (s.deployingMine || s.striking) return null;
    if (s.rivalAhead !== null && s.rivalAhead > 4 && s.rivalAhead <= POWERUP.ufo_range) return 'ufoAbduction';
    return null;
  }
  if (held === 'pocketBlackHole') {
    if (s.deployingMine || s.striking) return null;
    const chaser = s.rivalBehind !== null && s.rivalBehind > 4 && s.rivalBehind < 32;
    const leader = s.rivalAhead !== null && s.rivalAhead > 3 && s.rivalAhead < 22;
    if (chaser || leader) return 'pocketBlackHole';
    return null;
  }
  if (held === 'cloneDecoys') {
    if (s.deployingMine || s.striking) return null;
    const threatened = s.rivalBehind !== null && s.rivalBehind < 16;
    if (threatened || s.metresBehindPlayer > 24) return 'cloneDecoys';
    return null;
  }

  return null;
}
