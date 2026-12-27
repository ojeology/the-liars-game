import { useEffect, useMemo, useRef, useState } from 'react';
import { LandingBackdrop } from '../game/landing/landingBackdrop';
import { PlayerSettings, STEERING_SENSITIVITY_RANGE } from '../game/config/playerSettings';
import type { CameraMode } from '../game/config/raceSettings';
import {
  buyCosmetic, buyUpgrade, COSMETICS, COSMETIC_SLOTS, defaultSave, equipCosmetic, nextOpenRace,
  qualifyingStars, raceProgress, saveCampaign, selectCharacter, unequipCosmetic, upgradeCost, upgradeEffects, totalStars, UPGRADE_STAR_REQUIREMENTS,
  BOSS_STAR_REQUIREMENT, CHARACTER_DEFS, NEXT_TERRITORY_PREVIEW, RACE_BY_ID, RACE_DEFS, TOTAL_QUALIFYING_STARS,
  UPGRADE_DEFS, UPGRADE_MAX_LEVEL, type CampaignSave, type CosmeticSlot, type RaceId,
} from '../game/campaign/campaign';
import { COSMETIC_SLOT_LABEL, OPPONENT_ROSTER } from '../game/campaign/campaignData';
import { formatTime } from '../game/racing/formatTime';

interface CampaignHubProps {
  settings: PlayerSettings;
  save: CampaignSave;
  onChange: (next: CampaignSave) => void;
  onStartRace: (id: RaceId) => void;
  onStartTraining: () => void;
  onReplayIntro: () => void;
  onSettingsChange: (next: PlayerSettings) => void;
}

type View = 'map' | 'garage' | 'pilots' | 'settings';

