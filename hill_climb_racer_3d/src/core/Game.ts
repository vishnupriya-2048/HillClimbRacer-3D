import { Object3D } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera'
import { FuelField } from '../fuel/FuelField'
import { FuelSystem } from '../fuel/FuelSystem'
import { ObstacleField } from '../obstacles/ObstacleField'
import { ObstacleSpawner } from '../obstacles/ObstacleSpawner'
import { Lighting } from '../scene/Lighting'
import { SceneSetup } from '../scene/SceneSetup'
import { Sky } from '../scene/Sky'
import { HeightSampler } from '../terrain/HeightSampler'
import { TerrainManager } from '../terrain/TerrainManager'
import { Hud } from '../ui/Hud'
import { Vehicle } from '../vehicle/Vehicle'
import { VehicleInput } from '../vehicle/VehicleInput'
import { VehiclePhysics } from '../vehicle/VehiclePhysics'
import { FIXED_DT, MAX_FRAME_TIME } from './constants'
import { difficultyAt, explorationDistance } from './difficulty'
import { GameState, type GameOverReason } from './GameState'
import { InputManager } from './InputManager'

/**
 * Orchestrator: owns the scene, the systems, and the loop.
 *
 * M2/M3 delivered streamed terrain and a driveable vehicle; M4 adds the world content — obstacles,
 * jump, fuel and the difficulty ramp. The camera still follows a plain `Object3D` slaved to the
 * vehicle, so M5's extra rigs attach to a stable target regardless of what drives it.
 */
export class Game {
  private readonly sceneSetup: SceneSetup
  private readonly lighting: Lighting
  private readonly sky: Sky
  private readonly sampler: HeightSampler
  private readonly terrain: TerrainManager
  private readonly chaseCamera: ChaseCamera

  private readonly input: InputManager
  private readonly vehicleInput: VehicleInput
  private readonly physics: VehiclePhysics
  private readonly vehicle: Vehicle

  private readonly spawner: ObstacleSpawner
  private readonly obstacles: ObstacleField
  private readonly fuel: FuelSystem
  private readonly fuelField: FuelField
  private readonly hud: Hud
  private readonly gameState = new GameState()

  /**
   * Furthest the player has ever explored, in any direction, for the odometer and the displayed
   * difficulty.
   *
   * Monotonic on purpose: reversing or backtracking should not wind the trip counter back. Radial
   * rather than Z-only — this used to track furthest +Z reached, which made the HUD read "no
   * progress" while driving hard in any other direction. It is a separate tracker from what the
   * obstacle field scales with, which reads difficulty from each chunk's own position so the world
   * stays consistent whichever way the player is currently facing; this one only ever grows.
   */
  private furthestExplorationDistance = 0

  /** What the camera follows and the shadow frustum centres on. */
  private readonly followTarget = new Object3D()

  private rafHandle = 0
  private lastFrameTime = 0

  /**
   * Leftover simulation time carried between frames.
   *
   * The loop consumes it in fixed FIXED_DT steps, so a 144Hz and a 60Hz client run the
   * *same* number of identical physics steps per wall-clock second. The suspension
   * depends on this: the 2D constants it ports were tuned against pygame's fixed tick
   * and go unstable on raw frame deltas.
   */
  private accumulator = 0

  constructor(canvas: HTMLCanvasElement) {
    this.sceneSetup = new SceneSetup(canvas)
    this.lighting = new Lighting(this.sceneSetup.scene)
    this.sky = new Sky(this.sceneSetup.scene)

    this.sampler = new HeightSampler()
    this.terrain = new TerrainManager(this.sceneSetup.scene, this.sampler)

    this.spawner = new ObstacleSpawner(this.sampler)
    this.obstacles = new ObstacleField(this.sceneSetup.scene, this.spawner)

    this.input = new InputManager()
    this.vehicleInput = new VehicleInput(this.input)
    // The obstacle field is passed as an `ObstacleQuery`, so the physics gets collision without
    // ever seeing a mesh.
    this.physics = new VehiclePhysics(this.sampler, undefined, undefined, this.obstacles)
    this.vehicle = new Vehicle(this.sceneSetup.scene)

    this.fuel = new FuelSystem()
    this.fuelField = new FuelField(this.sceneSetup.scene, this.sampler, this.spawner)
    this.hud = new Hud(document.body, () => this.restart())

    // Build the starting world before the first frame, so the vehicle never spawns over a hole,
    // the camera never sees empty space on frame one, and the first canister is already sited
    // rather than appearing a moment into the run.
    this.terrain.update(this.physics.position.x, this.physics.position.z)
    this.obstacles.update(this.physics.position.x, this.physics.position.z)
    this.fuelField.update(this.physics.position.x, this.physics.position.z, 0)

    this.followTarget.position.copy(this.physics.position)
    this.followTarget.quaternion.copy(this.physics.orientation)
    this.sceneSetup.scene.add(this.followTarget)

    this.chaseCamera = new ChaseCamera()
    this.chaseCamera.activate(this.sceneSetup.camera, this.followTarget)
  }

  start(): void {
    this.lastFrameTime = performance.now()
    const loop = (now: number) => {
      this.rafHandle = requestAnimationFrame(loop)
      this.frame(now)
    }
    this.rafHandle = requestAnimationFrame(loop)
  }

