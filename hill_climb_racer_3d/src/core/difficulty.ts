import {
  CHUNK_LENGTH_Z,
  DIFFICULTY_DISTANCE_SCALE,
  DIFFICULTY_MAX,
  VEHICLE_START_Z,
} from './constants'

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

/**
 * Difficulty for a whole terrain chunk, from its own position rather than the player's.
 *
 * A chunk has to be a pure function of where it is: one retired out of the streaming window and
 * rebuilt later must come back identical, or its obstacles shuffle whenever the player recrosses a
 * boundary. Taking difficulty from the chunk's centre gives that, and yields the requested ramp for
 * free — ground further along +Z is simply denser ground.
 *
 * Shared by `ObstacleField` (which builds the chunk) and `ObstacleSpawner.footprintBlocked` (which
 * re-derives a not-yet-streamed chunk so the fuel planner can avoid its trees). They must agree
 * exactly: a canister checked against a sparser version of a chunk than the one it lands in is a
 * canister that ends up inside a trunk.
 */
export function chunkDifficulty(indexZ: number): number {
  const centreZ = indexZ * CHUNK_LENGTH_Z + CHUNK_LENGTH_Z / 2
  return difficultyAt(centreZ - VEHICLE_START_Z)
}
