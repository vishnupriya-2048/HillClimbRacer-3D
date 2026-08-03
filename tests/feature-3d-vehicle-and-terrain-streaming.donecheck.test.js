/**
 * Done-check for task `# Feature: 3D vehicle and terrain streaming` (M2 + M3).
 *
 * This asserts BEHAVIOUR, headlessly, not "do the files exist". Every assertion below
 * fails today because `TerrainManager.ts` and `VehiclePhysics.ts` do not exist yet.
 *
 * Two harness notes:
 *
 *  1. Node 24 strips TypeScript types natively, so the game's `.ts` modules are imported
 *     directly — no build step, no duplicated logic to drift out of sync with the real game.
 *  2. Node's ESM resolver demands explicit file extensions; Vite's does not, and the source
 *     is written Vite-style (`from '../core/constants'`). The `registerHooks` resolve hook
 *     below retries a failed relative specifier with `.ts`, which makes Node resolve the way
 *     the bundler does. It is plumbing to let Node read the real source — it does not stub,
 *     mock, or replace any game logic.
 *
 * `three` and `simplex-noise` resolve out of `hill_climb_racer_3d/node_modules` because Node
 * walks up from each importing file, so no root-level install is needed.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { registerHooks } = require('node:module');

const SRC = path.join(__dirname, '..', 'hill_climb_racer_3d', 'src');

/**
 * Anchor for bare specifiers (`three`, `simplex-noise`). This test file lives at the
 * repo root, which has no `node_modules` — the deps are installed under
 * `hill_climb_racer_3d/`. Resolving bare imports *as if* they came from a file inside
 * the game makes Node walk up into the right `node_modules` and honour the package's
 * own `exports` map, which is what gets three's ESM build rather than its CJS one.
 */
const GAME_ANCHOR = `file:///${path
  .join(SRC, 'core', 'constants.ts')
  .split(path.sep)
  .join('/')}`;

const isBareSpecifier = specifier =>
  !specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.startsWith('node:');

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Vite resolves extensionless relative imports; Node's ESM resolver does not.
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

/**
 * No-input control state — the neutral baseline for settling tests. Mirrors
 * `VehicleInputState` exactly; there is deliberately no `jump` field, because jump does not
 * exist until M4. Keeping a phantom field here would imply the control was implemented.
 */
const IDLE = { throttle: 0, brake: 0, steer: 0, lean: 0 };

function step(physics, input, seconds) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i += 1) {
    physics.update(FIXED_DT, { ...IDLE, ...input });
  }
}

// ---------------------------------------------------------------------------
// Shared math — the degenerate guards, which are pure and cheap to pin down
// ---------------------------------------------------------------------------

test('MathUtils: smoothingFactor handles a non-positive half-life by snapping', async () => {
  const { smoothingFactor } = await import(asUrl('utils', 'MathUtils.ts'));

  // A zero or negative half-life means "no smoothing" — the guard must return 1 (snap fully to
  // target) rather than divide by zero and hand back NaN, which would silently poison a camera
  // position for the rest of the session.
  assert.equal(smoothingFactor(0, FIXED_DT), 1, 'halfLife = 0 should snap (factor 1)');
  assert.equal(smoothingFactor(-1, FIXED_DT), 1, 'negative halfLife should snap (factor 1)');

  // Normal range stays a proper 0..1 blend, and a longer half-life must smooth *less* per step.
  const quick = smoothingFactor(0.05, FIXED_DT);
  const slow = smoothingFactor(0.5, FIXED_DT);
  assert.ok(quick > 0 && quick < 1, `expected 0<factor<1, got ${quick}`);
  assert.ok(slow > 0 && slow < 1, `expected 0<factor<1, got ${slow}`);
  assert.ok(quick > slow, 'a shorter half-life must close more of the gap per step');

  // Frame-rate independence is the whole reason this helper exists: two half-steps must land in
  // the same place as one whole step, which a raw per-frame constant would not.
  const oneBigStep = smoothingFactor(0.1, 0.02);
  const twoSmall = 1 - (1 - smoothingFactor(0.1, 0.01)) ** 2;
  assert.ok(
    Math.abs(oneBigStep - twoSmall) < 1e-12,
    `smoothing is not frame-rate independent: ${oneBigStep} vs ${twoSmall}`,
  );
});

