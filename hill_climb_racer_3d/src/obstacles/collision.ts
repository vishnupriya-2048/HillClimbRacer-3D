import {
  CHASSIS_CLEARANCE,
  CHASSIS_WIDTH,
  SUSPENSION_REST_LENGTH,
  WHEEL_RADIUS,
} from '../core/constants'

export type ObstacleKind = 'tree' | 'branch'

/**
 * One placed obstacle. Plain data, no meshes — `ObstacleSpawner` produces these and both the
 * renderer (`ObstacleField`) and the physics read them, so the shape has to stay free of
 * anything renderer-specific.
 */
export interface Obstacle {
  kind: ObstacleKind
  x: number
  z: number
  /** Terrain height at (x, z), from `HeightSampler` — never from the rendered mesh. */
  groundY: number
  /** Footprint half-extent along Z. For a trunk this is also its circular radius. */
  radius: number
  /** Footprint half-extent along X. Only a fallen branch is wider than it is deep. */
  halfWidth?: number
  /** Height of the obstacle's top above `groundY`. */
  height: number
}

/** What `VehiclePhysics` needs from the obstacle world, so it can stay renderer-free. */
export interface ObstacleQuery {
  /**
   * The obstacle blocking a vehicle at `(x, z)` presenting `undersideY`, or null. Implementations
   * return the *most* blocking one when several overlap.
   */
  queryBlocking(x: number, z: number, undersideY: number): Obstacle | null
}

/**
 * The vehicle's collision footprint radius.
 *
 * Half the chassis *width*, deliberately ignoring its greater length. A footprint sized to the
 * 3.6m body would collide on a corner the player cannot see, which reads as hitting thin air; a
 * width-sized one is forgiving on glancing approaches and still solid head-on.
 */
export const VEHICLE_FOOTPRINT_RADIUS = CHASSIS_WIDTH / 2

/**
 * World height of the lowest part of the vehicle that an obstacle can catch on.
 *
 * `position.y` is the chassis origin, which sits at axle height. Subtracting the suspension rest
 * length and the wheel radius gives the contact plane — ground level when parked — and
 * `CHASSIS_CLEARANCE` then lifts it to the underside the M3 design points defined for exactly
 * this comparison. At rest the result is `groundY + 0.35`, so anything shorter than
 * `CHASSIS_CLEARANCE` is driven straight over and anything taller has to be jumped.
 */
export function undersideHeight(positionY: number): number {
  return positionY - SUSPENSION_REST_LENGTH - WHEEL_RADIUS + CHASSIS_CLEARANCE
}

/**
 * Does a disc of `radius` centred at `(x, z)` overlap this obstacle's footprint, ignoring height?
 *
 * Trees use a circle, branches a rectangle that is long across X and thin along Z; that shape
 * difference is what makes a branch read as something to jump and a tree as something to steer
 * around. No physics engine, per DEC-2 — plain XZ overlap.
 *
 * Shared by the vehicle's collision test below and by `FuelPlanner`'s blocked-position check via
 * `ObstacleSpawner.footprintBlocked`. One definition, because a canister placed by a *slightly*
 * different overlap rule than the one the physics enforces is exactly the canister that ends up
 * unreachable inside a trunk.
 */
export function overlapsFootprint(
  obstacle: Obstacle,
  x: number,
  z: number,
  radius: number,
): boolean {
  const dx = Math.abs(x - obstacle.x)
  const dz = Math.abs(z - obstacle.z)

  if (obstacle.halfWidth === undefined) {
    const reach = obstacle.radius + radius
    return dx * dx + dz * dz < reach * reach
  }

  return dx < obstacle.halfWidth + radius && dz < obstacle.radius + radius
}

/**
 * Does this obstacle block a vehicle at `(x, z)` whose underside is at `undersideY`?
 *
 * Footprint overlap plus a height test. A `TREE_HEIGHT` of 7.5m puts a trunk far above any
 * reachable jump apex, so the height test never clears one — the tree/branch asymmetry falls out
 * of the geometry rather than needing a special case here.
 */
export function isBlocking(
  obstacle: Obstacle,
  x: number,
  z: number,
  undersideY: number,
): boolean {
  // Cleared: the vehicle is riding over the top of it.
  if (undersideY > obstacle.groundY + obstacle.height) return false
  return overlapsFootprint(obstacle, x, z, VEHICLE_FOOTPRINT_RADIUS)
}
