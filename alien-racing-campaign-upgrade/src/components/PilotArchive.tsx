import { useEffect, useMemo, useState } from 'react';
import {
  garageRoster,
  selectCharacter,
  stageProgress,
  type CampaignSave,
} from '../game/campaign/campaign';

type StageEntry = ReturnType<typeof stageProgress>[number];

/** Generated pilot portraits (photoreal human, alien and robot champions), inlined into the single-file build. */
const PORTRAITS: Record<string, string> = {
  hero: marcusImg, robot: r0Img, jungle: vesperImg, volcano: magmaraImg,
  ice: frostImg, desert: duneImg, ocean: neridaImg, cosmic: astraImg,
};
import { SPEC_LABELS, specsForRacer, type RacerSpecs } from '../game/campaign/worldData';
import { GaragePreview } from './GaragePreview';
import marcusImg from '../assets/pilots/marcus.jpg?inline';
import r0Img from '../assets/pilots/r0z1k.jpg?inline';
import vesperImg from '../assets/pilots/vesperbloom.jpg?inline';
import magmaraImg from '../assets/pilots/magmara.jpg?inline';
import frostImg from '../assets/pilots/frostmaw.jpg?inline';
import duneImg from '../assets/pilots/duneka.jpg?inline';
import neridaImg from '../assets/pilots/nerida.jpg?inline';
import astraImg from '../assets/pilots/astravorn.jpg?inline';
import { renderRacerThumbnail } from '../game/garage/portraits';
import { VEHICLE_CLASS } from '../game/vehicle/vehicleClass';

