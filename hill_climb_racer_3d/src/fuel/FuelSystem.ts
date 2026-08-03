import { FUEL_MAX, FUEL_PICKUP_AMOUNT } from '../core/constants'
import type { VehicleInputState } from '../vehicle/VehiclePhysics'
import { burnPerSecond } from './FuelModel'

/**
 * The live fuel tank.
 *
 * Holds no Three.js and no DOM, for the same reason `VehiclePhysics` does not: it is simulation
 * state, and keeping it that way lets the burn rules be asserted headlessly instead of by
 * eyeballing a gauge.
 *
 * Fuel-out behaviour is the user's explicit choice for this slice: the **engine cuts and the
 * player coasts**, keeping steering and brakes. It is deliberately *not* a game over — that
 * escalation belongs to M6's state machine, which will treat "stranded with an empty tank" as
 * one of the three ported failure conditions. Coasting is the interesting version anyway: roll
 * onto a descent and you may still reach the next canister.
 */
export class FuelSystem {
  private fuel = FUEL_MAX

  /** Restore a full tank for a new run. */
  reset(): void {
    this.fuel = FUEL_MAX
  }

  /**
   * Reused by `gate()`. Allocating a control state per fixed step would mean 120 short-lived
   * objects a second on the hot path, which the rest of the simulation deliberately avoids —
   * `ObstacleSpawner`'s bounds object and `VehiclePhysics`'s scratch vectors exist for the same
   * reason. Same idiom as `VehicleInput.sample()`, with the same caveat: do not retain it.
   */
  private readonly gated: VehicleInputState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    lean: 0,
    jump: false,
  }

  /** Percent remaining, 0..FUEL_MAX. */
  get level(): number {
    return this.fuel
  }

  /** Normalised 0..1, for the gauge. */
  get fraction(): number {
    return this.fuel / FUEL_MAX
  }

  get isEmpty(): boolean {
    return this.fuel <= 0
  }

  /**
   * Burn for one step.
   *
   * `dt` must come from the caller's fixed-timestep accumulator, like the physics. Burning
   * against raw frame time would make the game cheaper at high frame rates, and would put the
   * tank out of step with `FuelPlanner`, whose predictions assume this exact rate.
   */
  step(dt: number, throttle: number, brake: number, grade: number): void {
    if (this.fuel <= 0) {
      this.fuel = 0
      return
    }
    this.fuel = Math.max(0, this.fuel - burnPerSecond(throttle, brake, grade) * dt)
  }

  /** Collect a canister. Clamped at FUEL_MAX, as in `main.py:251`'s `min(100, fuel + 30)`. */
  refill(amount: number = FUEL_PICKUP_AMOUNT): void {
    this.fuel = Math.min(FUEL_MAX, this.fuel + amount)
  }

  /**
   * Apply the empty-tank engine cut to a control state.
   *
   * Never mutates `input`. `VehicleInput.sample()` hands back a stable, reused object, so writing
   * through to it would leave throttle pinned at zero for every later reader in the frame —
   * including after a mid-frame refill. The return value is this system's own reused object rather
   * than a fresh copy, so the per-step path stays allocation-free; do not retain it across steps.
   *
   * Only throttle is cut. Brakes, steering and lean keep working, which is what makes a dead tank a
   * predicament rather than a loss of control.
   */
  gate(input: VehicleInputState): VehicleInputState {
    this.gated.throttle = this.isEmpty ? 0 : input.throttle
    this.gated.brake = input.brake
    this.gated.steer = input.steer
    this.gated.lean = input.lean
    this.gated.jump = input.jump
    return this.gated
  }
}
