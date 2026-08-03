import { DirectionalLight, HemisphereLight, Object3D, Scene, Vector3 } from 'three'
import {
  HEMI_GROUND_COLOR,
  HEMI_INTENSITY,
  HEMI_SKY_COLOR,
  SHADOW_BIAS,
  SHADOW_CAMERA_FAR,
  SHADOW_CAMERA_NEAR,
  SHADOW_FRUSTUM_HALF_SIZE,
  SHADOW_LIGHT_DISTANCE,
  SHADOW_MAP_SIZE,
  SHADOW_NORMAL_BIAS,
  SUN_COLOR,
  SUN_DIRECTION,
  SUN_INTENSITY,
} from '../core/constants'

/**
 * Shadow-casting sun plus hemisphere fill.
 *
 * The shadow frustum problem is specific to an endless world: a directional
 * light's orthographic shadow camera covers a fixed box, so a box big enough for
 * the whole world would make shadows unusably blurry. Instead the box is sized
 * once (SHADOW_FRUSTUM_HALF_SIZE) and *recentred on the follow target every
 * frame*, so it only ever has to cover where the action is. Both halves of that
 * are settled here in M1 — deferring the recentring is what forces a rewrite
 * later, once other systems have started assuming a static light.
 */
export class Lighting {
  readonly sun: DirectionalLight
  readonly hemisphere: HemisphereLight

  /** Unit vector from the frustum centre toward the sun. */
  private readonly sunOffset: Vector3

  constructor(scene: Scene) {
    this.sun = new DirectionalLight(SUN_COLOR, SUN_INTENSITY)
    this.sun.castShadow = true

    this.sun.shadow.mapSize.setScalar(SHADOW_MAP_SIZE)

    const shadowCamera = this.sun.shadow.camera
    shadowCamera.left = -SHADOW_FRUSTUM_HALF_SIZE
    shadowCamera.right = SHADOW_FRUSTUM_HALF_SIZE
    shadowCamera.top = SHADOW_FRUSTUM_HALF_SIZE
    shadowCamera.bottom = -SHADOW_FRUSTUM_HALF_SIZE
    shadowCamera.near = SHADOW_CAMERA_NEAR
    shadowCamera.far = SHADOW_CAMERA_FAR
    shadowCamera.updateProjectionMatrix()

    // Acne vs peter-panning. normalBias handles the large near-flat terrain
    // triangles, which a constant bias alone leaves striped at grazing sun angles.
    this.sun.shadow.bias = SHADOW_BIAS
    this.sun.shadow.normalBias = SHADOW_NORMAL_BIAS

    this.sunOffset = new Vector3(SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z)
      .normalize()
      .multiplyScalar(SHADOW_LIGHT_DISTANCE)

    scene.add(this.sun)
    // A DirectionalLight aims at its `target`, and that target is only honoured
    // once it is itself in the scene graph.
    scene.add(this.sun.target)

    this.hemisphere = new HemisphereLight(
      HEMI_SKY_COLOR,
      HEMI_GROUND_COLOR,
      HEMI_INTENSITY,
    )
    scene.add(this.hemisphere)
  }

  /**
   * Recentre the shadow frustum on `target`. Must run every frame, before
   * rendering, or shadows vanish as soon as the target leaves the initial box.
   */
  update(target: Object3D): void {
    const centre = target.position
    this.sun.target.position.copy(centre)
    this.sun.position.copy(centre).add(this.sunOffset)
    // The target moved, so its world matrix is stale this frame; the shadow
    // camera derives its orientation from it.
    this.sun.target.updateMatrixWorld()
  }

  dispose(): void {
    this.sun.dispose()
    this.sun.shadow.dispose()
    this.hemisphere.dispose()
  }
}
