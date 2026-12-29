import { useEffect, useMemo, useRef, useState } from 'react';
import { LandingBackdrop } from '../game/landing/landingBackdrop';
import { PlayerSettings, STEERING_SENSITIVITY_RANGE } from '../game/config/playerSettings';
import type { CameraMode } from '../game/config/raceSettings';
import {
  buyCosmetic, buyUpgrade, COSMETICS, COSMETIC_SLOTS, defaultSave, equipCosmetic, garageRoster,
  markRacerSeen, nextOpenRace, raceProgress, saveCampaign, selectCharacter, stageProgress, starsAvailableTotal,
  totalStars, unequipCosmetic, upgradeCost, upgradeEffects, UPGRADE_STAR_REQUIREMENTS,
  CHARACTER_DEFS, NEXT_TERRITORY_PREVIEW, RACE_BY_ID, UPGRADE_DEFS, UPGRADE_MAX_LEVEL, WORLD_EVENTS,
  type CampaignSave, type CosmeticSlot, type RaceId, type StageId,
} from '../game/campaign/campaign';
import { COSMETIC_SLOT_LABEL } from '../game/campaign/campaignData';
import { SPEC_LABELS, specsForRacer, type RacerSpecs } from '../game/campaign/worldData';
import { GaragePreview } from './GaragePreview';
import { VEHICLE_CLASS } from '../game/vehicle/vehicleClass';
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
type GarageTab = 'racers' | 'tech' | 'shop';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
/** Elimination checkpoints are 20 s apart (mirrors EliminationDirector's config). */
const ELIMINATION_SECONDS = 20;
const shortWorld = (name: string) => name.split(' ')[0];

/**
 * Campaign hub for the seven worlds.
 * The world rail lists every territory (locked ones show their star requirement), the race
 * list shows that territory's events — qualifiers, the elimination race and the champion's
 * boss race — and the detail column explains the stars, rivals, hazard and signature
 * ability before you commit.
 */
