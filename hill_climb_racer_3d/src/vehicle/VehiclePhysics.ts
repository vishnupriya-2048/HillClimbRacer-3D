import { Euler, Quaternion, Vector3 } from 'three'
import {
  AIR_DRAG,
  ATTITUDE_HALF_LIFE,
  BOUNCE_ENERGY_LOSS,
  BRAKE_ACCEL,
  BRANCH_HIT_SPEED_RETAIN,
  ENGINE_ACCEL,
  FLIP_ANGLE_THRESHOLD,
  FLIP_GRACE_TIME,
  GRAVITY,
  JUMP_COOLDOWN,
  JUMP_IMPULSE,
  LEAN_TORQUE,
  MAX_SPEED,
  MIN_SPEED,
  OBSTACLE_COLLISION_GRACE,
  OBSTACLE_SEPARATION,
  ROLLING_FRICTION,
  SPRING_CONSTANT,
  STEER_FALLOFF_SPEED,
  STEER_GRIP_SPEED,
  STEER_RATE,
  SUSPENSION_DAMPING,
  SUSPENSION_MAX_TRAVEL,
  SUSPENSION_REST_LENGTH,
  TRACK_WIDTH,
  TREE_HIT_SPEED_RETAIN,
  VEHICLE_START_X,
  VEHICLE_START_Z,
  WHEELBASE,
  WHEEL_RADIUS,
} from '../core/constants'
import {
  undersideHeight,
  VEHICLE_FOOTPRINT_RADIUS,
  type Obstacle,
  type ObstacleKind,
  type ObstacleQuery,
} from '../obstacles/collision'
import type { HeightSampler } from '../terrain/HeightSampler'
import { clamp, smoothingFactor } from '../utils/MathUtils'

/** Normalised control inputs. -1..1 for steer/lean, 0..1 for throttle/brake. */
export interface VehicleInputState {
  throttle: number
  brake: number
  steer: number
  lean: number
  /** Held state of the jump key. The rising edge is what triggers a jump, not the hold. */
  jump: boolean
}

/**
 * Wheel anchor offsets in chassis-local space: +Z is forward, +X is right.
 *
 * **Exported, and the order is load-bearing.** `getWheelCompressions()` returns compressions
 * in this order and `Vehicle` indexes them positionally to drive its wheel meshes, so the
 * visuals import this array rather than declaring their own copy — a duplicated list would
 * have to be kept in the same order by hand, and getting it wrong would silently animate the
 * wrong corner of the car.
 */
export const WHEEL_OFFSETS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -TRACK_WIDTH / 2, z: WHEELBASE / 2 }, // front left
  { x: TRACK_WIDTH / 2, z: WHEELBASE / 2 }, // front right
  { x: -TRACK_WIDTH / 2, z: -WHEELBASE / 2 }, // rear left
  { x: TRACK_WIDTH / 2, z: -WHEELBASE / 2 }, // rear right
]

const FRONT_LEFT = 0
const FRONT_RIGHT = 1
const REAR_LEFT = 2
const REAR_RIGHT = 3

/**
 * Is a chassis with this up-vector past the flip threshold?
 *
 * Exported as a free function, not a method, because it is pure: it lets the flip
 * rule be asserted directly against known orientations rather than by trying to
 * drive a whole simulation into a crash. Ports the 2D game's
 * `FLIP_ANGLE_THRESHOLD = pi/2` — the angle between the chassis up-vector and world
 * up, which for a unit vector is just `acos(up.y)`.
 */
export function isFlipAngleExceeded(up: Vector3): boolean {
  return Math.acos(clamp(up.y, -1, 1)) > FLIP_ANGLE_THRESHOLD
}

/**
 * Signed component of gravity along a slope described by rise/run.
 *
 * `sin(atan(grade)) = grade / hypot(1, grade)`: positive uphill grades oppose forward motion,
 * negative downhill grades add it, and even a near-vertical slope can never contribute more than
 * gravity. This replaces the small-angle `grade * GRAVITY` approximation, which becomes
 * unphysical on the harder late-game hills.
 */
