/**
 * Shared pilot portrait map.
 *
 * The eight AI portraits were only wired into the Pilot Archive, so in a race the cast had no
 * faces at all. This module is the single place that maps a racer id to their portrait, so the
 * hub, the archive and the in-race rival callouts all use the same artwork and the images are
 * inlined once into the single-file build.
 */
import marcusImg from '../../assets/pilots/marcus.jpg?inline';
import r0Img from '../../assets/pilots/r0z1k.jpg?inline';
import vesperImg from '../../assets/pilots/vesperbloom.jpg?inline';
import magmaraImg from '../../assets/pilots/magmara.jpg?inline';
import frostImg from '../../assets/pilots/frostmaw.jpg?inline';
import duneImg from '../../assets/pilots/duneka.jpg?inline';
import neridaImg from '../../assets/pilots/nerida.jpg?inline';
import astraImg from '../../assets/pilots/astravorn.jpg?inline';

/** Stage ids, champion racer ids and the hero all resolve to the same portrait artwork. */
export const PILOT_PORTRAITS: Record<string, string> = {
  hero: marcusImg,
  // stage keys
  robot: r0Img, jungle: vesperImg, volcano: magmaraImg, ice: frostImg,
  desert: duneImg, ocean: neridaImg, cosmic: astraImg,
  // champion racer ids as they appear in a race
  'r0-z1k': r0Img, 'vesper-bloom': vesperImg, magmara: magmaraImg, 'frostmaw-krell': frostImg,
  'duneka-rai': duneImg, 'nerida-abyss': neridaImg, 'astra-vorn': astraImg,
};

/** Portrait for a racer id, or null when that rival is a mid-grid grunt with no artwork. */
export function pilotPortrait(id: string | null | undefined): string | null {
  if (!id) return null;
  return PILOT_PORTRAITS[id] ?? null;
}
