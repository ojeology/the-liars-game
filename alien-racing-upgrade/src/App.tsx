import { useCallback, useEffect, useRef, useState } from "react";
import { Game, INITIAL_HUD, type GameEvent, type HudSnapshot } from "./game/Game";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Hud, type Toast } from "./components/Hud";
import { FatalPanel, Countdown, ResultsScreen, RotateNotice, StartScreen } from "./components/Screens";
import { TouchControls } from "./components/TouchControls";

function GameView() {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const toastId = useRef(0);
  const [game, setGame] = useState<Game | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [toast, setToast] = useState<Toast | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [fatal, setFatal] = useState<string | null>(null);
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let created: Game | null = null;
    try {
      created = new Game(host, setHud, (e: GameEvent) => {
        if (e.type === "toast") setToast({ id: ++toastId.current, text: e.text, tone: e.tone });
        else if (e.type === "recover") setFlashKey((k) => k + 1);
        else setFatal(e.message);
      });
      created.start();
      gameRef.current = created;
      setGame(created);
      // Opt-in handle for the automated browser check (scripts/browser-check.cjs). Inert without ?debug.
      if (new URLSearchParams(window.location.search).has("debug")) {
        (window as unknown as { __alienRacingDebug?: Game }).__alienRacingDebug = created;
      }
    } catch (err) {
      setFatal(err instanceof Error ? err.message : String(err));
    }
    return () => {
      created?.dispose();
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 1500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const start = useCallback(() => gameRef.current?.startRace(), []);
  const menu = useCallback(() => gameRef.current?.toMenu(), []);
  const toggleMute = useCallback(() => {
    const g = gameRef.current;
    if (g) g.setMuted(!g.audio.muted);
  }, []);

  const driving = hud.state === "countdown" || hud.state === "racing";

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: "var(--ink)" }}>
      <div ref={hostRef} className="absolute inset-0" style={{ touchAction: "none" }} />
      <div className={`boost-vignette ${hud.boosting ? "is-on" : ""}`} />

      {game && <Hud hud={hud} toast={toast} onToggleMute={toggleMute} onRestart={start} />}
      {game && driving && <TouchControls game={game} nitroReady={hud.nitroReady} />}

      {hud.state === "menu" && game && !fatal && (
        <StartScreen bestLap={hud.bestLap} touch={touch} onStart={start} />
      )}
      {hud.state === "countdown" && <Countdown value={hud.countdown} />}
      {hud.state === "finished" && (
        <ResultsScreen
          total={hud.raceTime}
          lapTimes={hud.lapTimes}
          bestLap={hud.bestLap}
          newRecord={hud.newRecord}
          onRestart={start}
          onMenu={menu}
        />
      )}

      {flashKey > 0 && <div key={flashKey} className="flash" />}
      <RotateNotice />
      {fatal && <FatalPanel message={fatal} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameView />
    </ErrorBoundary>
  );
}
