import { VEHICLE_SETTINGS } from './vehicleSettings';
import type { CameraMode } from './raceSettings';
import type { QualityChoice } from './quality';

/** Player-adjustable options. Saved on the device so they survive restarts. */
export interface PlayerSettings {
  /** Multiplier on touch/keyboard steering (0.5 = gentle, 1.5 = sharp). */
  steeringSensitivity: number;
  sfxMuted: boolean;
  musicMuted: boolean;
  cameraMode: CameraMode;
  /** Render quality: 'auto' adapts to the device, or lock a tier. */
  quality: QualityChoice;
}

export const STEERING_SENSITIVITY_RANGE = { min: 0.5, max: 1.5, step: 0.05 } as const;

const STORAGE_KEY = 'alienRacing.settings.v1';

export const DEFAULT_SETTINGS: PlayerSettings = {
  steeringSensitivity: VEHICLE_SETTINGS.steering_sensitivity_default,
  sfxMuted: false,
  musicMuted: false,
  cameraMode: 'normal',
  quality: 'auto',
};

export function loadSettings(): PlayerSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PlayerSettings>;
    const sens = Number(parsed.steeringSensitivity);
    return {
      steeringSensitivity: Number.isFinite(sens)
        ? Math.min(STEERING_SENSITIVITY_RANGE.max, Math.max(STEERING_SENSITIVITY_RANGE.min, sens))
        : DEFAULT_SETTINGS.steeringSensitivity,
      sfxMuted: Boolean(parsed.sfxMuted),
      musicMuted: Boolean(parsed.musicMuted),
      cameraMode: parsed.cameraMode === 'close' || parsed.cameraMode === 'far' ? parsed.cameraMode : 'normal',
      quality: parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high' ? parsed.quality : 'auto',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: PlayerSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable (private browsing). Settings then last only this session.
  }
}
