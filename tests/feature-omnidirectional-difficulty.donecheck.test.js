/**
 * Done-check for task `# Feature: Omnidirectional exploration difficulty` (M8, Slice 1 of the
 * omnidirectional-exploration arc — see task.md).
 *
 * The user's own words: "the game currently has obstacles and refuelling only in one direction
 * (fixed direction)". Root cause (read from source, not assumed): `difficultyAt`/`chunkDifficulty`
 * key off a Z-only delta from the start line, so driving -Z or purely laterally never raises
 * difficulty, obstacle density, or terrain scale. This slice adds a single radial
 * `explorationDistance(x, z)` as the one source of truth and re-points every consumer at it.
 *
 * Every assertion below fails today, for real reasons (not vacuously) — see the comment on each
 * test for how it fails pre-fix. `explorationDistance` does not exist yet, so most tests fail by
 * throwing on an undefined import; the chunk-agreement and lateral-window tests fail by producing
 * a genuinely wrong number today, which is the stronger kind of red (SCAR-6: a test that has only
 * ever been seen passing has not been tested).
 *
 * Harness preamble matches the sibling done-checks
 * (feature-obstacles-fuel-and-difficulty-ramp.donecheck.test.js has the full rationale): Node 24
 * strips TypeScript types natively, and `registerHooks` resolves extensionless relative imports
 * plus bare specifiers (`three`) into hill_climb_racer_3d/node_modules, since this file lives at
 * the repo root, which has no node_modules of its own.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { registerHooks } = require('node:module');

const SRC = path.join(__dirname, '..', 'hill_climb_racer_3d', 'src');

const GAME_ANCHOR = `file:///${path
  .join(SRC, 'core', 'constants.ts')
  .split(path.sep)
  .join('/')}`;

const isBareSpecifier = specifier =>
  !specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.startsWith('node:');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.(ts|js|mjs|cjs|json)$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // Fall through so the original, more useful resolution error surfaces.
      }
    }
    if (isBareSpecifier(specifier)) {
      return nextResolve(specifier, { ...context, parentURL: GAME_ANCHOR });
    }
    return nextResolve(specifier, context);
  },
});

const asUrl = (...parts) => `file:///${path.join(SRC, ...parts).split(path.sep).join('/')}`;

/** Flat, unit-up ground — isolates difficulty/placement logic from terrain noise. */
const flatSampler = {
  getHeight: () => 0,
  getNormal: (_x, _z, out) => out.set(0, 1, 0),
};

// ---------------------------------------------------------------------------
// explorationDistance — the single source of "how far has the player explored"
// ---------------------------------------------------------------------------

test('explorationDistance: radial distance from the start line, in every direction', async () => {
  const { explorationDistance } = await import(asUrl('core', 'difficulty.ts'));
  const { VEHICLE_START_X, VEHICLE_START_Z } = await import(asUrl('core', 'constants.ts'));

  assert.equal(explorationDistance(VEHICLE_START_X, VEHICLE_START_Z), 0);

  const headings = {
    '+Z': [0, 1],
    '-Z': [0, -1],
    '+X': [1, 0],
    '-X': [-1, 0],
    diagonal: [1 / Math.SQRT2, 1 / Math.SQRT2],
  };
  for (const [name, [dx, dz]] of Object.entries(headings)) {
    const value = explorationDistance(VEHICLE_START_X + dx * 500, VEHICLE_START_Z + dz * 500);
    assert.ok(Math.abs(value - 500) < 1e-9, `${name}: expected 500m of exploration, got ${value}`);
  }
});

// ---------------------------------------------------------------------------
// difficultyAt / terrainHeightScaleAt driven by radial distance — the direct regression for
// "obstacles and refuelling only work in one direction"
// ---------------------------------------------------------------------------

test('difficulty and terrain scale agree across every direction of travel, not only +Z', async () => {
  const { difficultyAt, terrainHeightScaleAt, explorationDistance } = await import(
    asUrl('core', 'difficulty.ts')
  );
  const { VEHICLE_START_X, VEHICLE_START_Z } = await import(asUrl('core', 'constants.ts'));

  const headings = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [1 / Math.SQRT2, 1 / Math.SQRT2],
  ];

  for (const metres of [200, 1500, 3000]) {
    const readings = headings.map(([dx, dz]) => {
      const d = explorationDistance(VEHICLE_START_X + dx * metres, VEHICLE_START_Z + dz * metres);
      return { difficulty: difficultyAt(d), scale: terrainHeightScaleAt(d) };
    });
    const [reference, ...rest] = readings;
    for (const reading of rest) {
      assert.ok(
        Math.abs(reading.difficulty - reference.difficulty) < 1e-9,
        `difficulty diverged across directions at ${metres}m of travel`,
      );
      assert.ok(
        Math.abs(reading.scale - reference.scale) < 1e-9,
        `terrain scale diverged across directions at ${metres}m of travel`,
      );
    }
    // And it must actually have risen from baseline by the far distances — proves this isn't
    // trivially true because everything stayed at the floor.
    if (metres >= 1500) {
      assert.ok(reference.difficulty > 1, `difficulty must have risen by ${metres}m in every direction`);
    }
  }
});

// ---------------------------------------------------------------------------
// The opening safe zone is a disc, not a Z-only band
// ---------------------------------------------------------------------------

