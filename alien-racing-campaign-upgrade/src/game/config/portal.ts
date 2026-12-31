/**
 * Portal boot configuration.
 *
 * The same build ships to three places:
 *   - our own site  (no `?portal=` argument)  -> landing page, custom fullscreen, outgoing links
 *   - CrazyGames    (`?portal=crazygames`)     -> straight into gameplay, no fullscreen button, no outbound links
 *   - Poki          (`?portal=poki`)           -> same rules (Poki also forbids outgoing links and its own fullscreen)
 *
 * `?portal=local` is the QA switch: it runs the portal layout against a local file so the
 * submission build can be checked without the portal iframe around it.
 *
 * Everything here is pure so it can be unit-tested without a DOM.
 */

export type PortalId = 'none' | 'local' | 'poki' | 'crazygames';

export interface PortalConfig {
  id: PortalId;
  /** Served inside a portal iframe: portal rules apply (fullscreen button, links, boot path). */
  isPortal: boolean;
  /** Boot straight into the next unraced campaign race instead of the landing page. */
  autoStart: boolean;
  /** Show our own fullscreen button. Both portals forbid a custom fullscreen control. */
  showFullscreen: boolean;
  /** Show links that leave the game (site build only). */
  showExternalLinks: boolean;
  /** Letterbox the stage to 16:9 (portal iframes are not always 16:9). */
  letterbox: boolean;
}

const PORTAL_IDS: PortalId[] = ['none', 'local', 'poki', 'crazygames'];

export interface ParseOptions {
  /** `?autostart=0` keeps the portal layout but lands on the campaign hub (QA / deep links). */
  autostart?: string | null;
}

/**
 * Reads a portal id out of a query string. Unknown values fall back to `none` rather than
 * throwing: a typo in an embed URL must never leave the player on a black screen.
 */
export function parsePortal(search: string, options: ParseOptions = {}): PortalConfig {
  const params = new URLSearchParams(search);
  // Query keys are case-sensitive to URLSearchParams but not to a human editing an embed URL,
  // so `?PORTAL=crazygames` is read as `?portal=crazygames`.
  const get = (key: string): string | null => {
    const direct = params.get(key);
    if (direct !== null) return direct;
    for (const [k, v] of params.entries()) if (k.toLowerCase() === key) return v;
    return null;
  };
  const raw = (get('portal') ?? '').trim().toLowerCase();
  const id: PortalId = (PORTAL_IDS as string[]).includes(raw) ? (raw as PortalId) : 'none';
  const isPortal = id === 'poki' || id === 'crazygames' || id === 'local';
  const autoParam = options.autostart ?? get('autostart');
  const autoStart = isPortal && autoParam !== '0';
  return {
    id,
    isPortal,
    autoStart,
    // Our own build keeps the fullscreen button; every portal build loses it.
    showFullscreen: !isPortal,
    showExternalLinks: !isPortal,
    letterbox: isPortal,
  };
}

let cached: PortalConfig | null = null;

/** The portal config for the current page. Safe to call from render. */
export function readPortal(): PortalConfig {
  if (cached) return cached;
  const search = typeof window !== 'undefined' && window.location ? window.location.search : '';
  cached = parsePortal(search);
  return cached;
}

/** Test seam: drops the memoised value. */
export function resetPortalCache(): void {
  cached = null;
}
