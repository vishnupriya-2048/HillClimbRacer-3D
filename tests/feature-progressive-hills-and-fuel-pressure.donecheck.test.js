/** Player-facing done-check for progressively harder terrain and fuel spacing. */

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
        // Fall through to the original resolver error.
      }
    }
    if (isBareSpecifier(specifier)) {
      return nextResolve(specifier, { ...context, parentURL: GAME_ANCHOR });
    }
    return nextResolve(specifier, context);
  },
});

const asUrl = (...parts) => `file:///${path.join(SRC, ...parts).split(path.sep).join('/')}`;

function downhillStats(sampler, fromZ, toZ, x = 0) {
  const step = 4;
  let totalMagnitude = 0;
  let samples = 0;
  for (let z = fromZ; z < toZ; z += step) {
    const grade = (sampler.getHeight(x, z + step) - sampler.getHeight(x, z)) / step;
    if (grade < 0) {
      totalMagnitude += -grade;
      samples += 1;
    }
  }
  return { meanMagnitude: totalMagnitude / samples, samples };
}

test('the opening terrain remains the familiar, approachable baseline', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const sampler = new HeightSampler();
  const baseline = [
    [0, 60, 4.8177363609822255],
    [0, 100, 4.673132844044908],
    [10, 220, 2.7184343982936787],
    [-12, 400, 0.8754316918152442],
    [0, 460, -0.701624637534242],
  ];

  for (const [x, z, expected] of baseline) {
    assert.ok(
      Math.abs(sampler.getHeight(x, z) - expected) < 1e-12,
      `opening height changed at (${x}, ${z}); the difficulty ramp must not punish a new run`,
    );
  }
});

test('late descents are at least 35% steeper than opening descents', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const sampler = new HeightSampler();
  const opening = downhillStats(sampler, 60, 860);
  const late = downhillStats(sampler, 4460, 5260);

  assert.ok(opening.samples > 40 && late.samples > 40, 'not enough downhill samples to compare');
  assert.ok(
    late.meanMagnitude >= opening.meanMagnitude * 1.35,
    `late downhill grade ${late.meanMagnitude.toFixed(4)} is not 35% above opening ` +
      `${opening.meanMagnitude.toFixed(4)}; the hills do not become materially harder`,
  );
});

test('terrain remains continuous across streamed chunk seams as difficulty rises', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { CHUNK_LENGTH_Z } = await import(asUrl('core', 'constants.ts'));
  const sampler = new HeightSampler();

  for (const index of [1, 5, 12, 24]) {
    const seam = index * CHUNK_LENGTH_Z;
    const left = sampler.getHeight(0, seam - 1e-5);
    const right = sampler.getHeight(0, seam + 1e-5);
    assert.ok(Math.abs(left - right) < 1e-4, `terrain jumps at the z=${seam}m chunk seam`);
  }
});

test('terrain challenge rises smoothly with distance and stays capped', async () => {
  const { terrainHeightScaleAt } = await import(asUrl('core', 'difficulty.ts'));
  assert.equal(terrainHeightScaleAt(0), 1);
  assert.equal(terrainHeightScaleAt(600), 1);

  let previous = 1;
  for (let distance = 600; distance <= 4400; distance += 100) {
    const scale = terrainHeightScaleAt(distance);
    assert.ok(scale >= previous, `terrain challenge fell at ${distance}m`);
    previous = scale;
  }
  assert.equal(terrainHeightScaleAt(4400), 1.6);
  assert.equal(terrainHeightScaleAt(1e9), 1.6);
});

test('slope gravity is natural, sign-correct, and bounded by gravity', async () => {
  const { gravityAlongSlope } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));
  const { GRAVITY } = await import(asUrl('core', 'constants.ts'));

  assert.equal(gravityAlongSlope(0), 0, 'flat ground must have no longitudinal gravity');
  assert.ok(gravityAlongSlope(0.5) > 0, 'uphill gravity must oppose forward acceleration');
  assert.ok(gravityAlongSlope(-0.5) < 0, 'downhill gravity must accelerate the car forward');
  assert.ok(
    Math.abs(gravityAlongSlope(0.5) - (GRAVITY * 0.5) / Math.sqrt(1.25)) < 1e-12,
    'slope gravity is not the physical projection g·sin(theta)',
  );
  assert.ok(Math.abs(gravityAlongSlope(1e6)) <= GRAVITY, 'slope force exceeded gravity');
});

