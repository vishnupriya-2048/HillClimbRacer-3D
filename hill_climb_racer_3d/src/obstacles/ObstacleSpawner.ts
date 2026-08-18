import { Vector3 } from 'three'
import {
  BRANCH_HALF_WIDTH,
  BRANCH_HEIGHT,
  BRANCH_RADIUS,
  CHASSIS_WIDTH,
  CHUNK_LENGTH_Z,
  CHUNK_WIDTH_X,
  OBSTACLE_BASE_PER_CHUNK,
  OBSTACLE_BRANCH_FRACTION,
  OBSTACLE_DIFFICULTY_GAIN,
  OBSTACLE_LANE_BAND_LENGTH,
  OBSTACLE_MAX_PER_CHUNK,
  OBSTACLE_MIN_GAP,
  OBSTACLE_PLACEMENT_ATTEMPTS,
  TERRAIN_CORRIDOR_HALF_WIDTH,
  TERRAIN_SEED,
  TREE_HEIGHT,
  TREE_RADIUS,
} from '../core/constants'
import { chunkDifficulty } from '../core/difficulty'
import type { HeightSampler } from '../terrain/HeightSampler'
import { clamp, mulberry32 } from '../utils/MathUtils'
import { overlapsFootprint, type Obstacle } from './collision'

/**
 * Chance a candidate is drawn from the corridor band rather than uniformly across the chunk.
 *
 * Obstacles are wanted in two different roles: things the player must avoid, which have to be on
 * the racing line, and scenery, which fills the 200m-wide chunk so the world does not read as a
 * bare plain with a decorated strip down the middle. Biasing toward the corridor serves the first
 * without giving up the second.
 */
const CORRIDOR_BIAS = 0.62

/**
 * Steepness, in metres of rise per metre, at which the terrain-preference weighting saturates.
 * Corridor slopes rarely exceed this, so it is the useful end of the range rather than the
 * theoretical maximum.
 */
const STEEPNESS_REFERENCE = 0.35

/** Floor on placement probability, so weighting biases placement without starving density. */
const WEIGHT_FLOOR = 0.35

/**
 * Half-width of the tree-free lane reserved down the corridor.
 *
 * `OBSTACLE_MIN_GAP` is the lane the *car* must find, so the reserve has to be that plus the
 * car's own width: the free space between two trees is narrower than the gap between their
 * trunks by half a chassis width at each side.
 *
 * The extra 0.05 is float slack — the done-check measures the resulting lane against
 * `OBSTACLE_MIN_GAP` exactly, and a reserve sized to precisely the boundary can fail on rounding.
 */
const LANE_RESERVE_HALF_WIDTH = (OBSTACLE_MIN_GAP + CHASSIS_WIDTH) / 2 + 0.05

/**
 * Decides *where* obstacles go. Pure placement logic — no Three.js, no meshes.
 *
 * Mirrors the `HeightSampler` / `TerrainChunk` split for the same reason: placement is a rule
 * that wants asserting (density, determinism, playability), and geometry is not. `ObstacleField`
 * is the renderer-side half.
 *
 * **Deterministic per chunk**, seeded from `TERRAIN_SEED` and the chunk indices. This is the same
 * property that makes `HeightSampler` safe to stream: a chunk retired out of the window and
 * rebuilt later comes back identical, so obstacles do not shuffle themselves whenever the player
 * reverses or a chunk boundary is recrossed. `Math.random()` here would be a visible bug.
 */
