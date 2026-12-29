/**
 * Player vehicle factory.
 *
 * Marcus drives Vanguard-1 (the hand-built kart with cosmetics applied). Every unlocked
 * world champion drives the machine they were beaten in, so selecting a champion in the
 * garage changes what you actually race in — not just a colour swap.
 */
import * as THREE from 'three';
import { createKartModel, type RaceResult } from './kartModel';
import { createAlienVehicle } from './alienVehicles';
import { specsForRacer, type OpponentSpec, type RacerDef } from '../campaign/worldData';
import type { KartState } from './kartPhysics';
import type { DeployFrame, DriverRig, WeaponFrame } from '../characters/driverRig';

export interface PlayerVehicle {
  root: THREE.Group;
  driver: DriverRig | null;
  /** Local-space rear tyre contact points (skid marks). */
  rearTireLeft: THREE.Vector3;
  rearTireRight: THREE.Vector3;
  /** Local-space exhaust points (flame particles). */
  exhaustPoints: THREE.Vector3[];
  update(state: KartState, dt: number, time: number, result: RaceResult, headBoost?: number, deploy?: DeployFrame, weapon?: WeaponFrame): void;
  reactImpact(strength: number): void;
  dispose(): void;
}

/** Champion spec used to build their machine (same builder as their boss car). */
export function championSpecFor(racer: RacerDef): OpponentSpec {
  return {
    id: racer.id,
    name: racer.name,
    species: racer.species,
    personality: 'champion',
    vehicle: racer.vehicle,
    vehicleLabel: racer.vehicleLabel,
    description: racer.description,
    strength: racer.ability.name,
    weakness: '',
    palette: racer.palette,
    driverPalette: racer.driverPalette,
    // Display specs are 0-100; the AI/handling range is ~44-48 m/s and ~48-56 grip.
    // Mapping keeps every champion inside the existing difficulty band while making the
    // machine the garage advertises the machine you actually drive.
    stats: {
      topSpeed: 40 + specsForRacer(racer.id).speed * 0.08,
      cornerGrip: 30 + specsForRacer(racer.id).grip * 0.3,
      awareness: 0.95,
      maxClean: 15,
    },
    scale: racer.scale,
    crest: racer.crest,
    build: racer.build,
  };
}

export interface PlayerLook {
  paint: { paint: number; paintDark: number; nose: number; pods: number; stripe: number; glow: number };
  trail: number;
  driverPalette?: Record<string, number>;
}

export function createPlayerVehicle(racer: RacerDef, look: PlayerLook): PlayerVehicle {
  if (racer.id === 'hero') {
    const kart = createKartModel({
      driver: 'human',
      theme: 'hero',
      plateNumber: '1',
      palette: {
        paint: look.paint.paint, paintDark: look.paint.paintDark, nose: look.paint.nose,
        pods: look.paint.pods, stripe: look.paint.stripe, glow: look.paint.glow, flame: look.trail,
      },
      driverPalette: look.driverPalette,
    });
    return {
      root: kart.root,
      driver: kart.driver,
      rearTireLeft: kart.rearTireLeft,
      rearTireRight: kart.rearTireRight,
      exhaustPoints: kart.exhaustPoints,
      update: (state, dt, time, result, headBoost, deploy, weapon) => kart.update(state, dt, time, result, headBoost, deploy, weapon),
      reactImpact: (strength) => kart.reactImpact(strength),
      dispose: () => kart.dispose(),
    };
  }
  const spec = championSpecFor(racer);
  const vehicle = createAlienVehicle(spec);
  const wide = racer.scale >= 1.2;
  return {
    root: vehicle.root,
    driver: vehicle.driver ?? null,
    // Champion machines are bigger: their tyre marks and flames sit further out.
    rearTireLeft: new THREE.Vector3(wide ? -1.2 : -0.85, 0.12, -1.2),
    rearTireRight: new THREE.Vector3(wide ? 1.2 : 0.85, 0.12, -1.2),
    exhaustPoints: [new THREE.Vector3(0, 0.7, -1.7), new THREE.Vector3(-0.45, 0.7, -1.7), new THREE.Vector3(0.45, 0.7, -1.7)],
    update: (state, dt, time, result, _headBoost, deploy, weapon) => vehicle.update(state, dt, time, result, { deploy, weapon }),
    reactImpact: () => { /* alien vehicles have no separate impact rig */ },
    dispose: () => vehicle.dispose(),
  };
}