test('MathUtils: smoothstep handles a zero-width edge range', async () => {
  const { smoothstep } = await import(asUrl('utils', 'MathUtils.ts'));

  // edge0 === edge1 is a zero-width ramp: it must degrade to a hard step, not divide by zero.
  assert.equal(smoothstep(5, 5, 4.9), 0, 'below a zero-width edge should be 0');
  assert.equal(smoothstep(5, 5, 5), 1, 'at/above a zero-width edge should be 1');
  assert.equal(smoothstep(5, 5, 5.1), 1, 'above a zero-width edge should be 1');

  // Normal behaviour: clamped at both ends, monotonic in between.
  assert.equal(smoothstep(0, 10, -1), 0, 'should clamp below edge0');
  assert.equal(smoothstep(0, 10, 11), 1, 'should clamp above edge1');
  assert.equal(smoothstep(0, 10, 5), 0.5, 'midpoint should be exactly 0.5');
  assert.ok(
    smoothstep(0, 10, 3) < smoothstep(0, 10, 7),
    'smoothstep must be monotonically increasing across the ramp',
  );
});

// ---------------------------------------------------------------------------
// M2 — terrain streaming
// ---------------------------------------------------------------------------

test('M2: TerrainManager keeps the live chunk count bounded while travelling', async () => {
  const { Group } = await import('three');
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { TerrainManager } = await import(asUrl('terrain', 'TerrainManager.ts'));

  const parent = new Group();
  const manager = new TerrainManager(parent, new HeightSampler());

  const counts = [];
  // ~4km of travel: far enough that an unbounded implementation grows without limit.
  for (let z = 0; z <= 4000; z += 25) {
    manager.update(0, z);
    counts.push(manager.activeChunkCount);
  }

  const maxLive = Math.max(...counts);
  // Window is (2*CHUNKS_LATERAL+1) x (CHUNKS_AHEAD+CHUNKS_BEHIND+1) = 5 x 5 = 25.
  assert.ok(
    maxLive <= 26,
    `live chunk count peaked at ${maxLive}; expected a bounded window (<= 26). ` +
      'An unbounded count means chunks out of range are never retired.',
  );
  assert.equal(
    parent.children.length,
    manager.activeChunkCount,
    'scene graph and activeChunkCount disagree — chunks are being leaked into the parent',
  );
  assert.ok(
    manager.createdCount > maxLive,
    `only ${manager.createdCount} chunks were ever created; expected streaming to keep ` +
      'generating new ground ahead over 4km',
  );

  manager.dispose();
});

test('M2: retired chunks actually release their GPU geometry, not just detach', async () => {
  const { Group } = await import('three');
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { TerrainManager } = await import(asUrl('terrain', 'TerrainManager.ts'));

  const parent = new Group();
  const manager = new TerrainManager(parent, new HeightSampler());
  manager.update(0, 0);

  // three's BufferGeometry emits a 'dispose' event, so this observes real resource
  // release rather than trusting a counter the implementation could increment anywhere.
  const firstMesh = parent.children[0];
  assert.ok(firstMesh, 'TerrainManager.update(0, 0) added no chunk to the parent');

  let disposeFired = false;
  firstMesh.geometry.addEventListener('dispose', () => {
    disposeFired = true;
  });

  // Travel far enough that the starting chunk is unambiguously out of range.
  for (let z = 0; z <= 2500; z += 50) manager.update(0, z);

  assert.ok(
    disposeFired,
    "the starting chunk's geometry never fired 'dispose' — it was detached but its WebGL " +
      'buffers were leaked. Over a long run this exhausts GPU memory.',
  );
  assert.ok(manager.disposedCount > 0, 'disposedCount never incremented');

  manager.dispose();
});

