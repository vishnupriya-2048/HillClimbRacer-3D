/**
 * Done-check for task `# Feature: Obstacles fuel and difficulty ramp` (M4 + the fuel half of M6).
 *
 * Asserts BEHAVIOUR, headlessly — not "do the files exist". Every assertion below fails today
 * because `src/core/difficulty.ts`, `src/fuel/*` and `src/obstacles/*` do not exist yet.
 *
 * The harness preamble is the same one
 * `feature-3d-vehicle-and-terrain-streaming.donecheck.test.js` uses, and for the same two
 * reasons:
 *
 *  1. Node 24 strips TypeScript types natively, so the game's real `.ts` modules are imported
 *     directly — no build step, and no duplicated logic that could drift from the real game.
 *  2. Node's ESM resolver demands explicit file extensions; Vite's does not, and the source is
 *     written Vite-style (`from '../core/constants'`). The `registerHooks` resolve hook retries
 *     a failed relative specifier with `.ts`. It is plumbing to let Node read the real source
 *     — it stubs, mocks and replaces nothing.
 *
 * `ObstacleField` and `FuelField` ARE exercised here, against a plain `Group` as their scene parent.
 * Building geometry and `InstancedMesh` instances needs no WebGL context — only *rendering* does —
 * so the streaming, collision-lookup and pickup paths are all reachable headlessly, exactly as the
 * sibling gate already builds `TerrainManager` meshes under `node --test`. This matters: an earlier
 * revision of this file asserted collisions against a hand-rolled stub field whose footprint maths
 * differed from production `isBlocking`, which meant the "canisters never spawn inside a tree"
 * criterion was gated against a synthetic rule rather than the real one.
 *
 * `Hud` is the only piece left to the build check and the human browser pass, because it is DOM and
 * genuinely needs a document.
 *
 * The central claim being gated is the user's actual bar: **challenging yet playable**. That is
 * asserted from *both* sides, because only one side of it is easy to satisfy by accident —
 * a canister must land beyond where the tank runs dry at a cruising pace (so the player has to
 * push) but inside what is reachable flat-out (so the run is never unwinnable).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { registerHooks } = require('node:module');

const SRC = path.join(__dirname, '..', 'hill_climb_racer_3d', 'src');

/**
 * Anchor for bare specifiers (`three`, `simplex-noise`). This file lives at the repo root,
 * which has no `node_modules` — the deps are installed under `hill_climb_racer_3d/`. Resolving
 * bare imports *as if* they came from a file inside the game makes Node walk up into the right
 * `node_modules` and honour the package's own `exports` map.
 */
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

const FIXED_DT = 1 / 120;

/** No-input control state. `jump` is present now — unlike in the M2+M3 gate, it exists here. */
const IDLE = { throttle: 0, brake: 0, steer: 0, lean: 0, jump: false };

function step(physics, input, seconds) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i += 1) {
    physics.update(FIXED_DT, { ...IDLE, ...input });
  }
}

/**
 * Flat ground, `HeightSampler`-shaped. The planner and the collision predicates take the
 * sampler *interface*, not the concrete class, which is what lets the grade-weighting rule be
 * pinned down against terrain whose slope is known exactly instead of inferred from noise.
 */
const flatGround = { getHeight: () => 0 };

/** Constant uphill of `slope` metres of rise per metre of +Z. */
const slopedGround = slope => ({ getHeight: (_x, z) => z * slope });

// ---------------------------------------------------------------------------
// Difficulty — a pure function of distance
// ---------------------------------------------------------------------------

test('difficulty: rises with distance, from 1.0, and is a pure function', async () => {
  const { difficultyAt } = await import(asUrl('core', 'difficulty.ts'));
  const { DIFFICULTY_MAX } = await import(asUrl('core', 'constants.ts'));

  assert.equal(difficultyAt(0), 1, 'difficulty must start at exactly 1.0');
  assert.ok(difficultyAt(500) > difficultyAt(0), 'difficulty must rise with distance');
  assert.ok(difficultyAt(2000) > difficultyAt(500), 'difficulty must keep rising');

  // Monotonic across a long run — a ramp that plateaus early would make "harder over time"
  // false for most of the game.
  let previous = -Infinity;
  for (let d = 0; d <= 6000; d += 250) {
    const value = difficultyAt(d);
    assert.ok(value >= previous, `difficulty must not decrease: ${d}m gave ${value}`);
    previous = value;
  }

  // Bounded, so obstacle density and the fuel buffer cannot run away into unplayability.
  assert.ok(
    difficultyAt(1e9) <= DIFFICULTY_MAX,
    `difficulty must be capped at DIFFICULTY_MAX, got ${difficultyAt(1e9)}`,
  );

  // Pure: same input, same output. Difficulty is read by the planner, the spawner AND the HUD;
  // if it accumulated per-frame state those three would drift apart.
  assert.equal(difficultyAt(1234), difficultyAt(1234), 'difficultyAt must be deterministic');

  // Negative distance (reversing past the start line) must not produce sub-1 difficulty, which
  // would make the world *easier* than its opening state.
  assert.equal(difficultyAt(-500), 1, 'difficulty must floor at 1.0 behind the start');
});

// ---------------------------------------------------------------------------
// Fuel burn model — pure, and shared by the live tank and the predictive planner
// ---------------------------------------------------------------------------

test('fuel model: burns only under throttle or brake, ported from vehicle.py', async () => {
  const { burnPerSecond } = await import(asUrl('fuel', 'FuelModel.ts'));

  // `vehicle.py:76-84` burns FUEL_BURN_RATE only when accelerating or braking. Coasting is
  // free, and that is load-bearing for the user's chosen fuel-out rule: with the engine cut you
  // coast, and coasting must not keep draining a tank that is already empty.
  assert.equal(burnPerSecond(0, 0, 0), 0, 'no input must burn nothing');
  assert.ok(burnPerSecond(1, 0, 0) > 0, 'full throttle must burn fuel');
  assert.ok(burnPerSecond(0, 1, 0) > 0, 'braking must burn fuel, as in the 2D original');

  // Monotonic in throttle, so partial throttle is a real fuel-saving choice.
  assert.ok(
    burnPerSecond(0.5, 0, 0) > burnPerSecond(0.25, 0, 0),
    'burn must increase with throttle',
  );
  assert.ok(
    burnPerSecond(1, 0, 0) > burnPerSecond(0, 1, 0),
    'throttle must burn more than braking',
  );
});

