import {
  FUEL_BRAKE_BURN_FRACTION,
  FUEL_BURN_RATE,
  FUEL_DOWNHILL_BONUS,
  FUEL_LOAD_FLOOR,
  FUEL_UPHILL_PENALTY,
} from '../core/constants'
import { clamp } from '../utils/MathUtils'

/**
 * Re-exported so callers that need the floor — including the done-check — can read it from the
 * model that applies it rather than having to know it lives in `constants.ts`.
 */
export { FUEL_LOAD_FLOOR }

/**
 * Engine load multiplier for a given grade (rise in metres per metre travelled).
 *
 * Ports the cost weighting from `main.py:_generate_fuel_pickups`: uphill is penalised by
 * `UPHILL_PENALTY_FACTOR = 3.0`, downhill rewarded by `DOWNHILL_BONUS_FACTOR = 0.5`, with a
 * floor. The floor matters — without it a long enough descent drives the multiplier to zero (and
 * then negative), which would make fuel free and, worse, let the planner's forward march never
 * terminate.
 *
 * Note the 2D code worked in pygame's screen space where +y is *down*, so its slope signs are
 * inverted relative to this. The behaviour is the same; only the comparison flips.
 */
export function gradeLoad(grade: number): number {
  if (grade > 0) return 1 + grade * FUEL_UPHILL_PENALTY
  return Math.max(FUEL_LOAD_FLOOR, 1 + grade * FUEL_DOWNHILL_BONUS)
}

/**
 * Percent of tank burned per second under the given controls and grade.
 *
 * **This is the single source of truth for fuel cost**, shared by the live tank (`FuelSystem`)
 * and by the predictive placer (`FuelPlanner`). That sharing is the point: a planner carrying its
 * own copy of the burn math would drift out of step with the tank and start promising canisters
 * that cannot actually be reached — which is precisely the failure the placement is designed to
 * avoid.
 *
 * Coasting is **free**, ported from `vehicle.py:76-84` where fuel is only ever decremented while
 * accelerating or braking. That is load-bearing rather than incidental: with an empty tank the
 * engine cuts and the player coasts, and a coasting drain would keep punishing a tank that has
 * nothing left to lose.
 */
export function burnPerSecond(throttle: number, brake: number, grade: number): number {
  const demand = clamp(throttle, 0, 1) + FUEL_BRAKE_BURN_FRACTION * clamp(brake, 0, 1)
  if (demand <= 0) return 0
  return FUEL_BURN_RATE * demand * gradeLoad(grade)
}