export function gravityAlongSlope(grade: number): number {
  return (GRAVITY * grade) / Math.hypot(1, grade)
}

/**
 * Arcade vehicle model: a point mass supported by four independent height-sampled
 * spring-dampers, with attitude derived from the terrain rather than integrated as
 * full rigid-body angular dynamics.
 *
 * Why not real angular dynamics: the 2D original never had them either — it took the
 * chassis angle straight from the terrain slope, which is exactly what makes a hill
 * climber feel planted instead of skittish. Sampling the ground for attitude keeps
 * that feel, avoids an inertia tensor, and cannot jitter itself unstable. Airborne is
 * the one case where terrain cannot supply an angle, so pitch integrates freely there
 * — which is also what makes `lean` matter and makes a flip reachable.
 *
 * Deliberately holds **no** Three.js scene objects — no Mesh, no renderer — so it is
 * constructible and assertable headlessly under `node --test`. `Vehicle` owns the
 * visuals and reads this each frame.
 */
export class VehiclePhysics {
  readonly position = new Vector3()
  /** World-space velocity. X/Z are derived from heading and speed; Y is the spring axis. */
  readonly velocity = new Vector3()
  readonly orientation = new Quaternion()

  /** Yaw, radians. 0 points along +Z, matching the travel axis. */
  heading = 0
  /** Signed speed along the heading, m/s. Negative is reverse. */
  forwardSpeed = 0

  pitch = 0
  roll = 0

  /**
   * True once the chassis has been past the flip angle for longer than `FLIP_GRACE_TIME`.
   *
   * **Not consumed by `Game` yet — M6 wires it to the GAMEOVER state.** It is computed here
   * rather than in M6 because it is a property of the simulation, not of the UI, and because
   * flip-out is one of the three game-over rules ported from the 2D original. The done-check
   * asserts it directly (a sustained inversion sets it; one step past the threshold does not),
   * so the behaviour is verified rather than merely written and hoped for.
   */
  flipped = false
  grounded = false

  /**
   * Kind of the most recent obstacle collision, or null if there has not been one.
   *
   * A latch, not a per-step flag: it is here for the HUD's crash feedback and for M6, both of
   * which want "what did we last hit", and clearing it every step would make it unreadable by
   * anything sampling once per frame. Cleared by `reset()`.
   */
  lastCollision: ObstacleKind | null = null

  /**
   * Number of distinct collisions since `reset()`.
   *
   * Counts *onsets*, not steps in contact — a vehicle parked against a trunk is one collision, not
   * a hundred and twenty per second. This is what lets a once-per-frame consumer detect a new hit:
   * `lastCollision` alone cannot, because two consecutive tree hits leave it reading `'tree'`
   * throughout and the second one would go unnoticed.
   */
  collisionCount = 0

  private pitchRate = 0
  private flipTimer = 0
  /**
   * Seconds left in which further contact still counts as the same collision.
   *
   * A plain "was I colliding last step" flag does not work here: the positional resolve leaves the
   * vehicle just outside the footprint, so a vehicle shoved against a trunk under throttle
   * alternates blocked/clear every step and every other step looks like a fresh collision.
   */
  private collisionGrace = 0

  /** Held state of jump on the previous step, for rising-edge detection. */
  private jumpHeld = false
  /** Seconds until another jump is allowed. */
  private jumpTimer = 0

  /**
   * Rise per metre travelled under the wheels, from the current ground samples.
   *
   * Exposed because the fuel burn is grade-weighted and `FuelSystem` needs the same number the
   * drive model uses. Computed once per sample rather than recomputed by each consumer — two
   * independent derivations of the same slope would be free to disagree.
   */
  private currentGrade = 0

  /** Normalised 0..1 compression per wheel, in WHEEL_OFFSETS order. */
  private readonly compressions = [0, 0, 0, 0]
  /** Ground height under each wheel anchor, reused per step to avoid re-sampling. */
  private readonly groundHeights = [0, 0, 0, 0]

  private readonly sampler: HeightSampler
  private readonly startX: number
  private readonly startZ: number

