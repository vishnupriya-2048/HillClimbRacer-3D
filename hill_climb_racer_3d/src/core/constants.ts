/**
 * Tuning constants for the 3D rewrite.
 *
 * The 2D original (`../hill_climb_racer/physics.py`) works in *pixels per frame*
 * at a fixed 60fps pygame tick. This file works in *metres per second*, so the
 * ported values are converted, not copied. Conversion used throughout:
 *
 *   1 metre = 8 pixels   (2D WHEEL_RADIUS 8px reads as a ~1m wheel)
 *   per-frame -> per-second: x60      (velocity)
 *   per-frame^2 -> per-second^2: x3600 (acceleration)
 *
 * Each ported constant carries its 2D source value so the mapping stays auditable.
 *
 * Constants land in the milestone that consumes them rather than being declared up front, so
 * this file grows as the game does. Currently covers M1 (scene, terrain mesh, chase camera),
 * M2 (streaming window) and M3 (vehicle physics and geometry). Still absent because nothing
 * reads them yet: `FUEL_MAX` / `FUEL_BURN_RATE` and the difficulty-ramp scalars, which arrive
 * with the game-state machine in M6.
 *
 * One deliberate exception to "declared only when consumed": `CHASSIS_CLEARANCE` is defined
 * here but unused until M4's log-clearance test. Vehicle geometry is fixed in M3 on purpose,
 * so obstacle work cannot reopen it — see `task.md`'s M3 design points.
 */

// ---------------------------------------------------------------------------
// Simulation loop
// ---------------------------------------------------------------------------

/**
 * Physics runs on a fixed timestep so behaviour is identical at 60Hz and 144Hz.
 * The 2D spring constants were tuned against pygame's fixed tick; feeding raw
 * frame time into an explicit-Euler spring under-damps at 30fps and over-stiffens
 * at 144Hz. Nothing in the sim ever sees raw frame time.
 */
export const FIXED_DT = 1 / 120

/**
 * Longest frame the accumulator will honour, in seconds. A backgrounded tab
 * produces a multi-second delta; without this clamp the catch-up loop would run
 * thousands of steps in one frame and stall.
 */
export const MAX_FRAME_TIME = 0.1

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

/**
 * Fixed seed: terrain must be byte-identical between the mesh and the physics
 * sampler, and reproducible run to run so a reported bug is reproducible.
 */
export const TERRAIN_SEED = 20260731

/**
 * Chunk footprint in metres. Square tiles, because chunks stream in **both** X and Z —
 * an earlier version fixed X at a single 240m-wide strip and streamed Z only, which put a
 * hard visible edge either side of the track as soon as the player steered off the line.
 */
export const CHUNK_WIDTH_X = 200
export const CHUNK_LENGTH_Z = 200

/**
 * Grid resolution per chunk. 80x80 quads is ~6.6k vertices/chunk — smooth enough under a
 * chase camera, and small enough that the 15-chunk 2D window stays affordable.
 */
export const CHUNK_SEGMENTS_X = 80
export const CHUNK_SEGMENTS_Z = 80

/** Peak-to-trough height of the base terrain octave, in metres. */
export const TERRAIN_AMPLITUDE = 26

/** Horizontal wavelength of the base octave, in metres. */
export const TERRAIN_WAVELENGTH = 170

/**
 * Z is stretched relative to X so features read as long ridges across the travel
 * direction (the 3D analogue of the 2D game's uphill/downhill *segments*) rather
 * than as isotropic blobs.
 */
export const TERRAIN_Z_STRETCH = 2.4

/** Octave count for the height field. 4 is the point of diminishing visual return. */
export const TERRAIN_OCTAVES = 4

/** Per-octave frequency multiplier. */
export const TERRAIN_LACUNARITY = 2.0

/** Per-octave amplitude multiplier. */
export const TERRAIN_GAIN = 0.45

/**
 * Half-width of the central corridor, in metres, that is flattened toward the
 * base height so there is always a drivable line. Falls off smoothly to full
 * roughness at the chunk edge.
 */
export const TERRAIN_CORRIDOR_HALF_WIDTH = 26

/** Step used for central-difference normals, in metres. */
export const NORMAL_EPSILON = 0.35

// ---------------------------------------------------------------------------
// Scene / rendering
// ---------------------------------------------------------------------------

export const CAMERA_FOV = 62
export const CAMERA_NEAR = 0.5
export const CAMERA_FAR = 1400

/** Fog hides chunk pop-in at the horizon; far is inside CAMERA_FAR on purpose. */
export const FOG_NEAR = 120
export const FOG_FAR = 620
export const FOG_COLOR = 0xa8c4de

export const SKY_TOP_COLOR = 0x2a6fb0
export const SKY_BOTTOM_COLOR = 0xd7e7f5
export const SKY_RADIUS = 900

