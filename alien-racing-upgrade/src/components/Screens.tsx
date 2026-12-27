import { formatTime } from "../game/Game";
import { IconFlag, IconRestart, IconRotate, IconTrophy } from "./Icons";

interface StartProps {
  bestLap: number | null;
  touch: boolean;
  onStart: () => void;
}

const TOUCH_CONTROLS: [string, string][] = [
  ["LEFT · RIGHT", "Steer"],
  ["DRIFT", "Hold while steering"],
  ["NITRO", "Tap when the meter is lit"],
  ["BRAKE", "Slow down / reverse"],
];

const KEY_CONTROLS: [string, string][] = [
  ["← → or A D", "Steer"],
  ["SHIFT or SPACE", "Hold to drift"],
  ["↑ W or ENTER", "Fire nitro"],
  ["↓ or S", "Brake / reverse"],
];

export function StartScreen({ bestLap, touch, onStart }: StartProps) {
  const controls = touch ? TOUCH_CONTROLS : KEY_CONTROLS;
  return (
    <div className="start-screen absolute inset-0 z-30 flex items-center">
      <div className="flex flex-col items-start" style={{ paddingLeft: "clamp(20px, 6vw, 88px)", maxWidth: 560 }}>
        <div className="rise" style={{ color: "var(--orange)", fontSize: 14, fontWeight: 700, letterSpacing: "0.18em" }}>
          LEVEL 1 · PLANET VELORA
        </div>
        <h1 className="display title rise rise-delay mt-2">
          <span>Alien</span>
          <br />
          <span className="title-orange">Racing</span>
        </h1>
        <div
          className="rise mt-3"
          style={{ width: 120, height: 6, borderRadius: 3, background: "var(--lime)" }}
        />
        <p className="rise rise-delay mt-3" style={{ fontSize: "clamp(15px, 3.6vh, 19px)", color: "var(--cream)" }}>
          Velora Springs Circuit · 3 laps · Drift to charge nitro
        </p>

        <div className="rise mt-4 flex flex-wrap" style={{ gap: 8 }}>
          <span
            style={{
              padding: "5px 12px",
              borderRadius: 999,
              background: "rgba(246,239,224,0.12)",
              border: "1px solid rgba(246,239,224,0.5)",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            DRIVER · ZIB
          </span>
          <span
            style={{
              padding: "5px 12px",
              borderRadius: 999,
              background: "rgba(246,239,224,0.12)",
              border: "1px solid rgba(246,239,224,0.5)",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            KART · VELORA MK.I
          </span>
          {bestLap !== null && (
            <span
              className="num"
              style={{
                padding: "5px 12px",
                borderRadius: 999,
                background: "var(--lime)",
                color: "var(--ink)",
                fontSize: 13,
                fontWeight: 900,
              }}
            >
              BEST LAP {formatTime(bestLap)}
            </span>
          )}
        </div>

        <button type="button" className="cta rise rise-delay mt-5" onClick={onStart}>
          <IconFlag />
          Start race
        </button>

        <div className="rise rise-delay mt-4 grid grid-cols-2" style={{ gap: "6px 22px" }}>
          {controls.map(([key, text]) => (
            <div key={key} className="flex items-center gap-2" style={{ fontSize: 13, color: "var(--cream-dim)" }}>
              <span className="key">{key}</span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Countdown({ value }: { value: number }) {
  const n = Math.ceil(value);
  if (n < 1 || n > 3) return null;
  return (
    <div key={n} className="count display num" aria-live="assertive">
      {n}
    </div>
  );
}

interface ResultsProps {
  total: number;
  lapTimes: number[];
  bestLap: number | null;
  newRecord: boolean;
  onRestart: () => void;
  onMenu: () => void;
}

export function ResultsScreen({ total, lapTimes, bestLap, newRecord, onRestart, onMenu }: ResultsProps) {
  const best = lapTimes.length ? Math.min(...lapTimes) : null;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ padding: 16 }}>
      <div className="results-panel rise" style={{ width: "min(440px, 92vw)", padding: "20px 28px 24px", color: "var(--cream)" }}>
        <div style={{ color: "var(--orange)", fontSize: 14, fontWeight: 700, letterSpacing: "0.18em" }}>RACE COMPLETE</div>
        <div className="display" style={{ fontSize: "clamp(36px, 9vh, 56px)", marginTop: 4 }}>
          Finish!
        </div>
        <div className="mt-3 flex items-baseline gap-3">
          <span className="hud-label">TOTAL TIME</span>
          <span className="display num" style={{ fontSize: "clamp(28px, 7vh, 40px)" }}>
            {formatTime(total)}
          </span>
        </div>

        <div className="mt-3 grid" style={{ gap: 6 }}>
          {lapTimes.map((t, i) => (
            <div key={i} className="flex items-center justify-between" style={{ fontSize: 16 }}>
              <span className="hud-label">LAP {i + 1}</span>
              <span className="num" style={{ fontWeight: 700, color: t === best ? "var(--lime)" : "var(--cream)" }}>
                {formatTime(t)}
              </span>
            </div>
          ))}
        </div>

        <div
          className="mt-3 flex items-center justify-between"
          style={{
            padding: "8px 12px",
            borderRadius: 10,
            background: "rgba(155,214,59,0.14)",
            border: "1px solid rgba(155,214,59,0.6)",
          }}
        >
          <span className="flex items-center gap-2" style={{ fontSize: 14, fontWeight: 700 }}>
            <IconTrophy /> BEST LAP
          </span>
          <span className="num" style={{ fontSize: 16, fontWeight: 900, color: "var(--lime)" }}>
            {formatTime(bestLap)}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between" style={{ fontSize: 13, minHeight: 18, color: "var(--cream-dim)" }}>
          <span>{newRecord ? "New track record!" : bestLap !== null ? "Track record stands." : ""}</span>
          <span>3 laps · checkpoint verified</span>
        </div>

        <div className="mt-4 flex flex-wrap items-center" style={{ gap: 12 }}>
          <button type="button" className="cta" onClick={onRestart}>
            <IconRestart />
            Race again
          </button>
          <button type="button" className="cta cta-secondary" onClick={onMenu}>
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}

export function RotateNotice() {
  return (
    <div
      className="rotate-notice absolute inset-0 z-40 flex-col items-center justify-center gap-3"
      style={{ background: "var(--ink)", color: "var(--cream)", textAlign: "center" }}
    >
      <IconRotate />
      <div className="display" style={{ fontSize: 28 }}>Rotate your phone</div>
      <div style={{ color: "var(--cream-dim)", fontSize: 15 }}>Alien Racing is played in landscape.</div>
    </div>
  );
}

export function FatalPanel({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center" style={{ background: "var(--ink)", padding: 24 }}>
      <div className="results-panel rise" style={{ maxWidth: 440, padding: "24px 28px", color: "var(--cream)" }}>
        <div style={{ color: "var(--coral)", fontSize: 14, fontWeight: 700, letterSpacing: "0.18em" }}>SOMETHING WENT WRONG</div>
        <p className="mt-3" style={{ fontSize: 16, lineHeight: 1.5 }}>
          The game could not run on this device or browser. It needs WebGL and a recent Chrome, Firefox or Safari.
        </p>
        <p className="mt-2 num" style={{ fontSize: 13, color: "var(--cream-dim)", wordBreak: "break-word" }}>
          {message}
        </p>
        <button type="button" className="cta mt-4" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    </div>
  );
}
