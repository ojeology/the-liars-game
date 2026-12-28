import { useMemo } from 'react';
import type { GameWorld, HudSnapshot } from '../game/GameWorld';

/**
 * Live race map: circuit, every racer in the field (colour-coded), finish line, rocks and crates,
 * nitro canisters, green PowerGates and live Pulse Mines.
 */
export function RaceMap({ world, hud }: { world: GameWorld; hud: HudSnapshot }) {
  const { map, box, outline, gatePts } = useMemo(() => {
    const m = world.getMap();
    const xs = m.path.map((p) => p[0]), zs = m.path.map((p) => p[1]);
    const pad = 30, x = Math.min(...xs) - pad, y = Math.min(...zs) - pad;
    return {
      map: m,
      box: `${x} ${y} ${Math.max(...xs) + pad - x} ${Math.max(...zs) + pad - y}`,
      outline: `M${m.path.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`,
      gatePts: world.greenGatePoints,
    };
  }, [world]);

  const deg = (h: number) => 180 - (h * 180) / Math.PI;
  const racers = hud.racers;
  const player = racers.find((r) => r.isPlayer);
  const rivals = racers.filter((r) => !r.isPlayer);
  return (
    <div className="hud-panel race-map" role="img" aria-label={`Race map. You are ${hud.position === 1 ? 'in the lead' : `in ${hud.position}`} of ${hud.totalRacers}.`}>
      <svg viewBox={box} aria-hidden="true">
        <path d={outline} fill="none" stroke="rgba(10,4,24,0.85)" strokeWidth={30} strokeLinejoin="round" />
        <path d={outline} fill="none" stroke="#f4effc" strokeWidth={17} strokeLinejoin="round" />
        {map.boosts.map(([x, z], i) => <circle key={`b${i}`} cx={x} cy={z} r={6} fill="#2fae4e" />)}
        {gatePts.map(([x, z], i) => <circle key={`g${i}`} cx={x} cy={z} r={7.5} fill="#2bff6b" stroke="#093a17" strokeWidth={2.5} />)}
        {map.hazards.map(([x, z], i) => <circle key={`h${i}`} cx={x} cy={z} r={5} fill="#9c7a55" />)}
        {hud.mines.map(([x, z], i) => (
          <g key={`m${i}`} transform={`translate(${x} ${z})`}>
            <circle r={13} fill="rgba(255,42,60,0.4)" />
            <polygon points="0,-11 10,0 0,11 -10,0" fill="#ff2438" stroke="#fff" strokeWidth={2.5} />
          </g>
        ))}
        <g transform={`translate(${map.start.x} ${map.start.z}) rotate(${deg(map.start.heading)})`}>
          <rect x={-19} y={-5} width={38} height={10} fill="#120524" />
          {[-15, -5, 5, 15].map((x, i) => <rect key={x} x={x - 4.5} y={i % 2 ? -5 : 0} width={9} height={5} fill="#ffffff" />)}
        </g>
        {rivals.map((r, i) =>
          r.isBoss ? (
            <g key={`r${i}`} transform={`translate(${r.x} ${r.z})`}>
              <circle r={17} fill="#ff4058" stroke="#120524" strokeWidth={5} />
              <circle r={7} fill="#ffe6e9" />
            </g>
          ) : (
            <circle key={`r${i}`} cx={r.x} cy={r.z} r={13} fill={r.color} stroke="#120524" strokeWidth={4.5} />
          ),
        )}
        {player && (
          <g transform={`translate(${player.x} ${player.z}) rotate(${deg(player.heading)})`}>
            <path d="M0 -25 L18 17 L0 8 L-18 17 Z" fill="#ff8a1f" stroke="#120524" strokeWidth={5} strokeLinejoin="round" />
          </g>
        )}
      </svg>
    </div>
  );
}
