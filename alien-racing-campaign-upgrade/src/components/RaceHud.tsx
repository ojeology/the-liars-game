import { ordinal, type GameWorld, type HudSnapshot } from '../game/GameWorld';
import { formatTime } from '../game/racing/formatTime';
import { RaceMap } from './RaceMap';
import { PowerUpSlot } from './PowerUpSlot';

interface RaceHudProps {
  hud: HudSnapshot;
  world: GameWorld;
  sfxMuted: boolean;
  musicMuted: boolean;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onQuit: () => void;
}

const suffix = (n: number) => ordinal(n).replace(String(n), '');

/** Top-left: position, lap and time. Only what a driver needs at speed. */
function Standing({ hud }: { hud: HudSnapshot }) {
  const solo = hud.totalRacers === 1;
  const metres = Math.round(Math.abs(hud.gap));
  return (
    <div className="hud-panel standing">
      <div className={`place ${hud.position === 1 ? 'is-first' : ''}`}>
        {hud.position}
        <sup>{suffix(hud.position)}</sup>
      </div>
      <dl>
        <div><dt>{solo ? 'Mode' : 'Pos'}</dt><dd>{solo ? 'Solo' : `of ${hud.totalRacers}`}</dd></div>
        <div><dt>Lap</dt><dd>{hud.lap}/{hud.totalLaps}</dd></div>
        <div>
          {solo ? <dt>Time</dt> : <dt>{hud.position === 1 ? 'Lead' : 'Gap'}</dt>}
          <dd>{solo ? formatTime(hud.totalMs) : `${metres} m`}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Bottom-centre: speed and the drift boost meter (charged by blue strips + automatic corner drifts). */
function SpeedNitro({ hud }: { hud: HudSnapshot }) {
  const active = hud.nitroState === 'active';
  const label = active
    ? 'Boost!'
    : hud.onDriftStrip
      ? 'Strip charging +'
      : hud.driftTier > 0
        ? `Boost ready ${hud.driftTier}`
        : hud.drifting
          ? 'Drifting…'
          : 'Blue strips charge drift';
  return (
    <div className="speed-nitro">
      <div className="speed">{hud.speedKph}<span>km/h</span></div>
      <div className="meter" data-tier={active ? 4 : hud.driftTier}>
        <i style={{ transform: `scaleX(${hud.nitroMeter.toFixed(3)})` }} />
        <b style={{ left: '28%' }} /><b style={{ left: '62%' }} /><b style={{ left: '94%' }} />
      </div>
      <div className="meter-label">{label}</div>
    </div>
  );
}

/** Grid introduction: which race this is and who is on the grid. */
function IntroCard({ hud }: { hud: HudSnapshot }) {
  return (
    <div className={`versus ${hud.bossActive ? 'is-boss' : ''}`}>
      <span className="versus-kicker">{hud.raceSubtitle}</span>
      {hud.bossActive ? (
        <>
          <strong className="rival boss">{hud.rivalName}</strong>
          <em>vs</em>
          <strong>{hud.heroName}</strong>
          <p>{hud.raceTitle} · {hud.raceLaps} laps · beat the Robot Champion</p>
        </>
      ) : (
        <>
          <strong>{hud.raceTitle}</strong>
          <p>{hud.totalRacers === 1 ? `Solo run · ${hud.raceLaps} laps · learn the controls` : `${hud.totalRacers} racers · ${hud.raceLaps} laps · you start at the back`}</p>
        </>
      )}
    </div>
  );
}

/** Solo tutorial guidance: one clear instruction at a time, never blocking the view. */
function TutorialCue({ hud }: { hud: HudSnapshot }) {
  if (!hud.tutorialCue) return null;
  return (
    <div className="tutorial-cue" role="status" aria-live="polite">
      <span className="tutorial-tag">TUTORIAL</span>
      <span className="tutorial-text">{hud.tutorialCue}</span>
    </div>
  );
}

function PauseMenu({ world, hud, sfxMuted, musicMuted, onToggleSfx, onToggleMusic, onQuit }: RaceHudProps) {
  const tap = (fn: () => void) => () => { world.playUiClick(); fn(); };
  return (
    <div className="overlay" role="dialog" aria-label="Paused">
      <div className="sheet pause">
        <h2>Paused</h2>
        <div className="pause-race">{hud.raceTitle} · lap {hud.lap}/{hud.totalLaps}</div>
        <button type="button" className="btn-main" onClick={tap(() => world.togglePause())}>Resume</button>
        <button type="button" className="btn-side" onClick={tap(() => world.restart())} aria-label="Restart race">Restart race</button>
        <button type="button" className="btn-side" onClick={tap(() => { world.togglePause(); world.manualRecover(); })}>Put me back on track</button>
        <div className="row">
          <button type="button" className="btn-side" onClick={tap(onToggleSfx)}>Sound {sfxMuted ? 'off' : 'on'}</button>
          <button type="button" className="btn-side" onClick={tap(onToggleMusic)}>Music {musicMuted ? 'off' : 'on'}</button>
          <button type="button" className="btn-side" onClick={tap(() => world.cycleCameraMode())}>Camera {hud.cameraMode}</button>
        </div>
        <button type="button" className="btn-side" onClick={tap(onQuit)}>Quit to campaign</button>
      </div>
    </div>
  );
}

export function RaceHud(props: RaceHudProps) {
  const { hud, world } = props;
  const intro = hud.phase === 'intro';
  return (
    <>
      {!intro && (
        <>
          <div className="hud-tl"><Standing hud={hud} /></div>
          <div className="hud-tr">
            <button type="button" className="pause-btn" aria-label="Pause race" onClick={() => { world.playUiClick(); world.togglePause(); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" /></svg>
            </button>
            <RaceMap world={world} hud={hud} />
          </div>
          <div className="hud-bottom"><SpeedNitro hud={hud} /></div>
          <div className="hud-powerup"><PowerUpSlot hud={hud} world={world} /></div>
        </>
      )}
      {intro && <IntroCard hud={hud} />}
      <TutorialCue hud={hud} />
      {hud.message && <div className="toast" key={hud.message} role="status">{hud.message}</div>}
      {hud.phase === 'countdown' && (
        <div className="count" key={hud.countdown}>
          {hud.countdown > 0 ? hud.countdown : 'GO!'}
          {hud.bossActive && hud.countdown === 2 && <span className="cheat-flash">CHEAT!</span>}
        </div>
      )}
      {hud.paused && <PauseMenu {...props} />}
      {hud.impactFlash > 0 && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 ${Math.round(90 * hud.impactFlash / 0.24)}px rgba(255, 58, 40, ${hud.impactFlash.toFixed(2)})` }} />
      )}
      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: hud.fade }} />
    </>
  );
}