test('M2: the world is continuous in every direction, not a Z-only corridor', async () => {
  const { Group } = await import('three');
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { TerrainManager } = await import(asUrl('terrain', 'TerrainManager.ts'));
  const { CHUNK_WIDTH_X, CHUNK_LENGTH_Z } = await import(asUrl('core', 'constants.ts'));

  const parent = new Group();
  const manager = new TerrainManager(parent, new HeightSampler());

  /** Is there actually a chunk mesh covering this world position? */
  const isCovered = (x, z) => {
    const name = `TerrainChunk[${Math.floor(x / CHUNK_WIDTH_X)},${Math.floor(z / CHUNK_LENGTH_Z)}]`;
    return parent.children.some(child => child.name === name);
  };

  // Wander diagonally, including into negative X and Z, and assert the ground under the
  // vehicle exists at every step. The first implementation streamed Z only, with each chunk
  // spanning a fixed X range, so steering off the line drove you over a visible edge —
  // this is the regression that reproduced the reported bug.
  const waypoints = [
    [0, 0],
    [450, 300],
    [900, 600],
    [-700, 900],
    [-1200, 400],
    [300, -500],
    [0, 0],
  ];

  for (const [x, z] of waypoints) {
    manager.update(x, z);
    assert.ok(
      isCovered(x, z),
      `no terrain chunk covers (${x}, ${z}) after streaming to it — the world has a ` +
        'boundary there. Terrain must stream on both X and Z.',
    );
    assert.ok(
      manager.activeChunkCount <= 26,
      `chunk count ${manager.activeChunkCount} at (${x}, ${z}) exceeds the bounded window`,
    );
  }

  manager.dispose();
  assert.equal(manager.activeChunkCount, 0, 'dispose() left chunks resident');
  assert.equal(parent.children.length, 0, 'dispose() left meshes parented');
});

// ---------------------------------------------------------------------------
// M3 — chase camera
// ---------------------------------------------------------------------------

test('M3: the chase camera follows the car heading, not a fixed world direction', async () => {
  const { Euler, Object3D, PerspectiveCamera, Vector3 } = await import('three');
  const { ChaseCamera } = await import(asUrl('camera', 'ChaseCamera.ts'));
  const { CHASE_DISTANCE, CHASE_HEIGHT } = await import(asUrl('core', 'constants.ts'));

  /** Place the camera behind a target facing `yaw` and report where it ended up. */
  const poseFor = yaw => {
    const camera = new PerspectiveCamera();
    const target = new Object3D();
    target.position.set(0, 0, 0);
    // Same YXZ convention VehiclePhysics builds its orientation with.
    target.quaternion.setFromEuler(new Euler(0, yaw, 0, 'YXZ'));

    new ChaseCamera().activate(camera, target);

    return {
      position: camera.position.clone(),
      viewDirection: camera.getWorldDirection(new Vector3()),
      forward: new Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
    };
  };

  // Facing default (+Z): camera trails on -Z. This much already worked.
  const facingZ = poseFor(0);
  assert.ok(
    Math.abs(facingZ.position.z - -CHASE_DISTANCE) < 0.5,
    `facing +Z, camera z is ${facingZ.position.z.toFixed(2)}; expected ~${-CHASE_DISTANCE}`,
  );

  // Turned 90° to face +X: the camera must swing round to trail on -X. A world-locked rig
  // stays at z=-CHASE_DISTANCE and keeps staring down +Z while the car drives out of frame
  // sideways — which is the "POV only points one direction" bug.
  const facingX = poseFor(Math.PI / 2);
  assert.ok(
    Math.abs(facingX.position.x - -CHASE_DISTANCE) < 0.5,
    `facing +X, camera x is ${facingX.position.x.toFixed(2)}; expected ~${-CHASE_DISTANCE}. ` +
      'The camera is not orbiting to sit behind the car.',
  );
  assert.ok(
    Math.abs(facingX.position.z) < 0.5,
    `facing +X, camera z is ${facingX.position.z.toFixed(2)}; expected ~0. The rig is still ` +
      'offset along the world -Z axis instead of behind the car.',
  );

  // Height is a world-up offset and must not be rotated away by yaw.
  for (const [label, pose] of [['+Z', facingZ], ['+X', facingX]]) {
    assert.ok(
      Math.abs(pose.position.y - CHASE_HEIGHT) < 0.5,
      `facing ${label}, camera y is ${pose.position.y.toFixed(2)}; expected ~${CHASE_HEIGHT}`,
    );
    // And it must actually be looking the way the car is pointing.
    assert.ok(
      pose.viewDirection.dot(pose.forward) > 0.8,
      `facing ${label}, the camera view direction is not aligned with the car's forward ` +
        `(dot = ${pose.viewDirection.dot(pose.forward).toFixed(3)}, expected > 0.8)`,
    );
  }
});

