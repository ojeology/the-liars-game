import type { HudSnapshot } from '../game/GameWorld';
import { ordinal } from '../game/GameWorld';
import type { CampaignSave, RaceDef, RacePerformance, RewardGrant } from '../game/campaign/campaign';
import { CHARACTER_DEFS, RACER_BY_ID, stageProgress, starsFor, totalStars } from '../game/campaign/campaign';
import { formatTime } from '../game/racing/formatTime';
import type { StandingRow } from '../game/racing/standings';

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
 * The full classification: every racer, their place, their time (or the gap to the winner)
 * and what happened to them. This is the receipt for the whole race, not just the player.
 */
function ResultsTable({ rows, totalLaps, kind }: { rows: readonly StandingRow[]; totalLaps: number; kind: string }) {
  if (!rows.length) return null;
  const medal = ['#ffd23f', '#d8e3f5', '#e08a4b'];
  return (
    <div className="result-table" role="table" aria-label="Race classification">
      <div className="rt-head" role="row">
        <span role="columnheader">POS</span>
        <span role="columnheader">RACER</span>
        <span role="columnheader">{kind === 'elimination' ? 'RESULT' : 'TIME'}</span>
      </div>
      {rows.map((r) => (
        <div key={r.id} className="rt-row" role="row" data-player={r.isPlayer} data-status={r.status}>
          <span className="rt-pos" role="cell" style={{ color: medal[r.position - 1] ?? '#cfc4ea' }}>{r.position}</span>
          <span className="rt-name" role="cell">
            {r.name}
            {r.isPlayer && <em>YOU</em>}
            {r.status === 'eliminated' && <b className="rt-out">OUT #{r.eliminationOrder}</b>}
            {r.status === 'running' && kind !== 'elimination' && <b className="rt-running">STILL RUNNING</b>}
          </span>
          <span className="rt-time" role="cell">
            {r.status === 'eliminated'
              ? '—'
              : kind === 'elimination' && r.status === 'running'
                ? 'SURVIVED'
                : r.timeMs !== null
                  ? formatTime(r.timeMs)
                  : `LAP ${Math.min(totalLaps, r.lapsCompleted + 1)}/${totalLaps}`}
            {r.status === 'finished' && r.position > 1 && <em>+{formatTime(r.gapMs ?? 0)}</em>}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Campaign race result: position, stars earned with their conditions, the exact reward grant
 * (first-time / improvement only) and the next step. Winning a boss race unlocks that world's
 * champion AND their vehicle here — the same grant that puts them in the garage.
 */
export function RaceResults({ hud, race, outcome, onRetry, onContinue }: Props) {
  const { perf, grant, save } = outcome;
  const eliminated = hud.playerEliminated === true;
  // Surviving an elimination race is the objective even if you only scrape into third.
  const won = eliminated ? false : race.kind === 'elimination' ? true : perf.position === 1;
  const starRes = starsFor(race, perf);
  const isTutorial = race.kind === 'tutorial';
  const isBoss = race.kind === 'boss';
  const bossWon = isBoss && won;
  const bossLost = isBoss && !won;
  const totalTime = hud.finishTotalMs ?? hud.totalMs;
  const fastest = hud.lapTimes.length ? Math.min(...hud.lapTimes) : null;
  const unlockedRacers = (grant.unlockedRacers ?? []).filter((id) => CHARACTER_DEFS[id]);
  const stages = stageProgress(save);
  const stageDone = stages.find((s) => s.stage.id === race.stage);
  const nextStage = stageDone ? stages.find((s) => s.stage.order === stageDone.stage.order + 1) : undefined;
  const stars = totalStars(save);

  let kicker = race.subtitle;
  let title = '';
  const championName = race.boss?.name ?? 'the champion';
  if (isTutorial) { kicker = 'Tutorial complete'; title = 'First Contact cleared'; }
  else if (bossWon) { kicker = `${championName} defeated`; title = 'Territory conquered!'; }
  else if (bossLost) { kicker = 'Champion showdown'; title = `${championName} wins this one`; }
  else if (race.kind === 'elimination') {
    const cut = hud.standings.find((r) => r.isPlayer)?.eliminationOrder ?? 0;
    const survivors = hud.standings.filter((r) => r.status !== 'eliminated').length;
    kicker = cut > 0
      ? `Elimination race · cut #${cut} of ${hud.totalRacers - 3}`
      : `Elimination race · ${survivors} left standing`;
    title = eliminated
      ? 'You were eliminated'
      : perf.position === 1 ? 'Last one standing!' : `Survived to ${ordinal(perf.position)}`;
  } else { kicker = `${race.subtitle} · ${race.name}`; title = won ? 'Winner!' : `Finished ${ordinal(perf.position)}`; }

  return (
    <div className="result race-result" data-won={won} role="dialog" aria-label="Race results">
      <div className="sheet result-sheet">
        <div className="result-kicker">{kicker}</div>
        <h2>{title}</h2>

        {!isTutorial && (
          <p className="lead">
            {bossLost
              ? `You must finish ahead of ${championName}. Nothing was lost — everything you earned before is safe.`
              : eliminated
                ? `${hud.totalRacers} racers started and you were the one cut at the checkpoint — ${ordinal(perf.position)} of ${hud.totalRacers}. No stars for a knockout: get clear of the last place next time.`
              : won
                ? `${hud.totalRacers} racers started. You beat every one of them to the line.`
                : `${hud.totalRacers} racers started. You finished ${ordinal(perf.position)}${perf.position <= 3 ? ' — on the podium!' : '. A top-three finish earns the second star.'}`}
          </p>
        )}

        {!isTutorial && (
          <ResultsTable rows={hud.standings} totalLaps={race.laps} kind={race.kind} />
        )}

        {!isBoss && !isTutorial && (
          <div className="result-stars-row">
            <Stars total={isTutorial ? 1 : 3} earned={starRes.total} />
            <div className="star-conditions">
              {starRes.lines.map((line, i) => (
                <span key={line} data-ok={isTutorial ? true : (i === 0 ? true : i === 1 ? starRes.podium : starRes.challenge)}>
                  {isTutorial ? 'Finish the solo run' : line}
                </span>
              ))}
              {!isTutorial && race.kind !== 'elimination' && !starRes.podium && <span data-ok={false}>Finish in the top three</span>}
              {!isTutorial && race.kind !== 'elimination' && race.challenge && !starRes.challenge && <span data-ok={false}>{race.challenge.label}</span>}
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

        {unlockedRacers.map((id) => {
          const racer = RACER_BY_ID[id];
          if (!racer) return null;
          const def = CHARACTER_DEFS[id];
          return (
            <div key={id} className="unlock-card robot-unlock">
              <div className="robot-badge" aria-hidden="true" style={{ background: `linear-gradient(160deg, #${racer.palette.body.toString(16).padStart(6, '0')}, #${racer.palette.glow.toString(16).padStart(6, '0')})` }}>
                {racer.name.split(/[\s-]+/).slice(0, 1).map((w) => w[0]).join('')}
              </div>
              <div>
                <div className="uk">NEW RACER + VEHICLE UNLOCKED</div>
                <h3>{def?.name ?? racer.name}</h3>
                <p>{racer.vehicleLabel} is now in your garage — select {def?.name ?? racer.name} to race it. {def?.abilityName ?? racer.ability.name}: {def?.abilityDescription ?? racer.ability.description}</p>
              </div>
            </div>
          );
        })}

        {grant.completedStage && (
          <div className="stage-preview">
            <div className="uk">TERRITORY COMPLETE</div>
            <b>Stage {stageDone?.stage.order ?? hud.stageOrder} · {hud.stageName || stageDone?.stage.name}</b>
            <span>
              {nextStage
                ? `Next: ${nextStage.stage.name} — needs ${nextStage.requirement}★ total, you have ${stars}★.`
                : 'Every territory conquered. The Cosmic Frontier champion is beaten — you are the champion of the galaxy.'}
            </span>
          </div>
        )}

        {grant.lines.length > 0 && (
          <div className="reward-box">
            <div className="uk">EARNED THIS RACE</div>
            {grant.lines.map((l) => <span key={l}>{l}</span>)}
            <div className="reward-totals">
              <b>Tech Parts {save.techParts}</b>
              <b>Style Tokens {save.styleTokens}</b>
              <b>★ {totalStars(save)} total</b>
            </div>
          </div>
        )}
        {grant.lines.length === 0 && !bossLost && (
          <div className="reward-box quiet">
            <span>{isBoss ? `${championName} is already defeated — no duplicate reward, and no second unlock.` : 'No new rewards this time. Improve your stars or position to earn more.'}</span>
          </div>
        )}

        <div className="row result-actions">
          {eliminated && (
            <>
              <button type="button" className="btn-main" onClick={onRetry}>Race again</button>
              <button type="button" className="btn-side" onClick={onContinue}>Back to campaign</button>
            </>
          )}
          {!eliminated && bossLost ? (
            <>
              <button type="button" className="btn-main" onClick={onRetry}>Try again</button>
              <button type="button" className="btn-side" onClick={onContinue}>Back to campaign</button>
            </>
          ) : !eliminated ? (
            <>
              <button type="button" className="btn-main" onClick={onContinue}>Continue</button>
              <button type="button" className="btn-side" onClick={onRetry}>Race again</button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
