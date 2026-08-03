import {
  FUEL_BUFFER_DIFFICULTY_GAIN,
  FUEL_NUDGE_STEP,
  FUEL_PICKUP_BUFFER,
  FUEL_PICKUP_RADIUS,
  FUEL_PLAN_STEP,
  FUEL_REACH_SAFETY,
  MAX_SPEED,
  TERRAIN_CORRIDOR_HALF_WIDTH,
  TERRAIN_SEED,
} from '../core/constants'
import { fuelRequiredPace } from '../core/difficulty'
import { clamp, mulberry32 } from '../utils/MathUtils'
import { burnPerSecond } from './FuelModel'

/**
 * Just enough of `HeightSampler` to march over. Structural rather than a concrete class so the
 * grade-weighting rule can be pinned against terrain whose slope is known exactly — a constant
 * incline — instead of being inferred from noise.
 */
export interface HeightSource {
  getHeight(x: number, z: number): number
}

/** Does a canister of `radius` at this position overlap something solid? */
export type BlockedTest = (x: number, z: number, radius: number) => boolean

export interface FuelPlan {
  /** World position for the canister. */
  x: number
  z: number
  /** Metres ahead of the planning origin. Always `> emptyDistance` and `<= reachCeiling`. */
  distance: number
  /** Where the tank runs dry at the planning cruise pace — the "fuel will be over here" point. */
  emptyDistance: number
  /** Furthest point reachable on this budget flat out. Strictly beyond `reachCeiling`. */
  maxReachDistance: number
  /** The playability ceiling: reachable flat out while still holding a fuel reserve. */
  reachCeiling: number
}

/**
 * How far ahead the march will ever look, metres. Not a termination condition — `burnPerSecond`
 * is floored above zero by `FUEL_LOAD_FLOOR` so every step spends something and the loop always
 * ends — but a bound on how much work one absurd call can do.
 */
const MARCH_LIMIT = 20000

/**
 * Decides where the next fuel canister goes by predicting where the tank will run dry.
 *
 * This is the 3D form of `main.py:_generate_fuel_pickups`. The 2D version walked the terrain
 * forward accumulating a slope-weighted cost and dropped the canister a fixed
 * `PICKUP_BUFFER_DISTANCE` **past** the point the tank would empty — its comment says why,
 * "forces acceleration". The trick works because fuel is spent per *second* and not per metre,
 * so distance-per-litre rises with speed: predict at a conservative pace, place beyond it, and
 * the player has to push to arrive.
 *
 * Two bounds are held simultaneously, and they are the user's "challenging yet playable" in
 * executable form:
 *
 *  - **Challenge** — the canister sits strictly beyond `emptyDistance`, so cruising is not
 *    enough.
 *  - **Playability** — it sits inside `reachCeiling`, the distance reachable flat out while
 *    still holding a `FUEL_REACH_SAFETY` reserve, so the run is never unwinnable.
 *
 * Those bounds hold *structurally*, for any terrain, rather than by numeric luck. The reason is
 * that both are derived from the same monotonically-increasing march, and the ceiling is set in
 * **fuel-budget space** rather than distance space: `reachCeiling` spends
 * `FUEL_REACH_SAFETY * budget` at `MAX_SPEED`, which buys `0.9 * 30 = 27` units of grade-weighted
 * ground against at most `22` units at the maximum required pace. Since distance grows
 * monotonically with budget, 27 > 22 makes `reachCeiling > emptyDistance` a
 * certainty. Clamping in distance space instead would leave a real hole: terrain that is cheap
 * over the first leg and steeply expensive beyond it can make a fixed fraction of `maxReach`
 * fall *below* `emptyDistance`, and the two bounds would contradict each other with no valid placement.
 */
export class FuelPlanner {
  private readonly sampler: HeightSource
  private readonly laneAt: ((z: number) => number) | undefined

  /**
   * `laneAt` is the centre of the obstacle field's guaranteed tree-free lane at a given Z.
   *
   * Supplying it puts canisters *in* that lane. Without it the lateral position is an independent
   * jitter, and a headless playtest showed what that costs: a canister at x=+12 while the clear
   * lane runs at x=-15 forces the player to cross a line of trees in order to refuel, so the
   * failure mode stops being "you did not keep the pace up" and becomes "the geometry was
   * impossible". The intended challenge is pace, not a trap. Optional so the planner stays usable
   * — and assertable — with no obstacle world at all.
   */
  constructor(sampler: HeightSource, laneAt?: (z: number) => number) {
    this.sampler = sampler
    this.laneAt = laneAt
  }

