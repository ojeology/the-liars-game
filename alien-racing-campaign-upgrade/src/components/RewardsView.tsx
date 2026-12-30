import { useMemo, useRef, useState } from 'react';
import {
  addBoughtPerk,
  armDailyPerk,
  claimDailyMission,
  DAILY_MISSIONS,
  EXTRA_SPIN_COST,
  freeSpinAvailable,
  PERK_DEFS,
  performDailySpin,
  SPIN_WHEEL,
  STREAK_REWARDS,
  type DailyState,
  type PerkId,
  type SpinReward,
  type StreakReward,
} from '../game/campaign/dailyRewards';
import type { CampaignSave } from '../game/campaign/campaign';

interface RewardsViewProps {
  save: CampaignSave;
  daily: DailyState;
  onSaveChange: (next: CampaignSave) => void;
  onDailyChange: (next: DailyState) => void;
  onNote: (msg: string | null) => void;
}

const SEG = 360 / SPIN_WHEEL.length;

/**
 * Daily Spin Prize Wheel, 7-Day Streak Rewards, Race-Validated Daily Missions & Consumable Perks.
 * Recovered from `alien-racing-visual-overhaul.zip` and integrated cleanly into the 7-world hub.
 */
export function RewardsView({ save, daily, onSaveChange, onDailyChange, onNote }: RewardsViewProps) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<{ reward: SpinReward; streak: StreakReward | null } | null>(null);
  const [flash, setFlash] = useState(false);
  const rotRef = useRef(0);
  const free = freeSpinAvailable(daily);

  const gradient = useMemo(() => {
    const stops = SPIN_WHEEL.map((s, i) => `${s.color} ${i * SEG}deg ${(i + 1) * SEG}deg`).join(', ');
    return `conic-gradient(from ${-SEG / 2}deg, ${stops})`;
  }, []);

  const doSpin = () => {
    if (spinning) return;
    const index = Math.floor(Math.random() * SPIN_WHEEL.length);
    const outcome = performDailySpin(daily, save.styleTokens, { forcedIndex: index });
    if (!outcome.ok) {
      onNote(outcome.reason ?? 'Cannot spin');
      return;
    }
    setResult(null);
    setSpinning(true);
    onNote(null);

    // Land segment `index` directly under the top pointer after several dramatic spins.
    const target = 360 * 5 - index * SEG;
    const current = rotRef.current;
    const base = current - (current % 360);
    const nextRot = base + 360 * 5 + ((target - (base % 360)) % 360 + 360) % 360;
    rotRef.current = nextRot;
    setRotation(nextRot);

    window.setTimeout(() => {
      setSpinning(false);
      setResult({ reward: outcome.reward, streak: outcome.streakBonus });
      const nextSave: CampaignSave = {
        ...save,
        techParts: Math.max(0, save.techParts + outcome.techDelta),
        styleTokens: Math.max(0, save.styleTokens + outcome.styleDelta),
      };
      onDailyChange(outcome.nextState);
      onSaveChange(nextSave);
      if (outcome.reward.jackpot) {
        setFlash(true);
        window.setTimeout(() => setFlash(false), 1600);
      }
      const streakTxt = outcome.streakBonus ? ` + Day ${outcome.nextState.streakDay} Streak (${outcome.streakBonus.label})` : '';
      onNote(`Won ${outcome.reward.label}${streakTxt}!`);
    }, 4200);
  };

  const arm = (id: PerkId) => {
    const next = daily.armedPerk === id ? null : id;
    const r = armDailyPerk(daily, next);
    if (r.ok) {
      onDailyChange(r.nextState);
      onNote(next ? `${PERK_DEFS.find((p) => p.id === id)?.name} armed for your next race!` : 'Perk disarmed');
    } else {
      onNote(r.reason ?? 'Cannot arm perk');
    }
  };

  const buy = (id: PerkId) => {
    const def = PERK_DEFS.find((p) => p.id === id);
    if (!def) return;
    if (save.techParts < def.cost) {
      onNote(`Need ${def.cost} Tech Parts for ${def.name}`);
      return;
    }
    const nextSave = { ...save, techParts: save.techParts - def.cost };
    const nextDaily = addBoughtPerk(daily, id);
    onSaveChange(nextSave);
    onDailyChange(nextDaily);
    onNote(`Bought ${def.name}! Arm it below for your next race.`);
  };

  const claimMission = (id: typeof DAILY_MISSIONS[number]['id']) => {
    const r = claimDailyMission(daily, id);
    if (!r.ok) {
      onNote(r.reason ?? 'Complete the goal first');
      return;
    }
    onDailyChange(r.nextState);
    onSaveChange({
      ...save,
      techParts: save.techParts + r.tech,
      styleTokens: save.styleTokens + r.style,
    });
    onNote(`Mission claimed! +${r.tech} Tech Parts, +${r.style} Style Tokens!`);
  };

  return (
    <section className="hub-panel" aria-label="Daily Spin and Perks" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto' }}>
      <div className="panel-head">
        <div>
          <h2>Daily Spin, Streaks &amp; Perks</h2>
          <small style={{ opacity: 0.72 }}>1 free spin every calendar day · Streak bonuses grow Day 1 → Day 7</small>
        </div>
        <span className="garage-wallet">◆ {save.styleTokens} Style · ⚙ {save.techParts} Tech · {daily.spinCount} spins</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Left Column: 8-Segment Animated Daily Spin Prize Wheel */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.9rem', background: 'rgba(0,0,0,0.28)', borderRadius: '18px', padding: '1.1rem', border: '1px solid rgba(255,255,255,0.12)' }}>
          <div style={{ position: 'relative', width: '250px', height: '250px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ position: 'absolute', top: '-10px', zIndex: 10, fontSize: '26px', color: '#ffd23f', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.85))' }}>▼</div>
            <div
              style={{
                width: '240px',
                height: '240px',
                borderRadius: '50%',
                position: 'relative',
                background: gradient,
                border: flash ? '6px solid #ffd23f' : '6px solid rgba(255,255,255,0.25)',
                boxShadow: flash ? '0 0 42px #ffd23f' : '0 10px 30px rgba(0,0,0,0.55)',
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? 'transform 4.2s cubic-bezier(0.12, 0.72, 0.12, 1)' : 'none',
              }}
            >
              {SPIN_WHEEL.map((s, i) => (
                <span
                  key={i}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: '92px',
                    marginLeft: '-46px',
                    marginTop: '-10px',
                    textAlign: 'center',
                    fontSize: '10px',
                    fontWeight: 900,
                    color: '#100c1e',
                    textTransform: 'uppercase',
                    transformOrigin: 'center center',
                    transform: `rotate(${i * SEG}deg) translateY(-76px)`,
                    pointerEvents: 'none',
                  }}
                >
                  {s.label}
                </span>
              ))}
              <div
                style={{
                  position: 'absolute', left: '50%', top: '50%', width: '54px', height: '54px',
                  marginLeft: '-27px', marginTop: '-27px', borderRadius: '50%',
                  background: '#160936', border: '3px solid #ffd23f', color: '#ffd23f',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', fontWeight: 900,
                }}
              >
                ★
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-main"
            disabled={spinning || (!free && save.styleTokens < EXTRA_SPIN_COST)}
            onClick={doSpin}
            style={{ width: '100%', maxWidth: '250px' }}
          >
            {spinning ? 'Spinning…' : free ? 'FREE DAILY SPIN!' : `Spin Again (◆ ${EXTRA_SPIN_COST})`}
          </button>

          {result && (
            <div style={{ textAlign: 'center', padding: '0.5rem 0.9rem', borderRadius: '12px', background: result.reward.jackpot ? 'rgba(255,64,84,0.28)' : 'rgba(45,226,230,0.16)', border: '1px solid rgba(255,255,255,0.2)', fontSize: '13px', fontWeight: 800 }}>
              {result.reward.jackpot ? '🎉 JACKPOT! ' : 'Won: '}
              <span style={{ color: result.reward.color }}>{result.reward.label}</span>
              {result.streak && <div style={{ fontSize: '11px', color: '#ffd23f', marginTop: '2px' }}>+ Day {daily.streakDay} Streak Bonus: {result.streak.label}</div>}
            </div>
          )}

          {/* 7-Day Daily Spin Streak Strip */}
          <div style={{ width: '100%' }}>
            <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.1em', color: '#ffd23f', marginBottom: '6px', textTransform: 'uppercase' }}>
              7-Day Spin Streak (Day {daily.streakDay || 0}/7)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
              {STREAK_REWARDS.map((sr) => {
                const claimed = sr.day <= daily.streakDay;
                return (
                  <div
                    key={sr.day}
                    style={{
                      padding: '5px 2px', borderRadius: '8px', textAlign: 'center', fontSize: '9px', fontWeight: 800,
                      background: claimed ? 'rgba(255,210,63,0.26)' : 'rgba(255,255,255,0.06)',
                      border: claimed ? '1px solid #ffd23f' : '1px solid rgba(255,255,255,0.12)',
                      color: claimed ? '#fff' : 'rgba(255,255,255,0.65)',
                    }}
                  >
                    <div>D{sr.day}</div>
                    <div style={{ opacity: 0.85, fontSize: '8px' }}>{sr.tech ? `${sr.tech}⚙` : `${sr.style}◆`}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Daily Missions + Consumable Race Perks */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Daily Missions */}
          <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: '18px', padding: '1rem', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.12em', color: '#2de2e6', textTransform: 'uppercase', marginBottom: '8px' }}>
              Daily Missions (Verified by Real Races)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {DAILY_MISSIONS.map((m) => {
                const cur = Math.min(m.target, daily.missionProgress[m.id] ?? 0);
                const done = cur >= m.target;
                const claimed = daily.missionClaimed[m.id];
                return (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '8px 10px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: 800 }}>{m.title} <span style={{ color: '#2de2e6', fontSize: '11px' }}>({cur}/{m.target})</span></div>
                      <div style={{ fontSize: '11px', opacity: 0.72 }}>{m.description}</div>
                      <div style={{ fontSize: '10px', color: '#ffd23f', marginTop: '2px' }}>Reward: +{m.techReward}⚙ · +{m.styleReward}◆</div>
                    </div>
                    <button
                      type="button"
                      className={claimed ? 'btn-side btn-small' : done ? 'btn-main btn-small' : 'btn-side btn-small'}
                      disabled={!done || claimed}
                      onClick={() => claimMission(m.id)}
                    >
                      {claimed ? 'Claimed' : done ? 'Claim' : `${cur}/${m.target}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Consumable Race Perks */}
          <div style={{ background: 'rgba(0,0,0,0.28)', borderRadius: '18px', padding: '1rem', border: '1px solid rgba(255,255,255,0.12)' }}>
            <div style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.12em', color: '#ff9a2e', textTransform: 'uppercase', marginBottom: '8px' }}>
              Consumable Race Perks {daily.armedPerk ? `· Armed: ${PERK_DEFS.find((p) => p.id === daily.armedPerk)?.name}` : ''}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
              {PERK_DEFS.map((p) => {
                const count = daily.perkInventory[p.id] ?? 0;
                const isArmed = daily.armedPerk === p.id;
                return (
                  <div key={p.id} style={{ padding: '8px', borderRadius: '12px', background: isArmed ? 'rgba(45,226,230,0.18)' : 'rgba(255,255,255,0.05)', border: isArmed ? `1.5px solid ${p.color}` : '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '12px' }}>{p.icon} {p.name}</strong>
                      <span style={{ fontSize: '11px', fontWeight: 900, color: p.color }}>×{count}</span>
                    </div>
                    <small style={{ fontSize: '10px', opacity: 0.72, lineHeight: 1.25 }}>{p.blurb}</small>
                    <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                      <button type="button" className={isArmed ? 'btn-side btn-small' : 'btn-main btn-small'} style={{ flex: 1, padding: '4px 6px', fontSize: '10px' }} disabled={count <= 0 && !isArmed} onClick={() => arm(p.id)}>
                        {isArmed ? 'Armed' : 'Arm'}
                      </button>
                      <button type="button" className="btn-side btn-small" style={{ padding: '4px 6px', fontSize: '10px' }} disabled={save.techParts < p.cost} onClick={() => buy(p.id)}>
                        +{p.cost}⚙
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
