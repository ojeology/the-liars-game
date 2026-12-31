import { useEffect, useState } from 'react';
import type { GameWorld } from '../game/GameWorld';

/**
 * `?perf=1` overlay: the numbers a portal's QA team asks for, on the screen where you can see
 * them while playing. Frame-time percentiles matter more than an average FPS — a game that
 * averages 60 but spikes to 90 ms feels broken.
 */
export function PerfOverlay({ world }: { world: GameWorld }) {
  const [stat, setStat] = useState(() => world.getPerfStats());
  useEffect(() => {
    const id = setInterval(() => setStat(world.getPerfStats()), 400);
    return () => clearInterval(id);
  }, [world]);
  const s = stat.summary;
  const color = (ms: number, budget: number) => (ms <= budget ? '#b6ff3b' : ms <= budget * 1.5 ? '#ffd23f' : '#ff6b7a');
  return (
    <div className="perf-overlay" role="status" aria-label="Performance">
      <div className="perf-head">
        <b>{s.fps.toFixed(0)}</b> fps
        <span data-tier={stat.tier}>{stat.tier.toUpperCase()}</span>
      </div>
      <dl>
        <div><dt>P50</dt><dd style={{ color: color(s.p50, 16.7) }}>{s.p50.toFixed(1)} ms</dd></div>
        <div><dt>P95</dt><dd style={{ color: color(s.p95, 33) }}>{s.p95.toFixed(1)} ms</dd></div>
        <div><dt>P99</dt><dd style={{ color: color(s.p99, 50) }}>{s.p99.toFixed(1)} ms</dd></div>
        <div><dt>render</dt><dd>{stat.renderMs.toFixed(1)} ms</dd></div>
        <div><dt>calls</dt><dd>{stat.drawCalls}</dd></div>
        <div><dt>tris</dt><dd>{Math.round(stat.triangles / 1000)}k</dd></div>
        <div><dt>scale</dt><dd>{stat.renderScale.toFixed(2)}×</dd></div>
        <div><dt>fx</dt><dd>{stat.postFx ? 'bloom' : 'off'}{stat.shadows ? ' · shadow' : ''}</dd></div>
      </dl>
      <small>detected {stat.detected} · {s.frames} frames</small>
    </div>
  );
}