export const TERRAIN_COLOR = 0x6f8f4a

/**
 * Direction the sunlight travels *from*, normalised on use. Low-ish angle so
 * slopes read three-dimensionally instead of flat-lit.
 */
export const SUN_DIRECTION = { x: -0.55, y: 0.68, z: -0.48 }

export const SUN_INTENSITY = 2.6
export const SUN_COLOR = 0xfff3e0

export const HEMI_SKY_COLOR = 0x9dc4f0
export const HEMI_GROUND_COLOR = 0x4a5a2e
export const HEMI_INTENSITY = 0.85

/**
 * Half-extent of the sun's orthographic shadow frustum, in metres. Sized here in
 * M1 rather than deferred: the frustum recentres on the camera target every frame
 * (see Lighting.update), so it only ever has to cover the target's
 * neighbourhood. Too large blurs the shadow, too small clips it mid-jump — 70m
 * covers the vehicle plus the airtime of a bad landing.
 */
export const SHADOW_FRUSTUM_HALF_SIZE = 70

export const SHADOW_MAP_SIZE = 2048
export const SHADOW_CAMERA_NEAR = 1
export const SHADOW_CAMERA_FAR = 400

/**
 * How far up the sun sits from the shadow frustum's centre. Must leave the whole
 * frustum inside [SHADOW_CAMERA_NEAR, SHADOW_CAMERA_FAR].
 */
export const SHADOW_LIGHT_DISTANCE = 180

/** Peter-panning/acne trade-off for the soft shadow map. */
export const SHADOW_BIAS = -0.0006
export const SHADOW_NORMAL_BIAS = 0.03

/** Renderer pixel ratio ceiling — uncapped DPR tanks fill rate on 3x phones. */
export const MAX_PIXEL_RATIO = 2

// ---------------------------------------------------------------------------
// Chase camera
// ---------------------------------------------------------------------------

/** Offset from the target, in metres: behind on -Z, above on +Y. */
export const CHASE_DISTANCE = 22
export const CHASE_HEIGHT = 11

/** Look-at point is nudged ahead of the target so the hill fills the frame. */
export const CHASE_LOOK_AHEAD = 14
export const CHASE_LOOK_HEIGHT = 2.5

/**
 * Exponential-smoothing half-life in seconds: the camera closes half the gap to
 * its ideal pose every this-many seconds. Frame-rate independent, unlike a raw
 * per-frame lerp factor.
 */
export const CHASE_POSITION_HALF_LIFE = 0.12
export const CHASE_TARGET_HALF_LIFE = 0.09

// ---------------------------------------------------------------------------
// Terrain streaming (M2)
// ---------------------------------------------------------------------------

/**
 * Chunks kept around the vehicle. The window is what bounds memory: `terrain.py` did the
 * same job with `extend()` + `cleanup_old_terrain()`.
 *
 * 3 ahead at 200m each keeps ground built well past FOG_FAR, so new chunks are always born
 * inside the fog and never visibly pop in. `CHUNKS_LATERAL` extends the window sideways so
 * the world is continuous in **every** direction rather than being a corridor with visible
 * edges.
 *
 * LATERAL is 2, not 1, because of how wide the view actually is at distance: at the fog
 * limit (620m) a 62° FOV on a 16:9 window spans roughly ±650m horizontally. With LATERAL=1
 * the nearest side edge can sit ~200m away when the vehicle is near a chunk boundary, which
 * is only ~20% fogged and plainly visible. LATERAL=2 pushes the worst case to ~400m, where
 * fog has largely swallowed it.
 *
 * Window is (2*LATERAL+1) x (AHEAD+BEHIND+1) = 5 x 5 = 25 chunks ≈ 164k vertices. That is
 * comfortable for a desktop GPU and is the deliberate trade for having no visible edges.
 */
export const CHUNKS_AHEAD = 3
export const CHUNKS_BEHIND = 1
export const CHUNKS_LATERAL = 2

// ---------------------------------------------------------------------------
// Vehicle physics (M3)
// ---------------------------------------------------------------------------

/**
 * Metres/second². The 2D game used GRAVITY = 0.2 px/frame², which at 60fps and
 * 8px/m converts to 0.2 * 3600 / 8 = 90 m/s². That is ~9g and reads as absurdly
 * heavy in 3D where the camera sees real scale, so this is tuned down to a
 * punchy-but-plausible ~2.4g. Arcade weight, not literal conversion.
 */
export const GRAVITY = 24

/** Drive acceleration at full throttle, m/s². */
export const ENGINE_ACCEL = 22
/** Braking / reverse acceleration, m/s². Stronger than the engine, as in the 2D game. */
export const BRAKE_ACCEL = 30

