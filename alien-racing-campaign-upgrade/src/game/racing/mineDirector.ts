import { POWERUP } from '../powerups/powerupTypes';

export const MAX_RACE_DEPLOYMENTS = 3;

export interface MineDirectorInput {
  racing: boolean;
  raceTime: number;
  playerLap: number;
  /** Rival's lead over the player in metres (positive = rival is ahead of the player). */
  rivalLead: number;
  deploying: boolean;
}

/**
 * Controlled race events decide when Zarnok uses a Pulse Mine (never pure random spam):
 *  1. Early, once he has established his lead from the cheating start, while the hero is close enough to watch.
 *  2. Later, when the hero closes the distance (or later on lap 2+).
 *  3. One extra late-race deployment at most, well separated in time, capped at three in total.
 * Mines are never planted with the rival right on top of the player.
 */
export class MineDirector {
  started = 0;
  private sinceLast = 99;

  reset(): void {
    this.started = 0;
    this.sinceLast = 99;
  }

  step(dt: number, s: MineDirectorInput): boolean {
    this.sinceLast += dt;
    if (!s.racing || s.deploying) return false;
    if (this.started >= MAX_RACE_DEPLOYMENTS) return false;
    if (this.sinceLast < POWERUP.mine_min_gap_seconds) return false;

    let go = false;
    if (this.started === 0) {
      // First mine early after the cheating lead is established, with the player watching behind.
      go = (s.raceTime >= 4 && s.rivalLead >= 15 && s.rivalLead <= 55) || (s.raceTime >= 12 && s.rivalLead >= 12) || s.raceTime >= 24;
    } else if (this.started === 1) {
      // Second mine when the player closes in (or once lap 2 is underway).
      const close = s.rivalLead < 44 && s.rivalLead >= 12 && s.raceTime >= 19;
      const lap2 = s.playerLap >= 2 && s.raceTime >= 24;
      go = close || lap2 || s.raceTime >= 38;
    } else {
      // Optional third mine late in the race, generously spaced.
      go = s.raceTime >= 54 && s.rivalLead >= 14 && s.rivalLead <= 60;
    }

    if (go) {
      this.started += 1;
      this.sinceLast = 0;
      return true;
    }
    return false;
  }
}