test('M3: the chase camera keeps the horizon level despite chassis pitch and roll', async () => {
  const { Euler, Object3D, PerspectiveCamera, Vector3 } = await import('three');
  const { ChaseCamera } = await import(asUrl('camera', 'ChaseCamera.ts'));

  const camera = new PerspectiveCamera();
  const target = new Object3D();
  // A chassis heavily pitched and rolled on rough ground.
  target.quaternion.setFromEuler(new Euler(0.5, 0.8, 0.6, 'YXZ'));

  new ChaseCamera().activate(camera, target);

  // The camera's own right-hand axis must stay horizontal. Inheriting chassis roll into the
  // chase view is the nausea the cockpit rig has to damp in M5; the chase rig must not have
  // it at all.
  const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  assert.ok(
    Math.abs(right.y) < 0.05,
    `camera right-vector has y=${right.y.toFixed(4)}; the rig is inheriting chassis roll and ` +
      'the horizon will tilt',
  );
});

// ---------------------------------------------------------------------------
// M3 — vehicle physics
// ---------------------------------------------------------------------------

test('M3: VehiclePhysics is constructible with no mesh or WebGL context', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  // If this needed a renderer, canvas, or Mesh it could not be gated headlessly at all.
  const physics = new VehiclePhysics(new HeightSampler());
  assert.ok(Number.isFinite(physics.position.x), 'position.x is not a finite number');
  assert.ok(Number.isFinite(physics.position.y), 'position.y is not a finite number');
  assert.ok(Number.isFinite(physics.position.z), 'position.z is not a finite number');
});

test('M3: the vehicle settles on the surface — neither sinking through nor floating', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const sampler = new HeightSampler();
  const physics = new VehiclePhysics(sampler);

  step(physics, {}, 5);

  const { x, y, z } = physics.position;
  const ground = sampler.getHeight(x, z);
  const rideHeight = y - ground;

  assert.ok(
    Number.isFinite(rideHeight),
    `ride height is ${rideHeight} — the integrator diverged (NaN/Infinity), which usually ` +
      'means the spring/damper constants are unstable at this timestep',
  );
  assert.ok(
    rideHeight > 0.05,
    `chassis settled ${rideHeight.toFixed(3)}m above ground — it has sunk into/through the terrain`,
  );
  assert.ok(
    rideHeight < 3,
    `chassis settled ${rideHeight.toFixed(3)}m above ground — it is floating, not resting on its springs`,
  );

  // At rest under gravity every wheel should carry load: some compression, but not bottomed out.
  const compressions = physics.getWheelCompressions();
  assert.equal(compressions.length, 4, 'expected 4 wheels');
  for (const [i, c] of compressions.entries()) {
    assert.ok(
      c > 0 && c < 1,
      `wheel ${i} compression is ${c}; at rest it should be loaded but not bottomed out (0 < c < 1)`,
    );
  }
});

test('M3: throttle drives the vehicle forward along +Z, brake reverses it', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const sampler = new HeightSampler();

  const driven = new VehiclePhysics(sampler);
  step(driven, {}, 1); // let it settle first
  const startZ = driven.position.z;
  step(driven, { throttle: 1 }, 3);
  const travelled = driven.position.z - startZ;

  assert.ok(
    travelled > 5,
    `full throttle for 3s moved the vehicle only ${travelled.toFixed(2)}m along +Z; ` +
      'expected >5m. Throttle input is not reaching the drive force.',
  );
  assert.ok(driven.getSpeed() > 1, `speed after accelerating is ${driven.getSpeed().toFixed(2)}m/s`);

  const reversed = new VehiclePhysics(sampler);
  step(reversed, {}, 1);
  const reverseStartZ = reversed.position.z;
  step(reversed, { brake: 1 }, 3);

  assert.ok(
    reversed.position.z < reverseStartZ,
    `brake/reverse for 3s left Z at ${reversed.position.z.toFixed(2)} (started ` +
      `${reverseStartZ.toFixed(2)}); expected it to move backwards`,
  );
});

