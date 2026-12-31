import { useCallback, useState } from 'react';
import { CinematicView } from './components/CinematicView';
import { LandingPage } from './components/LandingPage';
import { CampaignHub } from './components/CampaignHub';
import { RaceView } from './components/RaceView';
import { loadSettings, PlayerSettings, saveSettings } from './game/config/playerSettings';
import { loadCampaign, RACE_BY_ID, saveCampaign, type CampaignSave, type RaceId } from './game/campaign/campaign';
import { TRAINING_RACE_DEF } from './game/campaign/campaignData';

type Screen = 'landing' | 'cinematic' | 'hub' | 'race';

/**
 * ALIEN RACING - application shell.
 * Flow: landing page (live gameplay showcase + PLAY NOW) -> [opening cinematic] ->
 * campaign hub (7 worlds, garage, pilots) -> race -> results -> hub.
 * Campaign progress is stored in localStorage and survives restarts.
 */
export default function App() {
  const [screen, setScreen] = useState<Screen>('landing');
  const [settings, setSettings] = useState<PlayerSettings>(() => {
    const loaded = loadSettings();
    // A QA build can force a tier with ?quality=low|medium|high (it is sticky afterwards).
    const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('quality') : null;
    return q === 'low' || q === 'medium' || q === 'high' ? { ...loaded, quality: q } : loaded;
  });
  const [save, setSave] = useState<CampaignSave>(() => loadCampaign());
  const [raceId, setRaceId] = useState<RaceId | 'training' | null>(null);

  const updateSettings = useCallback((next: PlayerSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const startCinematic = useCallback(() => setScreen('cinematic'), []);

  const onCinematicEnd = useCallback(() => {
    setSave(loadCampaign());
    setScreen('hub');
  }, []);

  const startRace = useCallback((id: RaceId) => {
    setRaceId(id);
    setScreen('race');
  }, []);

  const startTraining = useCallback(() => {
    setRaceId('training');
    setScreen('race');
  }, []);

  const onSaveChange = useCallback((next: CampaignSave) => {
    setSave(next);
    saveCampaign(next);
  }, []);

  const exitRace = useCallback(() => {
    // Re-load so the hub always shows exactly what is persisted.
    setSave(loadCampaign());
    setScreen('hub');
  }, []);

  return (
    <>
      {screen === 'landing' && (
        <LandingPage
          save={save}
          onPlay={() => { setSave(loadCampaign()); setScreen('hub'); }}
          onIntro={startCinematic}
          onSettings={() => { setSave(loadCampaign()); setScreen('hub'); }}
        />
      )}

      {screen === 'cinematic' && <CinematicView onFinished={onCinematicEnd} />}

      {screen === 'hub' && (
        <CampaignHub
          settings={settings}
          save={save}
          onChange={onSaveChange}
          onStartRace={startRace}
          onStartTraining={startTraining}
          onReplayIntro={() => setScreen('cinematic')}
          onSettingsChange={updateSettings}
        />
      )}

      {screen === 'race' && raceId && (
        <RaceView
          key={raceId}
          settings={settings}
          onSettingsChange={updateSettings}
          race={raceId === 'training' ? TRAINING_RACE_DEF : RACE_BY_ID[raceId]}
          save={save}
          onExit={exitRace}
          onSaveChange={onSaveChange}
        />
      )}

      <div className="rotate-hint" aria-hidden="true">
        <div className="rotate-hint-card">
          <div className="text-4xl">📱⟳</div>
          <div className="font-black tracking-wider">ROTATE TO LANDSCAPE</div>
          <div className="text-xs opacity-75">ALIEN RACING is designed for landscape play.</div>
        </div>
      </div>
    </>
  );
}
