import type { InputManager } from '../core/InputManager'
import type { VehicleInputState } from './VehiclePhysics'

const THROTTLE_KEYS = ['ArrowUp', 'KeyW'] as const
const BRAKE_KEYS = ['ArrowDown', 'KeyS'] as const
const STEER_LEFT_KEYS = ['ArrowLeft', 'KeyA'] as const
const STEER_RIGHT_KEYS = ['ArrowRight', 'KeyD'] as const
/**
 * Lean only bites while airborne (see `VehiclePhysics.updateAttitude`). Bound to Q/E rather
 * than sharing the throttle/brake keys, so a player holding throttle over a jump does not
 * involuntarily pitch the nose down.
 */
const LEAN_BACK_KEYS = ['KeyQ'] as const
const LEAN_FORWARD_KEYS = ['KeyE'] as const
/**
 * Jump. `InputManager` already calls `preventDefault` for Space, which matters here: without it
 * the browser scrolls the page on every jump.
 */
const JUMP_KEYS = ['Space'] as const

/**
 * Translates held keys into the normalised control state the physics consumes.
 *
 * Separated from `InputManager` so the physics never sees a keycode: the same
 * `VehicleInputState` can later be produced by a replay, an AI driver, or the
 * done-check's scripted inputs without touching the keyboard layer at all.
 */
export class VehicleInput {
  private readonly input: InputManager
  private readonly state: VehicleInputState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    lean: 0,
    jump: false,
  }

  constructor(input: InputManager) {
    this.input = input
  }

  /** Current control state. Returns a stable object — do not retain across steps. */
  sample(): VehicleInputState {
    this.state.throttle = this.input.axis(THROTTLE_KEYS)
    this.state.brake = this.input.axis(BRAKE_KEYS)
    this.state.steer =
      this.input.axis(STEER_RIGHT_KEYS) - this.input.axis(STEER_LEFT_KEYS)
    this.state.lean =
      this.input.axis(LEAN_BACK_KEYS) - this.input.axis(LEAN_FORWARD_KEYS)
    // Held state, not an edge. `VehiclePhysics` does the rising-edge detection, because it runs on
    // the fixed timestep and this is sampled once per frame — an edge computed here would be
    // consumed by whichever step happened to look first, or missed entirely on a frame with none.
    this.state.jump = this.input.axis(JUMP_KEYS) > 0
    return this.state
  }
}