export function CampaignHub({ settings, save, onChange, onStartRace, onStartTraining, onReplayIntro, onSettingsChange }: CampaignHubProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!canvasRef.current) return;
    const backdrop = new LandingBackdrop(canvasRef.current);
    return () => backdrop.dispose();
  }, []);
  const [view, setView] = useState<View>('map');
  const [stageId, setStageId] = useState<StageId>(() => {
    const next = nextOpenRace(save);
    return (next ? RACE_BY_ID[next].stage : 'robot') as StageId;
  });
  const [sel, setSel] = useState<RaceId>(() => nextOpenRace(save) ?? 'race1');
  const [garageTab, setGarageTab] = useState<GarageTab>('racers');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [shopSlot, setShopSlot] = useState<CosmeticSlot>('paint');
  const [note, setNote] = useState<string | null>(null);
  const [unlockedBurst, setUnlockedBurst] = useState<string | null>(null);

  const stages = useMemo(() => stageProgress(save), [save]);
  const progress = useMemo(() => raceProgress(save), [save]);
  const stars = totalStars(save);
  const starPool = starsAvailableTotal();
  const nextId = nextOpenRace(save);
  const stage = stages.find((s) => s.stage.id === stageId) ?? stages[0];
  const selected = RACE_BY_ID[sel] ?? stage.races[0].race;
  const selectedState = progress.find((p) => p.race.id === sel) ?? stage.races[0];
  const eff = upgradeEffects(save);
  const roster = useMemo(() => garageRoster(save), [save]);
  // The garage turntable always has a machine on it: the one you are pointing at, or the
  // one you are racing.
  const nextUp = useMemo(() => nextOpenRace(save), [save]);
  const preview = useMemo(() => {
    const entry = roster.find((r) => r.racer.id === (previewId ?? save.selectedCharacter)) ?? roster[0];
    const specs: RacerSpecs = specsForRacer(entry.racer.id);
    const specRows = (Object.keys(SPEC_LABELS) as Array<keyof RacerSpecs>).map((key) => ({
      key, label: SPEC_LABELS[key], value: specs[key],
    }));
    return { ...entry, specs, specRows };
  }, [roster, previewId, save.selectedCharacter]);
  const stageChampion = CHARACTER_DEFS[stage.stage.rewardRacerId];

  const apply = (next: CampaignSave, message?: string) => {
    saveCampaign(next);
    onChange(next);
    setNote(message ?? null);
  };

  /** Choosing a world keeps the highlighted race inside that world. */
  const chooseStage = (id: StageId) => {
    setNote(null);
    setStageId(id);
    const races = progress.filter((p) => p.race.stage === id);
    const open = races.find((r) => r.unlocked && !r.completed) ?? races.find((r) => r.unlocked) ?? races[0];
    if (open) setSel(open.race.id);
  };

  const resetProgress = () => {
    try { localStorage.removeItem('alienRacing.level1.bestLapMs'); } catch { /* storage unavailable */ }
    apply(defaultSave(), 'Progress reset — back to Robot Territory, First Contact. Good luck out there!');
    setSel('race1');
    setStageId('robot');
    setView('map');
  };

  const nav: Array<{ id: View; label: string }> = [
    { id: 'map', label: 'Campaign' }, { id: 'garage', label: 'Garage' },
    { id: 'pilots', label: 'Pilots' }, { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#2a0f5c]">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="hub-shade" />

      <div className="hub">
        <header className="hub-bar">
          <div className="hub-brand">
            <b>ALIEN RACING</b>
            <span>Stage {stage.stage.order} · {stage.stage.name}</span>
          </div>
          <div className="hub-wallet" aria-label="Currencies">
            <span className="wallet tech"><i>⚙</i> {save.techParts} <small>Tech Parts</small></span>
            <span className="wallet style"><i>◆</i> {save.styleTokens} <small>Style Tokens</small></span>
            <span className="wallet stars"><i>★</i> {stars}/{starPool} <small>Stars</small></span>
          </div>
          <nav className="hub-nav" aria-label="Campaign sections">
            {nav.map((n) => (
              <button key={n.id} type="button" className="hub-tab" aria-pressed={view === n.id} onClick={() => { setNote(null); setView(n.id); }}>{n.label}</button>
            ))}
          </nav>
        </header>

        {note && <div className="hub-note" role="status">{note}</div>}

        {view === 'map' && (
          <div className="hub-next" aria-label="Next race">
            <div className="hub-next-copy">
              <span className="kicker">CONTINUE CAMPAIGN</span>
              <b>{nextUp ? RACE_BY_ID[nextUp].name : 'Every race cleared'}</b>
              <small>
                {nextUp
                  ? `${stages.find((x) => x.stage.id === RACE_BY_ID[nextUp].stage)?.stage.name ?? ''} · ${RACE_BY_ID[nextUp].kind === 'boss' ? 'champion race' : RACE_BY_ID[nextUp].kind === 'elimination' ? 'elimination race' : `${RACE_BY_ID[nextUp].laps} laps`}`
                  : 'Replay any race to earn the stars you are missing.'}
              </small>
            </div>
            {nextUp && (
              <button type="button" className="btn-main hub-next-go" onClick={() => onStartRace(nextUp)}>
                RACE NOW ▶
              </button>
            )}
            <ol className="hub-next-steps">
              <li>1 · pick a world</li>
              <li>2 · pick an event</li>
              <li>3 · race</li>
            </ol>
          </div>
        )}

        {view === 'map' && (
          <div className="hub-map">
            <section className="hub-races" aria-label="Race list">
              <p className="hub-label">Step 1 — choose a world</p>
              <div className="world-rail" role="tablist" aria-label="Worlds">
                {stages.map((s) => (
                  <button
                    key={s.stage.id}
                    type="button"
                    role="tab"
                    className="world-tab"
                    aria-pressed={stageId === s.stage.id}
                    data-locked={!s.unlocked}
                    data-done={s.completed}
                    onClick={() => chooseStage(s.stage.id)}
                    title={s.unlocked ? s.stage.tagline : `Needs ${s.requirement}★ (${s.starsBefore}/${s.requirement})`}
                  >
                    <i style={{ background: hex(s.stage.accent) }} />
                    <b>{shortWorld(s.stage.name)}</b>
                    <small>{s.unlocked ? `${s.stars}/${s.maxStars}★` : `🔒 ${s.requirement}★`}</small>
                    {s.completed && <em aria-label="completed">✔</em>}
                  </button>
                ))}
              </div>

              <p className="hub-label">Step 2 — choose an event</p>
              <div className="stage-line">
                <strong>STAGE {stage.stage.order} · {stage.stage.name.toUpperCase()}</strong>
                <span>{stage.unlocked
                  ? `${stage.stars}/${stage.maxStars}★ · ${WORLD_EVENTS[stage.stage.event].name}`
                  : `Needs ${stage.requirement}★ total — you have ${stage.starsBefore}★`}</span>
              </div>

              <div className="race-grid">
                {stage.races.map((p) => {
                  const r = p.race;
                  const state = !p.unlocked ? 'locked' : p.completed ? 'done' : 'ready';
                  const kindLabel = r.kind === 'tutorial' ? 'Solo tutorial'
                    : r.kind === 'elimination' ? `Elimination · last out every ${ELIMINATION_SECONDS}s`
                      : r.kind === 'boss' ? 'Champion boss race' : `${r.opponents.length} rivals · ${r.laps} laps`;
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
                      <span className="race-num">{r.kind === 'boss' ? '★' : r.kind === 'elimination' ? '✖' : r.stageOrder}</span>
                      <span className="race-body">
                        <b>{r.name}</b>
                        <small>{kindLabel}</small>
                        <em data-state={state}>{!p.unlocked ? 'LOCKED' : p.completed ? 'CLEARED' : nextId === r.id ? 'NEXT UP' : 'READY'}</em>
                      </span>
                      <span className="race-mark">
                        {r.kind === 'boss' ? (
                          <i className={p.completed ? 'trophy on' : 'trophy'} title={`${stageChampion?.name ?? 'Champion'} showdown`}>🏆</i>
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

              <button type="button" className="btn-main" onClick={onStartTraining} style={{ width: '100%', marginTop: 10 }}>
                🎯 TRAINING GROUNDS — test every power freely (no rewards)
              </button>
              {stage.completed && (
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

              {selected.kind === 'elimination' && (
                <div className="boss-card" style={{ borderColor: 'rgba(255,210,63,0.6)', background: 'rgba(255,210,63,0.1)' }}>
                  <span className="opp-dot" style={{ background: '#ffd23f' }} />
                  <div>
                    <b>ELIMINATION RACE</b>
                    <small>Last place is knocked out at every {ELIMINATION_SECONDS}s checkpoint</small>
                    <em>Survive down to the final {selected.finalists ?? 3}, then the champion unlocks</em>
                  </div>
                </div>
              )}

              {selected.boss && (
                <div className="boss-card">
                  <span className="opp-dot" style={{ background: hex(selected.boss.palette.body) }} />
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
                      <span className="opp-dot" style={{ background: hex(o.palette.body) }} />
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
                    <span className="star-req">★★★ {selected.challenge?.label ?? 'Complete the challenge'}</span>
                  </>
                )}
                {selected.kind === 'elimination' && (
                  <>
                    <span className="star-req on">★ Survive the elimination</span>
                    <span className="star-req">★★ Never be last at a checkpoint</span>
                    <span className="star-req">★★★ {selected.challenge?.label ?? 'Win the elimination'}</span>
                  </>
                )}
                {selected.kind === 'boss' && (
                  <span className="star-req on">★ Beat {selected.boss?.name ?? 'the champion'} to conquer {stage.stage.name} and unlock the champion</span>
                )}
              </div>

              <div className="detail-actions">
                {selectedState.unlocked ? (
                  <button type="button" className="btn-main start-race" onClick={() => onStartRace(sel)}>
                    {selected.kind === 'boss' ? 'Challenge the Champion' : selected.kind === 'elimination' ? 'Enter the elimination' : selectedState.completed ? 'Race again' : 'Start race'}
                  </button>
                ) : (
                  <button type="button" className="btn-side" disabled aria-disabled="true">Locked</button>
                )}
                {!selectedState.unlocked && <span className="lock-reason">{selectedState.lockReason ?? 'Locked'}</span>}
                {selectedState.unlocked && !selectedState.completed && (
                  <span className="friendly-note">
                    {selected.kind === 'tutorial' ? 'Solo run · 2 laps'
                      : selected.kind === 'boss' ? 'Champion ability repeats on a cooldown — yours is once per race'
                        : selected.kind === 'elimination' ? 'Grid start · stay off last place'
                          : `${selected.laps} laps · rivals start ahead of you`}
                  </span>
                )}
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
                <button type="button" aria-pressed={garageTab === 'racers'} onClick={() => { setNote(null); setGarageTab('racers'); }}>Racers &amp; Vehicles</button>
                <button type="button" aria-pressed={garageTab === 'tech'} onClick={() => { setNote(null); setGarageTab('tech'); }}>Tech Upgrades</button>
                <button type="button" aria-pressed={garageTab === 'shop'} onClick={() => { setNote(null); setGarageTab('shop'); }}>Cosmetic Shop</button>
              </div>
              <span className="garage-wallet">⚙ {save.techParts} Tech · ◆ {save.styleTokens} Style</span>
            </div>

            {garageTab === 'racers' && (
              <>
                <div className="garage-full">
                  <div className="garage-hero">
                    <GaragePreview
                      racer={preview.racer}
                      locked={!preview.unlocked}
                      save={save}
                      label={`${preview.racer.name} and the ${preview.racer.vehicleLabel}`}
                    />
                    <div className="garage-hero-info">
                      <span className="kicker">{preview.unlocked ? preview.racer.species : 'Locked champion'}</span>
                      <h3>{preview.racer.name}</h3>
                      <p className="garage-title">{preview.racer.title}</p>
                      <p className="garage-desc">{preview.racer.description}</p>
                      <dl className="garage-facts">
                        <div><dt>Machine</dt><dd>{preview.racer.vehicleLabel}</dd></div>
                        <div><dt>Class</dt><dd>{VEHICLE_CLASS[preview.racer.vehicle] ?? preview.racer.vehicle}</dd></div>
                        <div><dt>Signature</dt><dd>{preview.racer.ability.name}</dd></div>
                        <div><dt>Status</dt><dd>{preview.unlocked ? (preview.selected ? 'In your garage · racing now' : 'In your garage') : 'Locked'}</dd></div>
                      </dl>
                      <p className="garage-tagline">{preview.racer.vehicleTagline}</p>
                      {preview.unlocked ? (
                        <button
                          type="button"
                          className={preview.selected ? 'btn-side' : 'btn-main'}
                          disabled={preview.selected}
                          onClick={() => {
                            const r = selectCharacter(save, preview.racer.id);
                            if (r.ok) {
                              setUnlockedBurst(preview.racer.id);
                              apply(markRacerSeen(r.save, preview.racer.id), `${preview.racer.name} selected — the ${preview.racer.vehicleLabel} is in your next race`);
                            }
                          }}
                        >
                          {preview.selected ? 'Racing this machine' : `Race the ${preview.racer.vehicleLabel}`}
                        </button>
                      ) : (
                        <p className="garage-unlock"><b>How to unlock</b> {preview.unlockHint}</p>
                      )}
                    </div>
                  </div>

                  <div className="garage-specs">
                    <h4>Machine spec</h4>
                    <p className="garage-specs-sub">Every machine in the game, unlocked or not. Numbers are the ones the race uses.</p>
                    {preview.specRows.map((row) => (
                      <div className="spec-row" key={row.key}>
                        <span>{row.label}</span>
                        <div className="spec-bar" aria-hidden="true"><i style={{ width: `${row.value}%` }} /></div>
                        <b>{row.value}</b>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="racer-grid garage-roster">
                  {roster.map(({ racer, unlocked, isNew, selected: selectedNow, unlockHint }) => {
                    const specs = specsForRacer(racer.id);
                    return (
                      <button
                        key={racer.id}
                        type="button"
                        className="racer-card"
                        data-locked={!unlocked}
                        data-selected={selectedNow}
                        data-preview={preview.racer.id === racer.id}
                        data-new={isNew}
                        data-testid={`racer-${racer.id}`}
                        onClick={() => setPreviewId(racer.id)}
                      >
                        <div className="racer-swatch" style={{ background: `linear-gradient(150deg, ${hex(racer.palette.body)}, ${hex(racer.palette.glow)})` }}>
                          <span>{initials(racer.name)}</span>
                        </div>
                        <div className="racer-info">
                          <span className="kicker">{unlocked ? racer.species : 'Locked champion'}</span>
                          <h3>{racer.name}</h3>
                          <small><b>{racer.ability.name}</b> · {racer.vehicleLabel}</small>
                          <div className="mini-specs" aria-hidden="true">
                            <span title={`Top speed ${specs.speed}`}><i style={{ height: `${specs.speed}%` }} /></span>
                            <span title={`Acceleration ${specs.accel}`}><i style={{ height: `${specs.accel}%` }} /></span>
                            <span title={`Cornering ${specs.grip}`}><i style={{ height: `${specs.grip}%` }} /></span>
                            <span title={`Weight ${specs.weight}`}><i style={{ height: `${specs.weight}%` }} /></span>
                          </div>
                          <em className={unlocked ? undefined : 'pilot-lock'}>
                            {unlocked ? `${specs.speed} speed · ${specs.grip} grip${selectedNow ? ' · selected' : ''}` : `LOCKED · ${unlockHint}`}
                          </em>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="garage-live">
                  <b>Selected:</b> {CHARACTER_DEFS[save.selectedCharacter]?.name ?? 'Marcus Vale'} · {CHARACTER_DEFS[save.selectedCharacter]?.abilityName}: {CHARACTER_DEFS[save.selectedCharacter]?.abilityDescription}
                  {' '}— champions unlock by beating them in their territory's boss race, and their machine becomes yours to race.
                  {' '}<span className="pilot-lock">LOCKED machines are shown with their real spec so you can plan.</span>
                </div>
                {unlockedBurst && <div className="unlock-burst" aria-hidden="true" onAnimationEnd={() => setUnlockedBurst(null)} />}
              </>
            )}

            {garageTab === 'tech' && (
              <>
                <div className="upgrade-grid">
                  {UPGRADE_DEFS.map((def) => {
                    const lv = save.upgrades[def.id];
                    const cost = upgradeCost(lv + 1);
                    const maxed = cost === null;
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
                        <span className="swatch" style={{ background: c.palette ? hex(c.palette.paint) : c.trail ? hex(c.trail) : '#4f6cff' }} />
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
              <span className="garage-wallet">Choose your racer · the vehicle and signature ability change with them</span>
            </div>
            <div className="pilot-grid">
              {roster.map(({ racer, unlocked, selected: selectedNow, unlockHint }) => (
                <div key={racer.id} className="pilot-card" data-locked={!unlocked} data-selected={selectedNow}>
                  <div className="pilot-art" style={{ background: `linear-gradient(160deg, ${hex(racer.palette.body)}, ${hex(racer.palette.glow)})`, color: '#10131c' }} aria-hidden="true">
                    {initials(racer.name)}
                  </div>
                  <div className="pilot-info">
                    <span className="kicker">{unlocked ? racer.species : 'Locked racer'}</span>
                    <h3>{racer.name}</h3>
                    <p>{unlocked ? racer.description : `${racer.name} is a world champion — beat them in their boss race to unlock their machine.`}</p>
                    <small><b>{racer.ability.name}:</b> {racer.ability.description}</small>
                  </div>
                  {unlocked ? (
                    <button type="button" className={selectedNow ? 'btn-side btn-small' : 'btn-main btn-small'} disabled={selectedNow} onClick={() => {
                      const r = selectCharacter(save, racer.id);
                      if (r.ok) apply(r.save, `${racer.name} selected — they will drive in your next race`);
                    }}>
                      {selectedNow ? 'Selected' : 'Select'}
                    </button>
                  ) : (
                    <span className="pilot-lock">LOCKED · {unlockHint}</span>
                  )}
                </div>
              ))}
            </div>
            <div className="rivals-strip">
              <div className="kicker">RIVALS OF {stage.stage.name.toUpperCase()}</div>
              <div className="rivals-row">
                {[...stage.races.flatMap((r) => [...r.race.opponents, ...(r.race.boss ? [r.race.boss] : [])])]
                  .filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i)
                  .map((o) => (
                    <span key={o.id} className="rival-pill" title={o.strength}>
                      <i style={{ background: hex(o.palette.body) }} />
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

function initials(name: string): string {
  return name.split(/[\s-]+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();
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
        <small>Erases stars, Tech Parts, upgrades, cosmetics and every champion unlock, and removes your best lap. Your settings are kept.</small>
      </div>
    </section>
  );
}
