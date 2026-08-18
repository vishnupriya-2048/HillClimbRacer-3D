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
 * M2 (streaming window), M3 (vehicle physics and geometry) and M4 (jump, obstacles, fuel and
 * the difficulty ramp). Still absent because nothing reads them yet: the camera-rig blend
 * timings (M5) and the game-state/HUD scalars (M6).
 *
 * `CHASSIS_CLEARANCE` was the one deliberate exception to "declared only when consumed" — it
 * was defined in M3, ahead of need, so obstacle work could not reopen vehicle geometry. M4 now
 * consumes it, in `obstacles/collision.ts`, exactly as intended.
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

/** Opening distance that keeps the terrain at its original, approachable profile. */
export const TERRAIN_DIFFICULTY_START_DISTANCE = 600

/** Distance where the terrain-height challenge reaches its cap. */
export const TERRAIN_DIFFICULTY_FULL_DISTANCE = 4400

/** Additional late-game height/grade: 0.6 means the capped terrain is 1.6x the opening. */
export const TERRAIN_DIFFICULTY_HEIGHT_GAIN = 0.6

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
 * Past this angle from world-up the vehicle is in a toppled attitude. The 2D reference used
 * 90 degrees with no recovery time. In 3D, 80 degrees makes a sustained side/roof landing count
 * while still requiring the grace window below, so a quick mid-air correction remains playable.
 */
export const FLIP_ANGLE_THRESHOLD = (80 * Math.PI) / 180

/**
 * Seconds the vehicle must stay past the flip angle before it is a real flip, so a
 * momentary tumble mid-jump that lands rubber-side-down is survivable.
 */
export const FLIP_GRACE_TIME = 0.8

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

// ---------------------------------------------------------------------------
// Difficulty ramp (M4)
// ---------------------------------------------------------------------------

/**
 * Metres of travel per +1.0 of difficulty. Ports the 2D law `difficulty = 1 + distance / 100`
 * (`main.py:87`), rescaled: the 2D "distance" was in pixels-as-metres over a screen 800px wide,
 * so 100 units was roughly a screen-and-a-bit. 400m here is about two chunks, which is the
 * distance over which a player can actually *notice* the world getting busier.
 */
export const DIFFICULTY_DISTANCE_SCALE = 400

/**
 * Ceiling on difficulty. The 2D game had none, because nothing it scaled could make the run
 * impossible. Here difficulty drives obstacle density *and* the fuel margin, and both have a
 * point past which the game stops being winnable rather than getting harder — so the ramp
 * flattens instead of running away. Reached at 4.4km.
 */
export const DIFFICULTY_MAX = 12

// ---------------------------------------------------------------------------
// Fuel (M4)
// ---------------------------------------------------------------------------

/** Tank capacity, in percent. Ported unchanged from `physics.py`'s FUEL_MAX = 100. */
export const FUEL_MAX = 100

/**
 * Percent of tank burned per second at full throttle on flat ground.
 *
 * The 2D value was FUEL_BURN_RATE = 0.27 *per frame*, which at 60fps is 16.2%/s — a 6-second
 * tank. That works in a game whose pickups sit ~800px apart but is unusable at 3D scale, where
 * a leg between canisters is hundreds of metres. 4.0%/s gives a 25-second full tank, ~400m of
 * travel at the planning cruise speed.
 */
export const FUEL_BURN_RATE = 4.0

/**
 * Braking burns fuel too, at this fraction of the throttle rate. `vehicle.py:81-84` charged
 * braking the *full* FUEL_BURN_RATE; reduced here because 3D braking is also used for reversing
 * out of a tree, and charging full price for recovering from a crash punishes twice.
 */
export const FUEL_BRAKE_BURN_FRACTION = 0.45

/**
 * Grade weighting, ported from `main.py:_generate_fuel_pickups`: uphill costs
 * `1 + grade * 3.0`, downhill `1 - grade * 0.5`, floored so a long descent never makes fuel
 * effectively free. This is what makes canisters appear sooner before a climb.
 */
export const FUEL_UPHILL_PENALTY = 3.0
export const FUEL_DOWNHILL_BONUS = 0.5
export const FUEL_LOAD_FLOOR = 0.5

/** Percent added by one canister. 2D added 30 (`main.py:251`); larger here because legs are longer. */
export const FUEL_PICKUP_AMOUNT = 45

/**
 * Collection radius in metres. The 2D game used 65px (~8m) against a drawn radius of 10px and
 * said why: "much more forgiving (especially for steep hills)". Same reasoning, scaled — a tight
 * radius on rough ground reads as a bug rather than as a miss.
 */
export const FUEL_PICKUP_RADIUS = 3.6

/** How high the canister floats above the ground, metres — visible over corridor roughness. */
export const FUEL_PICKUP_HEIGHT = 1.5