test('fuel model: grade weighting matches the 2D cost integral', async () => {
  const { burnPerSecond } = await import(asUrl('fuel', 'FuelModel.ts'));
  const { FUEL_LOAD_FLOOR } = await import(asUrl('fuel', 'FuelModel.ts'));

  const flat = burnPerSecond(1, 0, 0);
  const gentleClimb = burnPerSecond(1, 0, 0.1);
  const steepClimb = burnPerSecond(1, 0, 0.4);
  const descent = burnPerSecond(1, 0, -0.3);

  // `main.py:_generate_fuel_pickups` penalises uphill by UPHILL_PENALTY_FACTOR = 3.0 and
  // rewards downhill by DOWNHILL_BONUS_FACTOR = 0.5 with a 0.5 floor. Same shape here: this is
  // what makes canisters appear sooner before a climb than before a descent.
  assert.ok(gentleClimb > flat, 'climbing must cost more fuel than flat ground');
  assert.ok(steepClimb > gentleClimb, 'a steeper climb must cost more still');
  assert.ok(descent < flat, 'descending must cost less than flat ground');

  // Floored, so a long descent can never make fuel effectively free.
  assert.ok(
    descent >= flat * FUEL_LOAD_FLOOR - 1e-9,
    `descent burn ${descent} fell below the ${FUEL_LOAD_FLOOR} load floor of flat ${flat}`,
  );
  assert.ok(
    burnPerSecond(1, 0, -50) >= flat * FUEL_LOAD_FLOOR - 1e-9,
    'an absurd descent must still respect the load floor',
  );
});

// ---------------------------------------------------------------------------
// Fuel tank — live state
// ---------------------------------------------------------------------------

test('fuel system: drains under throttle, holds when parked, clamps at both ends', async () => {
  const { FuelSystem } = await import(asUrl('fuel', 'FuelSystem.ts'));
  const { FUEL_MAX, FUEL_PICKUP_AMOUNT } = await import(asUrl('core', 'constants.ts'));

  const fuel = new FuelSystem();
  assert.equal(fuel.level, FUEL_MAX, 'a fresh tank must start full');
  assert.equal(fuel.isEmpty, false, 'a full tank is not empty');

  // Parked with no input: no drain. A tank that bled while stationary would make the predictive
  // placement wrong, because the planner assumes fuel is only spent driving.
  fuel.step(5, 0, 0, 0);
  assert.equal(fuel.level, FUEL_MAX, 'parked with no input must not burn fuel');

  fuel.step(2, 1, 0, 0);
  assert.ok(fuel.level < FUEL_MAX, 'throttle must drain the tank');

  // Drains to empty and stops there — never negative, or the HUD shows a negative gauge and
  // `isEmpty` logic starts depending on sign rather than on zero.
  fuel.step(600, 1, 0, 0);
  assert.equal(fuel.level, 0, 'fuel must clamp at 0, not go negative');
  assert.equal(fuel.isEmpty, true, 'an exhausted tank must report empty');

  fuel.refill();
  assert.ok(
    Math.abs(fuel.level - FUEL_PICKUP_AMOUNT) < 1e-9,
    `a canister must add exactly FUEL_PICKUP_AMOUNT, got ${fuel.level}`,
  );
  assert.equal(fuel.isEmpty, false, 'refilling must clear the empty state');

  // Overfilling clamps at FUEL_MAX — ported from `main.py:251`'s min(100, fuel + 30).
  for (let i = 0; i < 20; i += 1) fuel.refill();
  assert.equal(fuel.level, FUEL_MAX, 'refills must clamp at FUEL_MAX');
});

test('fuel system: burn is frame-rate independent', async () => {
  const { FuelSystem } = await import(asUrl('fuel', 'FuelSystem.ts'));

  // Fuel is stepped from the fixed-timestep accumulator (a `task.md` design point). Assert the
  // property that requirement exists to protect: the same wall-clock second of full throttle
  // must cost the same fuel regardless of step size, or the game gets cheaper at high frame
  // rates and the planner's predictions stop matching the tank.
  const coarse = new FuelSystem();
  for (let i = 0; i < 120; i += 1) coarse.step(1 / 120, 1, 0, 0);

  const fine = new FuelSystem();
  for (let i = 0; i < 480; i += 1) fine.step(1 / 480, 1, 0, 0);

  assert.ok(
    Math.abs(coarse.level - fine.level) < 1e-9,
    `fuel burn is step-size dependent: ${coarse.level} vs ${fine.level}`,
  );
});

test('fuel system: an empty tank cuts the engine but leaves steering and brakes', async () => {
  const { FuelSystem } = await import(asUrl('fuel', 'FuelSystem.ts'));

  const fuel = new FuelSystem();
  const held = { throttle: 1, brake: 0.5, steer: -0.8, lean: 0.4, jump: true };

  // With fuel, controls pass through untouched.
  const live = fuel.gate(held);
  assert.equal(live.throttle, 1, 'a fuelled engine must honour throttle');

  fuel.step(600, 1, 0, 0);
  assert.equal(fuel.isEmpty, true, 'precondition: tank should be empty here');

  // The user's explicit choice this session: the engine cuts and you coast. Not a game over
  // (that is M6), and *not* a total loss of control — you still steer and brake as you roll.
  const cut = fuel.gate(held);
  assert.equal(cut.throttle, 0, 'an empty tank must cut throttle');
  assert.equal(cut.brake, 0.5, 'brakes must still work with an empty tank');
  assert.equal(cut.steer, -0.8, 'steering must still work with an empty tank');
  assert.equal(cut.lean, 0.4, 'lean must still work with an empty tank');

  // `gate` must not mutate its argument — `Game` reuses the sampled control object across the
  // whole frame, so a mutating gate would leave throttle zeroed after a mid-frame refill.
  assert.equal(held.throttle, 1, 'gate must not mutate the caller’s input state');
});

