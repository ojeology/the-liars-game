import { isGreenPowerUp, PlayerPowerUp, POWERUP } from './powerupTypes';

export type PowerUpEvent =
  | { type: 'collected'; powerUp: PlayerPowerUp }
  /** The new pickup REPLACED what was held (single slot; the HUD announces the swap). */
  | { type: 'replaced'; powerUp: PlayerPowerUp; previous: PlayerPowerUp }
  | { type: 'rejectedFull' }
  | { type: 'activated'; powerUp: PlayerPowerUp }
  | { type: 'shieldAbsorbed' }
  | { type: 'shieldExpired' };

/**
 * The player's single power-up slot and the active effects.
 *
 * Driving over a gate always gives the player the power on the gate: if the slot is
 * already occupied the new pickup REPLACES the old one immediately (no "slot full"
 * blocking, no need to burn the old power first). Nothing here ever activates itself —
 * only an explicit activate() call fires a power.
 */
export class PlayerPowerUps {
  /** The single stored power-up slot. Null when empty. */
  held: PlayerPowerUp | null = null;
  /** Plasma Shield duration in seconds (base 4s, raised by upgrades and the Robot Champion). */
  shieldDuration: number = POWERUP.shield_duration;
  /** Plasma Shield active state and remaining seconds. */
  shieldActive = false;
  shieldRemaining = 0;
  /** True on the frame the shield expires naturally. */
  shieldJustExpired = false;
  /** True on the frame the shield absorbs a hit. */
  shieldJustAbsorbed = false;

  reset(): void {
    this.held = null;
    this.shieldActive = false;
    this.shieldRemaining = 0;
    this.shieldJustExpired = false;
    this.shieldJustAbsorbed = false;
  }

  /**
   * Places an ordinary power-up reward in the slot if and only if it is empty.
   * Accepts green-gate rewards (including Double Strike) and the red-gate beta
   * Pulse Mine. A held item is NEVER overwritten.
   */
  store(powerUp: unknown): PowerUpEvent {
    if (!isGreenPowerUp(powerUp)) return { type: 'rejectedFull' };
    const previous = this.held;
    this.held = powerUp;
    if (previous && previous !== powerUp) return { type: 'replaced', powerUp, previous };
    return { type: 'collected', powerUp };
  }

  /** Manually activates the stored power-up (button press only). Returns null when empty. */
  activate(): PowerUpEvent | null {
    if (!this.held) return null;
    const p = this.held;
    this.held = null; // Slot clears immediately so another can be collected.
    if (p === 'plasmaShield') {
      this.shieldActive = true;
      this.shieldRemaining = this.shieldDuration;
    }
    return { type: 'activated', powerUp: p };
  }

  /**
   * Plasma Shield intercepts an incoming attack. Returns true if absorbed.
   * An absorbed attack discharges the shield.
   */
  tryAbsorb(): boolean {
    if (!this.shieldActive) return false;
    this.shieldActive = false;
    this.shieldRemaining = 0;
    this.shieldJustAbsorbed = true;
    return true;
  }

  update(dt: number): void {
    this.shieldJustExpired = false;
    this.shieldJustAbsorbed = false;
    if (this.shieldActive) {
      this.shieldRemaining = Math.max(0, this.shieldRemaining - dt);
      if (this.shieldRemaining <= 0) {
        this.shieldActive = false;
        this.shieldJustExpired = true;
      }
    }
  }
}
