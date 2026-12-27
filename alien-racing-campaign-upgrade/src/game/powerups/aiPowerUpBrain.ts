import { PlayerPowerUp } from './powerupTypes';

/**
 * Situational AI decision-making for the four beginner power-ups.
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

  if (held === 'voltSurge') {
    if (s.voltActive) return null;
    const fallingBehind = s.metresBehindPlayer > 28;
    const overtaking = s.rivalAhead !== null && s.rivalAhead < 16 && s.onStraight;
    const escaping = s.rivalBehind !== null && s.rivalBehind < 12;
    if (fallingBehind || overtaking || escaping) return 'voltSurge';
    return null;
  }

  return null;
}
