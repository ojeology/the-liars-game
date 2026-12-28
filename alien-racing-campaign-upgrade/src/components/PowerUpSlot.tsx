import type { GameWorld, HudSnapshot } from '../game/GameWorld';
import { powerUpName, type PlayerPowerUp } from '../game/powerups/powerupTypes';

const SLOT_BORDERS: Record<PlayerPowerUp, string> = {
  energyBlast: '#ffa02e',
  pulseMine: '#ff4054',
  plasmaShield: '#4cecff',
  voltSurge: '#d7ff38',
  doubleStrike: '#ff7a1f',
  nitro: '#ffb02e',
  gravityFlip: '#b28cff',
  shrinkRay: '#ff6bd9',
  alienEgg: '#b6ff3b',
  pocketBlackHole: '#9d6bff',
  cloneDecoys: '#2de2e6',
  bodySwap: '#ffd23f',
  ufoAbduction: '#7dff8a',
};

/** Vector icons for the five beginner power-ups (original drawings). */
export function PowerUpIcon({ kind, size = 44 }: { kind: PlayerPowerUp; size?: number }) {
  if (kind === 'plasmaShield') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id="shg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8efaff" />
            <stop offset="1" stopColor="#22b4ff" />
          </linearGradient>
        </defs>
        <path d="M24 3 42 10v13c0 11-8 19-18 23C14 42 6 34 6 23V10L24 3z" fill="url(#shg)" stroke="#d8ffff" strokeWidth="2.5" />
        <path d="M24 11l12 4.5v8c0 7-5 12.5-12 15.5-7-3-12-8.5-12-15.5v-8L24 11z" fill="none" stroke="#0c4a7a" strokeWidth="2.6" />
        <path d="M17 23l5 5 10-11" fill="none" stroke="#08364f" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'energyBlast') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <circle cx="24" cy="24" r="10" fill="#ffb36b" stroke="#ff8a1f" strokeWidth="2.5" />
        <circle cx="24" cy="24" r="4.5" fill="#fff1c9" />
        <path d="M24 3v8M24 37v8M3 24h8M37 24h8M9 9l6 6M33 33l6 6M39 9l-6 6M15 33l-6 6" stroke="#ffa02e" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'nitro') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <rect x="15" y="7" width="18" height="34" rx="5" fill="#ff7a1f" stroke="#7a2d00" strokeWidth="2" />
        <rect x="15" y="13" width="18" height="8" fill="#ffffff" />
        <rect x="21" y="3" width="6" height="5" rx="1.5" fill="#2a2148" />
        <path d="M27 20 L19 30 h5 L21 38 L31 27 h-5 Z" fill="#ffb02e" stroke="#7a2d00" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'doubleStrike') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M8 34 L30 12" stroke="#8f97ad" strokeWidth="7" strokeLinecap="round" />
        <path d="M30 12 L40 6 L38 16 Z" fill="#ff7a1f" stroke="#ffd23f" strokeWidth="1.6" />
        <path d="M10 16 l4 4 M16 10 l4 4 M6 26 l5 2" stroke="#ffd23f" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="36" cy="32" r="5" fill="#ffb36b" stroke="#ff7a1f" strokeWidth="2" />
        <path d="M40 36 l5 5 M31 37 l-3 5" stroke="#ff7a1f" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M14 38 h10 M19 33 v7" stroke="#8f97ad" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'pulseMine') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <circle cx="24" cy="27" r="18" fill="none" stroke="#ff4054" strokeWidth="2.6" strokeDasharray="5 4" />
        <polygon points="24,10 34,15 38,26 31,36 17,36 10,26 14,15" fill="#2a1245" stroke="#c4b2ff" strokeWidth="2.2" />
        <circle cx="24" cy="25" r="8" fill="#ff2a3c" />
        <circle cx="24" cy="25" r="3.6" fill="#ffb36b" />
        <path d="M24 3v7M10 7l5 6M38 7l-5 6" stroke="#ff4054" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'gravityFlip') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M24 42 V18 M15 26 L24 15 L33 26" fill="none" stroke="#b28cff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8 38 q8 -5 16 0 q8 5 16 0" fill="none" stroke="#2de2e6" strokeWidth="3" strokeLinecap="round" />
        <circle cx="10" cy="12" r="3" fill="#b28cff" /><circle cx="38" cy="10" r="3" fill="#2de2e6" />
      </svg>
    );
  }
  if (kind === 'shrinkRay') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M6 30 L26 18 L22 30 L30 24 L34 34 L14 40 Z" fill="#3a2d5e" stroke="#ff6bd9" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M33 12 l3 6 M40 8 l1 7 M28 6 l5 4" stroke="#ff6bd9" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M38 22 v8 M34.5 26.5 h7" stroke="#ffd23f" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'alienEgg') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M24 4 C33 12 38 22 38 31 a14 13 0 1 1 -28 0 C10 22 15 12 24 4 Z" fill="#d8ffd0" stroke="#b6ff3b" strokeWidth="2.4" />
        <circle cx="18" cy="26" r="3" fill="#7ed957" /><circle cx="29" cy="33" r="3.6" fill="#7ed957" /><circle cx="31" cy="20" r="2.2" fill="#7ed957" />
        <path d="M15 18 l4 3 l4 -4 l4 3 l4 -3" fill="none" stroke="#3a7a2a" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'pocketBlackHole') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <circle cx="24" cy="24" r="9" fill="#050208" stroke="#9d6bff" strokeWidth="2.4" />
        <ellipse cx="24" cy="24" rx="19" ry="6.5" fill="none" stroke="#c86bff" strokeWidth="3" transform="rotate(-18 24 24)" />
        <ellipse cx="24" cy="24" rx="14" ry="4.5" fill="none" stroke="#2de2e6" strokeWidth="2" transform="rotate(-18 24 24)" />
      </svg>
    );
  }
  if (kind === 'cloneDecoys') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        {[7, 19, 31].map((x, i) => (
          <g key={x}>
            <rect x={x} y="22" width="11" height="7" rx="2" fill={i === 1 ? '#2de2e6' : '#5a6b8a'} stroke="#d8ffff" strokeWidth="1.4" />
            <circle cx={x + 2.5} cy="32" r="2.4" fill="#14142a" stroke="#d8ffff" strokeWidth="1.2" />
            <circle cx={x + 8.5} cy="32" r="2.4" fill="#14142a" stroke="#d8ffff" strokeWidth="1.2" />
            <rect x={x + 3.5} y="16" width="5" height="6" rx="1.5" fill={i === 1 ? '#2de2e6' : '#8a97ad'} />
          </g>
        ))}
      </svg>
    );
  }
  if (kind === 'bodySwap') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M12 18 a13 13 0 0 1 22 -6" fill="none" stroke="#ffd23f" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M36 30 a13 13 0 0 1 -22 6" fill="none" stroke="#2de2e6" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M34 6 v8 h-8 M14 42 v-8 h8" fill="none" stroke="#ffd23f" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="16" cy="24" r="3" fill="#ffd23f" /><circle cx="32" cy="24" r="3" fill="#2de2e6" />
      </svg>
    );
  }
  if (kind === 'ufoAbduction') {
    return (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <path d="M24 8 a6 5 0 0 1 6 5 h-12 a6 5 0 0 1 6 -5 Z" fill="#7dff8a" />
        <ellipse cx="24" cy="18" rx="16" ry="4.6" fill="#3a2d5e" stroke="#7dff8a" strokeWidth="2" />
        <path d="M18 22 L30 22 L34 40 L14 40 Z" fill="#7dff8a" opacity="0.35" />
        <path d="M24 26 v8 M20 30.5 h8" stroke="#d8ffe0" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="#123c3f" stroke="#7dff8a" strokeWidth="2.5" />
      <path d="M27 5 12 26h11l-4 17 16-22H24l3-16z" fill="#d7ff38" stroke="#3ea000" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Icon used for Pulse Mine on the victory unlock card. */
export function PulseMineIcon({ size = 64 }: { size?: number }) {
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} aria-hidden="true">
      <circle cx="40" cy="44" r="32" fill="none" stroke="#ff4054" strokeWidth="3" strokeDasharray="7 5" />
      <polygon points="40,20 58,28 64,46 52,62 28,62 16,46 22,28" fill="#2a1245" stroke="#c4b2ff" strokeWidth="2.5" />
      <circle cx="40" cy="44" r="15" fill="#ff2a3c" />
      <circle cx="40" cy="44" r="8" fill="#ffb36b" />
      <path d="M40 10v10M18 18l7 8M62 18l-7 8" stroke="#ff4054" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** Earth Shockwave radiating-rings icon (hero-exclusive ability). */
export function ShockwaveIcon({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <circle cx="24" cy="24" r="4" fill="#fff3c4" />
      <circle cx="24" cy="24" r="10" fill="none" stroke="#ffd23f" strokeWidth="3" />
      <circle cx="24" cy="24" r="17" fill="none" stroke="#2de2e6" strokeWidth="2.6" strokeDasharray="6 5" />
      <path d="M24 2v6M24 40v6M2 24h6M40 24h6" stroke="#ffd23f" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** EMP Nova crackling-burst icon (robot-exclusive ability). */
export function EmpNovaIcon({ size = 34 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <path d="M27 3 12 27h11l-4 18 17-26H24l3-16z" fill="#b28cff" stroke="#59f3ff" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M6 10l5 3M42 9l-5 4M7 38l6-2M41 39l-6-3" stroke="#d3b8ff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Single-slot inventory and manual activation button for the four ordinary
 * beginner power-ups, PLUS the separate Earth Shockwave button underneath.
 * The shockwave button is fully independent: it never reads or writes the slot.
 * Placed on the left side under the standings panel, clear of steering buttons.
 */
export function PowerUpSlot({ hud, world }: { hud: HudSnapshot; world: GameWorld }) {
  const held = hud.heldPowerUp;
  const canUse = Boolean(held) && hud.phase === 'racing' && !hud.paused;

  // Show the currently running effect / sequence if nothing is stored right now.
  const effectName = hud.doubleStrikeActive
    ? 'Double Strike!'
    : hud.deployingMine
      ? 'Planting mine…'
      : hud.shieldActive
        ? 'Shield'
        : hud.voltSurgeActive
          ? 'Volt Surge'
          : null;
  const effectLeft = hud.shieldActive ? hud.shieldRemaining : hud.voltSurgeActive ? hud.voltSurgeRemaining : 0;
  const effectMax = hud.shieldActive ? hud.shieldDuration : hud.voltSurgeDuration;

  const border = held ? SLOT_BORDERS[held] : 'rgba(255,255,255,0.35)';
  const label = held ? powerUpName(held) : 'Green Gate';

  const shockReady = hud.shockwaveReady && hud.phase === 'racing' && !hud.paused;
  const empReady = hud.empNovaReady && hud.phase === 'racing' && !hud.paused;
  // Exactly one signature button per character: Earth Shockwave (Marcus) or EMP Nova (R0-Z1K).
  const sigKind = hud.shockwaveAvailable ? 'shockwave' : hud.empNovaAvailable ? 'emp' : null;

  return (
    <div className="powerup-slot-wrap" data-held={held ?? 'none'} data-shield={hud.shieldActive} data-volt={hud.voltSurgeActive}>
      <button
        type="button"
        className="powerup-slot"
        aria-label={held ? `Activate ${label}` : 'Power-up slot empty'}
        aria-disabled={!canUse}
        onPointerDown={(e) => { e.preventDefault(); if (canUse) world.activatePowerUp(); }}
        style={{ borderColor: border }}
      >
        {held ? (
          <PowerUpIcon kind={held} size={42} />
        ) : effectName ? (
          hud.doubleStrikeActive ? (
            <PowerUpIcon kind="doubleStrike" size={42} />
          ) : hud.deployingMine ? (
            <PowerUpIcon kind="pulseMine" size={42} />
          ) : hud.shieldActive ? (
            <PowerUpIcon kind="plasmaShield" size={42} />
          ) : (
            <PowerUpIcon kind="voltSurge" size={42} />
          )
        ) : (
          <span className="slot-gate-dot" />
        )}
        <span className="slot-text">
          <b>{held ? label : effectName ?? 'Collect'}</b>
          <small>
            {held
              ? 'TAP TO USE'
              : effectName
                ? `${effectLeft.toFixed(1)}s`
                : hud.powerPoolSize >= 2 ? `${hud.powerPoolSize} powers in gates` : 'from green gates'}
          </small>
        </span>
        {effectName && !held && (
          <span className="slot-bar"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, effectLeft / effectMax))})` }} /></span>
        )}
      </button>
      {sigKind === 'shockwave' && (
        <button
          type="button"
          className="shockwave-btn"
          aria-label={hud.shockwaveUsed ? 'Earth Shockwave used this race' : 'Activate Earth Shockwave (once per race)'}
          aria-disabled={!shockReady}
          data-state={hud.shockwaveUsed ? 'used' : 'ready'}
          onPointerDown={(e) => { e.preventDefault(); if (shockReady) world.activateShockwave(); else if (hud.training) world.resetTrainingSpecial(); }}
        >
          <ShockwaveIcon size={30} />
          <span className="slot-text">
            <b>Earth Shockwave</b>
            <small>{hud.shockwaveUsed ? (hud.training ? 'TAP TO RE-ARM' : 'USED THIS RACE') : 'ONCE PER RACE · TAP'}</small>
          </span>
        </button>
      )}
      {sigKind === 'emp' && (
        <button
          type="button"
          className="shockwave-btn emp-btn"
          aria-label={hud.empNovaUsed ? 'EMP Nova used this race' : 'Activate EMP Nova (once per race)'}
          aria-disabled={!empReady}
          data-state={hud.empNovaUsed ? 'used' : 'ready'}
          onPointerDown={(e) => { e.preventDefault(); if (empReady) world.activateEmpNova(); else if (hud.training) world.resetTrainingSpecial(); }}
        >
          <EmpNovaIcon size={30} />
          <span className="slot-text">
            <b>EMP Nova</b>
            <small>{hud.empNovaUsed ? (hud.training ? 'TAP TO RE-ARM' : 'USED THIS RACE') : 'ONCE PER RACE · TAP'}</small>
          </span>
        </button>
      )}
      {hud.slotFullHint && <div className="slot-note full">Slot full — drive on</div>}
      {!hud.slotFullHint && hud.nearbyCoolingGate > 0 && !held && (
        <div className="slot-note">Gate recharge: {Math.ceil(hud.nearbyCoolingGate)}</div>
      )}
    </div>
  );
}