// ---------------------------------------------------------------------------
// Predictive fuel placement — the "challenging yet playable" bar
// ---------------------------------------------------------------------------

test('fuel planner: places the canister past the empty point but inside flat-out reach', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { FUEL_MAX } = await import(asUrl('core', 'constants.ts'));

  const planner = new FuelPlanner(flatGround);
  const plan = planner.planNextFrom(0, 0, FUEL_MAX, 1);

  assert.ok(Number.isFinite(plan.z), 'the plan must produce a finite Z');
  assert.ok(plan.z > 0, 'the next canister must be ahead of the vehicle');
  assert.ok(plan.emptyDistance > 0, 'the planner must report where the tank runs dry');

  // The challenge side: at a cruising pace the tank runs dry *before* the canister. The 2D
  // original did exactly this with PICKUP_BUFFER_DISTANCE = 225 ("Distance AFTER empty point to
  // place fuel (forces acceleration)"). It works because burn is per-second and independent of
  // speed, so driving faster buys more distance per litre.
  assert.ok(
    plan.distance > plan.emptyDistance,
    `canister at ${plan.distance}m is not past the ${plan.emptyDistance}m empty point — free fuel`,
  );

  // The playability side: flat out it is reachable, and reachable with fuel still in hand.
  // Without this bound the "challenge" above degenerates into an unwinnable run.
  //
  // The ceiling is compared against `reachCeiling` — the distance covered flat out while holding
  // a FUEL_REACH_SAFETY reserve — rather than against a fraction of `maxReachDistance`. That is
  // the planner's actual guarantee and it is the stronger one: a distance-space fraction can sit
  // *below* the empty point on terrain that is cheap over the first leg and steeply expensive
  // beyond it, which would make the two bounds contradictory with no valid placement. Asserting
  // the whole ordering pins the intent down instead.
  assert.ok(
    plan.distance <= plan.reachCeiling + 1e-6,
    `canister at ${plan.distance}m exceeds the ${plan.reachCeiling}m playability ceiling`,
  );
  assert.ok(
    plan.reachCeiling < plan.maxReachDistance,
    `the ceiling ${plan.reachCeiling}m must hold a reserve inside flat-out reach ${plan.maxReachDistance}m`,
  );
});

test('fuel planner: both bounds hold at every difficulty and start point', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { FUEL_PICKUP_AMOUNT, DIFFICULTY_MAX } = await import(asUrl('core', 'constants.ts'));

  // Real noise terrain, not a stub: the bounds have to survive actual hills, which is where a
  // grade-weighted integral is most likely to overshoot. Swept over the whole difficulty range
  // and 5km of terrain, because "challenging yet playable" has to hold everywhere, not at the
  // start line.
  const planner = new FuelPlanner(new HeightSampler());

  for (let difficulty = 1; difficulty <= DIFFICULTY_MAX; difficulty += 1) {
    for (let z = 0; z <= 5000; z += 250) {
      const plan = planner.planNextFrom(0, z, FUEL_PICKUP_AMOUNT, difficulty);

      assert.ok(
        plan.distance > plan.emptyDistance,
        `difficulty ${difficulty} at z=${z}: canister ${plan.distance}m is not past empty ${plan.emptyDistance}m`,
      );
      assert.ok(
        plan.distance <= plan.reachCeiling + 1e-6,
        `difficulty ${difficulty} at z=${z}: canister ${plan.distance}m is past the ` +
          `${plan.reachCeiling}m playability ceiling`,
      );
      assert.ok(
        plan.reachCeiling < plan.maxReachDistance,
        `difficulty ${difficulty} at z=${z}: ceiling ${plan.reachCeiling}m must keep a reserve ` +
          `inside flat-out reach ${plan.maxReachDistance}m`,
      );
      assert.ok(plan.z > z, `difficulty ${difficulty} at z=${z}: canister must be ahead`);
    }
  }
});

test('fuel planner: difficulty tightens the margin, it never loosens it', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { FUEL_PICKUP_AMOUNT } = await import(asUrl('core', 'constants.ts'));

  const planner = new FuelPlanner(flatGround);
  const margin = difficulty => {
    const plan = planner.planNextFrom(0, 0, FUEL_PICKUP_AMOUNT, difficulty);
    return plan.distance - plan.emptyDistance;
  };

  // A deliberate divergence from the 2D formula, recorded here so it cannot be "fixed" back by
  // accident: `main.py:156` multiplies the reachable distance by 1/(1 + difficulty*0.2), which
  // pulls the canister *closer* as difficulty rises — i.e. the 2D game's fuel got more generous
  // over distance. The user asked for the game to get harder over time, so the buffer beyond
  // the empty point grows with difficulty instead.
  assert.ok(margin(4) > margin(1), 'the buffer past empty must grow with difficulty');
  assert.ok(margin(8) >= margin(4), 'the buffer must not shrink at high difficulty');
});

test('fuel planner: grade weighting shortens legs before a climb', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { FUEL_PICKUP_AMOUNT } = await import(asUrl('core', 'constants.ts'));

  const budget = FUEL_PICKUP_AMOUNT;
  const onFlat = new FuelPlanner(flatGround).planNextFrom(0, 0, budget, 1);
  const onClimb = new FuelPlanner(slopedGround(0.25)).planNextFrom(0, 0, budget, 1);
  const onDescent = new FuelPlanner(slopedGround(-0.25)).planNextFrom(0, 0, budget, 1);

  // This is the whole point of integrating the terrain rather than dividing by a nominal speed:
  // the same fuel goes less far uphill, so the canister has to arrive sooner.
  assert.ok(
    onClimb.emptyDistance < onFlat.emptyDistance,
    `a climb must exhaust the tank sooner: climb ${onClimb.emptyDistance}m vs flat ${onFlat.emptyDistance}m`,
  );
  assert.ok(
    onDescent.emptyDistance > onFlat.emptyDistance,
    `a descent must stretch the tank: descent ${onDescent.emptyDistance}m vs flat ${onFlat.emptyDistance}m`,
  );
});