/**
 * Speed the planner *assumes* while predicting, m/s. This is the real difficulty dial.
 *
 * Because burn is per-second and independent of speed, distance-per-litre rises with speed. The
 * planner therefore predicts at a conservative pace and places the canister past that point, so
 * a player who averages less than this runs dry and one who pushes past it arrives. MAX_SPEED
 * is 30, so there is nearly 2x of headroom to earn.
 */
export const FUEL_PLAN_CRUISE_SPEED = 16

/** Required planning pace at maximum difficulty. Below MAX_SPEED so skilled play stays viable. */
export const FUEL_PLAN_MAX_REQUIRED_SPEED = 22

/** Integration step for the planner's forward march, metres. 2D used DX = 10 px (1.25m). */
export const FUEL_PLAN_STEP = 4

/**
 * Metres past the predicted empty point to place the canister. Ports the 2D
 * `PICKUP_BUFFER_DISTANCE = 225` px at this file's documented 8px/m — and, more importantly,
 * ports its *comment*: "Distance AFTER empty point to place fuel (forces acceleration)".
 */
export const FUEL_PICKUP_BUFFER = 28

/**
 * How much the buffer grows per point of difficulty above 1.
 *
 * **Deliberately the opposite sign to the 2D game.** `main.py:156` scaled the reachable distance
 * by `1 / (1 + difficulty * 0.2)`, which pulls the canister *closer* as difficulty rises — the
 * 2D game's fuel got more generous the further you drove. The brief here is harder over time,
 * so the buffer beyond empty grows instead. `FUEL_REACH_SAFETY` keeps that winnable.
 */
export const FUEL_BUFFER_DIFFICULTY_GAIN = 0.35

/**
 * Hard playability bound: a canister is never placed beyond this fraction of the distance
 * reachable at MAX_SPEED. A 10% reserve is intentionally demanding late in the run while still
 * preventing an impossible placement. The done-check asserts this bound on flat and real terrain.
 */
export const FUEL_REACH_SAFETY = 0.9

/** How far ahead of the vehicle the canister chain is kept planned, metres. */
export const FUEL_PLAN_AHEAD = 700

/** Canisters this far behind the vehicle are retired. Matches the 2D cleanup at camera - 100px. */
export const FUEL_PRUNE_BEHIND = 260

/** Lateral steps the planner tries when a canister would land inside an obstacle, metres. */
export const FUEL_NUDGE_STEP = 4

export const FUEL_CANISTER_COLOR = 0xffd21e
export const FUEL_CANISTER_TRIM_COLOR = 0xd8232a

// ---------------------------------------------------------------------------
// Obstacles (M4)
// ---------------------------------------------------------------------------

/** Obstacles attempted per 200x200m chunk at difficulty 1.0. */
export const OBSTACLE_BASE_PER_CHUNK = 7

/**
 * Extra obstacles per chunk per point of difficulty, as a fraction of the base count.
 *
 * Sized so the ramp spans the *whole* difficulty range: 7 * (1 + 11 * 0.18) ~= 21 at
 * `DIFFICULTY_MAX`, which is under `OBSTACLE_MAX_PER_CHUNK` and leaves that cap as the backstop it
 * is meant to be. An earlier 0.55 hit the cap at difficulty 6 — 2km in — so everything past that
 * point was identically dense and the "harder over time" ramp was dead for most of a long run. A
 * headless playtest measuring corridor density per difficulty is what surfaced that.
 */
export const OBSTACLE_DIFFICULTY_GAIN = 0.18

/**
 * Ceiling on obstacles per chunk. Bounds two separate things: playability (a corridor can only
 * absorb so many trunks before steering stops being a solution) and draw calls, across the
 * 25-chunk obstacle window (5 wide by 5 deep — see OBSTACLE_CHUNKS_LATERAL).
 *
 * A backstop, not the ramp: `OBSTACLE_DIFFICULTY_GAIN` is sized so difficulty alone tops out
 * around 21, leaving this to catch only an absurd difficulty value.
 */
export const OBSTACLE_MAX_PER_CHUNK = 26

/** Share of obstacles that are fallen branches rather than trees. */
export const OBSTACLE_BRANCH_FRACTION = 0.35

/**
 * Lateral half-width of the obstacle streaming window, in chunks — matches terrain's
 * `CHUNKS_LATERAL` exactly.
 *
 * Used to be narrower (1) on the reasoning that a missing tree 200m off to the side is not the
 * hard visible edge a missing *ground* chunk is. That left obstacles populating a narrower band
 * than the terrain itself streams, so a player exploring sideways drove past the point where trees
 * stopped existing while the ground kept going — a visible asymmetry, and part of the same
 * "fixed direction" bug the omnidirectional-exploration arc exists to fix (task.md Slice 1).
 */
