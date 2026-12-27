import { formatTime, type HudSnapshot } from "../game/Game";
import { IconRestart, IconSoundOff, IconSoundOn } from "./Icons";

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "accent" | "record";
}

interface Props {
  hud: HudSnapshot;
  toast: Toast | null;
  onToggleMute: () => void;
  onRestart: () => void;
}

/** Racing HUD: lap counter, lap/last/best/total times, speed, nitro meter, toasts. */
export function Hud({ hud, toast, onToggleMute, onRestart }: Props) {
  if (hud.state === "menu") return null;
  const nitroPct = Math.round(hud.nitro * 100);
  const nitroState = hud.boosting
    ? "BOOST!"
    : hud.nitroReady
      ? "READY · TAP NITRO"
      : hud.drifting
        ? "CHARGING"
        : "HOLD DRIFT TO CHARGE";
  const fillClass = hud.boosting ? "boost" : hud.nitroReady ? "ready" : "";

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10"
      style={{
        padding:
          "calc(10px + env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) 0 calc(14px + env(safe-area-inset-left))",
      }}
    >
      <div className="panel hud-tl">
        <div className="flex items-baseline gap-2">
          <span className="hud-label">LAP</span>
          <span className="display hud-lap num">
            {hud.lap}
            <span className="hud-dim">/{hud.totalLaps}</span>
          </span>
        </div>
        <dl className="hud-rows">
          <div>
            <dt>TIME</dt>
            <dd>{formatTime(hud.lapTime)}</dd>
          </div>
          <div>
            <dt>LAST</dt>
            <dd>{formatTime(hud.lastLap)}</dd>
          </div>
          <div>
            <dt>BEST</dt>
            <dd className="hud-best">{formatTime(hud.bestLap)}</dd>
          </div>
          <div>
            <dt>TOTAL</dt>
            <dd>{formatTime(hud.raceTime)}</dd>
          </div>
        </dl>
      </div>

      <div className="absolute right-0 top-0 flex flex-col items-end gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleMute}
            aria-label={hud.muted ? "Unmute sound" : "Mute sound"}
          >
            {hud.muted ? <IconSoundOff /> : <IconSoundOn />}
          </button>
          <button type="button" className="icon-btn" onClick={onRestart} aria-label="Restart race">
            <IconRestart />
          </button>
        </div>
        <div className="panel hud-speed">
          <span className="display num">{hud.speedKmh}</span>
          <span className="hud-unit">km/h</span>
        </div>
      </div>

      {hud.wrongWay && <div className="warn display hud-warn">WRONG WAY</div>}

      {toast && (
        <div key={toast.id} className={`toast display toast--${toast.tone}`}>
          {toast.text}
        </div>
      )}

      <div
        className="absolute left-1/2 -translate-x-1/2"
        style={{ bottom: "calc(12px + env(safe-area-inset-bottom))", width: "min(320px, 36vw)" }}
      >
        <div className="mb-1 flex items-baseline justify-between">
          <span className="hud-label">NITRO</span>
          <span className={`hud-nitro-state ${hud.nitroReady || hud.boosting ? "is-ready" : ""}`}>{nitroState}</span>
        </div>
        <div className="nitro-bar">
          <div className={`nitro-fill ${fillClass}`} style={{ width: `${nitroPct}%` }} />
        </div>
      </div>
    </div>
  );
}