test('M3: steering goes the way the player pressed (not mirrored)', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const sampler = new HeightSampler();

  const driveAndSteer = steer => {
    const physics = new VehiclePhysics(sampler);
    step(physics, {}, 1);
    const startX = physics.position.x;
    step(physics, { throttle: 1, steer }, 3);
    return physics.position.x - startX;
  };

  /**
   * The vehicle starts at heading 0 (facing +Z), and the chase camera sits behind it looking
   * the same way, so its right-hand axis is
   * cross(up, backward) = cross((0,1,0),(0,0,-1)) = (-1,0,0). At the start heading, therefore,
   * **the player's right is world -X** — which is what these assertions measure.
   *
   * The camera now rotates with the car, so "screen-right" is only pinned to world -X at
   * heading 0; the heading-independent invariant is "the car turns toward its own right",
   * and the sign of that is identical either way (d(forward)/dh = -cameraRight, so a right
   * press must *decrease* heading in both a world-locked and a heading-following rig).
   *
   * An earlier version of this test asserted `steer=+1 -> +X` and passed, which is exactly
   * how the mirrored-arrow-keys bug shipped: the assertion encoded the implementation instead
   * of the requirement. Stated in terms of what the *player* sees, it cannot do that again.
   */
  const steerRight = driveAndSteer(1);
  const steerLeft = driveAndSteer(-1);

  assert.ok(
    steerRight < -1,
    `pressing right for 3s moved X by ${steerRight.toFixed(3)}m; expected <-1m, because ` +
      'screen-right is world -X under this camera. A positive value means the controls are mirrored.',
  );
  assert.ok(
    steerLeft > 1,
    `pressing left for 3s moved X by ${steerLeft.toFixed(3)}m; expected >+1m. The steer ` +
      'axis is mirrored or asymmetric.',
  );
});

test('M3: steering authority scales with speed (grip model)', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const sampler = new HeightSampler();

  // At a true standstill there should be effectively no yaw: a parked car cannot turn.
  // forwardSpeed is zeroed explicitly because the vehicle does not stay still on its own —
  // it rolls downhill under slope resistance, which is intended behaviour, not a bug.
  const parked = new VehiclePhysics(sampler);
  step(parked, {}, 1);
  parked.forwardSpeed = 0;
  const parkedHeading = parked.heading;
  parked.update(FIXED_DT, { ...IDLE, steer: 1 });

  assert.ok(
    Math.abs(parked.heading - parkedHeading) < 1e-3,
    `heading moved ${(parked.heading - parkedHeading).toFixed(6)}rad from a standstill; ` +
      'steering must require forward motion to bite (STEER_GRIP_SPEED)',
  );

  // And authority must genuinely grow with speed, not be a flat constant — a magnitude-only
  // steering test passes either way, so this is what actually pins the grip curve.
  const yawRateAtSpeed = targetSpeed => {
    const physics = new VehiclePhysics(sampler);
    step(physics, {}, 1);
    physics.forwardSpeed = targetSpeed;
    const before = physics.heading;
    physics.update(FIXED_DT, { ...IDLE, steer: 1 });
    return Math.abs(physics.heading - before);
  };

  const slow = yawRateAtSpeed(2);
  const fast = yawRateAtSpeed(18);

  assert.ok(
    fast > slow * 2,
    `yaw rate at 18m/s (${fast.toFixed(6)}) is not meaningfully greater than at 2m/s ` +
      `(${slow.toFixed(6)}); steering grip does not scale with speed`,
  );
});

test('M3: simulation is deterministic under the fixed timestep', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const run = () => {
    const physics = new VehiclePhysics(new HeightSampler());
    step(physics, { throttle: 1, steer: 0.5 }, 4);
    return physics.position;
  };

  const a = run();
  const b = run();

  // Identical inputs and identical step counts must give bit-identical output; any drift
  // here means hidden state (Math.random, Date.now, or wall-clock) leaked into the sim.
  assert.equal(a.x, b.x, 'X diverged between two identical runs');
  assert.equal(a.y, b.y, 'Y diverged between two identical runs');
  assert.equal(a.z, b.z, 'Z diverged between two identical runs');
});

test('M3: flip detection fires past the threshold and not when upright', async () => {
  const { Vector3 } = await import('three');
  const { isFlipAngleExceeded } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  assert.equal(
    isFlipAngleExceeded(new Vector3(0, 1, 0)),
    false,
    'a perfectly upright chassis was reported as flipped',
  );
  assert.equal(
    isFlipAngleExceeded(new Vector3(0, -1, 0)),
    true,
    'a fully inverted chassis was NOT reported as flipped',
  );
  // Ported from the 2D game's FLIP_ANGLE_THRESHOLD = pi/2: past 90° from vertical is a flip.
  assert.equal(
    isFlipAngleExceeded(new Vector3(0.966, 0.259, 0)),
    false,
    'a 75-degree lean should still be recoverable, not a flip',
  );
  assert.equal(
    isFlipAngleExceeded(new Vector3(0.966, -0.259, 0)),
    true,
    'a 105-degree lean is past the flip threshold and should count as flipped',
  );
});