export const OBSTACLE_CHUNKS_LATERAL = 2

/**
 * Guaranteed tree-free lane width across the corridor, metres.
 *
 * Trees are the unjumpable obstacle, so without this floor a high-difficulty chunk becomes a
 * wall that no amount of steering gets through — density would stop being "harder" and start
 * being "impossible". Comfortably wider than CHASSIS_WIDTH (1.9m).
 */
export const OBSTACLE_MIN_GAP = 6

/**
 * Length in metres of one "free lane" band along Z.
 *
 * The clear lane guaranteed by `OBSTACLE_MIN_GAP` is reserved per band, from a hash of the band
 * index alone — so it is a pure function of Z and *every* chunk computes the same reserved lane
 * for a given stretch of ground. That is what makes the guarantee hold across chunk boundaries:
 * the corridor straddles chunks ix=0 and ix=-1, and a spawner that only checked its own chunk's
 * trees could leave two of them, one either side of x=0, closing the lane between them.
 *
 * 60m so the lane wanders often enough to force real steering, but not so often that a single
 * tree's footprint spans several bands.
 */
export const OBSTACLE_LANE_BAND_LENGTH = 60

/**
 * Candidate positions drawn per obstacle slot. A candidate rejected by the gap rule or the
 * steepness weighting is retried this many times before the slot is abandoned, which is what
 * lets density rise smoothly instead of collapsing whenever the corridor gets crowded.
 */
export const OBSTACLE_PLACEMENT_ATTEMPTS = 8

/** Trunk footprint radius and total height, metres. */
export const TREE_RADIUS = 0.85
export const TREE_HEIGHT = 7.5

/** Fraction of TREE_HEIGHT that is bare trunk below the foliage cone. */
export const TREE_TRUNK_FRACTION = 0.42

/** Branch thickness (half-depth along Z) and half-length across X, metres. */
export const BRANCH_RADIUS = 0.3
export const BRANCH_HALF_WIDTH = 2.6

/**
 * Height of a fallen branch above the ground, metres. **Must stay above CHASSIS_CLEARANCE**
 * (0.35) or the vehicle drives over it and the jump mechanic is decorative — the done-check
 * asserts exactly that relationship for every spawned branch.
 */
export const BRANCH_HEIGHT = 0.56

/** Fraction of speed retained after a collision. A tree is a wall; a branch is a heavy penalty. */
export const TREE_HIT_SPEED_RETAIN = 0
export const BRANCH_HIT_SPEED_RETAIN = 0.25

/**
 * Slack in metres left between the vehicle and an obstacle it has been pushed out of.
 *
 * Zeroing speed is not enough on its own: by the time a collision is detected the position has
 * already been integrated into the trunk, so without a positional resolve the vehicle sits inside
 * the mesh. Resolving to the footprint boundary — rather than pushing back a fixed distance —
 * matters for feel as well as correctness. A fixed pushback ejects the vehicle far enough to
 * re-accelerate before re-colliding, which reads as bouncing off a tree repeatedly; parking it on
 * the boundary reads as being stopped by it.
 */
export const OBSTACLE_SEPARATION = 0.02

/**
 * Seconds of grace during which further contact counts as the *same* collision.
 *
 * Needed precisely because `OBSTACLE_SEPARATION` parks the vehicle just *outside* the footprint: a
 * vehicle held against a trunk under throttle then alternates between clear and blocked on
 * successive steps. Without this, one sustained shove registered hundreds of separate collisions —
 * a headless playtest counted 988 against a single branch — which would strobe the HUD's crash
 * message and make any later crash-counting statistic meaningless.
 */
export const OBSTACLE_COLLISION_GRACE = 0.4

export const TREE_TRUNK_COLOR = 0x5b4230
export const TREE_FOLIAGE_COLOR = 0x2f5c2a
export const BRANCH_COLOR = 0x6b5033

// ---------------------------------------------------------------------------
// Jump (M4)
// ---------------------------------------------------------------------------

/**
 * Upward velocity injected by a jump, m/s. Apex is v^2 / (2 * GRAVITY) = 10.5^2 / 48 ~= 2.3m,
 * which clears BRANCH_HEIGHT with enough room that a slightly early or late press still works.
 * Injected into the existing suspension model rather than driving a separate airborne state —
 * "landed" stays wheel compression crossing zero.
 */
export const JUMP_IMPULSE = 10.5

/**
 * Minimum seconds between jumps. Jump already requires a rising edge *and* ground contact, but
 * a landing bounce can momentarily re-ground the vehicle; without a cooldown, holding Space
 * would then pogo it up the hillside.
 */
export const JUMP_COOLDOWN = 0.35
