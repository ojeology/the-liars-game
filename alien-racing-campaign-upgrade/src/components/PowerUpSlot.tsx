import type { GameWorld, HudSnapshot } from '../game/GameWorld';
import type { PlayerPowerUp } from '../game/powerups/powerupTypes';

/** Vector icons for the two green-gate power-ups (original drawings). */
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

/**
 * Single-slot inventory and manual activation button.
 * Placed on the left side under the standings panel, clear of all steering buttons.
 */
export function PowerUpSlot({ hud, world }: { hud: HudSnapshot; world: GameWorld }) {
  const held = hud.heldPowerUp;
  const canUse = Boolean(held) && hud.phase === 'racing' && !hud.paused;

  // Show the currently running effect if nothing is stored right now.
  const effectName = hud.shieldActive ? 'Shield' : hud.voltSurgeActive ? 'Volt Surge' : null;
  const effectLeft = hud.shieldActive ? hud.shieldRemaining : hud.voltSurgeActive ? hud.voltSurgeRemaining : 0;
  const effectMax = hud.shieldActive ? hud.shieldDuration : hud.voltSurgeDuration;

  const border = held === 'plasmaShield' ? '#4cecff' : held === 'voltSurge' ? '#d7ff38' : 'rgba(255,255,255,0.35)';
  const label = held === 'plasmaShield' ? 'Plasma Shield' : held === 'voltSurge' ? 'Volt Surge' : 'Green Gate';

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
          hud.shieldActive ? <PowerUpIcon kind="plasmaShield" size={42} /> : <PowerUpIcon kind="voltSurge" size={42} />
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
                : 'from green gates'}
          </small>
        </span>
        {effectName && !held && (
          <span className="slot-bar"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, effectLeft / effectMax))})` }} /></span>
        )}
      </button>
      {hud.slotFullHint && <div className="slot-note full">Slot full — drive on</div>}
      {!hud.slotFullHint && hud.nearbyCoolingGate > 0 && !held && (
        <div className="slot-note">Gate recharge: {Math.ceil(hud.nearbyCoolingGate)}</div>
      )}
    </div>
  );
}
