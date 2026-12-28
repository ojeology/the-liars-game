/**
 * Browser verification harness for the Stage 1 campaign (test-only build, not shipped).
 * Query parameters:
 *   ?race=<raceId>   mounts the real RaceView with that campaign race and the saved campaign
 *   ?hub=1           mounts the real CampaignHub (campaign map / garage / pilots / settings)
 *
 * Window helpers: __w (GameWorld), __harness.step / drawNow / autoInput / placePlayer.
 * requestAnimationFrame is disabled so simulation can be stepped deterministically on
 * software WebGL; every screenshot is rendered from real WebGL via drawNow().
 */
import { useEffect, useState } from 'react';
import App from '../src/App';
import { createRoot } from 'react-dom/client';
import { CampaignHub } from '../src/components/CampaignHub';
import { RaceView } from '../src/components/RaceView';
import { GameWorld } from '../src/game/GameWorld';
import { loadSettings } from '../src/game/config/playerSettings';
import { loadCampaign, RACE_BY_ID, saveCampaign, type CampaignSave } from '../src/game/campaign/campaign';
import { TRAINING_RACE_DEF } from '../src/game/campaign/campaignData';

declare global {
  interface Window {
    __w: GameWorld | null;
    __harness: Record<string, unknown>;
    __started?: string[];
    __exited?: boolean;
  }
}

window.__w = null;
const origStart = GameWorld.prototype.start;
GameWorld.prototype.start = function patchedStart(this: GameWorld) {
  window.__w = this;
  (window as unknown as { __worldStarts: number }).__worldStarts = ((window as unknown as { __worldStarts?: number }).__worldStarts ?? 0) + 1;
  origStart.call(this);
};

// Deterministic stepping: no internal animation frame loop.
window.requestAnimationFrame = () => 0;
window.cancelAnimationFrame = () => undefined;

const params = new URLSearchParams(window.location.search);

function RaceHost({ raceId }: { raceId: string }) {
  const [save] = useState<CampaignSave>(() => loadCampaign());
  return (
    <RaceView
      settings={loadSettings()}
      race={RACE_BY_ID[raceId as keyof typeof RACE_BY_ID] ?? TRAINING_RACE_DEF}
      save={save}
      onSettingsChange={() => undefined}
      onSaveChange={(s) => { saveCampaign(s); (window as unknown as { __save?: CampaignSave }).__save = s; }}
      onExit={() => { window.__exited = true; }}
    />
  );
}

function HubHost() {
  const [save, setSave] = useState<CampaignSave>(() => loadCampaign());
  const settings = loadSettings();
  useEffect(() => {
    (window as unknown as { __hubSave?: CampaignSave }).__hubSave = save;
  }, [save]);
  return (
    <CampaignHub
      settings={settings}
      save={save}
      onChange={(next) => { saveCampaign(next); setSave(next); }}
      onStartRace={(id) => { (window.__started ??= []).push(id); }}
      onReplayIntro={() => undefined}
      onSettingsChange={() => undefined}
    />
  );
}

/** Advances the simulation by `steps` 1/60 s frames (logic + transforms, no GPU draw). */
function step(steps: number, controller?: () => { steer?: number; brake?: boolean } | null): void {
  const w = window.__w!;
  const ww = w as unknown as {
    simulate(dt: number): void; render(dt: number): void;
    renderer: { render: (s: unknown, c: unknown) => void };
    input: { read: () => { steer: number; brake: boolean } };
  };
  const origInput = ww.input.read.bind(ww.input);
  const origRender = ww.renderer.render;
  ww.renderer.render = () => undefined;
  if (controller) {
    ww.input.read = () => {
      const c = controller();
      const orig = origInput();
      return {
        steer: c?.steer ?? orig.steer,
        brake: c?.brake ?? orig.brake,
      };
    };
  }
  for (let i = 0; i < steps; i++) { ww.simulate(1 / 60); ww.render(1 / 60); }
  if (controller) ww.input.read = origInput;
  ww.renderer.render = origRender;
}

/** Renders one genuine WebGL frame (used for screenshots). */
function drawNow(): void {
  window.__w?.render?.(1 / 60);
}

/** Simple steering-line autopilot (follows the track, avoids rocks/crates, uses green gates). */
function autoInput(): { steer: number; brake: boolean } {
  const w = window.__w! as unknown as {
    kartIndex: number;
    track: { count: number; headings: number[]; points: Array<{ x: number; z: number }>; rightX: number[]; rightZ: number[] };
    physics: { state: { x: number; z: number; heading: number } };
    obstacles: { instances: Array<{ x: number; z: number; radius: number }> };
  };
  const st = w.physics.state;
  let want = 0;
  for (const o of w.obstacles.instances) {
    const dx = o.x - st.x, dz = o.z - st.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 2 && dist < 30) {
      const side = dx * w.track.rightX[w.kartIndex] + dz * w.track.rightZ[w.kartIndex];
      want = side > 0 ? -4.8 : 4.8;
    }
  }
  let look = 17;
  if (Math.abs(want) > 0.5) look = 12;
  const j = (w.kartIndex + look) % w.track.count;
  const p = w.track.points[j];
  const tx = p.x + w.track.rightX[j] * want, tz = p.z + w.track.rightZ[j] * want;
  let e = Math.atan2(tx - st.x, tz - st.z) - st.heading;
  while (e > Math.PI) e -= Math.PI * 2;
  while (e < -Math.PI) e += Math.PI * 2;
  return { steer: Math.max(-1, Math.min(1, -e * 3.4)), brake: false };
}

/** Moves the player near a centre-line sample (debug positioning for screenshots). */
function placePlayer(sample: number, lateral = 0, speed = 0): void {
  const w = window.__w! as unknown as {
    track: { count: number; points: Array<{ x: number; y: number; z: number }>; headings: number[]; rightX: number[]; rightZ: number[] };
    kartIndex: number; lapTracker: { resync(i: number): void } | null;
    physics: { reset(x: number, z: number, heading: number, y: number): void; state: { forwardSpeed: number } };
    chase: { snap(s: unknown): void };
  };
  const i = ((sample % w.track.count) + w.track.count) % w.track.count;
  const p = w.track.points[i];
  w.physics.reset(p.x + w.track.rightX[i] * lateral, p.z + w.track.rightZ[i] * lateral, w.track.headings[i], p.y + 0.4);
  w.physics.state.forwardSpeed = speed;
  w.kartIndex = i;
  (w as unknown as { recovering?: boolean }).recovering = false;
  w.lapTracker?.resync(i);
  w.chase.snap(w.physics.state);
  step(1);
  drawNow();
}

window.__harness = { step, drawNow, autoInput, placePlayer };

const root = document.createElement('div');
root.id = 'harness-root';
document.body.appendChild(root);
const raceId = params.get('race');
createRoot(root).render(params.has('app') ? <App /> : raceId ? <RaceHost raceId={raceId} /> : <HubHost />);
