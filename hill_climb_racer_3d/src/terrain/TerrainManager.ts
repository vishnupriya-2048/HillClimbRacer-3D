import type { Object3D } from 'three'
import {
  CHUNKS_AHEAD,
  CHUNKS_BEHIND,
  CHUNKS_LATERAL,
  CHUNK_LENGTH_Z,
  CHUNK_WIDTH_X,
} from '../core/constants'
import type { HeightSampler } from './HeightSampler'
import { TerrainChunk } from './TerrainChunk'

/**
 * Streams terrain chunks around a moving position, in **both** world axes.
 *
 * The 3D analogue of `terrain.py`'s `extend()` (build more ground) plus
 * `cleanup_old_terrain()` (drop what is out of range). Because `HeightSampler` is analytic,
 * a chunk can be destroyed and rebuilt later and come back byte-identical — so streaming is
 * purely a rendering/memory concern and can never disturb the physics.
 *
 * Streaming was Z-only in the first cut, with each chunk spanning a fixed 240m of X. That
 * left a hard visible edge either side of the track: steer off the line and you drove into
 * open space. The window is now two-dimensional, so the world is continuous everywhere.
 */
export class TerrainManager {
  private readonly parent: Object3D
  private readonly sampler: HeightSampler

  /** Live chunks, keyed by `"ix,iz"`. */
  private readonly chunks = new Map<string, TerrainChunk>()

  private created = 0
  private disposed = 0

  constructor(parent: Object3D, sampler: HeightSampler) {
    this.parent = parent
    this.sampler = sampler
  }

  /**
   * Chunks currently resident. Bounded by
   * (2*CHUNKS_LATERAL+1) * (CHUNKS_AHEAD+CHUNKS_BEHIND+1).
   */
  get activeChunkCount(): number {
    return this.chunks.size
  }

  /** Total ever built. Grows without bound over a long run — that is expected. */
  get createdCount(): number {
    return this.created
  }

  /** Total ever retired. Tracks `createdCount` minus the live window. */
  get disposedCount(): number {
    return this.disposed
  }

  /**
   * Ensure the chunk window is centred on `(x, z)`, building what is missing and retiring
   * what has fallen out of range. Cheap to call every frame: in the common case every
   * required key is already present and this is just a handful of Map lookups.
   */
  update(x: number, z: number): void {
    const centreX = Math.floor(x / CHUNK_WIDTH_X)
    const centreZ = Math.floor(z / CHUNK_LENGTH_Z)

    const firstX = centreX - CHUNKS_LATERAL
    const lastX = centreX + CHUNKS_LATERAL
    // Asymmetric on Z only: the player travels along +Z, so ground is needed much further
    // ahead than behind. Lateral movement has no such bias.
    const firstZ = centreZ - CHUNKS_BEHIND
    const lastZ = centreZ + CHUNKS_AHEAD

    for (let ix = firstX; ix <= lastX; ix += 1) {
      for (let iz = firstZ; iz <= lastZ; iz += 1) {
        const key = TerrainManager.key(ix, iz)
        if (!this.chunks.has(key)) {
          const chunk = new TerrainChunk(this.sampler, ix, iz)
          this.parent.add(chunk.mesh)
          this.chunks.set(key, chunk)
          this.created += 1
        }
      }
    }

    // Collect before mutating: deleting from a Map mid-iteration is legal but reads as a
    // bug to the next person, and the window is tiny either way.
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

  /** Drop every live chunk. Used on teardown and when restarting a run. */
  dispose(): void {
    for (const key of [...this.chunks.keys()]) this.retire(key)
  }

  private retire(key: string): void {
    const chunk = this.chunks.get(key)
    if (!chunk) return
    this.parent.remove(chunk.mesh)
    // Removing from the scene graph only unparents it — the geometry's WebGL buffers
    // survive until dispose(), and this runs continuously, so skipping it leaks steadily
    // until the GPU runs out.
    chunk.dispose()
    this.chunks.delete(key)
    this.disposed += 1
  }

  private static key(ix: number, iz: number): string {
    return `${ix},${iz}`
  }
}
