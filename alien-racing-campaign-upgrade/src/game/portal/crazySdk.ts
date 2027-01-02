/**
 * CrazyGames SDK v3 bridge.
 *
 * CrazyGames requires a submission to talk to their SDK: the game must report when gameplay
 * starts and stops, must not fire ads mid-race, and must survive the SDK being missing entirely
 * (our own site build, offline play, a blocked CDN). Everything here therefore degrades to a
 * silent no-op and never blocks the boot path.
 *
 * `?sdkstub=1` installs a fake SDK that records every call into `window.__cgCalls`. That is how
 * the ordering is verified in CI and in a browser run without the portal around the game.
 */
import { readPortal } from '../config/portal';

export type AdType = 'midgame' | 'rewarded';
export type AdResult = 'finished' | 'error' | 'unavailable';

interface CgAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CgSdk {
  init(): Promise<void>;
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    loadingStart(): void;
    loadingStop(): void;
    inviteLink?(params: Record<string, string>): string;
  };
  ad?: { requestAd(type: AdType, callbacks: CgAdCallbacks): void };
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CgSdk };
    __cgCalls?: string[];
  }
}

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
/** Midgame ads must never replay back-to-back: this is the minimum gap between requests. */
export const MIDGAME_MIN_GAP_MS = 3 * 60 * 1000;

let sdk: CgSdk | null = null;
let initPromise: Promise<boolean> | null = null;
let loadingStopped = false;
/** Gameplay state asked for by the game, applied once the SDK finishes initialising. */
let wantGameplay = false;
let lastMidgameAt = 0;
/** Set once the SDK refuses to load, so we stop retrying and stop logging. */
let disabledReason: string | null = null;

const adStartListeners: Array<() => void> = [];
const adEndListeners: Array<() => void> = [];

/** True when the CrazyGames SDK answered and is driving the game. */
export function sdkReady(): boolean {
  return sdk !== null;
}

/** Why the bridge is inert, for the QA overlay (`?perf=1`). */
export function sdkStatus(): string {
  if (sdk) return 'ready';
  if (disabledReason) return disabledReason;
  return initPromise ? 'initialising' : 'idle';
}

export function onAdStart(listener: () => void): void {
  adStartListeners.push(listener);
}
export function onAdEnd(listener: () => void): void {
  adEndListeners.push(listener);
}

function emit(list: Array<() => void>): void {
  for (const fn of list) {
    try {
      fn();
    } catch {
      /* a listener bug must never break the ad flow */
    }
  }
}

function record(call: string): void {
  if (typeof window !== 'undefined') (window.__cgCalls ??= []).push(call);
}

/** Fake SDK used by `?sdkstub=1` so the call order can be asserted without the portal. */
function makeStub(): CgSdk {
  return {
    init: async () => {
      record('init');
    },
    game: {
      gameplayStart: () => record('gameplayStart'),
      gameplayStop: () => record('gameplayStop'),
      happytime: () => record('happytime'),
      loadingStart: () => record('loadingStart'),
      loadingStop: () => record('loadingStop'),
      inviteLink: (params) => `stub://invite?${new URLSearchParams(params).toString()}`,
    },
    ad: {
      requestAd: (type, callbacks) => {
        record(`ad:${type}`);
        callbacks.adStarted?.();
        // A stub ad resolves immediately: the game must not hang waiting for a callback
        // that a real SDK would send later.
        setTimeout(() => callbacks.adFinished?.(), 30);
      },
    },
  };
}

function loadScript(src: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-cg-sdk="1"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('sdk script failed')));
      return;
    }
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.dataset.cgSdk = '1';
    const timer = window.setTimeout(() => reject(new Error('sdk script timed out')), timeoutMs);
    el.addEventListener('load', () => {
      window.clearTimeout(timer);
      resolve();
    });
    el.addEventListener('error', () => {
      window.clearTimeout(timer);
      reject(new Error('sdk script failed'));
    });
    document.head.appendChild(el);
  });
}

/**
 * Boots the bridge. Safe to call from render and from an effect: the work happens once, and a
 * failure leaves the game fully playable (it just never reports to the portal).
 */
