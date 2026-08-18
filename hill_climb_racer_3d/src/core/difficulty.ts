import {
  CHUNK_LENGTH_Z,
  CHUNK_WIDTH_X,
  DIFFICULTY_DISTANCE_SCALE,
  DIFFICULTY_MAX,
  FUEL_PLAN_CRUISE_SPEED,
  FUEL_PLAN_MAX_REQUIRED_SPEED,
  TERRAIN_DIFFICULTY_FULL_DISTANCE,
  TERRAIN_DIFFICULTY_HEIGHT_GAIN,
  TERRAIN_DIFFICULTY_START_DISTANCE,
  VEHICLE_START_X,
  VEHICLE_START_Z,
} from './constants'
import { smoothstep } from '../utils/MathUtils'

/**
 * How far the player has explored, in any direction, from the start line.
 *
 * The single source of truth every difficulty consumer (terrain scale, obstacle density, fuel
 * pace) reads instead of independently deriving a distance. Radial rather than Z-only: driving
 * -Z or purely laterally is exploring exactly as much as driving +Z is, so the world must get
 * harder there too. Before this existed, three separate Z-only reads meant the game was only
 * ever "exploratory" along +Z.
 */
export function explorationDistance(x: number, z: number): number {
  return Math.hypot(x - VEHICLE_START_X, z - VEHICLE_START_Z)
}

/**
 * How hard the world should be, given how far the player has travelled.
 *
 * Ports the 2D game's `difficulty = 1.0 + (distance / 100)` (`main.py:87`), with two changes
 * that the 2D version did not need:
 *
 *  - **Floored at 1.** Distance here is derived from a world coordinate, and the vehicle can
 *    reverse behind its start line. A negative distance would otherwise produce sub-1
 *    difficulty and make the opening stretch *easier* than the game's own baseline.
 *  - **Capped at DIFFICULTY_MAX.** In 2D nothing difficulty scaled could make a run impossible.
 *    Here it drives obstacle density and the fuel margin, both of which have a point past which
 *    the game stops being winnable, so the ramp flattens rather than running away.
 *
 * Deliberately a **pure function of distance** rather than accumulated per-frame state. Three
 * separate consumers read it — the fuel planner, the obstacle spawner, and the HUD — and a
 * stateful counter would let them drift apart, as well as making the ramp frame-rate dependent.
 */
export function difficultyAt(distanceMetres: number): number {
  if (!(distanceMetres > 0)) return 1
  return Math.min(DIFFICULTY_MAX, 1 + distanceMetres / DIFFICULTY_DISTANCE_SCALE)
}

/** Smooth, capped height/grade multiplier for terrain at a travelled distance. */
export function terrainHeightScaleAt(distanceMetres: number): number {
  const progress = smoothstep(
    TERRAIN_DIFFICULTY_START_DISTANCE,
    TERRAIN_DIFFICULTY_FULL_DISTANCE,
    Math.max(0, distanceMetres),
  )
  return 1 + progress * TERRAIN_DIFFICULTY_HEIGHT_GAIN
}

/** Minimum average pace the fuel planner asks of the player at this difficulty. */
export function fuelRequiredPace(difficulty: number): number {
  const clamped = Math.max(1, Math.min(DIFFICULTY_MAX, difficulty))
  const progress = (clamped - 1) / (DIFFICULTY_MAX - 1)
  return FUEL_PLAN_CRUISE_SPEED +
    (FUEL_PLAN_MAX_REQUIRED_SPEED - FUEL_PLAN_CRUISE_SPEED) * progress
}

/**
 * Difficulty for a whole terrain chunk, from its own position rather than the player's.
 *
 * A chunk has to be a pure function of where it is: one retired out of the streaming window and
 * rebuilt later must come back identical, or its obstacles shuffle whenever the player recrosses a
 * boundary. Taking difficulty from the chunk's centre gives that, and yields the requested ramp for
 * free — ground further from the start in any direction is simply denser ground.
 *
 * Takes both chunk indices, not just the Z one: a chunk far to the side and near the start Z is
 * genuinely far from the start line, and must read as such.
 *
 * Shared by `ObstacleField` (which builds the chunk) and `ObstacleSpawner.footprintBlocked` (which
 * re-derives a not-yet-streamed chunk so the fuel planner can avoid its trees). They must agree
 * exactly: a canister checked against a sparser version of a chunk than the one it lands in is a
 * canister that ends up inside a trunk.
 */
export function chunkDifficulty(indexX: number, indexZ: number): number {
  const centreX = indexX * CHUNK_WIDTH_X + CHUNK_WIDTH_X / 2
  const centreZ = indexZ * CHUNK_LENGTH_Z + CHUNK_LENGTH_Z / 2
  return difficultyAt(explorationDistance(centreX, centreZ))
}