test('fuel planner: deterministic, and chains forward without stalling', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { FUEL_PICKUP_AMOUNT } = await import(asUrl('core', 'constants.ts'));

  const a = new FuelPlanner(new HeightSampler());
  const b = new FuelPlanner(new HeightSampler());
  assert.deepEqual(
    a.planNextFrom(0, 500, FUEL_PICKUP_AMOUNT, 3),
    b.planNextFrom(0, 500, FUEL_PICKUP_AMOUNT, 3),
    'two planners on the same seed must agree exactly',
  );

  // Chaining each leg from the previous canister must always advance. A leg that returned its
  // own start would hang the "plan ahead until we are far enough" loop in `FuelField`.
  const planner = new FuelPlanner(new HeightSampler());
  let z = 0;
  for (let leg = 0; leg < 24; leg += 1) {
    const plan = planner.planNextFrom(0, z, FUEL_PICKUP_AMOUNT, 1 + leg * 0.4);
    assert.ok(plan.z > z + 1, `leg ${leg} failed to advance: ${z} -> ${plan.z}`);
    z = plan.z;
  }
});

test('fuel planner: honours a blocked-position predicate so canisters never sit inside trees', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { FUEL_MAX, FUEL_PICKUP_RADIUS } = await import(asUrl('core', 'constants.ts'));

  // A canister inside a tree trunk is worse than no canister: the player is forced to crash to
  // refuel. The planner takes the obstacle field's blocking test and moves the canister clear.
  const blockedX = [];
  const isBlocked = (x, _z, _radius) => {
    blockedX.push(x);
    return Math.abs(x) < 8; // a fat trunk straddling the centre line
  };

  const planner = new FuelPlanner(flatGround);
  const plan = planner.planNextFrom(0, 0, FUEL_MAX, 1, isBlocked);

  assert.ok(blockedX.length > 0, 'the planner must actually consult the blocking predicate');
  assert.equal(
    isBlocked(plan.x, plan.z, FUEL_PICKUP_RADIUS),
    false,
    `planner returned a blocked canister position x=${plan.x}`,
  );
});

// ---------------------------------------------------------------------------
// Obstacles — deterministic, difficulty-scaled, and never a wall
// ---------------------------------------------------------------------------

test('obstacles: spawning is deterministic per chunk', async () => {
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));

  const a = new ObstacleSpawner(new HeightSampler());
  const b = new ObstacleSpawner(new HeightSampler());

  // Same property that makes `HeightSampler` safe to stream: a chunk that scrolls out of the
  // window and back must come back identical, or obstacles teleport when the player reverses.
  for (const [ix, iz] of [[0, 0], [0, 1], [-2, 3], [1, -1]]) {
    assert.deepEqual(
      a.spawnForChunk(ix, iz, 2),
      b.spawnForChunk(ix, iz, 2),
      `chunk (${ix},${iz}) must spawn identically across instances`,
    );
    assert.deepEqual(
      a.spawnForChunk(ix, iz, 2),
      a.spawnForChunk(ix, iz, 2),
      `chunk (${ix},${iz}) must spawn identically when re-queried`,
    );
  }

  // Different chunks must differ, or the world is a repeating stamp.
  assert.notDeepEqual(
    a.spawnForChunk(0, 0, 2),
    a.spawnForChunk(0, 1, 2),
    'neighbouring chunks must not be identical',
  );
});

test('obstacles: density rises with difficulty and stays capped', async () => {
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { OBSTACLE_MAX_PER_CHUNK } = await import(asUrl('core', 'constants.ts'));

  const spawner = new ObstacleSpawner(new HeightSampler());

  // Summed over a span of chunks: a single chunk can tie on rounding, and the user's
  // requirement is about the world getting busier, not about one tile.
  const totalAt = difficulty => {
    let total = 0;
    for (let iz = 0; iz < 10; iz += 1) total += spawner.spawnForChunk(0, iz, difficulty).length;
    return total;
  };

  const easy = totalAt(1);
  const mid = totalAt(4);
  const hard = totalAt(9);

  assert.ok(easy > 0, 'the opening difficulty must still place some obstacles');
  assert.ok(mid > easy, `difficulty 4 (${mid}) must be busier than difficulty 1 (${easy})`);
  assert.ok(hard > mid, `difficulty 9 (${hard}) must be busier than difficulty 4 (${mid})`);

  // Capped, so a very long run cannot turn the corridor into a solid thicket that no amount of
  // steering gets through — and so the draw-call count stays bounded.
  for (let iz = 0; iz < 10; iz += 1) {
    const count = spawner.spawnForChunk(0, iz, 1000).length;
    assert.ok(
      count <= OBSTACLE_MAX_PER_CHUNK,
      `chunk ${iz} spawned ${count} obstacles, over the ${OBSTACLE_MAX_PER_CHUNK} cap`,
    );
  }
});

test('obstacles: sit on the sampled terrain, inside their own chunk', async () => {
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { CHUNK_WIDTH_X, CHUNK_LENGTH_Z } = await import(asUrl('core', 'constants.ts'));

  const sampler = new HeightSampler();
  const spawner = new ObstacleSpawner(sampler);

  for (const [ix, iz] of [[0, 0], [-1, 2], [2, -3]]) {
    const originX = ix * CHUNK_WIDTH_X;
    const originZ = iz * CHUNK_LENGTH_Z;

    for (const obstacle of spawner.spawnForChunk(ix, iz, 5)) {
      // Height from the sampler, never from the mesh — invariant 1. An obstacle placed against
      // mesh geometry would float or sink the moment the chunk streamed.
      assert.ok(
        Math.abs(obstacle.groundY - sampler.getHeight(obstacle.x, obstacle.z)) < 1e-9,
        `obstacle at (${obstacle.x},${obstacle.z}) is not on the sampled surface`,
      );

      // Inside its own chunk, or streaming double-spawns it: the chunk that owns the position
      // and the chunk that spawned it would both draw a copy.
      assert.ok(
        obstacle.x >= originX && obstacle.x < originX + CHUNK_WIDTH_X,
        `obstacle x=${obstacle.x} escaped chunk ${ix} (X range ${originX}..${originX + CHUNK_WIDTH_X})`,
      );
      assert.ok(
        obstacle.z >= originZ && obstacle.z < originZ + CHUNK_LENGTH_Z,
        `obstacle z=${obstacle.z} escaped chunk ${iz} (Z range ${originZ}..${originZ + CHUNK_LENGTH_Z})`,
      );

      assert.ok(obstacle.radius > 0, 'every obstacle needs a positive footprint radius');
      assert.ok(obstacle.height > 0, 'every obstacle needs a positive height');
      assert.ok(
        obstacle.kind === 'tree' || obstacle.kind === 'branch',
        `unexpected obstacle kind ${obstacle.kind}`,
      );
    }
  }
});

