import {
  BackSide,
  Color,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
} from 'three'
import { SKY_BOTTOM_COLOR, SKY_RADIUS, SKY_TOP_COLOR } from '../core/constants'

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 bottomColor;
  uniform float radius;
  uniform float offsetY;
  varying vec3 vWorldPosition;

  void main() {
    // Gradient by height relative to the dome centre, remapped to [0,1].
    float h = clamp((vWorldPosition.y - offsetY) / radius * 0.5 + 0.5, 0.0, 1.0);
    // pow() pushes the horizon band lower so most of the frame is sky, not haze.
    gl_FragColor = vec4(mix(bottomColor, topColor, pow(h, 0.7)), 1.0);
  }
`

/**
 * Gradient skydome — a large inverted sphere with a two-colour vertical ramp.
 *
 * Shader rather than a texture because the plan rules out image assets, and a
 * gradient is one `mix()`. The dome follows the camera target so an endless
 * world never reaches its edge.
 */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>

  private readonly geometry: SphereGeometry
  private readonly material: ShaderMaterial

  constructor(scene: Scene) {
    this.geometry = new SphereGeometry(SKY_RADIUS, 32, 20)

    this.material = new ShaderMaterial({
      uniforms: {
        topColor: { value: new Color(SKY_TOP_COLOR) },
        bottomColor: { value: new Color(SKY_BOTTOM_COLOR) },
        radius: { value: SKY_RADIUS },
        offsetY: { value: 0 },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      side: BackSide,
      // The dome is the backdrop: it must never occlude terrain, and fog must not
      // tint it (fog is already colour-matched to its lower band).
      depthWrite: false,
      fog: false,
    })

    this.mesh = new Mesh(this.geometry, this.material)
    this.mesh.name = 'Sky'
    // Drawn first, and exempt from culling since it always surrounds the camera.
    this.mesh.renderOrder = -1
    this.mesh.frustumCulled = false

    scene.add(this.mesh)
  }

  /**
   * Keep the dome centred on the follow target, so its gradient stays fixed
   * relative to the viewer rather than sliding as the world scrolls past.
   */
  update(centreX: number, centreY: number, centreZ: number): void {
    this.mesh.position.set(centreX, centreY, centreZ)
    this.material.uniforms['offsetY']!.value = centreY
  }

  dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
  }
}
