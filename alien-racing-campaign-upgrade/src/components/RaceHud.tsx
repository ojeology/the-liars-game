import { useEffect, useRef, useState } from 'react';
import { ordinal, type GameWorld, type HudSnapshot } from '../game/GameWorld';
import { formatTime } from '../game/racing/formatTime';
import { RaceMap } from './RaceMap';
import { FullscreenButton } from './FullscreenButton';
import { EmpNovaIcon, PowerUpIcon, PowerUpSlot, ShockwaveIcon } from './PowerUpSlot';
import type { PlayerPowerUp } from '../game/powerups/powerupTypes';
import { pilotPortrait } from '../game/campaign/pilotPortraits';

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
  // Animated position-change pop (+1 / -1) whenever places are gained or lost.
  const prevPos = useRef(hud.position);
  const [pop, setPop] = useState<{ text: string; gain: boolean; key: number } | null>(null);
  useEffect(() => {
    if (hud.position !== prevPos.current) {
      const delta = prevPos.current - hud.position;
      setPop({ text: delta > 0 ? `+${delta}` : `${delta}`, gain: delta > 0, key: Date.now() });
      prevPos.current = hud.position;
      const t = setTimeout(() => setPop(null), 950);
      return () => clearTimeout(t);
    }
  }, [hud.position]);
  return (
    <div className="hud-panel standing">
      <div className={`place ${hud.position === 1 ? 'is-first' : ''}`}>
        {hud.position}
        <sup>{suffix(hud.position)}</sup>
      </div>
      {pop && <span key={pop.key} className="pos-pop" style={{ color: pop.gain ? '#b6ff3b' : '#ff6b7a' }}>{pop.text}</span>}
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

/** Elimination race: how many racers are left, when the next cut happens and who is doomed. */
function EliminationBanner({ hud }: { hud: HudSnapshot }) {
  if (!hud.eliminationActive || hud.phase === 'intro') return null;
  return (
    <div className="elim-banner" role="status" aria-live="polite">
      <div className="elim-top">
        <b>ELIMINATION</b>
        <span>{hud.eliminationRacersLeft} left · finale {hud.eliminationFinalists}</span>
      </div>
      {hud.eliminationComplete
        ? <div className="elim-count">FINALE</div>
        : <div className="elim-count">{Math.round(hud.eliminationCountdown)}<small>s</small></div>}
      <div className="elim-last">
        {hud.eliminationLastPlace ? <>LAST: <b>{hud.eliminationLastPlace}</b></> : 'CLEAR OF THE CUT'}
      </div>
      {hud.eliminationStatus && <div className="elim-flash">{hud.eliminationStatus}</div>}
    </div>
  );
}

/** Alien Egg parasite: unmistakable warning that steering is reversed right now. */
function ReversedWarning({ hud }: { hud: HudSnapshot }) {
  if (!hud.controlsReversed) return null;
  return (
    <div className="reversed-warning" role="alert">
      <b>CONTROLS REVERSED</b>
      <span>Alien Egg parasite · {hud.controlsReversedRemaining.toFixed(1)}s · steer the opposite way</span>
    </div>
  );
}

/** World event: telegraphed warning, then the hazard's active state. */
function EventBanner({ hud }: { hud: HudSnapshot }) {
  if (hud.phase === 'intro' || !hud.eventName) return null;
  if (hud.eventWarnIn === null && !hud.eventInHazard) return null;
  return (
    <div className={`event-banner ${hud.eventInHazard ? 'is-active' : 'is-warning'}`} role="status" aria-live="polite">
      <b>{hud.eventName}</b>
      <span>{hud.eventInHazard ? 'HAZARD ACTIVE' : hud.eventWarnIn !== null ? `IN ${Math.ceil(hud.eventWarnIn)}s` : ''}</span>
    </div>
  );
}

/** The selected racer's once-per-race signature ability (button + state). */
function SignatureButton({ hud, world }: { hud: HudSnapshot; world: GameWorld }) {
  if (hud.phase !== 'racing' || hud.paused) return null;
  return (
    <button
      type="button"
      className="signature-btn"
      data-used={hud.signatureUsed}
      disabled={hud.signatureUsed}
      aria-label={`${hud.signatureName} — ${hud.signatureUsed ? 'already used this race' : 'ready, once per race'}`}
      onClick={() => { world.playUiClick(); world.activateSignature(); }}
    >
      <b>{hud.signatureName}</b>
      <small>{hud.signatureUsed ? 'USED' : 'READY · R'}</small>
    </button>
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
          <p>{hud.raceTitle} · {hud.raceLaps} laps · beat the {(hud.stageName || 'world').toLowerCase()} champion</p>
        </>
      ) : (
        <>
          <strong>{hud.raceTitle}</strong>
          <p>
            {hud.totalRacers === 1 ? `Solo run · ${hud.raceLaps} laps · learn the controls`
              : hud.raceKind === 'elimination' ? `${hud.totalRacers} racers · last place is out at every checkpoint · survive to ${hud.eliminationFinalists}`
                : `${hud.totalRacers} racers · ${hud.raceLaps} laps · ${hud.stageName} · you start at the back`}
          </p>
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
        <FullscreenButton compact={false} hotkey={false} className="pause-fs" />
        <button type="button" className="btn-side" onClick={tap(onQuit)}>Quit to campaign</button>
      </div>
    </div>
  );
}

const TRAINING_POWERS: Array<{ kind: PlayerPowerUp; label: string }> = [
  { kind: 'energyBlast', label: 'Energy Blast' },
  { kind: 'pulseMine', label: 'Pulse Mine' },
  { kind: 'plasmaShield', label: 'Plasma Shield' },
  { kind: 'voltSurge', label: 'Volt Surge' },
  { kind: 'doubleStrike', label: 'Double Strike' },
  { kind: 'nitro', label: 'Nitro Boost' },
  { kind: 'gravityFlip', label: 'Gravity Flip' },
  { kind: 'shrinkRay', label: 'Shrink Ray' },
  { kind: 'alienEgg', label: 'Alien Egg' },
  { kind: 'pocketBlackHole', label: 'Pocket Black Hole' },
  { kind: 'cloneDecoys', label: 'Clone Decoys' },
  { kind: 'bodySwap', label: 'Body Swap' },
  { kind: 'ufoAbduction', label: 'UFO Abduction' },
];

/** Training Grounds picker: a small pill at the top; the icon grid only opens on tap so nothing blocks the road. Powers also come from green gates the normal way. */
function TrainingPicker({ hud, world }: { hud: HudSnapshot; world: GameWorld }) {
  const [open, setOpen] = useState(false);
  const btn: React.CSSProperties = {
    width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 10, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.35)', cursor: 'pointer',
  };
  return (
    <>
      <button
        type="button"
        aria-label="Toggle training power picker"
        aria-expanded={open}
        onClick={() => { world.playUiClick(); setOpen(!open); }}
        style={{ position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)', padding: '6px 14px', borderRadius: 999, background: 'rgba(18,6,38,0.78)', border: '1px solid rgba(255,210,63,0.55)', color: '#ffd23f', fontWeight: 800, fontSize: 12, letterSpacing: 1, cursor: 'pointer', zIndex: 6 }}
      >
        ⚡ POWERS {open ? '▴' : '▸'}
      </button>
      {open && (
        <div
          style={{ position: 'absolute', top: 46, left: '50%', transform: 'translateX(-50%)', display: 'grid', gridTemplateColumns: 'repeat(7, 44px)', gap: 6, padding: 8, background: 'rgba(18,6,38,0.85)', border: '1px solid rgba(255,255,255,0.28)', borderRadius: 14, maxWidth: '94vw', zIndex: 6 }}
          role="toolbar" aria-label="Training power picker"
        >
          {TRAINING_POWERS.map((p) => (
            <button
              key={p.kind}
              type="button"
              style={btn}
              title={p.label}
              aria-label={`Load ${p.label} into power slot`}
              onClick={() => { world.playUiClick(); world.grantTrainingPower(p.kind); setOpen(false); }}
            >
              <PowerUpIcon kind={p.kind} size={26} />
            </button>
          ))}
          <button
            type="button"
            style={btn}
            title="Re-arm signature ability"
            aria-label="Re-arm once-per-race special"
            onClick={() => { world.playUiClick(); world.resetTrainingSpecial(); setOpen(false); }}
          >
            {hud.empNovaAvailable ? <EmpNovaIcon size={26} /> : <ShockwaveIcon size={26} />}
          </button>
        </div>
      )}
    </>
  );
}

/** Route help: shown only while the kart is actually driving the wrong way. */
function WrongWayWarning({ hud }: { hud: HudSnapshot }) {
  if (!hud.wrongWay || hud.phase !== 'racing' || hud.paused) return null;
  return (
    <div className="wrong-way" role="status">
      <b>WRONG WAY</b>
      <span>turn {hud.wrongWayTurn >= 0 ? 'right' : 'left'} · follow the arrows</span>
    </div>
  );
}

/**
 * Rival callout: the face of whoever just did something to you (or to whom you just did
 * something). Mid-grid rivals have no portrait artwork, so they get a comic name chip instead
 * of a blank circle — the point is that the cast has names in the race, not that every card
 * is a photo.
 */
function RivalCallout({ hud }: { hud: RaceHudProps['hud'] }) {
  const call = hud.rivalCallout;
  if (!call) return null;
  const portrait = pilotPortrait(call.id);
  const words = call.name.split(/[\s-]+/).filter(Boolean);
  const initials = words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 2) : call.name.slice(0, 2);
  return (
    <div className="rival-callout" key={`${call.id}-${call.text}`}>
      <div className="rival-face">
        {portrait
          ? <img src={portrait} alt="" />
          : <span className="rival-initials">{initials}</span>}
      </div>
      <div className="rival-line">
        <b>{call.name}</b>
        <span>{call.text}</span>
      </div>
    </div>
  );
}

