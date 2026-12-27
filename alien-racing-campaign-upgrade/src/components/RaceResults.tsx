import type { HudSnapshot } from '../game/GameWorld';
import { ordinal } from '../game/GameWorld';
import type { CampaignSave, RaceDef, RacePerformance, RewardGrant } from '../game/campaign/campaign';
import { CHARACTER_DEFS, NEXT_TERRITORY_PREVIEW, starsFor } from '../game/campaign/campaign';
import { formatTime } from '../game/racing/formatTime';

export interface RaceOutcome {
  save: CampaignSave;
  grant: RewardGrant;
  perf: RacePerformance;
  starsBefore: number;
  starsAfter: number;
}

interface Props {
  hud: HudSnapshot;
  race: RaceDef;
  outcome: RaceOutcome;
  onRetry: () => void;
  onContinue: () => void;
}

function Stars({ total, earned }: { total: number; earned: number }) {
  return (
    <div className="stars" aria-label={`${earned} of ${total} stars earned`}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={38} height={38} aria-hidden="true" data-on={i < earned}>
          <path d="M12 2.2l3 6.2 6.8 1-4.9 4.8 1.2 6.8L12 17.8 5.9 21l1.2-6.8L2.2 9.4l6.8-1z" fill={i < earned ? '#ffd23f' : 'rgba(255,255,255,0.13)'} stroke={i < earned ? '#ffb000' : 'rgba(255,255,255,0.3)'} strokeWidth={1.4} />
        </svg>
      ))}
    </div>
  );
}

/**
 * Campaign race result: position, stars earned with their conditions, the exact reward grant
 * (first-time / improvement only) and the next step. Winning the boss unlocks R0-Z1K here.
 */
export function RaceResults({ hud, race, outcome, onRetry, onContinue }: Props) {
  const { perf, grant, save } = outcome;
  const won = perf.position === 1;
  const starRes = starsFor(race, perf);
  const isTutorial = race.kind === 'tutorial';
  const isBoss = race.kind === 'boss';
  const bossWon = isBoss && won;
  const bossLost = isBoss && !won;
  const totalTime = hud.finishTotalMs ?? hud.totalMs;
  const fastest = hud.lapTimes.length ? Math.min(...hud.lapTimes) : null;

  let kicker = race.subtitle;
  let title = '';
  if (isTutorial) { kicker = 'Tutorial complete'; title = 'First Contact cleared'; }
  else if (bossWon) { kicker = 'Robot Champion defeated'; title = 'Territory conquered!'; }
  else if (bossLost) { kicker = 'Robot Showdown'; title = `${race.boss?.name ?? 'R0-Z1K'} wins this one`; }
  else { kicker = `Qualifier complete · ${race.name}`; title = won ? 'Winner!' : `Finished ${ordinal(perf.position)}`; }

  return (
    <div className="result race-result" data-won={won} role="dialog" aria-label="Race results">
      <div className="sheet result-sheet">
        <div className="result-kicker">{kicker}</div>
        <h2>{title}</h2>

        {!isTutorial && (
          <p className="lead">
            {bossLost
              ? 'You must finish ahead of the Robot Champion. Nothing was lost — everything you earned before is safe.'
              : won
                ? `${hud.totalRacers} racers started. You beat every one of them to the line.`
                : `${hud.totalRacers} racers started. You finished ${ordinal(perf.position)}${perf.position <= 3 ? ' — on the podium!' : '. A top-three finish earns the second star.'}`}
          </p>
        )}

        {!isBoss && (
          <div className="result-stars-row">
            <Stars total={isTutorial ? 1 : 3} earned={starRes.total} />
            <div className="star-conditions">
              {starRes.lines.map((line, i) => (
                <span key={line} data-ok={isTutorial ? true : (i === 0 ? true : i === 1 ? starRes.podium : starRes.challenge)}>
                  {isTutorial ? 'Finish the solo run' : line}
                </span>
              ))}
              {!isTutorial && !starRes.podium && <span data-ok={false}>Finish in the top three</span>}
              {!isTutorial && race.challenge && !starRes.challenge && <span data-ok={false}>{race.challenge.label}</span>}
            </div>
          </div>
        )}

        {isBoss && (
          <div className="result-facts">
            <span>Total time <b>{formatTime(totalTime)}</b></span>
            {fastest !== null && <span>Fastest lap <b>{formatTime(fastest)}</b></span>}
            {bossLost && <span>Winning margin needed <b>finish 1st</b></span>}
          </div>
        )}

        {bossWon && grant.unlockedCharacter === 'robot' && (
          <div className="unlock-card robot-unlock">
            <div className="robot-badge" aria-hidden="true">R0</div>
            <div>
              <div className="uk">NEW RACER UNLOCKED</div>
              <h3>{CHARACTER_DEFS.robot.name} · {CHARACTER_DEFS.robot.title}</h3>
              <p>{CHARACTER_DEFS.robot.abilityName}: {CHARACTER_DEFS.robot.abilityDescription}</p>
            </div>
          </div>
        )}

        {bossWon && grant.stageCompleted && (
          <div className="stage-preview">
            <div className="uk">CURRENTLY COMPLETE</div>
            <b>Stage 1 · Robot Territory</b>
            <span>{NEXT_TERRITORY_PREVIEW.tagline}: {NEXT_TERRITORY_PREVIEW.name} — {NEXT_TERRITORY_PREVIEW.description}</span>
          </div>
        )}

        {grant.lines.length > 0 && (
          <div className="reward-box">
            <div className="uk">EARNED THIS RACE</div>
            {grant.lines.map((l) => <span key={l}>{l}</span>)}
            <div className="reward-totals">
              <b>Tech Parts {save.techParts}</b>
              <b>Style Tokens {save.styleTokens}</b>
            </div>
          </div>
        )}
        {grant.lines.length === 0 && !bossLost && (
          <div className="reward-box quiet">
            <span>{isBoss ? 'The Robot Champion is already defeated — no duplicate reward.' : 'No new rewards this time. Improve your stars or position to earn more.'}</span>
          </div>
        )}

        <div className="row result-actions">
          {bossLost ? (
            <>
              <button type="button" className="btn-main" onClick={onRetry}>Try again</button>
              <button type="button" className="btn-side" onClick={onContinue}>Back to campaign</button>
            </>
          ) : (
            <>
              <button type="button" className="btn-main" onClick={onContinue}>Continue</button>
              <button type="button" className="btn-side" onClick={onRetry}>Race again</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
