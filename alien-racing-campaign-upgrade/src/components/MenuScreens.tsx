import type { GameWorld, HudSnapshot } from '../game/GameWorld';
import { formatTime } from '../game/racing/formatTime';
import { PulseMineIcon } from './PowerUpSlot';

/** Race result. Winning unlocks Pulse Mine (persisted); losing encourages an immediate retry. */
export function FinishScreen({ hud, world, onMenu }: { hud: HudSnapshot; world: GameWorld; onMenu: () => void }) {
  const won = hud.outcome === 'win';
  const metres = Math.max(1, Math.round(Math.abs(hud.gap)));
  const fastest = hud.lapTimes.length ? Math.min(...hud.lapTimes) : null;
  return (
    <div className="result" data-won={won}>
      <div className="sheet">
        <h2>{won ? 'You win!' : metres < 60 ? 'So close!' : `${hud.rivalName} wins`}</h2>
        <p className="lead">
          {won
            ? `${hud.rivalName} crossed ${metres} m behind you. Earth stays in the race.`
            : `${hud.rivalName} finished first, ${metres} m ahead of you.`}
        </p>
        <ol className="podium">
          {[won, !won].map((heroRow, i) => (
            <li key={i} data-me={heroRow}>
              <span>{i + 1}</span>
              {heroRow ? hud.heroName : hud.rivalName}
              <b>{i === 0 ? formatTime(hud.finishTotalMs) : `+${metres} m`}</b>
            </li>
          ))}
        </ol>

        {won && (
          <div className="unlock-card" role="region" aria-label="New technology unlocked: Pulse Mine">
            <PulseMineIcon size={64} />
            <div>
              <div className="uk">NEW TECHNOLOGY UNLOCKED</div>
              <h3>PULSE MINE</h3>
              <p>
                You beat the robot to earn Zarnok's alien offensive tech. It is saved to your progress and ready for future chapters.
              </p>
            </div>
          </div>
        )}

        <dl className="facts">
          <div><dt>Fastest lap this race</dt><dd>{formatTime(fastest)}</dd></div>
          <div><dt>{hud.newBest ? 'New best lap' : 'Your best lap'}</dt><dd>{formatTime(hud.bestLapMs)}</dd></div>
        </dl>
        {!won && <p className="tip">Green PowerGates give a Plasma Shield or a Volt Surge — shield his mines and surge past him.</p>}
        <div className="row">
          <button type="button" className="btn-main" onClick={() => { world.playUiClick(); world.restart(); }}>{won ? 'Race again' : 'Try again'}</button>
          <button type="button" className="btn-side" onClick={() => { world.playUiClick(); onMenu(); }}>Main menu</button>
        </div>
      </div>
    </div>
  );
}
