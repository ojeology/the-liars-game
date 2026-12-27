import { DriveInput } from '../vehicle/kartPhysics';

export type ButtonName = 'left' | 'right' | 'drift' | 'brake';

const KEY_MAP: Record<string, ButtonName> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'drift',
  ShiftRight: 'drift',
  ArrowDown: 'brake',
  KeyS: 'brake',
};

/**
 * Merges on-screen touch buttons and keyboard keys into one DriveInput.
 * Touch buttons are driven by pointer events from the TouchControls component,
 * so several buttons can be held at once (e.g. steer right + drift).
 */
export class InputController {
  private buttons: Record<ButtonName, boolean> = { left: false, right: false, drift: false, brake: false };
  private keyButtons: Record<ButtonName, boolean> = { left: false, right: false, drift: false, brake: false };

  private readonly onKeyDown = (e: KeyboardEvent) => this.handleKey(e, true);
  private readonly onKeyUp = (e: KeyboardEvent) => this.handleKey(e, false);
  private readonly onBlur = () => this.releaseAll();

  attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.releaseAll();
  }

  setButton(name: ButtonName, pressed: boolean): void {
    this.buttons[name] = pressed;
  }

  releaseAll(): void {
    this.buttons = { left: false, right: false, drift: false, brake: false };
    this.keyButtons = { left: false, right: false, drift: false, brake: false };
  }

  private handleKey(e: KeyboardEvent, down: boolean): void {
    const name = KEY_MAP[e.code];
    if (!name) return;
    e.preventDefault();
    this.keyButtons[name] = down;
  }

  /** Current driver intent for this frame. */
  read(): DriveInput {
    const left = this.buttons.left || this.keyButtons.left;
    const right = this.buttons.right || this.keyButtons.right;
    const drift = this.buttons.drift || this.keyButtons.drift;
    const brake = this.buttons.brake || this.keyButtons.brake;
    // Steering is analogue in the physics: a held button ramps up through steering_response.
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    return { steer, drift, brake };
  }
}
