import { useEffect, useRef, useState } from 'react';
import { GameWorld } from '../game/GameWorld';
import { RACE_BY_ID, defaultSave } from '../game/campaign/campaign';
import { RACER_BY_ID, SIGNATURE_ABILITIES } from '../game/campaign/worldData';
import { loadSettings, type PlayerSettings } from '../game/config/playerSettings';
import { POWERUP_NAMES, type PlayerPowerUp } from '../game/powerups/powerupTypes';

/**
 * Live gameplay showcase for the landing page.
 *
 * This is NOT a video or a pre-rendered loop: it mounts the real GameWorld in attract
 * mode on a real circuit, with real racers driving it, and fires the real power-up
 * effects on a scripted cycle. Whenever a power goes off the caption strip changes, so a
 * visitor sees the actual booster, Pulse Mine launch, Energy Blast missile, Plasma Shield,
 * Volt Surge, Double Strike rockets, Earth Shockwave and the Alien Egg steering reversal
 * exactly as they are in the game.
 */
const CAPTIONS: Array<{ power: PlayerPowerUp | null; text: string; sub: string }> = [
  { power: 'voltSurge', text: 'UNLEASH THE BOOST', sub: 'Volt Surge — out-drag anyone on the straight' },
  { power: 'pulseMine', text: 'DEPLOY THE MINE', sub: 'Pulse Mine — plant it, watch them fly' },
  { power: 'pulseMine', text: 'WATCH YOUR BACK', sub: 'One mine is all it takes' },
  { power: 'energyBlast', text: 'TAKE THE SHOT', sub: 'Energy Blast — a homing missile at the leader' },
  { power: 'plasmaShield', text: 'SHIELD UP', sub: 'Plasma Shield — absorb the next hit' },
  { power: 'doubleStrike', text: 'DOUBLE STRIKE', sub: 'Two rockets, one locked target' },
  { power: 'alienEgg', text: 'TURN THE RACE AROUND', sub: 'Alien Egg — it reverses their steering' },
  { power: 'gravityFlip', text: 'UNLEASH EARTH SHOCKWAVE', sub: 'The hero’s once-per-race signature slam' },
];

export function ShowcaseStage({ onReady }: { onReady?: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const [caption, setCaption] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let world: GameWorld | null = null;
    try {
      const settings: PlayerSettings = loadSettings();
      // Race 2 of Robot Territory: a real qualifying field, so attacks have real targets.
      const race = RACE_BY_ID.race2;
      world = new GameWorld(host, settings, race, defaultSave());
      world.setMuted(true);
      world.setMusicMuted(true);
      world.setAttractMode(true);
      world.start();
      worldRef.current = world;
      onReady?.();
    } catch {
      setFailed(true);
      return;
    }
    // Captions follow the showcase's own power cycle (one beat every ~5.4 s).
    const cycle = window.setInterval(() => setCaption((c) => (c + 1) % CAPTIONS.length), 5400);
    return () => {
      window.clearInterval(cycle);
      worldRef.current = null;
      world?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = CAPTIONS[caption];

  return (
    <>
      <div ref={hostRef} className="showcase-canvas absolute inset-0" aria-hidden="true" />
      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-[#160633] text-center text-white/80">
          <p className="max-w-sm px-6 text-sm">Live gameplay preview could not start on this device (WebGL unavailable). The game itself still runs in the same engine — press PLAY NOW.</p>
        </div>
      )}
      <div className="showcase-caption" key={current.text} aria-hidden="true">
        <div className="showcase-caption-inner">
          <b>{current.text}</b>
          <span>{current.sub}</span>
        </div>
      </div>
    </>
  );
}

/** The landing page: real gameplay behind the logo, power-up captions and PLAY NOW. */
export function LandingPage({
  onPlay,
  onIntro,
  onSettings,
  save,
}: {
  onPlay: () => void;
  onIntro: () => void;
  onSettings: () => void;
  save: { characters: string[]; techParts: number; styleTokens: number; selectedCharacter: string };
}) {
  const [showcase, setShowcase] = useState(true);
  const champions = save.characters.filter((c) => c !== 'hero').length;
  const powers = Array.from(new Set(CAPTIONS.map((c) => c.power).filter(Boolean))) as PlayerPowerUp[];
  const signature = RACER_BY_ID[save.selectedCharacter]?.ability ?? SIGNATURE_ABILITIES.earthShockwave;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#160633]">
      {showcase && <ShowcaseStage />}
      <div className="landing-shade pointer-events-none absolute inset-0" />

      <div className="landing-hero">
        <header className="landing-top">
          <b>ALIEN RACING</b>
          <span>7 worlds · 7 champions · 36 races</span>
        </header>

        <div className="landing-copy">
          <h1 className="logo">Alien<br /><span>Racing</span></h1>
          <p className="landing-tag">Seven worlds. Seven champions. Every power-up named on this page is a real move you can pull off in the race playing behind it.</p>
          <button type="button" className="btn-main play-now" onClick={onPlay}>PLAY NOW</button>
          <div className="landing-secondary">
            <button type="button" className="btn-side" onClick={onIntro}>Watch the opening</button>
            <button type="button" className="btn-side" onClick={onSettings}>Campaign &amp; settings</button>
            <button type="button" className="btn-side" aria-pressed={showcase} onClick={() => setShowcase((s) => !s)}>
              {showcase ? 'Pause preview' : 'Live preview'}
            </button>
          </div>
          <p className="landing-progress">
            {champions > 0 ? `${champions} champion${champions === 1 ? '' : 's'} unlocked` : 'Start with Marcus Vale and Vanguard-1'}
            {' · '}⚙ {save.techParts} · ◆ {save.styleTokens}
          </p>
        </div>

        <ul className="landing-powers" aria-label="Power-ups in the game">
          {powers.map((p) => (
            <li key={p}>
              <i />
              <b>{POWERUP_NAMES[p]}</b>
            </li>
          ))}
          {signature && (
            <li className="signature" data-kind="signature" title={`${signature.name} — ${signature.description}`}>
              <i />
              <b>{signature.name.toUpperCase()}</b>
              <em>signature</em>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
