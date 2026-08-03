import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import {
  CHUNK_LENGTH_Z,
  CHUNK_SEGMENTS_X,
  CHUNK_SEGMENTS_Z,
  CHUNK_WIDTH_X,
  TERRAIN_COLOR,
} from '../core/constants'
import type { HeightSampler } from './HeightSampler'

/**
 * One square of terrain mesh, built by displacing a flat grid with the shared
 * `HeightSampler`.
 *
 * Geometry is authored directly in world XZ rather than by rotating a
 * `PlaneGeometry`, so vertex (i, j) maps to a world (x, z) with no rotation
 * bookkeeping — which matters because the same coordinates have to line up with
 * the sampler the physics will use in M3.
 *
 * Vertices are in *world* space and the mesh sits at the origin. Offsetting the
 * mesh instead would make chunk-local vertices disagree with the world-space
 * sampler at seams.
 */
export class TerrainChunk {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>

  /** Chunk indices on the two world axes. Origins are derived from them. */
  readonly indexX: number
  readonly indexZ: number

  private readonly geometry: BufferGeometry
  private readonly material: MeshStandardMaterial

  constructor(sampler: HeightSampler, indexX: number, indexZ: number) {
    this.indexX = indexX
    this.indexZ = indexZ

    // Tiles are addressed on both axes so the world is continuous in every direction.
    // Chunk (0,0) covers world X/Z in [0, CHUNK_SIZE); negative indices tile backwards.
    const originX = indexX * CHUNK_WIDTH_X
    const originZ = indexZ * CHUNK_LENGTH_Z

    const vertsX = CHUNK_SEGMENTS_X + 1
    const vertsZ = CHUNK_SEGMENTS_Z + 1
    const vertexCount = vertsX * vertsZ

    const positions = new Float32Array(vertexCount * 3)
    const normals = new Float32Array(vertexCount * 3)

    const stepX = CHUNK_WIDTH_X / CHUNK_SEGMENTS_X
    const stepZ = CHUNK_LENGTH_Z / CHUNK_SEGMENTS_Z

    const normal = new Vector3()

    for (let j = 0; j < vertsZ; j += 1) {
      const z = originZ + j * stepZ
      for (let i = 0; i < vertsX; i += 1) {
        const x = originX + i * stepX
        const vertexIndex = j * vertsX + i
        const offset = vertexIndex * 3

        positions[offset] = x
        positions[offset + 1] = sampler.getHeight(x, z)
        positions[offset + 2] = z

        sampler.getNormal(x, z, normal)
        normals[offset] = normal.x
        normals[offset + 1] = normal.y
        normals[offset + 2] = normal.z
      }
    }

    // 16-bit indices overflow past 65535 vertices; the grid is ~7.9k, but assert
    // the bound rather than discover it as corrupt geometry after a resolution bump.
    if (vertexCount > 65535) {
      throw new Error(
        `TerrainChunk: ${vertexCount} vertices exceeds the Uint16 index limit — ` +
          `reduce CHUNK_SEGMENTS_X/Z or switch to Uint32 indices.`,
      )
    }

    const indices = new Uint16Array(CHUNK_SEGMENTS_X * CHUNK_SEGMENTS_Z * 6)
    let cursor = 0
    for (let j = 0; j < CHUNK_SEGMENTS_Z; j += 1) {
      for (let i = 0; i < CHUNK_SEGMENTS_X; i += 1) {
        const a = j * vertsX + i
        const b = a + 1
        const c = a + vertsX
        const d = c + 1
        // Counter-clockwise when viewed from +Y, so the surface faces upward.
        indices[cursor] = a
        indices[cursor + 1] = c
        indices[cursor + 2] = b
        indices[cursor + 3] = b
        indices[cursor + 4] = c
        indices[cursor + 5] = d
        cursor += 6
      }
    }

    this.geometry = new BufferGeometry()
    this.geometry.setAttribute('position', new BufferAttribute(positions, 3))
    this.geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    this.geometry.setIndex(new BufferAttribute(indices, 1))
    // Needed for three's frustum culling: without a bounding sphere the renderer cannot
    // decide the mesh is off-screen and draws every resident chunk every frame. Nothing in
    // our own code reads it — `TerrainManager` decides purely from chunk indices.
    this.geometry.computeBoundingSphere()

    this.material = new MeshStandardMaterial({
      color: TERRAIN_COLOR,
      roughness: 0.92,
      metalness: 0.0,
    })

    this.mesh = new Mesh(this.geometry, this.material)
    this.mesh.receiveShadow = true
    // Terrain casts onto itself — without this, hills have no shadowed lee side
    // and the whole scene reads flat.
    this.mesh.castShadow = true
    this.mesh.name = `TerrainChunk[${indexX},${indexZ}]`
  }

  /**
   * Release GPU resources. Detaching the mesh from the scene is not enough —
   * geometry and material hold WebGL buffers that only `dispose()` frees, and
   * M2 disposes chunks continuously.
   */
  dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
  }
}