test('obstacles: both kinds appear, and branches genuinely need a jump', async () => {
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { CHASSIS_CLEARANCE } = await import(asUrl('core', 'constants.ts'));

  const spawner = new ObstacleSpawner(new HeightSampler());
  const kinds = new Set();
  const branches = [];
  for (let iz = 0; iz < 12; iz += 1) {
    for (const obstacle of spawner.spawnForChunk(0, iz, 4)) {
      kinds.add(obstacle.kind);
      if (obstacle.kind === 'branch') branches.push(obstacle);
    }
  }

  assert.ok(kinds.has('tree'), 'trees must spawn — they are the steer-around obstacle');
  assert.ok(kinds.has('branch'), 'fallen branches must spawn — they are the jump obstacle');

  // The mechanic only exists if a branch is too tall to drive over. `CHASSIS_CLEARANCE` was
  // fixed back in M3 precisely so this comparison could be made without reopening the vehicle.
  for (const branch of branches) {
    assert.ok(
      branch.height > CHASSIS_CLEARANCE,
      `branch of height ${branch.height} sits under CHASSIS_CLEARANCE ${CHASSIS_CLEARANCE} — ` +
        'it would be driven over and the jump would be pointless',
    );
  }
});

test('obstacles: always leave a drivable gap across the corridor', async () => {
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const {
    CHUNK_LENGTH_Z,
    CHASSIS_WIDTH,
    OBSTACLE_MIN_GAP,
    TERRAIN_CORRIDOR_HALF_WIDTH,
  } = await import(asUrl('core', 'constants.ts'));

  const spawner = new ObstacleSpawner(new HeightSampler());

  // "Challenging yet playable" applies to obstacles too: density is allowed to rise, but never
  // to the point of a solid wall of trunks. Trees are the hard obstacle — a jump does not clear
  // one — so at every point along the corridor there must remain a tree-free lane wider than
  // the car.
  assert.ok(OBSTACLE_MIN_GAP > CHASSIS_WIDTH, 'the guaranteed gap must be wider than the car');

  for (const difficulty of [1, 5, 12, 400]) {
    for (let iz = 0; iz < 8; iz += 1) {
      // BOTH chunks that straddle the corridor. The corridor spans x in [-26, 26], so chunk ix=0
      // owns its positive half and ix=-1 its negative half. Sweeping only ix=0 would leave the
      // entire negative-X side out of the blocked set — and a cross-chunk closure, two trunks one
      // either side of x=0, is precisely the failure OBSTACLE_LANE_BAND_LENGTH exists to prevent.
      // Testing one chunk would have declared that guarantee met without ever exercising it.
      const trees = [
        ...spawner.spawnForChunk(0, iz, difficulty),
        ...spawner.spawnForChunk(-1, iz, difficulty),
      ].filter(obstacle => obstacle.kind === 'tree');

      const originZ = iz * CHUNK_LENGTH_Z;
      for (let z = originZ; z < originZ + CHUNK_LENGTH_Z; z += 1) {
        // Trees whose footprint covers this Z slice, as blocked X intervals.
        const blocked = trees
          .filter(tree => Math.abs(tree.z - z) < tree.radius + CHASSIS_WIDTH / 2)
          .map(tree => [
            tree.x - tree.radius - CHASSIS_WIDTH / 2,
            tree.x + tree.radius + CHASSIS_WIDTH / 2,
          ])
          .sort((a, b) => a[0] - b[0]);

        let widest = 0;
        let cursor = -TERRAIN_CORRIDOR_HALF_WIDTH;
        for (const [start, end] of blocked) {
          if (start > cursor) widest = Math.max(widest, start - cursor);
          cursor = Math.max(cursor, end);
        }
        widest = Math.max(widest, TERRAIN_CORRIDOR_HALF_WIDTH - cursor);

        assert.ok(
          widest >= OBSTACLE_MIN_GAP,
          `difficulty ${difficulty}, chunk ${iz}, z=${z}: widest tree-free lane is ` +
            `${widest.toFixed(2)}m, under the ${OBSTACLE_MIN_GAP}m minimum`,
        );
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Collision + clearance — pure predicates, per DEC-2 (no physics engine)
// ---------------------------------------------------------------------------

test('collision: trees block regardless of height, branches only until you clear them', async () => {
  const { isBlocking } = await import(asUrl('obstacles', 'collision.ts'));
  const { TREE_RADIUS, BRANCH_HEIGHT, BRANCH_HALF_WIDTH, BRANCH_RADIUS } = await import(
    asUrl('core', 'constants.ts')
  );

  const tree = { kind: 'tree', x: 0, z: 50, groundY: 0, radius: TREE_RADIUS, height: 7 };
  const branch = {
    kind: 'branch',
    x: 0,
    z: 50,
    groundY: 0,
    radius: BRANCH_RADIUS,
    halfWidth: BRANCH_HALF_WIDTH,
    height: BRANCH_HEIGHT,
  };

  // Resting underside height above ground — what the vehicle presents while driving normally.
  const resting = 0.05;
  const airborne = 3;

  assert.ok(isBlocking(tree, 0, 50, resting), 'driving into a trunk must block');
  assert.ok(isBlocking(tree, 0, 50, airborne), 'a tree is not clearable by jumping over it');
  assert.ok(!isBlocking(tree, 30, 50, resting), 'a tree 30m to the side must not block');
  assert.ok(!isBlocking(tree, 0, 90, resting), 'a tree 40m ahead must not block');

  assert.ok(isBlocking(branch, 0, 50, resting), 'driving into a branch must block');
  assert.ok(
    !isBlocking(branch, 0, 50, airborne),
    'a branch must be clearable once the underside is above it',
  );

  // A branch is long across X and thin along Z — that shape is why it reads as something to jump
  // rather than to steer around.
  assert.ok(
    isBlocking(branch, BRANCH_HALF_WIDTH * 0.8, 50, resting),
    'a branch must block across its length',
  );
  assert.ok(
    !isBlocking(branch, BRANCH_HALF_WIDTH + 6, 50, resting),
    'past the end of a branch must be clear',
  );
});

// ---------------------------------------------------------------------------
// Vehicle integration — jump, and what a collision actually does
// ---------------------------------------------------------------------------

test('vehicle: Space jumps only from the ground, and clears a branch', async () => {
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { BRANCH_HEIGHT, SUSPENSION_REST_LENGTH, WHEEL_RADIUS, CHASSIS_CLEARANCE } = await import(
    asUrl('core', 'constants.ts')
  );

  const sampler = new HeightSampler();
  const physics = new VehiclePhysics(sampler);

  step(physics, {}, 1.5); // settle
  const restingY = physics.position.y;
  assert.equal(physics.grounded, true, 'precondition: should be resting on the ground');

  step(physics, { jump: true }, 0.25);
  assert.ok(
    physics.position.y > restingY + 0.4,
    `jump must lift the vehicle: ${restingY} -> ${physics.position.y}`,
  );

  // A jump must actually clear a branch, or the mechanic is decorative. Underside height above
  // the local ground, at the apex, has to beat BRANCH_HEIGHT.
  let peakClearance = -Infinity;
  for (let i = 0; i < 90; i += 1) {
    physics.update(FIXED_DT, { ...IDLE });
    const ground = sampler.getHeight(physics.position.x, physics.position.z);
    const underside =
      physics.position.y - SUSPENSION_REST_LENGTH - WHEEL_RADIUS + CHASSIS_CLEARANCE - ground;
    peakClearance = Math.max(peakClearance, underside);
  }
  assert.ok(
    peakClearance > BRANCH_HEIGHT,
    `a jump peaked at ${peakClearance.toFixed(2)}m of clearance, under the ` +
      `${BRANCH_HEIGHT}m branch height — branches would be unjumpable`,
  );

  // No mid-air double jump: holding Space must not let the vehicle climb the sky.
  const airborne = new VehiclePhysics(sampler);
  step(airborne, {}, 1.5);
  const heights = [];
  for (let i = 0; i < 600; i += 1) {
    airborne.update(FIXED_DT, { ...IDLE, jump: true });
    heights.push(airborne.position.y);
  }
  const ceiling = sampler.getHeight(airborne.position.x, airborne.position.z) + 12;
  assert.ok(
    Math.max(...heights) < ceiling,
    `held jump reached ${Math.max(...heights).toFixed(1)}m against a ${ceiling.toFixed(1)}m ` +
      'ceiling — jump is repeating in mid-air',
  );
});

test('vehicle: a tree stops it dead, a branch scrubs speed, neither is passed through', async () => {
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VEHICLE_START_Z, TREE_RADIUS, BRANCH_HEIGHT, BRANCH_HALF_WIDTH, BRANCH_RADIUS } =
    await import(asUrl('core', 'constants.ts'));

  const { isBlocking } = await import(asUrl('obstacles', 'collision.ts'));
  const sampler = new HeightSampler();

  /**
   * A field holding exactly one obstacle, using **production** `isBlocking` for the test.
   *
   * An earlier revision hand-rolled the footprint maths here (`halfWidth + 1.2`, `radius + 2.2`),
   * which meant this test could pass while the real rule was wrong — the stub, not the shipped
   * predicate, was what got verified. The only thing synthetic now is *which* obstacles exist;
   * whether one blocks is decided by the same function the game uses.
   */
  const fieldWith = obstacle => ({
    queryBlocking: (x, z, undersideY) =>
      isBlocking(obstacle, x, z, undersideY) ? obstacle : null,
  });

  const treeZ = VEHICLE_START_Z + 40;
  const tree = {
    kind: 'tree',
    x: 0,
    z: treeZ,
    groundY: sampler.getHeight(0, treeZ),
    radius: TREE_RADIUS,
    height: 7,
  };

  const hitTree = new VehiclePhysics(sampler, undefined, undefined, fieldWith(tree));
  step(hitTree, { throttle: 1 }, 12);

  // Hard stop, and — the part that actually matters — still behind the trunk. A collision that
  // zeroed speed but let the position tunnel through would look like driving through a tree.
  assert.ok(
    Math.abs(hitTree.forwardSpeed) < 1.5,
    `a tree hit must stop the vehicle, speed was ${hitTree.forwardSpeed}`,
  );
  assert.ok(
    hitTree.position.z < treeZ,
    `vehicle tunnelled through the tree: z=${hitTree.position.z} past ${treeZ}`,
  );
  assert.equal(hitTree.lastCollision, 'tree', 'the collision must be reported for the HUD/M6');

  // Same run with no obstacles: proves the stop above is the tree's doing, not the terrain's.
  const clear = new VehiclePhysics(sampler);
  step(clear, { throttle: 1 }, 12);
  assert.ok(
    clear.position.z > treeZ,
    `baseline run only reached z=${clear.position.z}; it must pass ${treeZ} for the tree ` +
      'assertion above to mean anything',
  );

  // A branch is a heavy penalty rather than a wall — it is meant to be jumped, and a dead stop
  // for clipping one would be punishing beyond what the user asked for.
  const branchZ = VEHICLE_START_Z + 40;
  const branch = {
    kind: 'branch',
    x: 0,
    z: branchZ,
    groundY: sampler.getHeight(0, branchZ),
    radius: BRANCH_RADIUS,
    halfWidth: BRANCH_HALF_WIDTH,
    height: BRANCH_HEIGHT,
  };

  const hitBranch = new VehiclePhysics(sampler, undefined, undefined, fieldWith(branch));
  step(hitBranch, { throttle: 1 }, 12);
  assert.equal(hitBranch.lastCollision, 'branch', 'a branch hit must be reported as a branch');
  assert.ok(
    hitBranch.position.z > clear.position.z - 400 && hitBranch.position.z < clear.position.z,
    'a branch must cost real progress without being an absolute wall',
  );

  // Sustained contact is ONE collision, not one per step. The positional resolve parks the vehicle
  // just outside the footprint, so a vehicle held against an obstacle under throttle alternates
  // blocked/clear every step; without the grace window a single shove counted hundreds of
  // collisions (a headless playtest measured 988), which would strobe the HUD's crash message.
  assert.ok(
    hitTree.collisionCount < 12,
    `one sustained tree contact counted ${hitTree.collisionCount} collisions — the grace window is not working`,
  );
  assert.ok(hitTree.collisionCount >= 1, 'the tree contact must count as at least one collision');
});

// ---------------------------------------------------------------------------
// Streaming layers — exercised for real, not through a stub
// ---------------------------------------------------------------------------

test('ObstacleField: streams a bounded window and finds the obstacles it placed', async () => {
  const { Group } = await import('three');
  const { ObstacleField } = await import(asUrl('obstacles', 'ObstacleField.ts'));
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { undersideHeight } = await import(asUrl('obstacles', 'collision.ts'));
  const { chunkDifficulty } = await import(asUrl('core', 'difficulty.ts'));
  const { CHUNKS_AHEAD, CHUNKS_BEHIND, OBSTACLE_CHUNKS_LATERAL, CHUNK_LENGTH_Z } = await import(
    asUrl('core', 'constants.ts')
  );
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));

  const sampler = new HeightSampler();
  const scene = new Group();
  const spawner = new ObstacleSpawner(sampler);
  const field = new ObstacleField(scene, spawner);

  const expected = (2 * OBSTACLE_CHUNKS_LATERAL + 1) * (CHUNKS_AHEAD + CHUNKS_BEHIND + 1);

  // Travel a long way and the window must stay bounded — the memory guarantee TerrainManager gives.
  // An unbounded field would leak an InstancedMesh per chunk for the whole run.
  for (let z = 0; z < 4000; z += 37) {
    field.update(0, z);
    assert.ok(
      field.activeChunkCount <= expected,
      `window grew to ${field.activeChunkCount} chunks, over the ${expected} bound at z=${z}`,
    );
  }
  assert.equal(field.activeChunkCount, expected, 'a settled window should be exactly full');

  // The field must report the obstacles it placed. Querying a known obstacle's own position with the
  // underside at ground level has to block — this is the real lookup, chunk resolution and all.
  field.update(0, 0);
  let checked = 0;
  for (let iz = 0; iz <= CHUNKS_AHEAD; iz += 1) {
    for (const obstacle of spawner.spawnForChunk(0, iz, chunkDifficulty(0, iz))) {
      assert.ok(
        field.queryBlocking(obstacle.x, obstacle.z, undersideHeight(obstacle.groundY)) !== null,
        `field missed its own ${obstacle.kind} at (${obstacle.x.toFixed(1)}, ${obstacle.z.toFixed(1)})`,
      );
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'the resident window should contain obstacles to check');

  // Above everything: nothing blocks. Guards against a height test that ignores the underside.
  assert.equal(
    field.queryBlocking(0, CHUNK_LENGTH_Z, 1e6),
    null,
    'a query above every obstacle must not block',
  );

  field.dispose();
  assert.equal(field.activeChunkCount, 0, 'dispose must release every chunk');
  assert.equal(scene.children.length, 0, 'dispose must unparent every mesh');
});

test('ObstacleField: an obstacle straddling a chunk seam is still found', async () => {
  const { Group } = await import('three');
  const { ObstacleField } = await import(asUrl('obstacles', 'ObstacleField.ts'));
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { undersideHeight } = await import(asUrl('obstacles', 'collision.ts'));
  const { chunkDifficulty } = await import(asUrl('core', 'difficulty.ts'));
  const { CHUNK_LENGTH_Z, CHUNK_WIDTH_X } = await import(asUrl('core', 'constants.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));

  // Obstacles spawn inside their own chunk, but their footprints spill across the boundary, so a
  // query near a seam has to consult the neighbouring chunk too. Getting this wrong yields
  // collisions that silently stop working near every 200m line — which is why
  // `chunkBoundsCovering` is shared between the field and the planner instead of reimplemented.
  const sampler = new HeightSampler();
  const scene = new Group();
  const spawner = new ObstacleSpawner(sampler);
  const field = new ObstacleField(scene, spawner);

  // The query point must land in a DIFFERENT chunk from the obstacle's centre. Querying at the
  // obstacle's own position proves nothing — that always resolves to its own chunk, so a lookup that
  // consulted only one chunk would still pass. Verified by mutation: dropping MAX_OBSTACLE_EXTENT
  // from `chunkBoundsCovering` left an earlier version of this test green.
  const chunkOf = (x, z) => `${Math.floor(x / CHUNK_WIDTH_X)},${Math.floor(z / CHUNK_LENGTH_Z)}`;

  let seamCases = 0;
  for (let iz = 0; iz <= 6; iz += 1) {
    for (const ix of [0, -1]) {
      for (const obstacle of spawner.spawnForChunk(ix, iz, chunkDifficulty(ix, iz))) {
        const seamZ = (iz + 1) * CHUNK_LENGTH_Z;
        const seamX = (ix + 1) * CHUNK_WIDTH_X;

        // Probe just past the seam, staying inside the footprint so it genuinely should block.
        const probes = [
          { x: obstacle.x, z: seamZ + 0.05, reach: obstacle.radius, delta: seamZ - obstacle.z },
          {
            x: seamX + 0.05,
            z: obstacle.z,
            reach: obstacle.halfWidth ?? obstacle.radius,
            delta: seamX - obstacle.x,
          },
        ];

        for (const probe of probes) {
          // Only useful if the seam is close enough that the footprint still covers the probe.
          if (!(probe.delta >= 0 && probe.delta < probe.reach - 0.1)) continue;
          if (chunkOf(probe.x, probe.z) === chunkOf(obstacle.x, obstacle.z)) continue;

          field.update(obstacle.x, obstacle.z);
          assert.ok(
            field.queryBlocking(probe.x, probe.z, undersideHeight(obstacle.groundY)) !== null,
            `a ${obstacle.kind} at (${obstacle.x.toFixed(2)}, ${obstacle.z.toFixed(2)}) was missed ` +
              `from (${probe.x.toFixed(2)}, ${probe.z.toFixed(2)}) across the chunk seam`,
          );
          seamCases += 1;
        }
      }
    }
  }

  // Without this the test could "pass" by finding no seam cases at all.
  assert.ok(seamCases > 0, 'no cross-seam case was found, so nothing was actually tested');
  field.dispose();
});

test('ObstacleSpawner.footprintBlocked agrees with the rule the vehicle collides by', async () => {
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { overlapsFootprint } = await import(asUrl('obstacles', 'collision.ts'));
  const { chunkDifficulty } = await import(asUrl('core', 'difficulty.ts'));
  const { CHUNK_LENGTH_Z, FUEL_PICKUP_RADIUS } = await import(asUrl('core', 'constants.ts'));
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));

  // This is the predicate the fuel planner avoids trees with. If it disagreed with the shared
  // overlap rule, canisters would be placed clear of a world that is not the one being rendered.
  const spawner = new ObstacleSpawner(new HeightSampler());

  let centres = 0;
  for (let iz = 0; iz <= 5; iz += 1) {
    const obstacles = spawner.spawnForChunk(0, iz, chunkDifficulty(0, iz));

    for (const obstacle of obstacles) {
      assert.ok(
        spawner.footprintBlocked(obstacle.x, obstacle.z, FUEL_PICKUP_RADIUS),
        `footprintBlocked missed a ${obstacle.kind} at its own centre`,
      );
      centres += 1;
    }

    // A position no obstacle overlaps must read clear, judged by the shared rule directly so the
    // two definitions cannot drift.
    for (let step = 0; step < 40; step += 1) {
      const x = -26 + step * 1.3;
      const z = iz * CHUNK_LENGTH_Z + 97;
      if (obstacles.some(o => overlapsFootprint(o, x, z, FUEL_PICKUP_RADIUS))) continue;
      assert.equal(
        spawner.footprintBlocked(x, z, FUEL_PICKUP_RADIUS),
        false,
        `footprintBlocked called (${x.toFixed(1)}, ${z}) blocked, but no obstacle overlaps it`,
      );
    }
  }
  assert.ok(centres > 0, 'there should be obstacles to test against');
});

test('FuelField: chains canisters ahead, keeps them out of trees, collects and prunes', async () => {
  const { Group } = await import('three');
  const { FuelField } = await import(asUrl('fuel', 'FuelField.ts'));
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { FUEL_PICKUP_RADIUS, FUEL_PLAN_AHEAD, FUEL_PRUNE_BEHIND, VEHICLE_START_Z } = await import(
    asUrl('core', 'constants.ts')
  );
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));

  const sampler = new HeightSampler();
  const scene = new Group();
  const spawner = new ObstacleSpawner(sampler);
  const field = new FuelField(scene, sampler, spawner);

  field.update(0, VEHICLE_START_Z, 0);
  assert.ok(field.activeCount > 0, 'the chain must have canisters after the first update');

  for (let z = VEHICLE_START_Z; z < 3000; z += 60) {
    field.update(0, z, 1 / 60);
    const ahead = field.distanceToNextAhead(z);
    assert.ok(
      ahead === null || ahead > 0,
      `distanceToNextAhead returned ${ahead}; it must be strictly ahead, or null`,
    );
  }

  // The acceptance criterion, now gated against the REAL obstacle predicate instead of a stub: a
  // canister inside a trunk would force the player to crash in order to refuel.
  const placed = scene.children.map(child => ({ x: child.position.x, z: child.position.z }));
  assert.ok(placed.length > 0, 'canisters must be parented into the scene');
  for (const canister of placed) {
    assert.equal(
      spawner.footprintBlocked(canister.x, canister.z, FUEL_PICKUP_RADIUS),
      false,
      `canister at (${canister.x.toFixed(1)}, ${canister.z.toFixed(1)}) sits inside an obstacle`,
    );
  }

  // Driving onto one collects it.
  const target = placed.reduce((a, b) => (a.z < b.z ? a : b));
  const before = field.activeCount;
  const collected = field.update(target.x, target.z, 1 / 60);
  assert.ok(collected >= 1, 'driving onto a canister must collect it');
  assert.ok(field.activeCount <= before, 'a collected canister must leave the field');

  // Canisters far behind are retired rather than accumulating for the whole run.
  const farAhead = target.z + FUEL_PRUNE_BEHIND + 900;
  field.update(0, farAhead, 1 / 60);
  for (const child of scene.children) {
    assert.ok(
      child.position.z >= farAhead - FUEL_PRUNE_BEHIND - 1,
      `canister at z=${child.position.z.toFixed(0)} should have been pruned behind z=${farAhead.toFixed(0)}`,
    );
  }
  // Populated ahead, but not without bound: the chain is planned to FUEL_PLAN_AHEAD on legs of at
  // least ~190m, so a handful of canisters is right and dozens would mean pruning is not keeping up.
  assert.ok(
    field.activeCount > 0 && field.activeCount <= 12,
    `expected a few live canisters after pruning, got ${field.activeCount}`,
  );

  field.dispose();
  assert.equal(field.activeCount, 0, 'dispose must clear the chain');
  assert.equal(scene.children.length, 0, 'dispose must unparent every canister');
});