  /**
   * The obstacle world, or undefined for a run with nothing in it.
   *
   * Injected as an interface (`ObstacleQuery`) rather than as the concrete `ObstacleField`, which
   * is what keeps invariant 4 intact: the field owns `InstancedMesh`es, and importing it here
   * would drag Three.js scene objects into the one class that has to stay headlessly
   * constructible. Optional so the existing no-obstacle tests and callers keep working unchanged.
   */
  private readonly obstacles: ObstacleQuery | undefined

  private readonly up = new Vector3()
  private readonly euler = new Euler()

  constructor(
    sampler: HeightSampler,
    startX: number = VEHICLE_START_X,
    startZ: number = VEHICLE_START_Z,
    obstacles?: ObstacleQuery,
  ) {
    this.sampler = sampler
    this.startX = startX
    this.startZ = startZ
    this.obstacles = obstacles
    this.reset()
  }

  /** Park the vehicle at its start pose, resting height already resolved. */
  reset(): void {
    this.position.set(
      this.startX,
      this.sampler.getHeight(this.startX, this.startZ) + SUSPENSION_REST_LENGTH + WHEEL_RADIUS,
      this.startZ,
    )
    this.velocity.set(0, 0, 0)
    this.heading = 0
    this.forwardSpeed = 0
    this.pitch = 0
    this.roll = 0
    this.pitchRate = 0
    this.flipped = false
    this.grounded = false
    this.flipTimer = 0
    this.jumpHeld = false
    this.jumpTimer = 0
    this.currentGrade = 0
    this.lastCollision = null
    this.collisionCount = 0
    this.collisionGrace = 0
    this.compressions.fill(0)
    this.syncOrientation()
  }

  /** Absolute speed in m/s, for the HUD and for steering authority. */
  getSpeed(): number {
    return Math.abs(this.forwardSpeed)
  }

  /** Rise per metre travelled under the wheels. Drives slope resistance and fuel burn alike. */
  get grade(): number {
    return this.currentGrade
  }

  /** Normalised suspension compression per wheel — drives the visual wheel travel. */
  getWheelCompressions(): readonly number[] {
    return this.compressions
  }

  /** Chassis up-vector in world space. */
  getUp(out: Vector3 = new Vector3()): Vector3 {
    return out.set(0, 1, 0).applyQuaternion(this.orientation)
  }

  /**
   * Advance one fixed step. `dt` must come from the caller's fixed-timestep
   * accumulator — the spring constants are only stable and consistent at a fixed dt.
   */
  update(dt: number, input: VehicleInputState): void {
    // Order matters: `applySuspension` is what determines `grounded` for this step, and
    // `applyDrive` gates throttle and steering on it. Running drive first would gate this
    // step's input on the *previous* step's contact state — a one-step-late bug that shows
    // up as a brief loss of control on the frame you land.
    this.sampleGround()
    this.applySuspension(dt)
    this.applyDrive(dt, input)
    // After the suspension has resolved contact (jump needs `grounded`) but before the position
    // is integrated, so the impulse takes effect on the step the key was pressed rather than the
    // next one.
    this.applyJump(dt, input)
    this.integratePosition(dt)
    // Last, and after integration: collision has to act on where the vehicle actually ended up.
    // Resolving before the move would test a position it has already left.
    this.resolveObstacles(dt)
    this.updateAttitude(dt, input)
    this.updateFlipState(dt)
  }

  /** Ground height beneath each wheel anchor for this step. */
  private sampleGround(): void {
    const sin = Math.sin(this.heading)
    const cos = Math.cos(this.heading)

    for (let i = 0; i < WHEEL_OFFSETS.length; i += 1) {
      const offset = WHEEL_OFFSETS[i]
      if (!offset) continue
      // Rotate the local offset into world space by heading only, deliberately ignoring
      // pitch and roll. Including them would feed attitude back into the samples that
      // attitude is itself derived from, and that loop can oscillate. The cost is that
      // anchor positions are slightly off on steep ground; the arcade feel does not
      // depend on closing that gap.
      const worldX = this.position.x + offset.x * cos + offset.z * sin
      const worldZ = this.position.z - offset.x * sin + offset.z * cos
      this.groundHeights[i] = this.sampler.getHeight(worldX, worldZ)
    }

    // Derived here, with the samples, so drive resistance and fuel burn read the same slope.
    const front = (this.groundHeights[FRONT_LEFT]! + this.groundHeights[FRONT_RIGHT]!) / 2
    const rear = (this.groundHeights[REAR_LEFT]! + this.groundHeights[REAR_RIGHT]!) / 2
    this.currentGrade = (front - rear) / WHEELBASE
  }

