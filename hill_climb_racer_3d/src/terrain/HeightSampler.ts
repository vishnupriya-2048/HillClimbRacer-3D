import { createNoise2D } from 'simplex-noise'
import { Vector3 } from 'three'
import {
  NORMAL_EPSILON,
  TERRAIN_AMPLITUDE,
  TERRAIN_CORRIDOR_HALF_WIDTH,
  TERRAIN_GAIN,
  TERRAIN_LACUNARITY,
  TERRAIN_OCTAVES,
  TERRAIN_SEED,
  TERRAIN_WAVELENGTH,
  TERRAIN_Z_STRETCH,
} from '../core/constants'
import { explorationDistance, terrainHeightScaleAt } from '../core/difficulty'
import { mulberry32, smoothstep } from '../utils/MathUtils'

/**
 * Analytic ground truth for the terrain.
 *
 * Both the visible mesh (`TerrainChunk`) and — from M3 — the vehicle's per-wheel
 * suspension sample *this*, never the rendered geometry. Two consequences worth
 * keeping:
 *
 *  - Physics is decoupled from mesh streaming, so a chunk being disposed can
 *    never make the ground momentarily vanish under a wheel.
 *  - Height and normal are available at any (x, z), not just at vertices, so the
 *    suspension reads smooth ground instead of faceted triangles.
 */
export class HeightSampler {
  private readonly noise2D: (x: number, y: number) => number

  constructor(seed: number = TERRAIN_SEED) {
    this.noise2D = createNoise2D(mulberry32(seed))
  }

  /** Ground height in metres at a world position. */
  getHeight(x: number, z: number): number {
    let amplitude = TERRAIN_AMPLITUDE
    let frequency = 1 / TERRAIN_WAVELENGTH
    let height = 0
    let amplitudeSum = 0

    for (let octave = 0; octave < TERRAIN_OCTAVES; octave += 1) {
      // Z is compressed before sampling, which stretches the *features* along Z
      // into ridges running across the direction of travel.
      const nx = x * frequency
      const nz = (z * frequency) / TERRAIN_Z_STRETCH
      height += this.noise2D(nx, nz) * amplitude
      amplitudeSum += amplitude
      amplitude *= TERRAIN_GAIN
      frequency *= TERRAIN_LACUNARITY
    }

    // Normalise so TERRAIN_AMPLITUDE stays the real peak-to-trough bound
    // regardless of octave count.
    height = (height / amplitudeSum) * TERRAIN_AMPLITUDE

    return height * this.roughnessAt(x) * terrainHeightScaleAt(explorationDistance(x, z))
  }

  /**
   * Unit surface normal at a world position, from central differences on
   * `getHeight`.
   *
   * Deliberately *not* `BufferGeometry.computeVertexNormals()` per chunk: that
   * averages only the triangles a chunk owns, so a vertex on a shared chunk edge
   * gets a different normal either side of the seam and the seam lights up as a
   * visible crease. Sampling the analytic field gives an identical normal for a
   * shared edge vertex no matter which chunk asks.
   */
  getNormal(x: number, z: number, out: Vector3 = new Vector3()): Vector3 {
    const e = NORMAL_EPSILON
    const dhdx = (this.getHeight(x + e, z) - this.getHeight(x - e, z)) / (2 * e)
    const dhdz = (this.getHeight(x, z + e) - this.getHeight(x, z - e)) / (2 * e)

    // Surface is y = h(x, z); the gradient gives the normal directly.
    return out.set(-dhdx, 1, -dhdz).normalize()
  }

  /**
   * Roughness multiplier across the width of the world: a smooth central
   * corridor that always has a drivable line, ramping to full terrain height at
   * the edges. Ports the 2D game's guarantee that the profile is always
   * traversable, which a raw noise field does not give you.
   */
  private roughnessAt(x: number): number {
    const distanceFromCentre = Math.abs(x)
    const inner = TERRAIN_CORRIDOR_HALF_WIDTH
    const outer = TERRAIN_CORRIDOR_HALF_WIDTH * 3
    // 0.35 rather than 0 so the corridor still rolls; a perfectly flat lane
    // would defeat the point of a hill climber.
    return 0.35 + 0.65 * smoothstep(inner, outer, distanceFromCentre)
  }
}