  /**
   * Plan the next canister, starting from `(x, z)` with `fuelBudget` percent in the tank.
   *
   * `isBlocked` is the obstacle field's footprint test. A canister inside a tree trunk is worse
   * than no canister at all — it forces the player to crash in order to refuel — so when one is
   * given, the position is nudged laterally until it is clear.
   */
  planNextFrom(
    x: number,
    z: number,
    fuelBudget: number,
    difficulty: number,
    isBlocked?: BlockedTest,
  ): FuelPlan {
    const emptyDistance = this.march(x, z, fuelBudget, fuelRequiredPace(difficulty))
    const maxReachDistance = this.march(x, z, fuelBudget, MAX_SPEED)
    const reachCeiling = this.march(x, z, fuelBudget * FUEL_REACH_SAFETY, MAX_SPEED)

    // Grows with difficulty — the deliberate inverse of `main.py:156`, which shrank the
    // placement distance as difficulty rose and so made the 2D game's fuel *more* generous the
    // further you drove. See FUEL_BUFFER_DIFFICULTY_GAIN.
    const ramp = 1 + (Math.max(1, difficulty) - 1) * FUEL_BUFFER_DIFFICULTY_GAIN
    const buffer = FUEL_PICKUP_BUFFER * ramp

    const distance = Math.min(emptyDistance + buffer, reachCeiling)
    const targetZ = z + distance

    return {
      x: this.placeLaterally(x, targetZ, isBlocked),
      z: targetZ,
      distance,
      emptyDistance,
      maxReachDistance,
      reachCeiling,
    }
  }

  /**
   * How far the vehicle gets on `budget` percent of fuel at a steady `speed`, held at full
   * throttle, given the terrain ahead.
   *
   * Marches in `FUEL_PLAN_STEP` increments and charges each one through the *same*
   * `burnPerSecond` the live tank uses, so a prediction cannot drift from what actually happens.
   * The final partial step is interpolated rather than rounded up — at a 4m step, rounding would
   * quantise every placement to the grid and make the difficulty buffer lumpy.
   */
  private march(x: number, z: number, budget: number, speed: number): number {
    let remaining = budget
    let travelled = 0
    let height = this.sampler.getHeight(x, z)

    while (remaining > 0 && travelled < MARCH_LIMIT) {
      const nextHeight = this.sampler.getHeight(x, z + travelled + FUEL_PLAN_STEP)
      const grade = (nextHeight - height) / FUEL_PLAN_STEP
      // Full throttle: the prediction has to assume the player is driving, not coasting.
      const cost = burnPerSecond(1, 0, grade) * (FUEL_PLAN_STEP / speed)

      if (cost >= remaining) {
        travelled += FUEL_PLAN_STEP * (remaining / cost)
        return travelled
      }

      remaining -= cost
      travelled += FUEL_PLAN_STEP
      height = nextHeight
    }

    return travelled
  }

  /**
   * Pick the canister's X: in the clear lane when one is known, and clear of obstacles regardless.
   *
   * The fallback is deterministic from `TERRAIN_SEED` and the quantised Z, not `Math.random()`, so
   * re-planning the same leg — which happens whenever the chain is rebuilt — puts the canister back
   * in the same place instead of teleporting it.
   */
  private placeLaterally(startX: number, z: number, isBlocked?: BlockedTest): number {
    const spread = TERRAIN_CORRIDOR_HALF_WIDTH * 0.6
    const random = mulberry32((TERRAIN_SEED ^ Math.round(z * 7)) >>> 0)
    const preferred =
      this.laneAt === undefined
        ? clamp(startX * 0.35 + (random() * 2 - 1) * spread, -spread, spread)
        : clamp(this.laneAt(z), -TERRAIN_CORRIDOR_HALF_WIDTH, TERRAIN_CORRIDOR_HALF_WIDTH)

    if (!isBlocked) return preferred

    // Alternate outward either side of the preferred lane, so a blocked canister moves the
    // shortest distance that clears it rather than jumping to the corridor edge.
    if (!isBlocked(preferred, z, FUEL_PICKUP_RADIUS)) return preferred

    const limit = TERRAIN_CORRIDOR_HALF_WIDTH
    for (let ring = 1; ring * FUEL_NUDGE_STEP <= limit * 2; ring += 1) {
      for (const direction of [1, -1]) {
        const candidate = clamp(preferred + direction * ring * FUEL_NUDGE_STEP, -limit, limit)
        if (!isBlocked(candidate, z, FUEL_PICKUP_RADIUS)) return candidate
      }
    }

    // Every lane across the corridor is blocked. Vanishingly unlikely given OBSTACLE_MIN_GAP
    // guarantees a clear lane wider than the car, but returning the preferred position is the
    // right failure: an awkward canister beats no canister, which would strand the player.
    return preferred
  }
}