  /** Throttle, brake, steering, and the resistances that oppose them. */
  private applyDrive(dt: number, input: VehicleInputState): void {
    const throttle = clamp(input.throttle, 0, 1)
    const brake = clamp(input.brake, 0, 1)

    // No drive authority in mid-air — wheels need contact to push against.
    if (this.grounded) {
      this.forwardSpeed += throttle * ENGINE_ACCEL * dt
      this.forwardSpeed -= brake * BRAKE_ACCEL * dt

      // Physical gravity projected along the slope: climbing costs speed, descending gains it.
      this.forwardSpeed -= gravityAlongSlope(this.currentGrade) * dt

      this.forwardSpeed -= this.forwardSpeed * ROLLING_FRICTION * dt
    }

    this.forwardSpeed -= this.forwardSpeed * AIR_DRAG * dt
    this.forwardSpeed = clamp(this.forwardSpeed, MIN_SPEED, MAX_SPEED)

    // Steering needs contact and motion, and sheds authority at speed so fast
    // straights stay stable instead of twitching.
    if (this.grounded) {
      const speed = this.getSpeed()
      const grip = clamp(speed / STEER_GRIP_SPEED, 0, 1)
      const falloff = 1 / (1 + speed / STEER_FALLOFF_SPEED)
      const direction = this.forwardSpeed < 0 ? -1 : 1

      // Subtracted, not added. The chase camera sits at -Z looking toward +Z, so its
      // right-hand axis is cross(up, backward) = cross((0,1,0),(0,0,-1)) = (-1,0,0) —
      // i.e. screen-right is world **-X**. Since forward.x = sin(heading), a positive
      // steer must *decrease* heading to move the car to the player's right. Adding here
      // is what made the arrow keys feel mirrored.
      this.heading -= clamp(input.steer, -1, 1) * STEER_RATE * grip * falloff * direction * dt
    }
  }

  /**
   * Jump: a vertical impulse into the existing suspension model.
   *
   * Deliberately *not* a parallel airborne state machine, per M4's acceptance criteria — there is
   * nothing to enter or leave. The impulse goes straight into `velocity.y`, the springs stop
   * finding ground on their own, and "landed" remains what it already was: wheel compression
   * crossing back above zero.
   *
   * Gated three ways, and all three are load-bearing:
   *  - **rising edge**, so holding the key is one jump rather than one per step;
   *  - **grounded**, so there is no mid-air double jump;
   *  - **cooldown**, because a landing bounce briefly re-grounds the vehicle, and without it a
   *    held key would pogo up a hillside on those re-contacts.
   */
  private applyJump(dt: number, input: VehicleInputState): void {
    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt)

    const pressed = input.jump === true
    const rising = pressed && !this.jumpHeld
    this.jumpHeld = pressed