/**
 * Broadcast ticker: the race commentating on itself. One scrolling strap of the last few
 * things that happened — places won and lost, hits, eliminations, lap times — so the world
 * reads as a televised event rather than a closed loop. Compositor-only animation: the track
 * is a single transformed layer, so it costs nothing per frame.
 */
function RaceTicker({ hud }: { hud: HudSnapshot }) {
  const items = hud.ticker;
  if (hud.phase !== 'racing' || hud.paused || items.length === 0) return null;
  const shown = items.slice(0, 6);
  // The strap loops by translating exactly one copy of the content. Thin feeds get extra
  // copies so the track is always wider than the window and the seam never shows a gap.
  const copies = shown.length >= 4 ? 2 : 4;
  return (
    <div className="race-ticker" aria-hidden="true">
      <b className="ticker-tag">FEED</b>
      <div className="ticker-window">
        <div className="ticker-track" style={{ ['--ticker-shift' as string]: `${-100 / copies}%` }}>
          {Array.from({ length: copies }, (_, c) =>
            shown.map((it) => (
              <span key={`${c}-${it.id}`} className={`ticker-item tone-${it.tone}`}>{it.text}<i>◆</i></span>
            )),
          )}
        </div>
      </div>
    </div>
  );
}

export function RaceHud(props: RaceHudProps) {
  const { hud, world } = props;
  const intro = hud.phase === 'intro';
  return (
    <div className={`hud-root${hud.shrinkActive ? ' is-tiny' : ''}`}>
      {!intro && (
        <>
          <div className="hud-tl"><Standing hud={hud} /></div>
          <div className="hud-tr">
            <FullscreenButton compact className="hud-fs" />
            <button type="button" className="pause-btn" aria-label="Pause race" onClick={() => { world.playUiClick(); world.togglePause(); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" /></svg>
            </button>
            <RaceMap world={world} hud={hud} />
          </div>
          <div className="hud-bottom"><SpeedNitro hud={hud} /></div>
          <div className="hud-powerup">
            <PowerUpSlot hud={hud} world={world} />
            <SignatureButton hud={hud} world={world} />
          </div>
          {hud.training && <TrainingPicker hud={hud} world={world} />}
          <div className="speed-lines" aria-hidden="true" style={{ opacity: hud.nitroState === 'active' ? 0.55 : hud.speedKph >= 135 ? 0.28 : 0, boxShadow: hud.nitroState === 'active' ? 'inset 0 0 150px rgba(255,190,60,0.35)' : undefined }} />
        </>
      )}
      {!intro && hud.armedPerkLabel && hud.phase === 'racing' && (
        <div
          style={{
            position: 'absolute', left: '50%', top: '8px', transform: 'translateX(-50%)',
            padding: '4px 12px', borderRadius: '999px', fontSize: '11px', fontWeight: 900,
            background: 'rgba(18,6,38,0.78)', border: '1px solid rgba(255,210,63,0.55)',
            color: '#ffd23f', letterSpacing: '0.06em', pointerEvents: 'none', zIndex: 8,
          }}
        >
          PERK: {hud.armedPerkLabel}
        </div>
      )}
      {intro && (
        <>
          <IntroCard hud={hud} />
          <div style={{ position: 'absolute', bottom: '18px', left: '50%', transform: 'translateX(-50%)', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px', maxWidth: '94vw', zIndex: 12, pointerEvents: 'none' }}>
            {hud.racers.map((r) => (
              <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '999px', background: 'rgba(10,4,26,0.78)', border: `1px solid ${r.isPlayer ? '#ffd23f' : 'rgba(255,255,255,0.22)'}`, color: '#fff', fontSize: '11px', fontWeight: 900 }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: r.color }} />
                <span>{r.name}</span>
                {r.isPlayer && <span style={{ color: '#ffd23f' }}>YOU</span>}
                {r.isBoss && <span style={{ color: '#ff5a6e' }}>BOSS</span>}
              </div>
            ))}
          </div>
        </>
      )}
      <EliminationBanner hud={hud} />
      <EventBanner hud={hud} />
      <ReversedWarning hud={hud} />
      <WrongWayWarning hud={hud} />
      <TutorialCue hud={hud} />
      {hud.message && <div className="toast" key={hud.message} role="status">{hud.message}</div>}
      <RivalCallout hud={hud} />
      {hud.phase === 'countdown' && (
        <div className="count" key={hud.countdown}>
          {hud.countdown > 0 ? hud.countdown : 'GO!'}
          {hud.bossActive && hud.countdown === 2 && <span className="cheat-flash">CHAMPION!</span>}
        </div>
      )}
      {hud.paused && <PauseMenu {...props} />}
      {hud.impactFlash > 0 && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 ${Math.round(90 * hud.impactFlash / 0.24)}px rgba(255, 58, 40, ${hud.impactFlash.toFixed(2)})` }} />
      )}
      {/* Power-cast staging: the whole screen takes the colour of the power you just fired. */}
      {hud.powerFlash > 0 && (
        <div
          className="power-flash"
          style={{ opacity: hud.powerFlash, background: `radial-gradient(circle at 50% 42%, ${hud.powerFlashColor}cc 0%, ${hud.powerFlashColor}55 45%, transparent 78%)` }}
        />
      )}
      {/* Being shrunk: the world crowds in, so the HUD crowds in too. */}
      {hud.shrinkActive && <div className="shrink-vignette" />}
      {/* Alien egg latched on: slime on the edges of the visor. */}
      {hud.eggActive && <div className="egg-vignette" />}
      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: hud.fade }} />
      {/* Nitro / volt surge: radial speed streaks, so a boost reads as velocity, not a tint. */}
      {hud.boostActive && <div className="speed-lines" aria-hidden="true" />}
      {/* Comic impact layer: a halftone punch frame on the biggest hits. */}
      {hud.comicImpact > 0 && <div className="comic-impact" key={hud.comicImpact} aria-hidden="true" />}
      {/* Broadcast layer: the race is a show, and you are watching it back when you get hit. */}
      {hud.phase !== 'intro' && (
        <div className="broadcast-badge" aria-hidden="true">
          <i /> LIVE
        </div>
      )}
      {hud.replayWipe > 0 && <div className="replay-wipe" key={hud.replayWipe} aria-hidden="true" />}
      <RaceTicker hud={hud} />
    </div>
  );
}
