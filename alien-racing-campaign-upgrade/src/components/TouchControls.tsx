import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { GameWorld } from '../game/GameWorld';
import type { ButtonName } from '../game/input/inputController';

type Tone = 'steer' | 'drift' | 'brake';

const TONES: Record<Tone, { bg: string; ring: string; glow: string }> = {
  steer: {
    bg: 'linear-gradient(160deg, rgba(45,226,230,0.62), rgba(35,120,190,0.72))',
    ring: 'rgba(190,250,255,0.95)',
    glow: 'rgba(45,226,230,0.55)',
  },
  drift: {
    bg: 'linear-gradient(160deg, rgba(255,62,165,0.78), rgba(140,30,150,0.8))',
    ring: 'rgba(255,190,230,0.95)',
    glow: 'rgba(255,62,165,0.55)',
  },
  brake: {
    bg: 'linear-gradient(160deg, rgba(255,190,40,0.82), rgba(230,90,40,0.85))',
    ring: 'rgba(255,240,180,0.95)',
    glow: 'rgba(255,190,40,0.5)',
  },
};

interface TouchButtonProps {
  label: React.ReactNode;
  sublabel?: string;
  name?: ButtonName;
  world?: GameWorld;
  tone: Tone;
  ariaLabel: string;
  size: string;
  disabled?: boolean;
  onTap?: () => void;
}

/**
 * A large touch button. Several pointers can hold the same button; it only releases
 * once every pointer on it has lifted. Different buttons can be held together, so the
 * player can steer with the left thumb while drifting or boosting with the right.
 */
function TouchButton({ label, sublabel, name, world, tone, ariaLabel, size, disabled, onTap }: TouchButtonProps) {
  const pointers = useRef(new Set<number>());
  const [pressed, setPressed] = useState(false);
  const colors = TONES[tone];

  const press = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    pointers.current.add(e.pointerId);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture is best-effort; pointer events still arrive on the element.
    }
    if (!pressed) setPressed(true);
    if (name && world) world.setButton(name, true);
  };

  const release = (e: ReactPointerEvent<HTMLButtonElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) {
      setPressed(false);
      if (name && world) world.setButton(name, false);
    }
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-disabled={disabled}
      onPointerDown={press}
      onPointerUp={(e) => {
        if (onTap && pointers.current.size > 0 && !disabled) onTap();
        release(e);
      }}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className="flex select-none flex-col items-center justify-center rounded-full font-black text-white backdrop-blur-sm transition-transform duration-75 disabled:opacity-40"
      style={{
        width: size,
        height: size,
        background: colors.bg,
        border: `3px solid ${colors.ring}`,
        boxShadow: pressed
          ? `0 0 30px 8px ${colors.glow}, inset 0 0 22px rgba(255,255,255,0.4)`
          : `0 0 16px 3px ${colors.glow}, inset 0 0 0 2px rgba(255,255,255,0.08)`,
        transform: pressed ? 'scale(0.93)' : 'scale(1)',
        touchAction: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        userSelect: 'none',
        filter: disabled ? 'grayscale(0.9)' : undefined,
        transition: 'transform 75ms ease-out, box-shadow 75ms ease-out, opacity 200ms ease',
      }}
    >
      {label}
      {sublabel && <span className="mt-0.5 text-[0.5em] font-bold tracking-wider opacity-85">{sublabel}</span>}
    </button>
  );
}

/**
 * Two-handed steering layout (unchanged from the existing game):
 *   LEFT THUMB: big left arrow in the bottom-left corner.
 *   RIGHT THUMB: big right arrow in the bottom-right corner, DRIFT and BRAKE above it.
 * The power-up activation button lives in the HUD's dedicated slot area, away from steering.
 */
export function TouchControls({ world }: { world: GameWorld }) {
  const BIG = 'clamp(88px, 26vh, 150px)';
  const SMALL = 'clamp(62px, 17vh, 100px)';

  return (
    <>
      <div className="pointer-events-none absolute bottom-[max(12px,env(safe-area-inset-bottom))] left-[max(14px,env(safe-area-inset-left))]">
        <div className="pointer-events-auto">
          <TouchButton name="left" label={<span style={{ fontSize: 'clamp(34px, 11vh, 64px)', lineHeight: 1 }}>◀</span>} tone="steer" world={world} ariaLabel="Steer left" size={BIG} />
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-[max(12px,env(safe-area-inset-bottom))] right-[max(14px,env(safe-area-inset-right))] flex flex-col items-end gap-3">
        <div className="pointer-events-auto flex items-end gap-3">
          <TouchButton name="brake" label="BRAKE" tone="brake" world={world} ariaLabel="Brake" size={SMALL} />
          <TouchButton name="drift" label="DRIFT" tone="drift" world={world} ariaLabel="Drift" size={SMALL} />
        </div>
        <div className="pointer-events-auto">
          <TouchButton name="right" label={<span style={{ fontSize: 'clamp(34px, 11vh, 64px)', lineHeight: 1 }}>▶</span>} tone="steer" world={world} ariaLabel="Steer right" size={BIG} />
        </div>
      </div>
    </>
  );
}
