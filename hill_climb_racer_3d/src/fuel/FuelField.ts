import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three'
import {
  FUEL_CANISTER_COLOR,
  FUEL_CANISTER_TRIM_COLOR,
  FUEL_MAX,
  FUEL_PICKUP_AMOUNT,
  FUEL_PICKUP_HEIGHT,
  FUEL_PICKUP_RADIUS,
  FUEL_PLAN_AHEAD,
  FUEL_PRUNE_BEHIND,
  VEHICLE_START_X,
  VEHICLE_START_Z,
} from '../core/constants'
import { difficultyAt, explorationDistance } from '../core/difficulty'
import { VEHICLE_FOOTPRINT_RADIUS } from '../obstacles/collision'
import type { ObstacleSpawner } from '../obstacles/ObstacleSpawner'
import type { HeightSampler } from '../terrain/HeightSampler'
import { FuelPlanner } from './FuelPlanner'

interface Canister {
  x: number
  z: number
  group: Group
}

/** The canister's own radius plus the vehicle's footprint. See FUEL_PICKUP_RADIUS for the sizing. */
const COLLECTION_RADIUS = FUEL_PICKUP_RADIUS + VEHICLE_FOOTPRINT_RADIUS

/** Radians per second the canisters spin. Purely a "this is collectable" cue. */
const SPIN_RATE = 1.6

/**
 * Safety bound on how many legs one `update` will plan.
 *
 * `FuelPlanner` guarantees each leg advances, so this is not a termination condition — it caps the
 * work done by the pathological first call, where the chain has to be built from the start line to
 * wherever the vehicle already is.
 */
const MAX_LEGS_PER_UPDATE = 24

/**
 * The canisters in the world: plans them ahead, draws them, and collects them.
 *
 * Streams on distance rather than on chunk keys, unlike `TerrainManager` and `ObstacleField`. The
 * reason is that canisters are a *chain* — each one's position depends on the one before it, since
 * the planner works out where the tank runs dry starting from the last refuel. A chunk-keyed map
 * would need the chain rebuilt from an arbitrary entry point, which is both harder and less
 * faithful to the 2D original's `last_pickup_x` walk.
 *
 * Each leg is planned on a `FUEL_PICKUP_AMOUNT` budget — what a canister actually gives you, not a
 * full tank — so the chain is sustainable by construction: arriving at a canister on fumes always
 * leaves enough to reach the next one, provided you keep the pace up.
 */
export class FuelField {
  private readonly parent: Object3D
  private readonly sampler: HeightSampler
  private readonly spawner: ObstacleSpawner
  private readonly planner: FuelPlanner

  private readonly canisters: Canister[] = []

  /** End of the planned chain — where the next leg starts from. */
  private lastPlannedX = VEHICLE_START_X
  private lastPlannedZ = VEHICLE_START_Z
  /** The opening leg is planned on a full tank; every later one on what a canister gives. */
  private isFirstLeg = true

  private spin = 0

  private readonly bodyGeometry: CylinderGeometry
  private readonly capGeometry: BoxGeometry
  private readonly bodyMaterial: MeshStandardMaterial
  private readonly capMaterial: MeshStandardMaterial

  constructor(parent: Object3D, sampler: HeightSampler, spawner: ObstacleSpawner) {
    this.parent = parent
    this.sampler = sampler
    this.spawner = spawner
    // The planner is given the obstacle field's clear lane, so canisters land where the corridor is
    // guaranteed passable. The challenge is meant to be keeping the pace up, not fighting through a
    // line of trunks to reach fuel.
    this.planner = new FuelPlanner(sampler, z => spawner.freeLaneCentre(z))

    this.bodyGeometry = new CylinderGeometry(
      FUEL_PICKUP_RADIUS * 0.42,
      FUEL_PICKUP_RADIUS * 0.42,
      FUEL_PICKUP_RADIUS * 0.95,
      12,
    )
    this.capGeometry = new BoxGeometry(
      FUEL_PICKUP_RADIUS * 0.3,
      FUEL_PICKUP_RADIUS * 0.22,
      FUEL_PICKUP_RADIUS * 0.3,
    )

    this.bodyMaterial = new MeshStandardMaterial({
      color: FUEL_CANISTER_COLOR,
      roughness: 0.4,
      metalness: 0.3,
      // Emissive so a canister still reads as a target when it is sitting in a hill's shadow —
      // a dark yellow cylinder against dark grass is genuinely hard to spot.
      emissive: FUEL_CANISTER_COLOR,
      emissiveIntensity: 0.25,
    })
    this.capMaterial = new MeshStandardMaterial({
      color: FUEL_CANISTER_TRIM_COLOR,
      roughness: 0.5,
      metalness: 0.2,
    })
  }

