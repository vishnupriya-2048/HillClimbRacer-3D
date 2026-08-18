import {
  ConeGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type BufferGeometry,
  type Object3D,
} from 'three'
import {
  BRANCH_COLOR,
  BRANCH_HALF_WIDTH,
  BRANCH_HEIGHT,
  BRANCH_RADIUS,
  CHUNKS_AHEAD,
  CHUNKS_BEHIND,
  CHUNK_LENGTH_Z,
  CHUNK_WIDTH_X,
  OBSTACLE_CHUNKS_LATERAL,
  TREE_FOLIAGE_COLOR,
  TREE_HEIGHT,
  TREE_RADIUS,
  TREE_TRUNK_COLOR,
  TREE_TRUNK_FRACTION,
} from '../core/constants'
import { chunkDifficulty } from '../core/difficulty'
import { isBlocking, type Obstacle, type ObstacleQuery } from './collision'
import { chunkBoundsCovering, ObstacleSpawner, type ChunkBounds } from './ObstacleSpawner'

/** One chunk's worth of obstacles: the placement data plus the meshes drawing it. */
interface ObstacleChunk {
  indexX: number
  indexZ: number
  obstacles: Obstacle[]
  meshes: InstancedMesh[]
}

/**
 * Streams obstacle geometry around the vehicle, and answers collision queries for the physics.
 *
 * Follows `TerrainManager` exactly — a `Map` keyed `"ix,iz"`, built around a moving centre,
 * retiring what falls out of range — because the two have to agree about what ground exists.
 *
 * Difficulty for a chunk is taken from the **chunk's own position**, not from how far the player
 * has currently driven. That is what makes a chunk stable: a chunk retired and rebuilt later would
 * otherwise come back with a different obstacle count, and driving backwards would visibly thin
 * out a forest you had already seen. It gives the requested ramp for free — ground further along
 * +Z is simply denser ground.
 */
export class ObstacleField implements ObstacleQuery {
  private readonly parent: Object3D
  private readonly spawner: ObstacleSpawner

  private readonly chunks = new Map<string, ObstacleChunk>()

  /**
   * Geometry and materials are built once for the whole field and shared by every chunk's
   * `InstancedMesh`. Only the per-chunk instance buffers are disposed on retire — the shared
   * resources live until `dispose()`, so a chunk scrolling in and out does not churn GPU buffers.
   */
  private readonly trunkGeometry: CylinderGeometry
  private readonly foliageGeometry: ConeGeometry
  private readonly branchGeometry: CylinderGeometry
  private readonly trunkMaterial: MeshStandardMaterial
  private readonly foliageMaterial: MeshStandardMaterial
  private readonly branchMaterial: MeshStandardMaterial

