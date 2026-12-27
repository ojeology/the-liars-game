import { useEffect, useState } from 'react';
import type { GameWorld, HudSnapshot } from '../game/GameWorld';

/** Polls the game's HUD snapshot ~12 times per second. The game loop itself is never driven by React. */
export function useHud(world: GameWorld | null): HudSnapshot | null {
  const [snapshot, setSnapshot] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    if (!world) return;
    setSnapshot(world.getHud());
    const id = window.setInterval(() => setSnapshot(world.getHud()), 80);
    return () => window.clearInterval(id);
  }, [world]);

  return snapshot;
}
