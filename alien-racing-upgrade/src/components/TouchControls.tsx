import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { Game } from "../game/Game";
import type { TouchAction } from "../game/input";
import { IconBrake, IconChevronLeft, IconChevronRight, IconDrift, IconNitro } from "./Icons";

interface ButtonProps {
  className: string;
  label: string;
  icon: ReactNode;
  game: Game | null;
  /** Touch action to hold; null means the button is a nitro tap. */
  action: TouchAction | null;
  ready?: boolean;
}

/** Large multi-touch button: each finger is its own pointer, so steer + drift can be held together. */
function TouchButton({ className, label, icon, game, action, ready = false }: ButtonProps) {
  const [down, setDown] = useState(false);
  const press = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture unsupported: release still fires on pointerup */
    }
    setDown(true);
    if (action) game?.input.setTouch(action, true);
    else game?.input.pressNitro();
  };
  const release = () => {
    setDown(false);
    if (action) game?.input.setTouch(action, false);
  };
  return (
    <button
      type="button"
      aria-label={label}
      className={`${className} touch-btn ${down ? "is-down" : ""} ${ready ? "ready" : ""}`}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {icon}
      <span className="touch-btn__label">{label}</span>
    </button>
  );
}

export function TouchControls({ game, nitroReady }: { game: Game | null; nitroReady: boolean }) {
  return (
    <div className="touch-layer">
      <div className="steer-group">
        <TouchButton className="btn-steer" label="LEFT" icon={<IconChevronLeft />} game={game} action="left" />
        <TouchButton className="btn-steer" label="RIGHT" icon={<IconChevronRight />} game={game} action="right" />
      </div>
      <div className="right-cluster">
        <TouchButton className="btn-brake" label="BRAKE" icon={<IconBrake />} game={game} action="brake" />
        <TouchButton
          className="btn-nitro"
          label="NITRO"
          icon={<IconNitro />}
          game={game}
          action={null}
          ready={nitroReady}
        />
        <TouchButton className="btn-drift" label="DRIFT" icon={<IconDrift />} game={game} action="drift" />
      </div>
    </div>
  );
}
