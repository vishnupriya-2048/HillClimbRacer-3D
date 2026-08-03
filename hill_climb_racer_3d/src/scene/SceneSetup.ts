import {
  ACESFilmicToneMapping,
  Fog,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import {
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
  FOG_COLOR,
  FOG_FAR,
  FOG_NEAR,
  MAX_PIXEL_RATIO,
} from '../core/constants'

/**
 * Renderer, scene, camera and resize handling.
 *
 * The tone-mapping / shadow-type / colour-space trio below is most of the
 * distance between "programmer art" and a scene that reads as lit, so it is set
 * in M1 rather than saved for a polish pass.
 */
export class SceneSetup {
  readonly renderer: WebGLRenderer
  readonly scene: Scene
  readonly camera: PerspectiveCamera

  private readonly canvas: HTMLCanvasElement
  private readonly onResize: () => void

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas

    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFSoftShadowMap

    this.scene = new Scene()
    // Fog colour matches the sky's lower band so the horizon dissolves instead
    // of showing a hard line where chunks stop existing.
    this.scene.fog = new Fog(FOG_COLOR, FOG_NEAR, FOG_FAR)

    this.camera = new PerspectiveCamera(
      CAMERA_FOV,
      1, // corrected immediately by resize() below
      CAMERA_NEAR,
      CAMERA_FAR,
    )

    this.onResize = () => this.resize()
    window.addEventListener('resize', this.onResize)
    this.resize()
  }

  /**
   * Match the drawing buffer to the canvas's CSS size.
   *
   * Uses `clientWidth/Height` rather than `window.innerWidth/Height` so the
   * aspect ratio comes from the element actually being drawn into — the two
   * diverge as soon as the canvas is not exactly full-window, and that
   * divergence is what shows up as a stretched view.
   */
  resize(): void {
    const width = this.canvas.clientWidth || 1
    const height = this.canvas.clientHeight || 1

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
    // `false`: never let three write inline width/height styles onto the canvas,
    // which would fight the CSS sizing and ratchet the size on every resize.
    this.renderer.setSize(width, height, false)

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  render(): void {
    this.renderer.render(this.scene, this.camera)
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResize)
    this.renderer.dispose()
  }
}
