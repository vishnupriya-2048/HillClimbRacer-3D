import { Object3D } from 'three'
import { ChaseCamera } from '../camera/ChaseCamera'
import { Lighting } from '../scene/Lighting'
import { SceneSetup } from '../scene/SceneSetup'
import { Sky } from '../scene/Sky'
import { HeightSampler } from '../terrain/HeightSampler'
import { TerrainManager } from '../terrain/TerrainManager'
import { Vehicle } from '../vehicle/Vehicle'
import { VehicleInput } from '../vehicle/VehicleInput'
import { VehiclePhysics } from '../vehicle/VehiclePhysics'
import { FIXED_DT, MAX_FRAME_TIME } from './constants'
import { InputManager } from './InputManager'

/**
 * Orchestrator: owns the scene, the systems, and the loop.
 *
 * M2/M3 scope — streamed terrain and a driveable vehicle. The camera still follows a
 * plain `Object3D`, now slaved to the vehicle's position each frame rather than parked
 * on the surface; keeping that indirection means M5's extra camera rigs attach to a
 * stable target regardless of what drives it.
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

    this.input = new InputManager()
    this.vehicleInput = new VehicleInput(this.input)
    this.physics = new VehiclePhysics(this.sampler)
    this.vehicle = new Vehicle(this.sceneSetup.scene)

    // Build the starting terrain window before the first frame, so the vehicle never
    // spawns over a hole and the camera never sees empty space on frame one.
    this.terrain.update(this.physics.position.x, this.physics.position.z)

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

    this.accumulator += frameTime
    while (this.accumulator >= FIXED_DT) {
      this.physics.update(FIXED_DT, controls)
      this.accumulator -= FIXED_DT
    }

    // Stream terrain from the vehicle's own position so ground exists before it is
    // driven onto, not after.
    this.terrain.update(this.physics.position.x, this.physics.position.z)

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

  dispose(): void {
    this.stop()
    this.vehicle.dispose()
    this.input.dispose()
    this.terrain.dispose()
    this.sky.dispose()
    this.lighting.dispose()
    this.sceneSetup.dispose()
  }
}
