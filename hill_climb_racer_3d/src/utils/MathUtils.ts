/** Small numeric helpers shared across systems. */

/** Clamp `value` into [min, max]. Mirrors physics.py's `clamp`. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Frame-rate-independent exponential smoothing.
 *
 * Returns the blend factor that closes half the remaining gap every `halfLife`
 * seconds, given a frame of `dt` seconds. A raw per-frame constant (`0.1`) would
 * make the camera stiffer at 144Hz than at 60Hz; this does not.
 */
export function smoothingFactor(halfLife: number, dt: number): number {
  if (halfLife <= 0) return 1
  return 1 - Math.pow(0.5, dt / halfLife)
}

/** Smooth Hermite falloff over [edge0, edge1]. Matches GLSL smoothstep. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Deterministic 32-bit PRNG (mulberry32).
 *
 * `simplex-noise` takes a random source rather than a seed, and its default is
 * `Math.random` — which would give different terrain on every page load. Terrain
 * has to be reproducible for a bug report to mean anything.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
