/** Plain-language machine class, used by the garage spec sheet. */
import type { VehicleKind } from '../campaign/worldData';

export const VEHICLE_CLASS: Partial<Record<VehicleKind, string>> = {
  kart: 'Balanced kart',
  mech: 'Armoured mech-cart',
  hover: 'Hover cradle',
  truck: 'Heavy hauler',
  monster: 'Monster truck',
  speedster: 'Blade speeder',
  bike: 'Lance bike',
  star: 'Star-frame',
  trike: 'Trike',
};