export function initPortalSdk(): Promise<boolean> {
  if (initPromise) return initPromise;
  const portal = readPortal();
  if (portal.id !== 'crazygames') {
    disabledReason = 'not a crazygames build';
    initPromise = Promise.resolve(false);
    return initPromise;
  }
  const stub = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('sdkstub') === '1';
  initPromise = (async () => {
    try {
      if (stub) {
        window.CrazyGames = { SDK: makeStub() };
      } else {
        await loadScript(SDK_URL);
      }
      const candidate = window.CrazyGames?.SDK;
      if (!candidate) throw new Error('SDK missing after load');
      candidate.game.loadingStart();
      await candidate.init();
      sdk = candidate;
      // The boot race mounts before the script resolves, so replay the intent now.
      if (wantGameplay) {
        try {
          candidate.game.gameplayStart();
        } catch {
          /* ignore */
        }
      }
      return true;
    } catch (err) {
      const detail = err instanceof Error ? err.message : (() => {
        try { return JSON.stringify(err); } catch { return String(err); }
      })();
      disabledReason = `sdk unavailable: ${detail}`;
      return false;
    }
  })();
  return initPromise;
}

/** The portal's loading screen comes down the first time real gameplay starts. */
export function stopLoading(): void {
  if (!sdk || loadingStopped) return;
  loadingStopped = true;
  try {
    sdk.game.loadingStop();
  } catch {
    /* ignore */
  }
}

export function gameplayStart(): void {
  wantGameplay = true;
  stopLoading();
  if (!sdk) return;
  try {
    sdk.game.gameplayStart();
  } catch {
    /* ignore */
  }
}

export function gameplayStop(): void {
  wantGameplay = false;
  if (!sdk) return;
  try {
    sdk.game.gameplayStop();
  } catch {
    /* ignore */
  }
}

/** A moment worth celebrating; the portal uses these to tune its own session stats. */
export function happytime(): void {
  if (!sdk) return;
  try {
    sdk.game.happytime();
  } catch {
    /* ignore */
  }
}

/**
 * Requests an ad. Callers are responsible for picking the moment: between races, on the hub,
 * never while the player is driving. Resolves once the ad is over so the caller can resume.
 */
export function requestAd(type: AdType): Promise<AdResult> {
  return new Promise((resolve) => {
    if (!sdk?.ad) {
      resolve('unavailable');
      return;
    }
    let settled = false;
    const done = (result: AdResult) => {
      if (settled) return;
      settled = true;
      emit(adEndListeners);
      resolve(result);
    };
    try {
      sdk.ad.requestAd(type, {
        adStarted: () => emit(adStartListeners),
        adFinished: () => done('finished'),
        adError: () => done('error'),
      });
    } catch {
      done('error');
    }
  });
}

/**
 * Midgame ad between races, rate limited. Returns 'skipped' when the gap has not elapsed, which
 * is the common case: the player must never feel the game is charging them for every lap.
 */
export async function requestMidgameAd(now = Date.now()): Promise<AdResult | 'skipped'> {
  if (!sdk) return 'unavailable';
  if (now - lastMidgameAt < MIDGAME_MIN_GAP_MS) return 'skipped';
  lastMidgameAt = now;
  return requestAd('midgame');
}

// QA seam: `?sdkstub=1` (or __AR_DEBUG) exposes the bridge so ad flow and rate limits can be
// exercised from the console or a browser test without the portal around the game.
if (typeof window !== 'undefined') {
  const flag = new URLSearchParams(window.location.search);
  if (flag.get('sdkstub') === '1' || (window as unknown as { __AR_DEBUG?: boolean }).__AR_DEBUG) {
    (window as unknown as { __arSdk?: unknown }).__arSdk = {
      requestAd, requestMidgameAd, sdkReady, sdkStatus, gameplayStart, gameplayStop, happytime,
    };
  }
}

/** Test seam: forgets everything, including the rate-limit clock. */
export function resetPortalSdk(): void {
  sdk = null;
  initPromise = null;
  loadingStopped = false;
  lastMidgameAt = 0;
  disabledReason = null;
  wantGameplay = false;
  adStartListeners.length = 0;
  adEndListeners.length = 0;
}
