import { useEffect, useRef, useState } from 'react';
import { LandingBackdrop } from '../game/landing/landingBackdrop';
import { PlayerSettings, STEERING_SENSITIVITY_RANGE } from '../game/config/playerSettings';
import type { CameraMode } from '../game/config/raceSettings';
import { formatTime } from '../game/racing/formatTime';
import { isPulseMineUnlocked } from '../game/racing/progression';

interface LandingPageProps {
  settings: PlayerSettings;
  bestLapMs: number | null;
  onPlay: () => void;
  onSettingsChange: (next: PlayerSettings) => void;
}

type Panel = 'none' | 'character' | 'settings';

/** The first screen after the opening cinematic: animated 3D backdrop, logo and menu. */
export function LandingPage({ settings, bestLapMs, onPlay, onSettingsChange }: LandingPageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [panel, setPanel] = useState<Panel>('none');

  useEffect(() => {
    if (!canvasRef.current) return;
    const backdrop = new LandingBackdrop(canvasRef.current);
    return () => backdrop.dispose();
  }, []);

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#2a0f5c]">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="landing">
        {panel === 'none' && <h1 className="logo">Alien<br /><span>Racing</span></h1>}
        {panel === 'none' && (
          <nav className="landing-menu">
            <button type="button" className="btn-main play" onClick={onPlay}>Play</button>
            <button type="button" className="btn-side" onClick={() => setPanel('character')}>Character</button>
            <button type="button" className="btn-side" onClick={() => setPanel('settings')}>Settings</button>
            <p>Best lap <b>{formatTime(bestLapMs)}</b></p>
          </nav>
        )}
        {panel === 'character' && (
          <div className="sheet landing-sheet">
            <h2>Marcus Vale</h2>
            <p>A street racer from Earth. When Zarnok's fleet arrived, he was the only one who said yes to the race.</p>
            <p>He drives Vanguard-1, a kart he built in his own workshop.</p>
            <p style={{ color: isPulseMineUnlocked() ? '#ff8a9a' : undefined }}>Pulse Mine: {isPulseMineUnlocked() ? 'UNLOCKED' : 'Defeat Zarnok to unlock'}</p>
            <button type="button" className="btn-main" onClick={() => setPanel('none')}>Back</button>
          </div>
        )}
        {panel === 'settings' && <SettingsPanel settings={settings} onChange={onSettingsChange} onBack={() => setPanel('none')} />}
      </div>
    </div>
  );
}

/** Settings: steering sensitivity, sound toggles and default camera. Saved on the device. */
function SettingsPanel({ settings, onChange, onBack }: { settings: PlayerSettings; onChange: (next: PlayerSettings) => void; onBack: () => void }) {
  const cameras: CameraMode[] = ['close', 'normal', 'far'];
  const { min, max, step } = STEERING_SENSITIVITY_RANGE;
  return (
    <div className="sheet landing-sheet">
      <h2>Settings</h2>
      <label className="field">
        <span>Steering sensitivity <b>{settings.steeringSensitivity.toFixed(2)}</b></span>
        <input type="range" min={min} max={max} step={step} value={settings.steeringSensitivity} aria-label="Steering sensitivity" onChange={(e) => onChange({ ...settings, steeringSensitivity: Number(e.target.value) })} />
      </label>
      <div className="row">
        <button type="button" className="btn-side" aria-pressed={!settings.sfxMuted} onClick={() => onChange({ ...settings, sfxMuted: !settings.sfxMuted })}>Sound {settings.sfxMuted ? 'off' : 'on'}</button>
        <button type="button" className="btn-side" aria-pressed={!settings.musicMuted} onClick={() => onChange({ ...settings, musicMuted: !settings.musicMuted })}>Music {settings.musicMuted ? 'off' : 'on'}</button>
      </div>
      <div className="field">
        <span>Camera</span>
        <div className="row">
          {cameras.map((m) => <button key={m} type="button" className="btn-side" aria-pressed={settings.cameraMode === m} onClick={() => onChange({ ...settings, cameraMode: m })}>{m[0].toUpperCase() + m.slice(1)}</button>)}
        </div>
      </div>
      <button type="button" className="btn-main" onClick={onBack}>Done</button>
    </div>
  );
}