  private readonly matrix = new Matrix4()
  private readonly bounds: ChunkBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }

  /**
   * `spawner` is required, not defaulted. It has to be the *same* instance `FuelField` plans
   * against — two spawners would agree on layout (both are pure and seeded identically) but having
   * two of them invites one caller to construct its own and quietly diverge if placement ever gains
   * state.
   */
  constructor(parent: Object3D, spawner: ObstacleSpawner) {
    this.parent = parent
    this.spawner = spawner

    const trunkHeight = TREE_HEIGHT * TREE_TRUNK_FRACTION
    const foliageHeight = TREE_HEIGHT - trunkHeight

    // Every geometry is translated so its origin sits on the ground plane, which lets an instance
    // matrix be a plain translation to (x, groundY, z) with no per-part offset bookkeeping.
    this.trunkGeometry = new CylinderGeometry(TREE_RADIUS * 0.55, TREE_RADIUS * 0.8, trunkHeight, 8)
    this.trunkGeometry.translate(0, trunkHeight / 2, 0)

    this.foliageGeometry = new ConeGeometry(TREE_RADIUS * 2.5, foliageHeight, 9)
    this.foliageGeometry.translate(0, trunkHeight + foliageHeight / 2, 0)

    // Built around +Y like all cylinders, then laid down across X so it reads as fallen. Its top
    // must land exactly on BRANCH_HEIGHT, because that is the height the clearance test uses.
    this.branchGeometry = new CylinderGeometry(
      BRANCH_RADIUS,
      BRANCH_RADIUS * 0.75,
      BRANCH_HALF_WIDTH * 2,
      7,
    )
    this.branchGeometry.rotateZ(Math.PI / 2)
    this.branchGeometry.translate(0, BRANCH_HEIGHT - BRANCH_RADIUS, 0)

    this.trunkMaterial = new MeshStandardMaterial({
      color: TREE_TRUNK_COLOR,
      roughness: 0.9,
      metalness: 0,
    })
    this.foliageMaterial = new MeshStandardMaterial({
      color: TREE_FOLIAGE_COLOR,
      roughness: 0.85,
      metalness: 0,
    })
    this.branchMaterial = new MeshStandardMaterial({
      color: BRANCH_COLOR,
      roughness: 0.95,
      metalness: 0,
    })
  }

  /** Live chunks. Bounded by (2*OBSTACLE_CHUNKS_LATERAL+1) * (CHUNKS_AHEAD+CHUNKS_BEHIND+1). */
  get activeChunkCount(): number {
    return this.chunks.size
  }

  /** Centre the streaming window on `(x, z)`, building and retiring as needed. */
  update(x: number, z: number): void {
    const centreX = Math.floor(x / CHUNK_WIDTH_X)
    const centreZ = Math.floor(z / CHUNK_LENGTH_Z)

    const firstX = centreX - OBSTACLE_CHUNKS_LATERAL
    const lastX = centreX + OBSTACLE_CHUNKS_LATERAL
    const firstZ = centreZ - CHUNKS_BEHIND
    const lastZ = centreZ + CHUNKS_AHEAD

    for (let ix = firstX; ix <= lastX; ix += 1) {
      for (let iz = firstZ; iz <= lastZ; iz += 1) {
        const key = ObstacleField.key(ix, iz)
        if (!this.chunks.has(key)) this.chunks.set(key, this.build(ix, iz))
      }
    }

    // Collected before mutating, matching TerrainManager: deleting from a Map mid-iteration is
    // legal but reads as a bug, and the window is tiny either way.
    const stale: string[] = []
    for (const [key, chunk] of this.chunks) {
      if (
        chunk.indexX < firstX ||
        chunk.indexX > lastX ||
        chunk.indexZ < firstZ ||
        chunk.indexZ > lastZ
      ) {
        stale.push(key)
      }
    }
    for (const key of stale) this.retire(key)
  }

  /**
   * The obstacle blocking a vehicle at `(x, z)` with its underside at `undersideY`, or null.
   *
   * Trees win over branches when both overlap: a trunk is the harsher consequence, and reporting
   * the branch would let a vehicle stopped by a tree be treated as merely scuffed.
   */
  queryBlocking(x: number, z: number, undersideY: number): Obstacle | null {
    const bounds = chunkBoundsCovering(x, z, 0, this.bounds)
    let branch: Obstacle | null = null

    for (let ix = bounds.minX; ix <= bounds.maxX; ix += 1) {
      for (let iz = bounds.minZ; iz <= bounds.maxZ; iz += 1) {
        const chunk = this.chunks.get(ObstacleField.key(ix, iz))
        if (!chunk) continue
        for (const obstacle of chunk.obstacles) {
          if (!isBlocking(obstacle, x, z, undersideY)) continue
          if (obstacle.kind === 'tree') return obstacle
          branch ??= obstacle
        }
      }
    }

    return branch
  }

  dispose(): void {
    for (const key of [...this.chunks.keys()]) this.retire(key)
    this.trunkGeometry.dispose()
    this.foliageGeometry.dispose()
    this.branchGeometry.dispose()
    this.trunkMaterial.dispose()
    this.foliageMaterial.dispose()
    this.branchMaterial.dispose()
  }

  private build(indexX: number, indexZ: number): ObstacleChunk {
    // Difficulty from the chunk's own position, so the chunk is a pure function of where it is.
    const obstacles = this.spawner.spawnForChunk(indexX, indexZ, chunkDifficulty(indexX, indexZ))

    const trees = obstacles.filter(obstacle => obstacle.kind === 'tree')
    const branches = obstacles.filter(obstacle => obstacle.kind === 'branch')

    const meshes: InstancedMesh[] = []
    // One InstancedMesh per part rather than a Mesh per obstacle: at the cap that is 3 draw calls
    // per chunk instead of up to ~52, across a resident window of 15 chunks.
    this.addInstances(meshes, this.trunkGeometry, this.trunkMaterial, trees)
    this.addInstances(meshes, this.foliageGeometry, this.foliageMaterial, trees)
    this.addInstances(meshes, this.branchGeometry, this.branchMaterial, branches)

    return { indexX, indexZ, obstacles, meshes }
  }

  private addInstances(
    into: InstancedMesh[],
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    obstacles: Obstacle[],
  ): void {
    if (obstacles.length === 0) return

    const mesh = new InstancedMesh(geometry, material, obstacles.length)
    mesh.castShadow = true
    mesh.receiveShadow = true

    for (let i = 0; i < obstacles.length; i += 1) {
      const obstacle = obstacles[i]
      if (!obstacle) continue
      // Translation only — no yaw, and no scale variety. Both would look better and both would put
      // the drawn shape out of step with the footprint the collision test uses, which is the one
      // mismatch a player reads as the game being broken.
      this.matrix.makeTranslation(obstacle.x, obstacle.groundY, obstacle.z)
      mesh.setMatrixAt(i, this.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true

    this.parent.add(mesh)
    into.push(mesh)
  }

  private retire(key: string): void {
    const chunk = this.chunks.get(key)
    if (!chunk) return
    for (const mesh of chunk.meshes) {
      this.parent.remove(mesh)
      // Frees the per-instance matrix buffer. The shared geometry and material are deliberately
      // *not* disposed here — they belong to the field, and this runs continuously.
      mesh.dispose()
    }
    this.chunks.delete(key)
  }

  private static key(ix: number, iz: number): string {
    return `${ix},${iz}`
  }
}
