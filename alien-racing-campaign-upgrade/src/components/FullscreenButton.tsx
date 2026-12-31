import { useCallback, useEffect, useState } from 'react';
import { readPortal } from '../game/config/portal';

/**
 * Fullscreen support.
 *
 * Every arcade racer is played full screen, so the game asks for one click and remembers it.
 * Browser reality (tested, not assumed):
 *  - Chrome / Edge / Firefox desktop and Android: the Fullscreen API works on any element.
 *  - Safari on macOS: works (webkit-prefixed on old versions).
 *  - Safari on iPhone: there is no element fullscreen at all, so the button explains the
 *    real way to get full screen there (Share → Add to Home Screen) instead of doing nothing.
 *  - Fullscreen can only be entered from a user gesture, so this is always a real button.
 */

type WebkitDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebkitEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function fullscreenElement(): Element | null {
  const doc = document as WebkitDoc;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/** True when this browser can put an element full screen at all. */
export function canGoFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as WebkitEl;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

export interface FullscreenApi {
  /** The browser can enter fullscreen (false on iPhone Safari). */
  supported: boolean;
  /** Fullscreen is active right now. */
  active: boolean;
  /** Enter or leave fullscreen. Returns the new state. */
  toggle: () => Promise<boolean>;
  /** Shown to the player when the browser refuses or has no fullscreen at all. */
  hint: string | null;
}

export function useFullscreen(): FullscreenApi {
  const [supported] = useState(() => canGoFullscreen());
  const [active, setActive] = useState(() => fullscreenElement() !== null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setActive(fullscreenElement() !== null);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 4800);
    return () => clearTimeout(t);
  }, [hint]);

  const toggle = useCallback(async () => {
    const doc = document as WebkitDoc;
    const el = document.documentElement as WebkitEl;
    if (fullscreenElement()) {
      try {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } catch { /* the browser already left fullscreen */ }
      setActive(false);
      return false;
    }
    // Landscape is the way the game is built; ask for it where the browser allows it.
    const orientation = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
    try {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      else {
        setHint('iPhone/iPad Safari: Share → Add to Home Screen gives full screen.');
        return false;
      }
      try { await orientation?.lock?.('landscape'); } catch { /* orientation lock is optional */ }
      setActive(true);
      return true;
    } catch {
      setHint('This browser blocked full screen — tap the fullscreen icon in your browser bar.');
      setActive(false);
      return false;
    }
  }, []);

  return { supported, active, toggle, hint };
}

interface Props {
  /** Extra class for placement in different screens. */
  className?: string;
  /** 'F' key toggles fullscreen wherever the button is mounted. */
  hotkey?: boolean;
  /** Compact icon-only button (HUD) vs the labelled button (hub). */
  compact?: boolean;
}

/** The one fullscreen control. Place it once per screen. */
export function FullscreenButton({ className = '', hotkey = true, compact = false }: Props) {
  const fs = useFullscreen();
  // Both portals forbid a custom fullscreen control (CrazyGames rejects the build over it, and
  // the Poki player supplies its own). Our own site build keeps it.
  const allowed = readPortal().showFullscreen;

  useEffect(() => {
    if (!hotkey || !allowed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'f' && e.key !== 'F') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      e.preventDefault();
      void fs.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fs, hotkey]);

  if (!allowed) return null;

  return (
    <>
      <button
        type="button"
        className={`fs-btn ${compact ? 'is-compact' : ''} ${className}`}
        onClick={() => void fs.toggle()}
        aria-pressed={fs.active}
        aria-label={fs.active ? 'Exit full screen (F)' : 'Enter full screen (F)'}
        title={fs.active ? 'Exit full screen (F)' : 'Full screen (F)'}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          {fs.active ? (
            <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          ) : (
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          )}
        </svg>
        {!compact && <span>{fs.active ? 'Exit full screen' : 'Full screen'}</span>}
      </button>
      {fs.hint && <div className="fs-hint" role="status">{fs.hint}</div>}
    </>
  );
}