test('the opening safe zone is a disc around the start line, not a Z-only band', async () => {
  const { terrainHeightScaleAt, explorationDistance } = await import(asUrl('core', 'difficulty.ts'));
  const { VEHICLE_START_X, VEHICLE_START_Z, TERRAIN_DIFFICULTY_START_DISTANCE } = await import(
    asUrl('core', 'constants.ts'),
  );

  const headings = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ];

  const insideRadius = TERRAIN_DIFFICULTY_START_DISTANCE * 0.9;
  for (const [dx, dz] of headings) {
    const d = explorationDistance(VEHICLE_START_X + dx * insideRadius, VEHICLE_START_Z + dz * insideRadius);
    assert.equal(
      terrainHeightScaleAt(d),
      1,
      `expected the opening disc (radius ${insideRadius}) to stay at baseline scale on heading (${dx},${dz})`,
    );
  }

  // Just past the radius, in EVERY direction (including -Z, which the old Z-only law clamped to
  // the floor forever, since a negative delta never crossed the start threshold).
  const outsideRadius = TERRAIN_DIFFICULTY_START_DISTANCE * 1.5;
  for (const [dx, dz] of headings) {
    const d = explorationDistance(VEHICLE_START_X + dx * outsideRadius, VEHICLE_START_Z + dz * outsideRadius);
    assert.ok(
      terrainHeightScaleAt(d) > 1,
      `expected terrain scale to have risen past the disc radius on heading (${dx},${dz})`,
    );
  }
});

// ---------------------------------------------------------------------------
// chunkDifficulty(ix, iz) — ObstacleField and ObstacleSpawner.footprintBlocked must agree
// exactly, off-axis, not only along +Z
// ---------------------------------------------------------------------------

test('chunkDifficulty(ix, iz) is read identically by direct spawning and by footprintBlocked, off-axis', async () => {
  const { chunkDifficulty } = await import(asUrl('core', 'difficulty.ts'));
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));

  const spawner = new ObstacleSpawner(flatSampler);

  // Far to the side (+X), at the Z index nearest the start line — a chunk the old Z-only law
  // could never distinguish from the chunk at the start (it only ever read the Z index).
  const indexX = 20;
  const indexZ = 0;

  const placed = spawner.spawnForChunk(indexX, indexZ, chunkDifficulty(indexX, indexZ));
  assert.ok(placed.length > 0, 'the off-axis chunk must actually place obstacles for this test to mean anything');

  // footprintBlocked reconstructs the same chunk from scratch (it has to, for not-yet-streamed
  // chunks). If it read a different difficulty for the same (ix, iz) than the direct spawn did,
  // the reconstructed set has a different length, and at least one obstacle placed here goes
  // "missing" from its point of view.
  for (const obstacle of placed) {
    assert.ok(
      spawner.footprintBlocked(obstacle.x, obstacle.z, 0.1),
      `footprintBlocked must recognise the obstacle it placed itself at (${obstacle.x.toFixed(1)}, ${obstacle.z.toFixed(1)})`,
    );
  }
});

// ---------------------------------------------------------------------------
// OBSTACLE_CHUNKS_LATERAL parity with terrain's CHUNKS_LATERAL
// ---------------------------------------------------------------------------

test('OBSTACLE_CHUNKS_LATERAL matches terrain CHUNKS_LATERAL — obstacles stream as far sideways as the ground', async () => {
  const { OBSTACLE_CHUNKS_LATERAL, CHUNKS_LATERAL } = await import(asUrl('core', 'constants.ts'));
  assert.equal(
    OBSTACLE_CHUNKS_LATERAL,
    CHUNKS_LATERAL,
    'obstacles must populate exactly as far sideways as the terrain streams',
  );
});

test('ObstacleField actually streams the widened lateral window', async () => {
  const { ObstacleField } = await import(asUrl('obstacles', 'ObstacleField.ts'));
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { Group } = await import('three');
  const { CHUNKS_AHEAD, CHUNKS_BEHIND, CHUNKS_LATERAL } = await import(asUrl('core', 'constants.ts'));

  const spawner = new ObstacleSpawner(flatSampler);
  const field = new ObstacleField(new Group(), spawner);

  field.update(0, 0);
  const expected = (2 * CHUNKS_LATERAL + 1) * (CHUNKS_AHEAD + CHUNKS_BEHIND + 1);
  assert.equal(
    field.activeChunkCount,
    expected,
    'obstacle chunk count must match the terrain-sized window, not the narrower old one',
  );
  field.dispose();
});

// ---------------------------------------------------------------------------
// A straight +Z drive must reproduce the pre-existing, browser-confirmed Z-only law exactly
// ---------------------------------------------------------------------------

test('a straight +Z drive collapses to the old Z-only law exactly (VEHICLE_START_X is 0)', async () => {
  const { explorationDistance } = await import(asUrl('core', 'difficulty.ts'));
  const { VEHICLE_START_X, VEHICLE_START_Z } = await import(asUrl('core', 'constants.ts'));

  assert.equal(VEHICLE_START_X, 0, 'this regression only holds because the start line sits on X=0');
  for (const d of [0, 200, 600, 2200, 4400, 6000]) {
    assert.equal(
      explorationDistance(VEHICLE_START_X, VEHICLE_START_Z + d),
      d,
      `a pure +Z drive of ${d}m must read as exactly ${d}m of exploration, matching the old law byte-for-byte`,
    );
  }
});