/** 2D MAX_SPEED = 14 px/frame → 14 * 60 / 8 = 105 m/s. Capped far lower for control. */
export const MAX_SPEED = 30
/** 2D MIN_SPEED = -4 px/frame → -30 m/s. Same reasoning. */
export const MIN_SPEED = -9

/** Rolling resistance, fraction of speed shed per second while grounded. */
export const ROLLING_FRICTION = 0.55
/** Aerodynamic drag, fraction of speed shed per second. 2D AIR_RESISTANCE = 0.98/frame. */
export const AIR_DRAG = 0.06

/** Peak yaw rate, rad/s. Deliberately modest — this is a hill climber, not a drift racer. */
export const STEER_RATE = 0.9
/**
 * Steering needs forward motion to bite (you cannot turn a parked car), and loses
 * authority at speed so high-speed straights stay stable.
 */
export const STEER_GRIP_SPEED = 8
export const STEER_FALLOFF_SPEED = 40

/** Pitch authority from lean input while airborne, rad/s². Ports the 2D lean control. */
export const LEAN_TORQUE = 2.6

// --- suspension -------------------------------------------------------------

/**
 * Spring stiffness, in m/s² of acceleration per metre of compression.
 *
 * Equilibrium compression is GRAVITY / SPRING_CONSTANT = 24 / 260 ≈ 0.092m, i.e.
 * ~20% of SUSPENSION_MAX_TRAVEL — loaded but with plenty of travel left for a
 * landing. Stability bound for explicit Euler is dt < 2/sqrt(k) ≈ 0.124s, and
 * FIXED_DT is 1/120 ≈ 0.008s, so there is a wide margin.
 */
export const SPRING_CONSTANT = 260

/** Damping. Critical is ~2*sqrt(SPRING_CONSTANT) ≈ 32; slightly under-damped for bounce. */
export const SUSPENSION_DAMPING = 26

/** Rest length: how far the wheel centre hangs below its chassis anchor, metres. */
export const SUSPENSION_REST_LENGTH = 0.75
/** Maximum compression before the suspension bottoms out, metres. */
export const SUSPENSION_MAX_TRAVEL = 0.45
/** Vertical energy retained when the suspension bottoms out. 2D BOUNCE_ENERGY_LOSS = 0.4. */
export const BOUNCE_ENERGY_LOSS = 0.4

// --- geometry ---------------------------------------------------------------
// Fixed here in M3, before M4 needs them: the log-clearance test compares against
// CHASSIS_CLEARANCE, and letting M4 discover these late would force an M3 redo.

/** 2D WHEEL_RADIUS = 8px → 1.0m; trimmed slightly so the body reads as a buggy. */
export const WHEEL_RADIUS = 0.52
export const WHEEL_WIDTH = 0.36
/** 2D CAR_WIDTH = 50px → 6.25m was too long; 3.6m reads correctly at 3D scale. */
export const CHASSIS_LENGTH = 3.6
export const CHASSIS_WIDTH = 1.9
/** 2D CAR_HEIGHT = 20px → 2.5m. Lowered so the vehicle does not look like a van. */
export const CHASSIS_HEIGHT = 0.85
/**
 * Height of the chassis underside above its origin. **Consumed in M4**, where a log
 * is cleared only if its top sits below this. Declared here per the M3 design points
 * so obstacle work cannot reopen vehicle geometry.
 */
export const CHASSIS_CLEARANCE = 0.35
/** 2D WHEELBASE = 40px → 5m; scaled to the 3.6m body. */
export const WHEELBASE = 2.7
/** Left-to-right wheel centre distance. */
export const TRACK_WIDTH = 1.7

// --- attitude & failure -----------------------------------------------------

/**
 * Past this angle from vertical the vehicle counts as flipped. Ported unchanged in
 * concept from the 2D game's FLIP_ANGLE_THRESHOLD = pi/2.
 */
export const FLIP_ANGLE_THRESHOLD = Math.PI / 2

/**
 * Seconds the vehicle must stay past the flip angle before it is a real flip, so a
 * momentary tumble mid-jump that lands rubber-side-down is survivable.
 */
export const FLIP_GRACE_TIME = 0.6

/**
 * Half-life for the chassis settling onto the terrain's slope while grounded.
 * Short enough to look responsive, long enough that the high-frequency detail
 * octave does not translate into visible chassis jitter.
 */
export const ATTITUDE_HALF_LIFE = 0.11

/** Where the vehicle starts. Inside chunk 0, with ground behind it for the camera. */
export const VEHICLE_START_X = 0
export const VEHICLE_START_Z = 60

// --- appearance -------------------------------------------------------------

/** Orange body / red trim, matching the 2D game's ORANGE + RED car. */
export const CHASSIS_COLOR = 0xe8701a
export const CHASSIS_TRIM_COLOR = 0xb32d1c
export const WHEEL_COLOR = 0x1c1c20