  stop(): void {
    if (this.rafHandle !== 0) {
      cancelAnimationFrame(this.rafHandle)
      this.rafHandle = 0
    }
  }

  private frame(now: number): void {
    // Clamped: a backgrounded tab produces a multi-second delta, and without the clamp
    // the catch-up loop below would run thousands of steps in one frame.
    const frameTime = Math.min((now - this.lastFrameTime) / 1000, MAX_FRAME_TIME)
    this.lastFrameTime = now

    // Input is sampled once per frame, not per step: sub-frame keyboard changes do not
    // exist, so re-reading it every step would be wasted work for identical values.
    const controls = this.vehicleInput.sample()

    let gameOverReason: GameOverReason | null = null
    if (this.gameState.isPlaying) this.accumulator += frameTime
    while (this.gameState.isPlaying && this.accumulator >= FIXED_DT) {
      // Gated, not raw: an empty tank cuts throttle. `gate` returns a copy, so the object
      // `vehicleInput` reuses across the frame is left intact.
      const driven = this.fuel.gate(controls)
      this.physics.update(FIXED_DT, driven)
      // Burn against the *gated* throttle and the grade the drive model just used, on the same
      // fixed step. Raw frame time here would make the game cheaper at high frame rates.
      this.fuel.step(FIXED_DT, driven.throttle, driven.brake, this.physics.grade)
      this.accumulator -= FIXED_DT
      gameOverReason = this.gameState.update({
        fuelEmpty: this.fuel.isEmpty,
        flipped: this.physics.flipped,
      })
    }

    // Never carry simulation debt through the overlay. Otherwise Restart would consume old time
    // and move the new car before the player sees it.
    if (!this.gameState.isPlaying) this.accumulator = 0

    const { x: vehicleX, z: vehicleZ } = this.physics.position
    const currentExplorationDistance = explorationDistance(vehicleX, vehicleZ)
    if (currentExplorationDistance > this.furthestExplorationDistance) {
      this.furthestExplorationDistance = currentExplorationDistance
    }

    // Stream from the vehicle's own position so the world exists before it is driven into, not
    // after. Per frame rather than per step: streaming is presentation, and a chunk boundary
    // cannot be crossed twice within one frame at any plausible speed.
    if (this.gameState.isPlaying) {
      this.terrain.update(vehicleX, vehicleZ)
      this.obstacles.update(vehicleX, vehicleZ)

      const collected = this.fuelField.update(vehicleX, vehicleZ, frameTime)
      for (let i = 0; i < collected; i += 1) this.fuel.refill()
    }

    this.hud.update(
      {
        fuelFraction: this.fuel.fraction,
        speed: this.physics.getSpeed(),
        distance: this.furthestExplorationDistance,
        difficulty: difficultyAt(this.furthestExplorationDistance),
        nextFuelDistance: this.fuelField.distanceToNextAhead(vehicleZ),
        lastCollision: this.physics.lastCollision,
        collisionCount: this.physics.collisionCount,
      },
      frameTime,
    )
    if (gameOverReason !== null) {
      this.hud.showGameOver(gameOverReason, this.furthestExplorationDistance)
    }

    this.vehicle.update(this.physics)
    this.followTarget.position.copy(this.physics.position)
    // Orientation too, not just position: the chase camera reads the target's heading to
    // decide where "behind" is. Without this the rig has no idea which way the car faces
    // and falls back to always trailing on world -Z.
    this.followTarget.quaternion.copy(this.physics.orientation)

    // Camera and light are per-frame, not per-step: they are presentation, and
    // smoothing them once per rendered frame is both correct and cheaper.
    this.chaseCamera.update(this.sceneSetup.camera, this.followTarget, frameTime)
    this.lighting.update(this.followTarget)

    const cameraPosition = this.sceneSetup.camera.position
    this.sky.update(cameraPosition.x, cameraPosition.y, cameraPosition.z)

    this.sceneSetup.render()
  }

  /** Begin a clean run in the existing scene and renderer; no page reload or resource churn. */
  private restart(): void {
    this.gameState.restart()
    this.input.clear()
    this.physics.reset()
    this.fuel.reset()
    this.fuelField.reset()
    this.furthestExplorationDistance = 0
    this.accumulator = 0
    this.lastFrameTime = performance.now()

    const { x, z } = this.physics.position
    this.terrain.update(x, z)
    this.obstacles.update(x, z)
    this.fuelField.update(x, z, 0)

    this.vehicle.update(this.physics)
    this.followTarget.position.copy(this.physics.position)
    this.followTarget.quaternion.copy(this.physics.orientation)
    this.chaseCamera.activate(this.sceneSetup.camera, this.followTarget)
    this.hud.reset()
    this.hud.update(
      {
        fuelFraction: this.fuel.fraction,
        speed: 0,
        distance: 0,
        difficulty: difficultyAt(0),
        nextFuelDistance: this.fuelField.distanceToNextAhead(z),
        lastCollision: null,
        collisionCount: 0,
      },
      0,
    )
  }

  dispose(): void {
    this.stop()
    this.hud.dispose()
    this.fuelField.dispose()
    this.obstacles.dispose()
    this.vehicle.dispose()
    this.input.dispose()
    this.terrain.dispose()
    this.sky.dispose()
    this.lighting.dispose()
    this.sceneSetup.dispose()
  }
}
