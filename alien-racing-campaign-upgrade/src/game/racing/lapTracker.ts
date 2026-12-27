import { TrackData, wrappedDelta } from '../track/trackData';

export interface LapUpdateResult {
  lapCompleted: boolean;
  checkpointPassed: boolean;
}

/**
 * Reliable checkpoint-based lap detection.
 *
 * The kart's position is tracked as an "unwrapped" progress value in samples:
 * it keeps increasing across the finish line, so it is always known which lap
 * the kart is on and which direction it is moving.
 *
 * A lap is only completed when the kart crosses, IN ORDER and FORWARDS:
 *   checkpoint 1  ->  checkpoint 2  ->  finish line.
 * Driving backwards over a line never counts, and crossing the finish line
 * without first passing both checkpoints never counts either.
 */
export class LapTracker {
  private readonly track: TrackData;
  private lastIndex: number;
  private progress: number;
  private checkpoint1Passed = false;
  private checkpoint2Passed = false;

  constructor(track: TrackData, startIndex: number, gridOffsetSamples: number) {
    this.track = track;
    this.lastIndex = startIndex;
    // Start a little behind the finish line so the first real crossing is lap 1 completing.
    this.progress = -gridOffsetSamples;
  }

  /** Teleports the tracker to a new sample index without triggering any events. */
  resync(index: number): void {
    const n = this.track.count;
    this.progress += wrappedDelta(this.lastIndex, index, n);
    this.lastIndex = index;
  }

  /** Clears checkpoint memory for a new lap (called after a lap completes). */
  private resetLapFlags(): void {
    this.checkpoint1Passed = false;
    this.checkpoint2Passed = false;
  }

  /** Forward progress (in samples) of the kart since the start line. */
  getProgress(): number {
    return this.progress;
  }

  /**
   * Feed the kart's current nearest sample index every frame.
   * Returns whether a lap or checkpoint was passed forward.
   */
  update(index: number): LapUpdateResult {
    const n = this.track.count;
    const delta = wrappedDelta(this.lastIndex, index, n);
    this.lastIndex = index;
    if (delta <= 0) return { lapCompleted: false, checkpointPassed: false };

    const prev = this.progress;
    const next = prev + delta;
    this.progress = next;

    const [cp1, cp2] = this.track.checkpointIndices;
    let lapCompleted = false;
    let checkpointPassed = false;

    const kMin = Math.floor(prev / n) - 1;
    const kMax = Math.floor(next / n) + 1;
    for (let k = kMin; k <= kMax; k++) {
      const t1 = k * n + cp1;
      if (prev < t1 && t1 <= next) {
        this.checkpoint1Passed = true;
        checkpointPassed = true;
      }

      const t2 = k * n + cp2;
      if (prev < t2 && t2 <= next && this.checkpoint1Passed) {
        this.checkpoint2Passed = true;
        checkpointPassed = true;
      }

      const tFinish = k * n;
      if (prev < tFinish && tFinish <= next && k >= 1) {
        if (this.checkpoint1Passed && this.checkpoint2Passed) {
          this.resetLapFlags();
          lapCompleted = true;
        }
      }
    }
    return { lapCompleted, checkpointPassed };
  }
}