test('M3: sustained over-rotation sets flipped; a brief one does not', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics, isFlipAngleExceeded } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));
  const { Vector3 } = await import('three');

  const sampler = new HeightSampler();

  // Resting upright on the ground is never a flip, however long you wait.
  const upright = new VehiclePhysics(sampler);
  step(upright, {}, 4);
  assert.equal(upright.flipped, false, 'a vehicle sitting upright on the terrain reported flipped');

  // Launch high and hold lean: airborne, pitch integrates freely from lean input, so the
  // chassis tumbles past vertical. 120m gives ~3.2s of air.
  //
  // Sampled across the whole flight rather than only at the end: pitch grows as ~1.3t², so by
  // t=3s it has passed through several complete rotations and the instantaneous attitude is
  // whatever phase the spin happens to be in — near-upright as often as not. What matters is
  // that it was inverted *continuously for longer than FLIP_GRACE_TIME* at some point, which
  // is exactly what the timer is supposed to detect.
  const tumbling = new VehiclePhysics(sampler);
  step(tumbling, {}, 1);
  tumbling.position.y += 120;

  const up = new Vector3();
  let everExceeded = false;
  let longestInvertedRun = 0;
  let currentRun = 0;
  for (let i = 0; i < Math.round(3 / FIXED_DT); i += 1) {
    tumbling.update(FIXED_DT, { ...IDLE, lean: 1 });
    if (isFlipAngleExceeded(tumbling.getUp(up))) {
      everExceeded = true;
      currentRun += FIXED_DT;
      longestInvertedRun = Math.max(longestInvertedRun, currentRun);
    } else {
      currentRun = 0;
    }
  }

  assert.ok(
    everExceeded,
    'holding lean through a long fall never rotated the chassis past the flip angle — lean has ' +
      'no airborne pitch authority, so a flip is unreachable in play',
  );
  assert.ok(
    longestInvertedRun > 0.6,
    `longest continuous inversion was ${longestInvertedRun.toFixed(2)}s, never exceeding ` +
      'FLIP_GRACE_TIME (0.6s), so this run cannot prove the timer fires',
  );
  assert.equal(
    tumbling.flipped,
    true,
    `chassis was inverted continuously for ${longestInvertedRun.toFixed(2)}s (> FLIP_GRACE_TIME) ` +
      'but flipped was never set — the grace timer is not accumulating, so M6 will have nothing ' +
      'to end the run on',
  );

  // The grace window must actually delay the verdict, otherwise a momentary tumble that lands
  // rubber-side-down would kill the run. Sample immediately after crossing the threshold.
  const brief = new VehiclePhysics(sampler);
  step(brief, {}, 1);
  brief.position.y += 120;
  const dt = FIXED_DT;
  let crossedAt = -1;
  for (let i = 0; i < Math.round(3 / dt); i += 1) {
    brief.update(dt, { ...IDLE, lean: 1 });
    if (crossedAt < 0 && isFlipAngleExceeded(brief.getUp(new Vector3()))) crossedAt = i;
    // One step past the crossing, the verdict must still be pending.
    if (crossedAt >= 0 && i === crossedAt + 1) {
      assert.equal(
        brief.flipped,
        false,
        'flipped was set one step after crossing the threshold; FLIP_GRACE_TIME is not being ' +
          'honoured and a survivable mid-air tumble would end the run',
      );
      break;
    }
  }
  assert.ok(crossedAt >= 0, 'the chassis never crossed the flip angle, so grace was not exercised');
});

test('M3: gravity pulls an airborne vehicle back down to the surface', async () => {
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { VehiclePhysics } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const sampler = new HeightSampler();
  const physics = new VehiclePhysics(sampler);

  physics.position.y += 25;
  const airborneY = physics.position.y;

  step(physics, {}, 4);

  assert.ok(
    physics.position.y < airborneY,
    `vehicle dropped from ${airborneY.toFixed(2)}m did not fall (now ` +
      `${physics.position.y.toFixed(2)}m) — gravity is not applied`,
  );

  const ground = sampler.getHeight(physics.position.x, physics.position.z);
  assert.ok(
    physics.position.y - ground < 3,
    `after 4s of falling the chassis is still ${(physics.position.y - ground).toFixed(2)}m ` +
      'above the ground; it never landed',
  );
});