  /** Canisters currently in the world. */
  get activeCount(): number {
    return this.canisters.length
  }

  /**
   * Metres to the nearest canister ahead of `z`, or null if the chain has none.
   *
   * Drives the HUD's distance-to-fuel readout — the 2D original printed the same thing in
   * `_log_fuel_stats` ("NEXT FUEL PICKUP: Distance away"), and it is what lets a player (or a human
   * verifying this slice) see whether the next canister is actually reachable on what is left in the
   * tank, rather than finding out by running dry.
   */
  distanceToNextAhead(z: number): number | null {
    let nearest = Infinity
    for (const canister of this.canisters) {
      if (canister.z <= z) continue
      if (canister.z - z < nearest) nearest = canister.z - z
    }
    return nearest === Infinity ? null : nearest
  }

  /**
   * Advance the field: extend the chain, retire what is behind, and collect what was touched.
   *
   * Returns how many canisters were collected this frame, for the caller to turn into refuels. The
   * field deliberately does not hold the tank — collection is a spatial fact, and what it does to
   * the fuel level is `Game`'s to decide.
   */
  update(vehicleX: number, vehicleZ: number, dt: number): number {
    this.planAhead(vehicleZ)
    this.prune(vehicleZ)

    this.spin += SPIN_RATE * dt
    for (const canister of this.canisters) canister.group.rotation.y = this.spin

    return this.collect(vehicleX, vehicleZ)
  }

  /** Restore the deterministic pickup chain to its opening leg without replacing GPU resources. */
  reset(): void {
    this.clearCanisters()
    this.lastPlannedX = VEHICLE_START_X
    this.lastPlannedZ = VEHICLE_START_Z
    this.isFirstLeg = true
    this.spin = 0
  }

  dispose(): void {
    this.clearCanisters()
    this.bodyGeometry.dispose()
    this.capGeometry.dispose()
    this.bodyMaterial.dispose()
    this.capMaterial.dispose()
  }

  private clearCanisters(): void {
    for (const canister of this.canisters) this.parent.remove(canister.group)
    this.canisters.length = 0
  }

  private planAhead(vehicleZ: number): void {
    let legs = 0
    while (this.lastPlannedZ < vehicleZ + FUEL_PLAN_AHEAD && legs < MAX_LEGS_PER_UPDATE) {
      const budget = this.isFirstLeg ? FUEL_MAX : FUEL_PICKUP_AMOUNT
      const difficulty = difficultyAt(explorationDistance(this.lastPlannedX, this.lastPlannedZ))

      const plan = this.planner.planNextFrom(
        this.lastPlannedX,
        this.lastPlannedZ,
        budget,
        difficulty,
        (x, z, radius) => this.spawner.footprintBlocked(x, z, radius),
      )

      this.spawn(plan.x, plan.z)
      this.lastPlannedX = plan.x
      this.lastPlannedZ = plan.z
      this.isFirstLeg = false
      legs += 1
    }
  }

  private spawn(x: number, z: number): void {
    const group = new Group()
    group.position.set(x, this.sampler.getHeight(x, z) + FUEL_PICKUP_HEIGHT, z)

    const body = new Mesh(this.bodyGeometry, this.bodyMaterial)
    body.castShadow = true
    group.add(body)

    const cap = new Mesh(this.capGeometry, this.capMaterial)
    cap.position.y = FUEL_PICKUP_RADIUS * 0.55
    group.add(cap)

    this.parent.add(group)
    this.canisters.push({ x, z, group })
  }

  /**
   * Drop canisters far enough behind that they cannot be doubled back for.
   *
   * Only the meshes are released, not the shared geometry and materials — those belong to the field
   * and this runs continuously, so disposing them here would break every later canister.
   */
  private prune(vehicleZ: number): void {
    for (let i = this.canisters.length - 1; i >= 0; i -= 1) {
      const canister = this.canisters[i]
      if (!canister) continue
      if (canister.z < vehicleZ - FUEL_PRUNE_BEHIND) {
        this.parent.remove(canister.group)
        this.canisters.splice(i, 1)
      }
    }
  }

  private collect(vehicleX: number, vehicleZ: number): number {
    let collected = 0
    for (let i = this.canisters.length - 1; i >= 0; i -= 1) {
      const canister = this.canisters[i]
      if (!canister) continue

      // XZ distance, deliberately ignoring height: a canister floating over a dip should still be
      // collectable, and a jump over one should still count.
      const dx = vehicleX - canister.x
      const dz = vehicleZ - canister.z
      if (dx * dx + dz * dz > COLLECTION_RADIUS * COLLECTION_RADIUS) continue

      this.parent.remove(canister.group)
      this.canisters.splice(i, 1)
      collected += 1
    }
    return collected
  }
}
