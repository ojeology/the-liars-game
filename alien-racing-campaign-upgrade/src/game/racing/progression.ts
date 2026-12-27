/**
 * Small persistent progression store for Level 1.
 * Currently holds the Pulse Mine technology unlock earned by beating the rival.
 */

const KEY = 'alienRacing.level1.progress.v1';

export interface ProgressState {
  pulseMineUnlocked: boolean;
  pulseMineUnlocksCount: number;
}

function storage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) return null;
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadProgress(): ProgressState {
  const store = storage();
  if (!store) return { pulseMineUnlocked: false, pulseMineUnlocksCount: 0 };
  try {
    const raw = store.getItem(KEY);
    if (!raw) return { pulseMineUnlocked: false, pulseMineUnlocksCount: 0 };
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    return {
      pulseMineUnlocked: parsed.pulseMineUnlocked === true,
      pulseMineUnlocksCount: typeof parsed.pulseMineUnlocksCount === 'number' ? parsed.pulseMineUnlocksCount : 0,
    };
  } catch {
    return { pulseMineUnlocked: false, pulseMineUnlocksCount: 0 };
  }
}

export function saveProgress(state: ProgressState): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable: progression then lasts for this session only.
  }
}

export function isPulseMineUnlocked(): boolean {
  return loadProgress().pulseMineUnlocked;
}

/** Unlocks Pulse Mine and persists it. Returns true when it was newly unlocked. */
export function unlockPulseMine(): boolean {
  const state = loadProgress();
  const newly = !state.pulseMineUnlocked;
  state.pulseMineUnlocked = true;
  state.pulseMineUnlocksCount += 1;
  saveProgress(state);
  return newly;
}
