/**
 * The garage turntable. Mounts the real `GarageStage` renderer for the selected racer and
 * tears it down when the selection or the tab changes, so the hub never leaks WebGL contexts.
 */
import { useEffect, useRef } from 'react';
import { GarageStage } from '../game/garage/garageStage';
import type { CampaignSave } from '../game/campaign/campaign';
import type { RacerDef } from '../game/campaign/worldData';

export function GaragePreview({
  racer,
  locked,
  save,
  label,
}: {
  racer: RacerDef;
  locked: boolean;
  save: CampaignSave;
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<GarageStage | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stage: GarageStage | null = null;
    try {
      stage = new GarageStage({ canvas, save });
      stageRef.current = stage;
    } catch {
      return; // no WebGL: the spec sheet below still describes the machine
    }
    const onResize = () => stage?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      stage?.dispose();
      stageRef.current = null;
    };
    // The save only matters for cosmetics; rebuild when the paint/outfit/trail change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.cosmetics.equipped.paint, save.cosmetics.equipped.outfit, save.cosmetics.equipped.trail]);

  useEffect(() => {
    stageRef.current?.setRacer(racer, { locked, save });
  }, [racer, locked, save]);

  return (
    <div className="garage-stage" data-locked={locked}>
      <canvas ref={canvasRef} className="garage-canvas" aria-label={label} role="img" />
      <span className="garage-stage-hint">drag to spin</span>
    </div>
  );
}