/** Robot Territory campaign map: race selection, garage (Tech upgrades + cosmetic shop), pilots and settings. */
export function CampaignHub({ settings, save, onChange, onStartRace, onStartTraining, onReplayIntro, onSettingsChange }: CampaignHubProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState<View>('map');
  const [sel, setSel] = useState<RaceId>(() => nextOpenRace(save) ?? 'race1');
  const [garageTab, setGarageTab] = useState<'tech' | 'shop'>('tech');
  const [shopSlot, setShopSlot] = useState<CosmeticSlot>('paint');
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    const backdrop = new LandingBackdrop(canvasRef.current);
    return () => backdrop.dispose();
  }, []);

  const progress = useMemo(() => raceProgress(save), [save]);
  const stars = qualifyingStars(save);
  const nextId = nextOpenRace(save);
  const selected = RACE_BY_ID[sel];
  const selectedState = progress.find((p) => p.race.id === sel)!;
  const eff = upgradeEffects(save);

  const apply = (next: CampaignSave, message?: string) => {
    saveCampaign(next);
    onChange(next);
    setNote(message ?? null);
  };
  const resetProgress = () => {
    try { localStorage.removeItem('alienRacing.level1.bestLapMs'); } catch { /* storage unavailable */ }
    apply(defaultSave(), 'Progress reset — back to Race 1, First Contact. Good luck out there!');
    setSel('race1');
    setView('map');
  };
  const nav: Array<{ id: View; label: string }> = [
    { id: 'map', label: 'Campaign' }, { id: 'garage', label: 'Garage' }, { id: 'pilots', label: 'Pilots' }, { id: 'settings', label: 'Settings' },
  ];
  const lockReason = (id: RaceId): string => {
    const r = RACE_BY_ID[id];
    const prev = RACE_DEFS.find((x) => x.order === r.order - 1);
    if (prev && !progress.find((p) => p.race.id === prev.id)?.completed) return `Complete ${prev.name} first`;
    if (id === 'race6') {
      const need = BOSS_STAR_REQUIREMENT - stars;
      return need > 0 ? `Earn ${need} more qualifying star${need === 1 ? '' : 's'} to face the champion (${stars}/${BOSS_STAR_REQUIREMENT})` : 'Locked';
    }
    return 'Locked';
  };

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#2a0f5c]">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="hub-shade" />

      <div className="hub">
        <header className="hub-bar">
          <div className="hub-brand">
            <b>ALIEN RACING</b>
            <span>Stage 1 · Robot Territory</span>
          </div>
          <div className="hub-wallet" aria-label="Currencies">
            <span className="wallet tech"><i>⚙</i> {save.techParts} <small>Tech Parts</small></span>
            <span className="wallet style"><i>◆</i> {save.styleTokens} <small>Style Tokens</small></span>
            <span className="wallet stars"><i>★</i> {stars}/{TOTAL_QUALIFYING_STARS} <small>Qualifying stars</small></span>
          </div>
          <nav className="hub-nav" aria-label="Campaign sections">
            {nav.map((n) => (
              <button key={n.id} type="button" className="hub-tab" aria-pressed={view === n.id} onClick={() => { setNote(null); setView(n.id); }}>{n.label}</button>
            ))}
          </nav>
        </header>

        {note && <div className="hub-note" role="status">{note}</div>}

        {view === 'map' && (
          <div className="hub-map">
            <section className="hub-races" aria-label="Race list">
              <div className="stage-line">
                <strong>STAGE 1 · ROBOT TERRITORY</strong>
                <span>{save.stageCompleted ? 'Territory complete' : `Boss unlocks at ${BOSS_STAR_REQUIREMENT}★ (${stars}/${BOSS_STAR_REQUIREMENT})`}</span>
              </div>
              <div className="race-grid">
                {progress.map((p) => {
                  const r = p.race;
                  const state = !p.unlocked ? 'locked' : p.completed ? 'done' : 'ready';
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className="race-card"
                      data-state={state}
                      data-selected={sel === r.id}
                      data-next={nextId === r.id}
                      onClick={() => { setNote(null); setSel(r.id); }}
                    >
                      <span className="race-num">{r.order}</span>
                      <span className="race-body">
                        <b>{r.name}</b>
                        <small>{r.kind === 'tutorial' ? 'Solo tutorial' : r.kind === 'boss' ? 'Boss race' : `${r.opponents.length} rivals · ${r.laps} laps`}</small>
                        <em data-state={state}>{!p.unlocked ? 'LOCKED' : p.completed ? 'CLEARED' : r.id === 'race6' ? 'READY' : 'NEXT'}</em>
                      </span>
                      <span className="race-mark">
                        {r.kind === 'boss' ? (
                          <i className={p.completed ? 'trophy on' : 'trophy'} title="Robot Showdown">🏆</i>
                        ) : (
                          <span className="mini-stars" aria-label={`${p.stars} of ${r.kind === 'tutorial' ? 1 : 3} stars`}>
                            {Array.from({ length: r.kind === 'tutorial' ? 1 : 3 }, (_, i) => <i key={i} data-on={i < p.stars}>★</i>)}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn-main"
                onClick={onStartTraining}
                style={{ width: '100%', marginTop: 10 }}
              >
                🎯 TRAINING GROUNDS — test every power freely (no rewards)
              </button>
              {save.stageCompleted && (
                <div className="territory-preview">
                  <b>{NEXT_TERRITORY_PREVIEW.tagline}</b>
                  <span>{NEXT_TERRITORY_PREVIEW.name} — {NEXT_TERRITORY_PREVIEW.description}</span>
                </div>
              )}
            </section>

            <section className="hub-detail" aria-label={`${selected.name} details`}>
              <div className="detail-head">
                <div>
                  <span className="kicker">{selected.subtitle}</span>
                  <h2>{selected.name}</h2>
                </div>
                <span className="reward-pill">+{selected.techReward} Tech{selected.styleReward ? ` · +${selected.styleReward} Style` : ''}</span>
              </div>
              <p className="detail-desc">{selected.description}</p>

              {selected.boss && (
                <div className="boss-card">
                  <span className="opp-dot" style={{ background: '#ff4058' }} />
                  <div>
                    <b>{selected.boss.name} · {selected.boss.species}</b>
                    <small>{selected.boss.vehicleLabel}</small>
                    <em>{selected.boss.strength}</em>
                  </div>
                </div>
              )}
              {selected.opponents.length > 0 && (
                <div className="opp-list" aria-label="Opponents">
                  {selected.opponents.map((o) => (
                    <div key={o.id} className="opp-chip">
                      <span className="opp-dot" style={{ background: `#${o.palette.body.toString(16).padStart(6, '0')}` }} />
                      <div>
                        <b>{o.name}</b>
                        <small>{o.vehicleLabel}</small>
                        <em>{o.personality} · {o.strength}</em>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="detail-stars">
                {selected.kind === 'tutorial' && <span className="star-req on">★ Cross the finish line — no position, time or rivals required</span>}
                {selected.kind === 'qualifier' && (
                  <>
                    <span className="star-req on">★ Finish the race</span>
                    <span className="star-req">★★ Finish in the top three</span>
                    <span className="star-req">★★★ {selected.challenge?.label}</span>
                  </>
                )}
                {selected.kind === 'boss' && (
                  <span className="star-req on">★ Finish ahead of {selected.boss?.name ?? 'R0-Z1K'} to conquer Robot Territory</span>
                )}
              </div>

              <div className="detail-actions">
                {selectedState.unlocked ? (
                  <button type="button" className="btn-main start-race" onClick={() => onStartRace(sel)}>
                    {selected.kind === 'boss' ? 'Challenge the Champion' : selectedState.completed ? 'Race again' : 'Start race'}
                  </button>
                ) : (
                  <button type="button" className="btn-side" disabled aria-disabled="true">Locked</button>
                )}
                {!selectedState.unlocked && <span className="lock-reason">{lockReason(sel)}</span>}
                {selectedState.unlocked && !selectedState.completed && <span className="friendly-note">{selected.kind === 'tutorial' ? 'Solo run · 2 laps' : `${selected.laps} laps · rivals start ahead of you`}</span>}
                {selectedState.bestPosition !== null && selectedState.bestTimeMs !== null && selectedState.unlocked && (
                  <span className="friendly-note">Best: P{selectedState.bestPosition} · {formatTime(selectedState.bestTimeMs)}</span>
                )}
              </div>
            </section>
          </div>
        )}

        {view === 'garage' && (
          <section className="hub-panel" aria-label="Garage">
            <div className="panel-head">
              <h2>Garage</h2>
              <div className="seg">
                <button type="button" aria-pressed={garageTab === 'tech'} onClick={() => { setNote(null); setGarageTab('tech'); }}>Tech Upgrades</button>
                <button type="button" aria-pressed={garageTab === 'shop'} onClick={() => { setNote(null); setGarageTab('shop'); }}>Cosmetic Shop</button>
              </div>
              <span className="garage-wallet">⚙ {save.techParts} Tech · ◆ {save.styleTokens} Style</span>
            </div>

            {garageTab === 'tech' && (
              <>
                <div className="upgrade-grid">
                  {UPGRADE_DEFS.map((def) => {
                    const lv = save.upgrades[def.id];
                    const cost = upgradeCost(lv + 1);
                    const maxed = cost === null;
                    const stars = totalStars(save);
                    const req = UPGRADE_STAR_REQUIREMENTS[lv + 1] ?? 0;
                    const locked = !maxed && stars < req;
                    const can = !maxed && !locked && save.techParts >= (cost ?? 0);
                    return (
                      <div key={def.id} className="upgrade-card" data-testid={`upgrade-${def.id}`}>
                        <div className="up-head"><b>{def.name}</b><span>Level {lv} / {UPGRADE_MAX_LEVEL}</span></div>
                        <div className="pips">{Array.from({ length: UPGRADE_MAX_LEVEL }, (_, i) => <i key={i} data-on={i < lv} />)}</div>
                        <p>{def.blurb}</p>
                        <small>Per level: {def.perLevel}</small>
                        <div className="up-foot">
                          <span>{maxed ? 'MAXED' : locked ? `🔒 Lvl ${lv + 1} needs ${req}★ — you have ${stars}★` : `Next level: ${cost} Tech`}</span>
                          <button type="button" className="btn-main btn-small" disabled={!can} onClick={() => {
                            const r = buyUpgrade(save, def.id);
                            if (r.ok) apply(r.save, `${def.name} upgraded to level ${lv + 1} — the change applies immediately in your next race.`);
                            else setNote(r.reason ?? 'Cannot upgrade');
                          }}>Upgrade</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="garage-live">
                  <b>Live effects:</b> Top speed ×{eff.topSpeedMul.toFixed(2)} · Acceleration ×{eff.accelMul.toFixed(2)} · Gate cooldown {eff.gateCooldown.toFixed(1)}s · Volt Surge {eff.voltDuration.toFixed(2)}s · Shield {eff.shieldDuration.toFixed(1)}s · Recovery from mines {eff.mineDisrupt.toFixed(2)}s at {Math.round(eff.mineSpeedKeep * 100)}% speed
                </div>
              </>
            )}

            {garageTab === 'shop' && (
              <>
                <div className="slot-tabs">
                  {COSMETIC_SLOTS.map((slot) => (
                    <button key={slot} type="button" aria-pressed={shopSlot === slot} onClick={() => { setNote(null); setShopSlot(slot); }}>
                      {COSMETIC_SLOT_LABEL[slot]}
                    </button>
                  ))}
                  <span className="slot-note">Cosmetics are purely visual — they never change performance.</span>
                </div>
                <div className="shop-grid">
                  {COSMETICS.filter((c) => c.slot === shopSlot).map((c) => {
                    const owned = save.cosmetics.owned.includes(c.id);
                    const equipped = save.cosmetics.equipped[c.slot] === c.id;
                    const canBuy = save.styleTokens >= c.cost;
                    return (
                      <div key={c.id} className="shop-card" data-equipped={equipped} data-owned={owned}>
                        <span className="swatch" style={{ background: c.palette ? `#${c.palette.paint.toString(16).padStart(6, '0')}` : c.trail ? `#${c.trail.toString(16).padStart(6, '0')}` : '#4f6cff' }} />
                        <div className="shop-info">
                          <b>{c.name}</b>
                          <small>{c.description}</small>
                          <em>{equipped ? 'Equipped' : owned ? 'Owned' : `${c.cost} Style Tokens`}</em>
                        </div>
                        {equipped ? (
                          <button type="button" className="btn-side btn-small" disabled={c.cost === 0} onClick={() => { const r = unequipCosmetic(save, c.slot); apply(r.save, `${c.name} unequipped`); }}>{c.cost === 0 ? 'Default' : 'Unequip'}</button>
                        ) : owned ? (
                          <button type="button" className="btn-main btn-small" onClick={() => { const r = equipCosmetic(save, c.id); if (r.ok) apply(r.save, `${c.name} equipped`); else setNote(r.reason ?? ''); }}>Equip</button>
                        ) : (
                          <button type="button" className="btn-main btn-small" disabled={!canBuy} onClick={() => { const r = buyCosmetic(save, c.id); if (r.ok) apply(r.save, `${c.name} bought — equip it now!`); else setNote(r.reason ?? 'Cannot buy'); }}>Buy</button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {view === 'pilots' && (
          <section className="hub-panel" aria-label="Pilots">
            <div className="panel-head">
              <h2>Pilots</h2>
              <span className="garage-wallet">Choose your racer · the vehicle and ability change with them</span>
            </div>
            <div className="pilot-grid">
              {(['hero', 'robot'] as const).map((id) => {
                const def = CHARACTER_DEFS[id];
                const unlocked = save.characters.includes(id);
                const selectedNow = save.selectedCharacter === id;
                const isRobot = id === 'robot';
                return (
                  <div key={id} className="pilot-card" data-locked={!unlocked} data-selected={selectedNow}>
                    <div className={`pilot-art ${isRobot ? 'robot' : 'hero'}`} aria-hidden="true">{isRobot ? 'R0' : 'MV'}</div>
                    <div className="pilot-info">
                      <span className="kicker">{unlocked ? def.title : 'Locked racer'}</span>
                      <h3>{unlocked ? def.name : isRobot ? 'R0-Z1K' : def.name}</h3>
                      <p>{unlocked ? def.description : 'The Robot Champion of Robot Territory. Defeat R0-Z1K in Race 6 · Robot Showdown to unlock him as a playable racer.'}</p>
                      <small><b>{def.abilityName}:</b> {def.abilityDescription}</small>
                    </div>
                    {unlocked ? (
                      <button type="button" className={selectedNow ? 'btn-side btn-small' : 'btn-main btn-small'} disabled={selectedNow} onClick={() => { const r = selectCharacter(save, id); if (r.ok) apply(r.save, `${def.name} selected — he will drive in your next race`); }}>
                        {selectedNow ? 'Selected' : 'Select'}
                      </button>
                    ) : (
                      <span className="pilot-lock">LOCKED · defeat R0-Z1K</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="rivals-strip">
              <div className="kicker">ALIEN RIVALS OF ROBOT TERRITORY</div>
              <div className="rivals-row">
                {Object.values(OPPONENT_ROSTER).map((o) => (
                  <span key={o.id} className="rival-pill" title={o.strength}>
                    <i style={{ background: `#${o.palette.body.toString(16).padStart(6, '0')}` }} />
                    <b>{o.name}</b>
                    <small>{o.vehicleLabel} · {o.personality}</small>
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {view === 'settings' && <SettingsView settings={settings} onChange={onSettingsChange} onReplayIntro={onReplayIntro} onResetProgress={resetProgress} />}
      </div>
    </div>
  );
}

function SettingsView({ settings, onChange, onReplayIntro, onResetProgress }: { settings: PlayerSettings; onChange: (n: PlayerSettings) => void; onReplayIntro: () => void; onResetProgress: () => void }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const cameras: CameraMode[] = ['close', 'normal', 'far'];
  const { min, max, step } = STEERING_SENSITIVITY_RANGE;
  return (
    <section className="hub-panel settings-panel" aria-label="Settings">
      <div className="panel-head"><h2>Settings</h2></div>
      <label className="field">
        <span>Steering sensitivity <b>{settings.steeringSensitivity.toFixed(2)}</b></span>
        <input type="range" min={min} max={max} step={step} value={settings.steeringSensitivity} aria-label="Steering sensitivity" onChange={(e) => onChange({ ...settings, steeringSensitivity: Number(e.target.value) })} />
      </label>
      <div className="row">
        <button type="button" className="btn-side" aria-pressed={!settings.sfxMuted} onClick={() => onChange({ ...settings, sfxMuted: !settings.sfxMuted })}>Sound {settings.sfxMuted ? 'off' : 'on'}</button>
        <button type="button" className="btn-side" aria-pressed={!settings.musicMuted} onClick={() => onChange({ ...settings, musicMuted: !settings.musicMuted })}>Music {settings.musicMuted ? 'off' : 'on'}</button>
      </div>
      <div className="field">
        <span>Camera distance</span>
        <div className="row">
          {cameras.map((m) => <button key={m} type="button" className="btn-side" aria-pressed={settings.cameraMode === m} onClick={() => onChange({ ...settings, cameraMode: m })}>{m[0].toUpperCase() + m.slice(1)}</button>)}
        </div>
      </div>
      <button type="button" className="btn-side" onClick={onReplayIntro}>Replay opening cinematic</button>
      <div className="field">
        <span>Start over</span>
        <button
          type="button"
          className="btn-side"
          aria-label="Reset campaign progress"
          style={confirmReset ? { borderColor: '#ff5a6e', color: '#ff8a9a' } : undefined}
          onClick={() => {
            if (confirmReset) { onResetProgress(); setConfirmReset(false); }
            else setConfirmReset(true);
          }}
        >
          {confirmReset ? 'Tap again to erase ALL progress' : 'Reset campaign progress'}
        </button>
        <small>Erases stars, Tech Parts, upgrades, cosmetics and the robot unlock, and removes your best lap. Your settings are kept.</small>
      </div>
    </section>
  );
}