export class ObstacleSpawner {
  private readonly sampler: HeightSampler
  private readonly normal = new Vector3()
  private readonly bounds: ChunkBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }

  constructor(sampler: HeightSampler) {
    this.sampler = sampler
  }

  /**
   * Obstacles for one chunk at a given difficulty.
   *
   * Count scales with difficulty and saturates at `OBSTACLE_MAX_PER_CHUNK` — the user's "more
   * challenging over time", bounded so that "harder" never becomes "impassable". Individual slots
   * can go unfilled when every candidate is rejected, which keeps density smooth rather than
   * letting a crowded corridor produce an all-or-nothing result.
   */
  spawnForChunk(indexX: number, indexZ: number, difficulty: number): Obstacle[] {
    const random = mulberry32(chunkSeed(indexX, indexZ))
    const originX = indexX * CHUNK_WIDTH_X
    const originZ = indexZ * CHUNK_LENGTH_Z

    const scaled = OBSTACLE_BASE_PER_CHUNK * (1 + (Math.max(1, difficulty) - 1) * OBSTACLE_DIFFICULTY_GAIN)
    const target = Math.min(OBSTACLE_MAX_PER_CHUNK, Math.round(scaled))

    const obstacles: Obstacle[] = []

    for (let slot = 0; slot < target; slot += 1) {
      const kind = random() < OBSTACLE_BRANCH_FRACTION ? 'branch' : 'tree'

      for (let attempt = 0; attempt < OBSTACLE_PLACEMENT_ATTEMPTS; attempt += 1) {
        const z = originZ + random() * CHUNK_LENGTH_Z
        const x = this.candidateX(random, originX)

        // Trees favour steeper ground — it puts them on the valley sides where they read as
        // scenery and as flank hazards. Branches favour flat ground, where a fallen branch across
        // the line is both plausible and jumpable; on a steep slope one would be unfair.
        const steepness = clamp(this.steepnessAt(x, z) / STEEPNESS_REFERENCE, 0, 1)
        const weight = kind === 'tree' ? steepness : 1 - steepness
        if (random() > WEIGHT_FLOOR + (1 - WEIGHT_FLOOR) * weight) continue

        // Trees are unjumpable, so they are the only kind that can close the corridor.
        if (kind === 'tree' && this.intrudesOnFreeLane(x, z, TREE_RADIUS)) continue

        obstacles.push(
          kind === 'tree'
            ? {
                kind,
                x,
                z,
                groundY: this.sampler.getHeight(x, z),
                radius: TREE_RADIUS,
                height: TREE_HEIGHT,
              }
            : {
                kind,
                x,
                z,
                groundY: this.sampler.getHeight(x, z),
                radius: BRANCH_RADIUS,
                halfWidth: BRANCH_HALF_WIDTH,
                height: BRANCH_HEIGHT,
              },
        )
        break
      }
    }

    return obstacles
  }

  /**
   * Is a disc of `radius` at `(x, z)` inside any obstacle's footprint?
   *
   * Spawns the covering chunks on demand rather than reading the resident set, because the caller
   * that needs this — `FuelPlanner`, via `FuelField` — plans canisters hundreds of metres ahead,
   * where no chunk has streamed in yet. Spawning is deterministic and pure, so the answer for a
   * given chunk is the same now as it will be when that chunk is finally built.
   *
   * Difficulty comes from `chunkDifficulty`, the same source `ObstacleField` builds with, so this
   * sees precisely the world the canister will land in rather than a sparser approximation of it.
   */
  footprintBlocked(x: number, z: number, radius: number): boolean {
    const bounds = chunkBoundsCovering(x, z, radius, this.bounds)
    for (let ix = bounds.minX; ix <= bounds.maxX; ix += 1) {
      for (let iz = bounds.minZ; iz <= bounds.maxZ; iz += 1) {
        for (const obstacle of this.spawnForChunk(ix, iz, chunkDifficulty(ix, iz))) {
          if (overlapsFootprint(obstacle, x, z, radius)) return true
        }
      }
    }
    return false
  }

  /**
   * Centre of the guaranteed tree-free lane at a given Z.
   *
   * A pure function of Z — not of the chunk — which is what makes the lane continuous across
   * chunk boundaries without any cross-chunk bookkeeping. Piecewise constant per band rather than
   * interpolated: a smoothly-wandering lane would have to be reserved as a curved corridor, and
   * the cheap interval test below is what keeps this affordable inside a placement loop.
   */
  freeLaneCentre(z: number): number {
    const band = Math.floor(z / OBSTACLE_LANE_BAND_LENGTH)
    const random = mulberry32((TERRAIN_SEED ^ (band * 0x9e3779b1)) >>> 0)
    const limit = TERRAIN_CORRIDOR_HALF_WIDTH - LANE_RESERVE_HALF_WIDTH
    return (random() * 2 - 1) * limit
  }

  /** Would a trunk of `radius` here eat into the reserved lane? */
  private intrudesOnFreeLane(x: number, z: number, radius: number): boolean {
    // A trunk's Z footprint can straddle a band boundary, so both ends are checked. The footprint
    // is far shorter than a band, so there can never be a third band between them.
    const span = radius + CHASSIS_WIDTH / 2
    for (const edge of [z - span, z + span]) {
      const centre = this.freeLaneCentre(edge)
      if (Math.abs(x - centre) < LANE_RESERVE_HALF_WIDTH + radius) return true
    }
    return false
  }

  /**
   * A candidate X inside the chunk, biased toward the corridor when this chunk contains part of
   * it. Chunks are 200m wide and the corridor is 52m, so a uniform draw would put most obstacles
   * where the player never drives.
   */
  private candidateX(random: () => number, originX: number): number {
    const chunkMin = originX
    const chunkMax = originX + CHUNK_WIDTH_X

    const bandMin = Math.max(chunkMin, -TERRAIN_CORRIDOR_HALF_WIDTH)
    const bandMax = Math.min(chunkMax, TERRAIN_CORRIDOR_HALF_WIDTH)
    const overlapsCorridor = bandMax > bandMin

    if (overlapsCorridor && random() < CORRIDOR_BIAS) {
      return bandMin + random() * (bandMax - bandMin)
    }
    return chunkMin + random() * CHUNK_WIDTH_X
  }

  /** Local slope magnitude, from the analytic normal. Flat ground is 0. */
  private steepnessAt(x: number, z: number): number {
    const normal = this.sampler.getNormal(x, z, this.normal)
    // |horizontal| / vertical recovers the gradient magnitude from a unit normal.
    return Math.hypot(normal.x, normal.z) / Math.max(1e-6, normal.y)
  }
}