interface PilotArchiveProps {
  save: CampaignSave;
  activeStage: StageEntry;
  onApply: (next: CampaignSave, note?: string) => void;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/**
 * Dedicated Pilot Archive — strictly separate from the Vehicle Garage.
 * Browse every pilot (locked and unlocked) with large 3D character previews, cached
 * portrait artwork, bios, signature ability profiles, spec comparisons, and unlock routes.
 */
export function PilotArchive({ save, activeStage, onApply }: PilotArchiveProps) {
  const roster = useMemo(() => garageRoster(save), [save]);
  const [selectedId, setSelectedId] = useState<string>(save.selectedCharacter);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [showModel, setShowModel] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const queue = roster.map((r) => r.racer);
    const step = () => {
      const racer = queue.shift();
      if (!racer || cancelled) return;
      const url = renderRacerThumbnail(racer, save);
      if (url) setThumbs((prev) => (prev[racer.id] ? prev : { ...prev, [racer.id]: url }));
      if (queue.length) setTimeout(step, 0);
    };
    const id = setTimeout(step, 0);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roster]);

  const entry = roster.find((r) => r.racer.id === selectedId) ?? roster[0];
  const specs: RacerSpecs = specsForRacer(entry.racer.id);
  const specRows = (Object.keys(SPEC_LABELS) as Array<keyof RacerSpecs>).map((key) => ({
    key,
    label: SPEC_LABELS[key],
    value: specs[key],
  }));

  const worldRivals = useMemo(() => {
    return [...activeStage.races.flatMap((r) => [...r.race.opponents, ...(r.race.boss ? [r.race.boss] : [])])]
      .filter((o, i, arr) => arr.findIndex((x) => x.id === o.id) === i);
  }, [activeStage]);

  return (
    <section className="hub-panel" aria-label="Pilot Archive" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto' }}>
      <div className="panel-head">
        <div>
          <h2>Pilot Archive</h2>
          <small style={{ opacity: 0.75 }}>
            {save.characters.length}/{roster.length} Pilots Unlocked · Browse bios, signature abilities &amp; unlock routes (select vehicles &amp; upgrades in Garage)
          </small>
        </div>
        <span className="garage-wallet">★ {roster.filter((r) => r.unlocked).length} Unlocked · {roster.filter((r) => !r.unlocked).length} Locked</span>
      </div>

      {/* Top Featured Pilot Showcase + Full Dossier */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', alignItems: 'stretch' }}>
        <div style={{ position: 'relative', minHeight: '220px', borderRadius: '18px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.16)', background: '#0e0722' }}>
          {showModel ? <GaragePreview racer={entry.racer} save={save} locked={!entry.unlocked} label={entry.racer.name} /> : <img src={PORTRAITS[entry.racer.id] ?? thumbs[entry.racer.id]} alt={entry.racer.name} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: entry.unlocked ? 'none' : 'grayscale(0.85) brightness(0.55)' }} />}
          <div style={{ position: 'absolute', left: '12px', top: '12px', padding: '3px 10px', borderRadius: '99px', fontSize: '10px', fontWeight: 900, letterSpacing: '0.12em', textTransform: 'uppercase', background: entry.unlocked ? 'rgba(45,226,230,0.2)' : 'rgba(255,190,60,0.22)', border: `1px solid ${entry.unlocked ? '#2de2e6' : '#ffd23f'}`, color: entry.unlocked ? '#9cf8ff' : '#ffe27a' }}>
            {entry.unlocked ? '✓ UNLOCKED' : '🔒 LOCKED PREVIEW'}
          </div>
          <div style={{ position: 'absolute', right: '12px', bottom: '10px', fontSize: '10px', opacity: 0.65, background: 'rgba(0,0,0,0.5)', padding: '2px 8px', borderRadius: '99px' }}>
            <button type="button" onClick={() => setShowModel((v) => !v)} style={{ pointerEvents: "auto", background: "rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.35)", color: "#fff", borderRadius: 99, padding: "2px 10px", fontSize: 10, fontWeight: 800, cursor: "pointer" }}>{showModel ? "Portrait view" : "3D model view"}</button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '0.75rem', background: 'rgba(0,0,0,0.32)', borderRadius: '18px', padding: '1rem', border: '1px solid rgba(255,255,255,0.12)' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.18em', color: hex(entry.racer.palette.glow), textTransform: 'uppercase' }}>
              {entry.racer.species} · {VEHICLE_CLASS[entry.racer.vehicle]}
            </div>
            <h3 style={{ fontSize: '26px', fontWeight: 900, margin: '2px 0 4px', lineHeight: 1.05 }}>{entry.racer.name}</h3>
            <p style={{ fontSize: '12px', opacity: 0.85, lineHeight: 1.45, margin: '0 0 10px' }}>{entry.racer.description}</p>

            {/* Signature Ability Box */}
            <div style={{ padding: '8px 10px', borderRadius: '12px', background: 'rgba(255,255,255,0.06)', border: `1px solid ${hex(entry.racer.palette.glow)}55` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 900, color: '#ffd23f', textTransform: 'uppercase' }}>
                <span>⚡ {entry.racer.ability.name}</span>
                <span style={{ opacity: 0.78 }}>Range {entry.racer.ability.range}m · Boss CD {entry.racer.ability.bossCooldown}s</span>
              </div>
              <div style={{ fontSize: '11px', opacity: 0.82, marginTop: '3px' }}>{entry.racer.ability.description}</div>
            </div>

            {/* Pilot Machine Stat Bars (shown even for locked pilots!) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 14px', marginTop: '10px' }}>
              {specRows.map((row) => (
                <div key={row.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 800, opacity: 0.8 }}>
                    <span>{row.label}</span>
                    <span>{row.value}</span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '99px', background: 'rgba(255,255,255,0.1)', overflow: 'hidden', marginTop: '2px' }}>
                    <div style={{ height: '100%', width: `${row.value}%`, borderRadius: '99px', background: `linear-gradient(90deg, ${hex(entry.racer.palette.body)}, ${hex(entry.racer.palette.glow)})` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {entry.unlocked ? (
            <button
              type="button"
              className={entry.selected ? 'btn-side' : 'btn-main'}
              disabled={entry.selected}
              onClick={() => {
                const r = selectCharacter(save, entry.racer.id);
                if (r.ok) onApply(r.save, `${entry.racer.name} selected as your active pilot!`);
              }}
            >
              {entry.selected ? 'Active Pilot' : `Select ${entry.racer.name}`}
            </button>
          ) : (
            <div style={{ padding: '8px 12px', borderRadius: '12px', background: 'rgba(255,190,60,0.14)', border: '1px solid rgba(255,190,60,0.45)', fontSize: '12px', fontWeight: 800, color: '#ffe07d', textAlign: 'center' }}>
              🔒 Unlock Requirement: {entry.unlockHint}
            </div>
          )}
        </div>
      </div>

      {/* All 8 Pilot Roster Portrait Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: '8px' }}>
        {roster.map(({ racer, unlocked, selected }) => {
          const isActive = racer.id === entry.racer.id;
          const thumb = PORTRAITS[racer.id] ?? thumbs[racer.id];
          return (
            <button
              key={racer.id}
              type="button"
              onClick={() => setSelectedId(racer.id)}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px',
                padding: '6px', borderRadius: '14px', textAlign: 'center', cursor: 'pointer',
                background: isActive ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.3)',
                border: isActive ? '2px solid #ffd23f' : selected ? '2px solid #2de2e6' : '1px solid rgba(255,255,255,0.12)',
                opacity: unlocked ? 1 : 0.78,
                transition: 'transform 120ms ease, border-color 120ms ease',
              }}
            >
              <div style={{ width: '100%', aspectRatio: '16/10', borderRadius: '9px', overflow: 'hidden', position: 'relative', background: `linear-gradient(150deg, ${hex(racer.palette.body)}, #0b061d)` }}>
                {thumb ? (
                  <img src={thumb} alt={racer.name} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: unlocked ? 'none' : 'grayscale(0.75) brightness(0.6)' }} />
                ) : (
                  <div style={{ display: 'flex', height: '100%', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: '18px' }}>
                    {racer.name.slice(0, 2)}
                  </div>
                )}
                {!unlocked && (
                  <span style={{ position: 'absolute', top: '4px', right: '4px', background: 'rgba(0,0,0,0.72)', borderRadius: '6px', padding: '1px 5px', fontSize: '9px', fontWeight: 900, color: '#ffd23f' }}>🔒</span>
                )}
                {selected && (
                  <span style={{ position: 'absolute', top: '4px', left: '4px', background: '#2de2e6', borderRadius: '6px', padding: '1px 5px', fontSize: '9px', fontWeight: 900, color: '#09111e' }}>ACTIVE</span>
                )}
              </div>
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#fff' }}>{racer.name}</div>
              <div style={{ fontSize: '9px', opacity: 0.7, textTransform: 'uppercase' }}>{racer.ability.name}</div>
            </button>
          );
        })}
      </div>

      {/* Active World Rivals Strip */}
      <div className="rivals-strip">
        <div className="kicker">RIVALS OF {activeStage.stage.name.toUpperCase()}</div>
        <div className="rivals-row">
          {worldRivals.map((o) => (
            <span key={o.id} className="rival-pill" title={o.strength}>
              <i style={{ background: hex(o.palette.body) }} />
              <b>{o.name}</b>
              <small>{o.vehicleLabel} · {o.personality}</small>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