test('the real vehicle accelerates materially slower uphill than on flat ground', async () => {
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));
  const dt = 1 / 120;
  const idle = { throttle: 0, brake: 0, steer: 0, lean: 0, jump: false };

  const speedAfter = grade => {
    const sampler = { getHeight: (_x, z) => grade * z };
    const physics = new VehiclePhysics(sampler, 0, 60);
    for (let i = 0; i < 120; i += 1) physics.update(dt, idle);
    physics.forwardSpeed = 0;
    for (let i = 0; i < 240; i += 1) physics.update(dt, { ...idle, throttle: 1 });
    return physics.getSpeed();
  };

  const flat = speedAfter(0);
  const uphill = speedAfter(0.45);
  assert.ok(flat > 10, `flat-ground test did not establish acceleration (${flat.toFixed(2)}m/s)`);
  assert.ok(
    uphill < flat * 0.7,
    `0.45-grade uphill speed ${uphill.toFixed(2)}m/s is not materially below flat ` +
      `${flat.toFixed(2)}m/s; climbing is not working the player`,
  );
});

test('required fuel pace starts at 16 m/s, rises monotonically, and caps at 22 m/s', async () => {
  const { fuelRequiredPace } = await import(asUrl('core', 'difficulty.ts'));
  const { DIFFICULTY_MAX } = await import(asUrl('core', 'constants.ts'));

  assert.equal(fuelRequiredPace(1), 16);
  let previous = fuelRequiredPace(1);
  for (let difficulty = 1.25; difficulty <= DIFFICULTY_MAX; difficulty += 0.25) {
    const pace = fuelRequiredPace(difficulty);
    assert.ok(pace >= previous, `required pace fell at difficulty ${difficulty}`);
    previous = pace;
  }
  assert.equal(fuelRequiredPace(DIFFICULTY_MAX), 22);
  assert.equal(fuelRequiredPace(1e6), 22, 'required pace must stay capped and achievable');
});

test('late fuel legs are at least 40% wider but remain inside flat-out reach', async () => {
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { DIFFICULTY_MAX, FUEL_PICKUP_AMOUNT } = await import(asUrl('core', 'constants.ts'));
  const flat = { getHeight: () => 0 };
  const planner = new FuelPlanner(flat);

  const opening = planner.planNextFrom(0, 0, FUEL_PICKUP_AMOUNT, 1);
  const late = planner.planNextFrom(0, 0, FUEL_PICKUP_AMOUNT, DIFFICULTY_MAX);
  assert.ok(
    late.distance >= opening.distance * 1.4,
    `late leg ${late.distance.toFixed(1)}m is not 40% wider than opening ${opening.distance.toFixed(1)}m`,
  );
  assert.ok(late.distance <= late.reachCeiling, 'late canister exceeds the safe reach ceiling');
  assert.ok(late.distance < late.maxReachDistance, 'late canister is impossible even flat out');
});

test('wider late fuel legs stay reachable on the real deterministic terrain', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { FuelPlanner } = await import(asUrl('fuel', 'FuelPlanner.ts'));
  const { DIFFICULTY_MAX, FUEL_PICKUP_AMOUNT } = await import(asUrl('core', 'constants.ts'));
  const planner = new FuelPlanner(new HeightSampler());

  for (const z of [600, 1800, 3200, 4800, 7200]) {
    const plan = planner.planNextFrom(0, z, FUEL_PICKUP_AMOUNT, DIFFICULTY_MAX);
    assert.ok(plan.distance > plan.emptyDistance, `fuel at z=${z} does not demand extra pace`);
    assert.ok(plan.distance <= plan.reachCeiling, `fuel at z=${z} exceeds its reach ceiling`);
    assert.ok(plan.distance < plan.maxReachDistance, `fuel at z=${z} is impossible flat out`);
  }
});