/**
 * Chunk seed. The odd multipliers are large primes so that neighbouring chunks — which differ by
 * 1 in a single index — land far apart in the generator's state rather than producing visibly
 * similar layouts.
 */
function chunkSeed(indexX: number, indexZ: number): number {
  return (TERRAIN_SEED ^ (indexX * 0x27d4eb2d) ^ (indexZ * 0x165667b1)) >>> 0
}

/** Inclusive range of chunk indices that could hold an obstacle overlapping a query disc. */
export interface ChunkBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

/**
 * Widest an obstacle reaches from its own centre. Obstacles are always spawned inside their own
 * chunk, but their *footprints* can spill across the boundary, so a query near an edge has to look
 * at the neighbour too.
 */
const MAX_OBSTACLE_EXTENT = Math.max(TREE_RADIUS, BRANCH_HALF_WIDTH)

/**
 * Which chunks a disc of `radius` at `(x, z)` could collide with.
 *
 * Writes into `out` and returns it, so the per-step collision path allocates nothing. Shared by
 * `ObstacleField.queryBlocking` (hot, every physics step) and `footprintBlocked` (rare, at plan
 * time) rather than each deriving its own bounds — a mismatch between the two would show up as
 * collisions that only happen near chunk seams.
 */
export function chunkBoundsCovering(
  x: number,
  z: number,
  radius: number,
  out: ChunkBounds,
): ChunkBounds {
  const reach = radius + MAX_OBSTACLE_EXTENT
  out.minX = Math.floor((x - reach) / CHUNK_WIDTH_X)
  out.maxX = Math.floor((x + reach) / CHUNK_WIDTH_X)
  out.minZ = Math.floor((z - reach) / CHUNK_LENGTH_Z)
  out.maxZ = Math.floor((z + reach) / CHUNK_LENGTH_Z)
  return out
}
