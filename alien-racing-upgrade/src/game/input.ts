export type TouchAction = "left" | "right" | "drift" | "brake";

export interface InputState {
  steer: number;
  drift: boolean;
  brake: boolean;
}

const PREVENT_DEFAULT = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "ShiftLeft", "ShiftRight", "Enter",
]);
const LEFT_KEYS = new Set(["ArrowLeft", "KeyA"]);
const RIGHT_KEYS = new Set(["ArrowRight", "KeyD"]);
const DRIFT_KEYS = new Set(["ShiftLeft", "ShiftRight", "Space"]);
const BRAKE_KEYS = new Set(["ArrowDown", "KeyS"]);
const NITRO_KEYS = new Set(["ArrowUp", "KeyW", "Enter", "KeyN"]);

/** Combines keyboard and multi-touch button state into one steering/drift/brake state. */
export class InputManager {
  private keys = new Set<string>();
  private touch: Record<TouchAction, boolean> = { left: false, right: false, drift: false, brake: false };
  private nitroQueued = false;

  private onKeyDown = (e: KeyboardEvent) => {
    if (PREVENT_DEFAULT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    if (NITRO_KEYS.has(e.code)) this.nitroQueued = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => this.reset();

  attach(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  detach(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
  }

  setTouch(action: TouchAction, pressed: boolean): void {
    this.touch[action] = pressed;
  }

  pressNitro(): void {
    this.nitroQueued = true;
  }

  /** Returns true once per nitro press. */
  takeNitro(): boolean {
    const v = this.nitroQueued;
    this.nitroQueued = false;
    return v;
  }

  get state(): InputState {
    let steer = 0;
    for (const k of this.keys) {
      if (LEFT_KEYS.has(k)) steer -= 1;
      if (RIGHT_KEYS.has(k)) steer += 1;
    }
    if (this.touch.left) steer -= 1;
    if (this.touch.right) steer += 1;
    const drift = this.touch.drift || [...this.keys].some((k) => DRIFT_KEYS.has(k));
    const brake = this.touch.brake || [...this.keys].some((k) => BRAKE_KEYS.has(k));
    return { steer: Math.max(-1, Math.min(1, steer)), drift, brake };
  }

  reset(): void {
    this.keys.clear();
    this.touch.left = false;
    this.touch.right = false;
    this.touch.drift = false;
    this.touch.brake = false;
    this.nitroQueued = false;
  }
}
