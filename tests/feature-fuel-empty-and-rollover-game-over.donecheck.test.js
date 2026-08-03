/**
 * Done-check for `# Feature: Fuel-empty and rollover game over`.
 *
 * The assertions describe player-visible behavior: the two requested failures end and freeze the
 * run, a brief/recoverable tilt does not, and Restart creates a clean playable session without a
 * page reload. Node imports the real TypeScript modules through the same resolver used by the
 * earlier 3D gates.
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
        // Fall through so the original resolution error is retained.
      }
    }
    if (isBareSpecifier(specifier)) {
      return nextResolve(specifier, { ...context, parentURL: GAME_ANCHOR });
    }
    return nextResolve(specifier, context);
  },
});

const asUrl = (...parts) => `file:///${path.join(SRC, ...parts).split(path.sep).join('/')}`;

test('fuel depletion ends the active run with the out-of-fuel reason', async () => {
  const { GameState } = await import(asUrl('core', 'GameState.ts'));
  const state = new GameState();

  state.update({ fuelEmpty: true, flipped: false });

  assert.equal(state.phase, 'game-over');
  assert.equal(state.reason, 'out-of-fuel');
});

test('a sustained topple ends the active run with the toppled reason', async () => {
  const { GameState } = await import(asUrl('core', 'GameState.ts'));
  const state = new GameState();

  state.update({ fuelEmpty: false, flipped: true });

  assert.equal(state.phase, 'game-over');
  assert.equal(state.reason, 'toppled');
});

test('game over is latched until restart, then clears completely', async () => {
  const { GameState } = await import(asUrl('core', 'GameState.ts'));
  const state = new GameState();

  state.update({ fuelEmpty: true, flipped: false });
  state.update({ fuelEmpty: false, flipped: false });
  assert.equal(state.phase, 'game-over', 'the run resumed without the player choosing Restart');
  assert.equal(state.reason, 'out-of-fuel');

  state.restart();
  assert.equal(state.phase, 'playing');
  assert.equal(state.reason, null);
});

test('the rollover boundary is challenging but recoverable: 79° safe, 81° toppled', async () => {
  const { Vector3 } = await import('three');
  const { isFlipAngleExceeded } = await import(asUrl('vehicle', 'VehiclePhysics.ts'));

  const upAt = degrees => {
    const radians = (degrees * Math.PI) / 180;
    return new Vector3(Math.sin(radians), Math.cos(radians), 0);
  };

  assert.equal(isFlipAngleExceeded(upAt(79)), false, '79° should remain recoverable');
  assert.equal(isFlipAngleExceeded(upAt(81)), true, '81° should cross the rollover boundary');
});

test('rollover requires 0.8 continuous seconds, not a one-frame tilt', async () => {
  const { FLIP_GRACE_TIME } = await import(asUrl('core', 'constants.ts'));
  assert.equal(
    FLIP_GRACE_TIME,
    0.8,
    'the recovery window must be 0.8s so quick mid-air corrections remain playable',
  );
});

test('restart restores a full fuel tank', async () => {
  const { FuelSystem } = await import(asUrl('fuel', 'FuelSystem.ts'));
  const { FUEL_MAX } = await import(asUrl('core', 'constants.ts'));
  const fuel = new FuelSystem();

  fuel.step(100, 1, 0, 0);
  assert.equal(fuel.isEmpty, true, 'test setup did not empty the tank');
  fuel.reset();

  assert.equal(fuel.level, FUEL_MAX);
  assert.equal(fuel.isEmpty, false);
});

test('restart rebuilds the fuel-canister chain from the starting line', async () => {
  const { Group } = await import('three');
  const { HeightSampler } = await import(asUrl('terrain', 'HeightSampler.ts'));
  const { ObstacleSpawner } = await import(asUrl('obstacles', 'ObstacleSpawner.ts'));
  const { FuelField } = await import(asUrl('fuel', 'FuelField.ts'));
  const { VEHICLE_START_X, VEHICLE_START_Z } = await import(asUrl('core', 'constants.ts'));

  const parent = new Group();
  const sampler = new HeightSampler();
  const field = new FuelField(parent, sampler, new ObstacleSpawner(sampler));
  field.update(VEHICLE_START_X, VEHICLE_START_Z, 0);
  const originalDistance = field.distanceToNextAhead(VEHICLE_START_Z);
  assert.ok(originalDistance !== null, 'test setup did not plan an opening canister');

  field.update(VEHICLE_START_X, VEHICLE_START_Z + 900, 0);
  field.reset();
  field.update(VEHICLE_START_X, VEHICLE_START_Z, 0);

  assert.equal(
    field.distanceToNextAhead(VEHICLE_START_Z),
    originalDistance,
    'restart did not restore the deterministic opening fuel leg',
  );
  field.dispose();
});

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.textContent = '';
    this.className = '';
    this.hidden = false;
    this.listeners = new Map();
    this.attributes = new Map();
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  append(...children) {
    this.children.push(...children);
  }

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  querySelector(selector) {
    return selector === 'button' ? this.find('button') : null;
  }

  focus() {}

  click() {
    this.listeners.get('click')?.();
  }

  remove() {}

  find(tagName) {
    if (this.tagName === tagName.toUpperCase()) return this;
    for (const child of this.children) {
      const found = child.find(tagName);
      if (found) return found;
    }
    return null;
  }
}

test('the visible Restart button invokes the restart callback', async t => {
  const previousDocument = global.document;
  global.document = { createElement: tagName => new FakeElement(tagName) };
  t.after(() => {
    global.document = previousDocument;
  });

  const { Hud } = await import(asUrl('ui', 'Hud.ts'));
  const parent = new FakeElement('body');
  let restarts = 0;
  const hud = new Hud(parent, () => {
    restarts += 1;
  });

  hud.showGameOver('out-of-fuel', 432);
  const button = parent.find('button');
  assert.ok(button, 'GAME OVER overlay did not contain a real button');
  assert.match(button.textContent, /restart/i);
  button.click();
  assert.equal(restarts, 1, 'clicking Restart did not request a new run');

  hud.dispose();
});
