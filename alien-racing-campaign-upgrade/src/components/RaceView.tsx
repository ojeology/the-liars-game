import { useCallback, useEffect, useRef, useState } from 'react';
import { GameWorld } from '../game/GameWorld';
import { useHud } from '../hooks/useHud';
import { PlayerSettings } from '../game/config/playerSettings';
import { commitRaceResult, type CampaignSave, type RaceDef, type RacePerformance } from '../game/campaign/campaign';
import { RaceHud } from './RaceHud';
import { TouchControls } from './TouchControls';
import { RaceResults, type RaceOutcome } from './RaceResults';

interface RaceViewProps {
  settings: PlayerSettings;
  onSettingsChange: (next: PlayerSettings) => void;
  /** Campaign race to run. */
  race: RaceDef;
  /** Snapshot of the campaign save at race start (upgrades, cosmetics, character). */
  save: CampaignSave;
  /** Leave the race and return to the campaign hub. */
  onExit: () => void;
  /** Called whenever the save changes (race reward committed), so the hub can refresh. */
  onSaveChange: (save: CampaignSave) => void;
}

/**
 * Hosts one campaign race. Creates the game world on mount and disposes it on exit.
 * When the race finishes, the performance is committed to the campaign save exactly once.
 */
export function RaceView({ settings, onSettingsChange, race, save, onExit, onSaveChange }: RaceViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<GameWorld | null>(null);
  const hud = useHud(world);
  const [outcome, setOutcome] = useState<RaceOutcome | null>(null);
  const appliedRef = useRef(false);
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!containerRef.current) return;
    const game = new GameWorld(containerRef.current, settings, race, saveRef.current);
    game.start();
    setWorld(game);
    return () => {
      game.dispose();
      setWorld(null);
    };
    // One world per race attempt; settings changes are applied through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { world?.setSteeringSensitivity(settings.steeringSensitivity); }, [world, settings.steeringSensitivity]);
  useEffect(() => { world?.setCameraMode(settings.cameraMode); }, [world, settings.cameraMode]);

  // Commit the result once per finish. Restart clears it so the next attempt can be committed too.
  useEffect(() => {
    if (!hud) return;
    if (hud.phase !== 'finished') {
      if (appliedRef.current || outcome) { appliedRef.current = false; setOutcome(null); }
      return;
    }
    if (appliedRef.current) return;
    appliedRef.current = true;
    // An eliminated player never completed the race: this is what stops an elimination
    // knockout from being scored (or shown) as a win.
    const eliminated = hud.playerEliminated === true;
    const perf: RacePerformance = {
      finished: !eliminated,
      position: hud.position,
      totalRacers: hud.totalRacers,
      raceTimeMs: hud.finishTotalMs ?? hud.totalMs,
      overtakes: hud.overtakes,
      powerUpsUsed: hud.powerUpsUsed,
      hitsTaken: hud.hitsTaken,
    };
    const res = commitRaceResult(race.id, perf);
    const next: RaceOutcome = { save: res.save, grant: res.grant, perf, starsBefore: res.starsBefore, starsAfter: res.starsAfter };
    setOutcome(next);
    onSaveChange(res.save);
  }, [hud, race.id, outcome, onSaveChange]);

  const toggleSfx = useCallback(() => {
    const next = { ...settings, sfxMuted: !settings.sfxMuted };
    world?.setMuted(next.sfxMuted);
    onSettingsChange(next);
  }, [settings, world, onSettingsChange]);

  const toggleMusic = useCallback(() => {
    const next = { ...settings, musicMuted: !settings.musicMuted };
    world?.setMusicMuted(next.musicMuted);
    onSettingsChange(next);
  }, [settings, world, onSettingsChange]);

  const retry = useCallback(() => {
    world?.playUiClick();
    appliedRef.current = false;
    setOutcome(null);
    world?.restart();
  }, [world]);

  const leave = useCallback(() => {
    world?.playUiClick();
    onExit();
  }, [world, onExit]);

  const racingControls = (hud?.phase === 'countdown' || hud?.phase === 'racing') && !hud?.paused;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#2a0f5c]" style={{ touchAction: 'none' }}>
      <div ref={containerRef} className="absolute inset-0" />

      {world && hud && (
        <>
          {hud.phase !== 'finished' && (
            <RaceHud
              hud={hud}
              world={world}
              sfxMuted={settings.sfxMuted}
              musicMuted={settings.musicMuted}
              onToggleSfx={toggleSfx}
              onToggleMusic={toggleMusic}
              onQuit={leave}
            />
          )}

          {racingControls && <TouchControls world={world} />}

          {hud.phase === 'finished' && outcome && (
            <RaceResults hud={hud} race={race} outcome={outcome} onRetry={retry} onContinue={leave} />
          )}
        </>
      )}
    </div>
  );
}