    if (rising && this.grounded && this.jumpTimer === 0) {
      this.velocity.y += JUMP_IMPULSE
      this.jumpTimer = JUMP_COOLDOWN
    }
  }

  /**
   * Stop the vehicle at anything it has driven into.
   *
   * A tree keeps none of the speed and a branch keeps `BRANCH_HIT_SPEED_RETAIN` of it: a trunk is
   * a wall you were supposed to steer around, while a branch is something you were supposed to
   * jump, and a dead stop for clipping one would punish harder than the mechanic warrants.
   *
   * Both are resolved positionally as well, because scrubbing speed alone still leaves the vehicle
   * standing inside the geometry it just hit.
   */
  private resolveObstacles(dt: number): void {
    if (this.collisionGrace > 0) this.collisionGrace = Math.max(0, this.collisionGrace - dt)
    if (!this.obstacles) return

    const hit = this.obstacles.queryBlocking(
      this.position.x,
      this.position.z,
      undersideHeight(this.position.y),
    )
    if (!hit) return

    if (this.collisionGrace === 0) this.collisionCount += 1
    this.collisionGrace = OBSTACLE_COLLISION_GRACE
    this.lastCollision = hit.kind
    this.forwardSpeed *=
      hit.kind === 'tree' ? TREE_HIT_SPEED_RETAIN : BRANCH_HIT_SPEED_RETAIN
    this.pushOutOf(hit)
  }

  /**
   * Move the vehicle to the edge of an obstacle's footprint.
   *
   * Resolved to the boundary rather than pushed back a fixed distance: a fixed pushback gives the
   * vehicle room to re-accelerate before it collides again, which reads as bouncing off a tree over
   * and over, whereas parking it on the boundary reads as being stopped by one.
   *
   * A trunk pushes radially, which lets the player slide around it. A branch pushes along Z only —
   * its thin axis, and the axis of travel — so clipping the end of one does not fling the vehicle
   * sideways across the corridor.
   */
  private pushOutOf(obstacle: Obstacle): void {
    // Along Z for both shapes: a trunk's footprint is circular and a branch is only ever resolved
    // on its thin axis, so the clearance distance is the same expression either way.
    const reach = obstacle.radius + VEHICLE_FOOTPRINT_RADIUS + OBSTACLE_SEPARATION

    if (obstacle.halfWidth === undefined) {
      let dx = this.position.x - obstacle.x
      let dz = this.position.z - obstacle.z
      let distance = Math.hypot(dx, dz)

      // Dead centre: there is no radial direction to use, so back out along the heading instead.
      if (distance < 1e-6) {
        dx = -Math.sin(this.heading)
        dz = -Math.cos(this.heading)
        distance = 1
      }

      this.position.x = obstacle.x + (dx / distance) * reach
      this.position.z = obstacle.z + (dz / distance) * reach
      return
    }

    const side = this.position.z >= obstacle.z ? 1 : -1
    this.position.z = obstacle.z + side * reach
  }

  /**
   * Four independent spring-dampers plus gravity, summed into vertical acceleration.
   *
   * With all four wheels loaded, equilibrium compression is GRAVITY / SPRING_CONSTANT;
   * with fewer wheels down it is proportionally deeper, since each contributes a quarter
   * of the support. A two-wheel landing therefore compresses about twice as far as a
   * four-wheel one, which is the behaviour you want and falls out for free.
   *
   * Damping is applied to the velocity *after* the spring term rather than being summed
   * into the same acceleration. That is a semi-implicit step: it damps slightly harder
   * than the nominal SUSPENSION_DAMPING would suggest analytically, and is more stable
   * than the fully-explicit alternative. Tuned by feel on that basis, not derived.
   */
  private applySuspension(dt: number): void {
    let springAccel = 0
    let contacts = 0

    for (let i = 0; i < WHEEL_OFFSETS.length; i += 1) {
      const anchorY = this.position.y
      const restingWheelY = anchorY - SUSPENSION_REST_LENGTH
      const contactWheelY = this.groundHeights[i]! + WHEEL_RADIUS

      // Positive when the ground is pushing the wheel up into its travel.
      const penetration = contactWheelY - restingWheelY

      if (penetration > 0) {
        contacts += 1
        const clamped = Math.min(penetration, SUSPENSION_MAX_TRAVEL)
        this.compressions[i] = clamped / SUSPENSION_MAX_TRAVEL
        springAccel += (SPRING_CONSTANT * clamped) / WHEEL_OFFSETS.length
      } else {
        this.compressions[i] = 0
      }
    }

    this.grounded = contacts > 0

    this.velocity.y += (springAccel - GRAVITY) * dt
    if (this.grounded) {
      this.velocity.y -= this.velocity.y * SUSPENSION_DAMPING * dt
    }
  }

  /** Integrate translation, then resolve a bottomed-out suspension. */
  private integratePosition(dt: number): void {
    this.position.x += Math.sin(this.heading) * this.forwardSpeed * dt
    this.position.z += Math.cos(this.heading) * this.forwardSpeed * dt
    this.position.y += this.velocity.y * dt

    // Keep world velocity consistent for anything reading it (HUD, later the cameras).
    this.velocity.x = Math.sin(this.heading) * this.forwardSpeed
    this.velocity.z = Math.cos(this.heading) * this.forwardSpeed

    // Re-sample: the vehicle just moved horizontally, so the heights collected at the top
    // of the step describe where it *was*. At 30 m/s that is over a metre of travel, and
    // clamping against stale ground lets the chassis clip into a rising slope.
    this.sampleGround()

    // Hard floor: a fast landing can drive penetration past the spring's travel in a
    // single step, and letting that through would fling the vehicle skyward on the
    // next step. Clamp to full compression and bleed the impact, matching the 2D
    // game's BOUNCE_ENERGY_LOSS.
    let deepest = -Infinity
    for (let i = 0; i < WHEEL_OFFSETS.length; i += 1) {
      const floor = this.groundHeights[i]! + WHEEL_RADIUS + SUSPENSION_REST_LENGTH - SUSPENSION_MAX_TRAVEL
      if (floor > deepest) deepest = floor
    }
    if (this.position.y < deepest) {
      this.position.y = deepest
      if (this.velocity.y < 0) {
        this.velocity.y = -this.velocity.y * (1 - BOUNCE_ENERGY_LOSS)
      }
    }
  }

  /**
   * Pitch and roll.
   *
   * Grounded: an explicit orthonormal-style construction — pitch from the front/rear
   * axle midpoint difference, roll from the left/right difference — damped toward the
   * terrain's attitude. Deliberately *not* a least-squares plane fit through four
   * disagreeing samples, which is both more expensive and less predictable.
   *
   * Airborne: no terrain to read, so pitch integrates from lean input. This is what
   * lets a badly-timed lean put the vehicle on its roof.
   */
  private updateAttitude(dt: number, input: VehicleInputState): void {
    if (this.grounded) {
      const front = (this.groundHeights[FRONT_LEFT]! + this.groundHeights[FRONT_RIGHT]!) / 2
      const rear = (this.groundHeights[REAR_LEFT]! + this.groundHeights[REAR_RIGHT]!) / 2
      const left = (this.groundHeights[FRONT_LEFT]! + this.groundHeights[REAR_LEFT]!) / 2
      const right = (this.groundHeights[FRONT_RIGHT]! + this.groundHeights[REAR_RIGHT]!) / 2

      // Nose-up on an incline is negative pitch about X with +Z forward.
      const targetPitch = -Math.atan2(front - rear, WHEELBASE)
      const targetRoll = Math.atan2(right - left, TRACK_WIDTH)

      const blend = smoothingFactor(ATTITUDE_HALF_LIFE, dt)
      this.pitch += (targetPitch - this.pitch) * blend
      this.roll += (targetRoll - this.roll) * blend
      this.pitchRate = 0
    } else {
      this.pitchRate += clamp(input.lean, -1, 1) * LEAN_TORQUE * dt
      this.pitch += this.pitchRate * dt
      // Roll relaxes toward level in the air; there is nothing to hold it over.
      this.roll += (0 - this.roll) * smoothingFactor(ATTITUDE_HALF_LIFE * 3, dt)
    }

    this.syncOrientation()
  }

  private syncOrientation(): void {
    // YXZ so heading is applied first: pitch and roll then act in the chassis's own
    // frame rather than the world's, which is what keeps a turning, leaning vehicle
    // from shearing oddly.
    this.euler.set(this.pitch, this.heading, this.roll, 'YXZ')
    this.orientation.setFromEuler(this.euler)
  }

  /** A flip only counts once it has persisted, so a mid-air tumble can be ridden out. */
  private updateFlipState(dt: number): void {
    if (isFlipAngleExceeded(this.getUp(this.up))) {
      this.flipTimer += dt
      if (this.flipTimer >= FLIP_GRACE_TIME) this.flipped = true
    } else {
      this.flipTimer = 0
    }
  }
}
