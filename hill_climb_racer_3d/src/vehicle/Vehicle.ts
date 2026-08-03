import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three'
import {
  CHASSIS_COLOR,
  CHASSIS_HEIGHT,
  CHASSIS_LENGTH,
  CHASSIS_TRIM_COLOR,
  CHASSIS_WIDTH,
  SUSPENSION_MAX_TRAVEL,
  SUSPENSION_REST_LENGTH,
  WHEEL_COLOR,
  WHEEL_RADIUS,
  WHEEL_WIDTH,
} from '../core/constants'
import { WHEEL_OFFSETS, type VehiclePhysics } from './VehiclePhysics'

/**
 * Visual representation of the vehicle: a procedural chassis plus four wheels.
 *
 * Holds no simulation state — every frame it copies the pose out of `VehiclePhysics`.
 * Keeping the split strict is what lets the physics be unit-tested with no renderer,
 * and means the body can be restyled without any risk to the driving model.
 *
 * Geometry is procedural (boxes and cylinders) rather than an imported model, per the
 * approved plan.
 */
export class Vehicle {
  readonly group = new Group()

  private readonly wheels: Mesh[] = []
  private readonly disposables: { dispose(): void }[] = []

  constructor(parent: Object3D) {
    const bodyMaterial = new MeshStandardMaterial({
      color: CHASSIS_COLOR,
      roughness: 0.45,
      metalness: 0.25,
    })
    const trimMaterial = new MeshStandardMaterial({
      color: CHASSIS_TRIM_COLOR,
      roughness: 0.5,
      metalness: 0.2,
    })
    const wheelMaterial = new MeshStandardMaterial({
      color: WHEEL_COLOR,
      roughness: 0.85,
      metalness: 0.1,
    })

    const bodyGeometry = new BoxGeometry(CHASSIS_WIDTH, CHASSIS_HEIGHT, CHASSIS_LENGTH)
    const body = new Mesh(bodyGeometry, bodyMaterial)
    // Lift the box so the chassis origin sits at axle height, which is the reference
    // point VehiclePhysics uses for its suspension anchors.
    body.position.y = CHASSIS_HEIGHT / 2
    body.castShadow = true
    body.receiveShadow = true
    this.group.add(body)

    // A smaller box on top reads as a cabin and, more usefully, makes the vehicle's
    // facing direction obvious at a glance from the chase camera.
    const cabinGeometry = new BoxGeometry(
      CHASSIS_WIDTH * 0.66,
      CHASSIS_HEIGHT * 0.62,
      CHASSIS_LENGTH * 0.42,
    )
    const cabin = new Mesh(cabinGeometry, trimMaterial)
    cabin.position.set(0, CHASSIS_HEIGHT * 1.2, -CHASSIS_LENGTH * 0.1)
    cabin.castShadow = true
    this.group.add(cabin)

    const wheelGeometry = new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 18)
    // Cylinders are built around +Y; rotating about Z stands them up as wheels
    // spinning about the X axis.
    wheelGeometry.rotateZ(Math.PI / 2)

    // Imported, not re-declared: `update()` maps `getWheelCompressions()[i]` onto
    // `this.wheels[i]`, so the mesh order has to match the physics order exactly. A local
    // copy of these offsets would be a second source of truth for a load-bearing ordering.
    for (const offset of WHEEL_OFFSETS) {
      const wheel = new Mesh(wheelGeometry, wheelMaterial)
      wheel.position.set(offset.x, -SUSPENSION_REST_LENGTH, offset.z)
      wheel.castShadow = true
      this.group.add(wheel)
      this.wheels.push(wheel)
    }

    this.disposables.push(
      bodyMaterial,
      trimMaterial,
      wheelMaterial,
      bodyGeometry,
      cabinGeometry,
      wheelGeometry,
    )

    parent.add(this.group)
  }

  /**
   * Copy the simulation's pose onto the meshes.
   *
   * Per-frame, not per-physics-step: this is presentation only, so doing it once per
   * rendered frame is both correct and cheaper than once per fixed step.
   */
  update(physics: VehiclePhysics): void {
    this.group.position.copy(physics.position)
    this.group.quaternion.copy(physics.orientation)

    // Raise each wheel by its compression so the springs visibly work — this is the
    // main cue that the suspension is doing anything at all.
    const compressions = physics.getWheelCompressions()
    for (let i = 0; i < this.wheels.length; i += 1) {
      const wheel = this.wheels[i]
      const compression = compressions[i]
      if (!wheel || compression === undefined) continue
      wheel.position.y = -SUSPENSION_REST_LENGTH + compression * SUSPENSION_MAX_TRAVEL
    }
  }

  dispose(): void {
    this.group.removeFromParent()
    for (const disposable of this.disposables) disposable.dispose()
    this.disposables.length = 0
    this.wheels.length = 0
  }
}
