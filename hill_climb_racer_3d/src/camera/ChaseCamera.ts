import type { Object3D, PerspectiveCamera } from 'three'
import { Euler, Vector3 } from 'three'
import {
  CHASE_DISTANCE,
  CHASE_HEIGHT,
  CHASE_LOOK_AHEAD,
  CHASE_LOOK_HEIGHT,
  CHASE_POSITION_HALF_LIFE,
  CHASE_TARGET_HALF_LIFE,
} from '../core/constants'
import { smoothingFactor } from '../utils/MathUtils'

/**
 * Third-person camera trailing a target, oriented by the target's heading.
 *
 * Shaped as activate/update against a shared camera because M5 adds two more rigs
 * (cockpit, orbit) that a `CameraManager` cycles between — building it this way now
 * means M5 adds rigs rather than restructuring this one.
 *
 * Smoothing is half-life based (see `smoothingFactor`), so the follow feels the same
 * at 60Hz and 144Hz. A raw per-frame lerp constant would not.
 */
export class ChaseCamera {
  private readonly desiredPosition = new Vector3()
  private readonly desiredLookAt = new Vector3()
  private readonly currentLookAt = new Vector3()

  private readonly forward = new Vector3()
  private readonly euler = new Euler()

  /** Seeds the camera at its ideal pose so frame one has no visible glide-in. */
  activate(camera: PerspectiveCamera, target: Object3D): void {
    this.computeDesired(target)
    camera.position.copy(this.desiredPosition)
    this.currentLookAt.copy(this.desiredLookAt)
    camera.lookAt(this.currentLookAt)
  }

  update(camera: PerspectiveCamera, target: Object3D, dt: number): void {
    this.computeDesired(target)

    camera.position.lerp(
      this.desiredPosition,
      smoothingFactor(CHASE_POSITION_HALF_LIFE, dt),
    )
    // The look-at point is smoothed separately and faster than the position: damping
    // them together makes the camera swim, since a lagging position combined with a
    // lagging aim compounds into visible drift.
    this.currentLookAt.lerp(
      this.desiredLookAt,
      smoothingFactor(CHASE_TARGET_HALF_LIFE, dt),
    )
    camera.lookAt(this.currentLookAt)
  }

  /**
   * Ideal pose for the target's current position and heading: sit `CHASE_DISTANCE`
   * behind the target along its own facing direction, `CHASE_HEIGHT` above it, aiming
   * `CHASE_LOOK_AHEAD` further along that same direction.
   *
   * **Yaw only, deliberately.** The offset follows the target's heading so the view turns
   * with the car — an earlier version used a world-axis-aligned offset (always -Z), which
   * meant steering left the camera staring down +Z while the car drove sideways out of
   * frame. But pitch and roll are *not* inherited: the chassis pitches and rolls constantly
   * on rough ground, and feeding that into the camera tilts the horizon and is exactly the
   * nausea the cockpit rig will have to damp in M5. The chase rig stays level on purpose.
   *
   * Because only the *desired* pose snaps to the new heading and the camera lerps toward it,
   * the rotation is smoothed for free — the camera swings round behind the car rather than
   * teleporting.
   */
  private computeDesired(target: Object3D): void {
    // Extract yaw alone. YXZ ordering matches how VehiclePhysics composes its orientation,
    // so `.y` is exactly the heading that went in, with pitch and roll discarded here.
    this.euler.setFromQuaternion(target.quaternion, 'YXZ')
    const yaw = this.euler.y
    this.forward.set(Math.sin(yaw), 0, Math.cos(yaw))

    const p = target.position

    this.desiredPosition
      .copy(p)
      .addScaledVector(this.forward, -CHASE_DISTANCE)
    // Height is added after the horizontal offset so it stays a true world-up offset,
    // unaffected by the target's facing.
    this.desiredPosition.y += CHASE_HEIGHT

    this.desiredLookAt
      .copy(p)
      .addScaledVector(this.forward, CHASE_LOOK_AHEAD)
    this.desiredLookAt.y += CHASE_LOOK_HEIGHT
  }
}
