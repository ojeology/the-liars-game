/**
 * Racer thumbnails for the garage roster.
 *
 * The roster used to show a coloured chip with the racer's initials — a card, not a
 * character. These thumbnails are rendered from the *same* machine factory the race uses,
 * once per racer, into a small JPEG that the cards use as their artwork. Results are cached
 * for the session, so switching tabs never re-renders.
 */
import * as THREE from 'three';
import { createPlayerVehicle } from '../vehicle/racerVehicle';
import { equippedLook } from '../campaign/campaign';
import type { CampaignSave } from '../campaign/campaign';
import type { RacerDef } from '../campaign/worldData';

const cache = new Map<string, string>();
let shared: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;

function rig() {
  if (shared) return shared;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(360, 200, false);
  renderer.setClearAlpha(0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x241a38, 1.15));
  const key = new THREE.DirectionalLight(0xfff3d6, 2.0);
  key.position.set(5, 9, 7);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.9);
  rim.position.set(-6, 4, -6);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(32, 360 / 200, 0.1, 80);
  shared = { renderer, scene, camera };
  return shared;
}

/** Renders one racer's machine to a data URL, or null when WebGL is unavailable. */
export function renderRacerThumbnail(racer: RacerDef, save: CampaignSave): string | null {
  const cached = cache.get(racer.id);
  if (cached) return cached;
  try {
    const { renderer, scene, camera } = rig();
    const look = racer.id === 'hero' ? equippedLook(save) : null;
    const vehicle = createPlayerVehicle(racer, {
      paint: look?.paint ?? {
        paint: racer.palette.body,
        paintDark: racer.palette.body2,
        nose: racer.palette.accent,
        pods: racer.palette.body2,
        stripe: racer.palette.accent,
        glow: racer.palette.glow,
      },
      trail: look?.trail ?? racer.palette.glow,
      driverPalette: look?.driverPalette,
    });
    const root = vehicle.root;
    root.rotation.y = -0.62; // three-quarter view so the character and the car both read
    scene.add(root);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const centre = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(centre);
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const halfW = Math.hypot(size.x, size.z) * 0.5;
    const dist = Math.max(size.y * 0.5 / Math.tan(vFov / 2), halfW / Math.tan(hFov / 2)) * 1.06 + 0.3;
    camera.position.set(dist * 0.22, centre.y + size.y * 0.42, dist);
    camera.lookAt(0, centre.y * 0.82, 0);
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.82);
    scene.remove(root);
    vehicle.dispose();
    cache.set(racer.id, url);
    return url;
  } catch {
    return null;
  }
}

/** Clears the cache (used when the hero's cosmetics change). */
export function clearRacerThumbnails(): void {
  cache.clear();
}
