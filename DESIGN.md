# Design

Two implementations of the same game. The 2D version is complete; the 3D version is a
ground-up rewrite in a different stack, not a port.

---

## v1 — 2D (`hill_climb_racer/`, Python + pygame)

### Overview
A procedurally-generated 2D hill-climbing racer. Player drives a vehicle over
endlessly-generated terrain, balancing acceleration/braking against fuel and
flip risk.

### Core systems
- **main.py** — game loop, window setup, difficulty scaling, input handling
- **vehicle.py** — car physics (acceleration, suspension springs, flip detection), rendering
- **terrain.py** — procedural segment generation (flat/uphill/downhill/steep variants), collision, cleanup of old terrain
- **physics.py** — shared constants (gravity, speed limits, spring/damping, flip threshold)

### Design constraints
- Difficulty increases with distance traveled (steeper/more frequent hills).
- Game over: flip past threshold angle, fuel-out while stopped, or falling off the map.

---

## v2 — 3D (`hill_climb_racer_3d/`, TypeScript + Three.js + Vite)

**Status: milestone 3 of 7.** Streamed terrain and a drivable vehicle work. No obstacles,
camera switching, HUD, fuel, or game-over conditions yet. Approved architecture lives in
`.claude/plans/3d-rewrite-plan.md`; delivery/gating in `.claude/plans/3d-rewrite-execution-plan.md`.

### World convention
The vehicle travels along **+Z**, **X** is lateral, **Y** is up. Everything (chunk indexing,
wheel offsets, heading angle 0) follows from this.

### The central design decision: an analytic heightfield

`HeightSampler.getHeight(x, z)` is a pure function — summed simplex-noise octaves, with Z
compressed so features read as ridges *across* the direction of travel (the 3D analogue of
the 2D game's uphill/downhill segments), times a corridor falloff that guarantees a
drivable line down the middle.

Both the visible mesh **and** the vehicle's suspension sample this same function. The
alternatives were both worse:
- *Raycasting the rendered mesh* couples physics to which chunks happen to be loaded — a
  chunk being disposed could make the ground vanish under a wheel mid-frame.
- *Storing a heightmap* means the mesh and physics can disagree, and can only answer at
  vertices.

Consequences worth keeping in mind: terrain is reproducible from a seed (so a bug report is
reproducible), a chunk can be destroyed and rebuilt byte-identically, and height/normal are
available at *any* real-valued position, so the suspension reads smooth ground instead of
faceted triangles.

### Terrain streaming
`TerrainManager` keeps a bounded window of 200×200m `TerrainChunk`s around the vehicle,
disposing geometry on retirement. Direct descendant of `terrain.py`'s `extend()` +
`cleanup_old_terrain()`.

The window is **two-dimensional**: chunks are keyed `"ix,iz"` and indexed on both world axes.
`CHUNKS_BEHIND = 1` / `CHUNKS_AHEAD = 3` are asymmetric because the player travels along +Z and
needs ground much further ahead than behind; `CHUNKS_LATERAL = 2` is symmetric because sideways
movement has no such bias. That is 5 × 5 = 25 resident chunks, roughly 164k vertices.

The first implementation streamed **Z only**, with each chunk spanning a fixed `X ∈ [-120, +120]`.
That put a hard visible edge either side of the track: steer off the line and you drove into open
space. `CHUNKS_LATERAL = 2` rather than 1 because one lateral chunk merely *moves* the edge — at
the 620m fog limit a 62° FOV on 16:9 spans roughly ±650m, so the nearest edge could sit ~200m out,
barely fogged and plainly visible. Two puts the worst case near 400m, where fog hides it.

Retirement calls `chunk.dispose()`, not just `parent.remove()`. Unparenting leaves the geometry's
WebGL buffers alive, and since this runs continuously the leak is steady until the GPU runs out.

Normals come from `HeightSampler`, **never** `computeVertexNormals()`. Per-chunk normal
averaging only sees the triangles that chunk owns, so a vertex on a shared edge gets a
different normal either side and every seam lights up as a crease.

### Vehicle model
Four independent height-sampled spring-dampers supporting a point mass.

- **Vertical**: each wheel's penetration drives a spring force plus damping; each contributes
  a quarter of support, so a two-wheel landing compresses twice as deep as a four-wheel one
  for free. A hard floor at full compression bleeds impact energy (the 2D game's
  `BOUNCE_ENERGY_LOSS`), because a fast landing can out-run the spring in one step.
- **Longitudinal**: throttle/brake, rolling + air resistance, and a *slope resistance* term —
  climbing costs speed, descending gains it. This is what makes it a hill climber.
- **Steering**: yaw needs ground contact and forward motion to bite, and sheds authority at
  speed so fast straights stay stable.
- **Attitude**: while grounded, pitch comes from the front/rear axle midpoint difference and
  roll from left/right, damped toward the terrain — an explicit construction, deliberately not
  a least-squares plane fit through four disagreeing samples. While airborne there is no
  terrain to read, so pitch integrates from lean input; that is what makes `lean` matter and
  makes a flip reachable at all.
- **Flip**: `isFlipAngleExceeded(up)` is a pure exported function (angle from world up vs
  `FLIP_ANGLE_THRESHOLD = pi/2`, ported from the 2D game), sustained past `FLIP_GRACE_TIME`
  so a mid-jump tumble that lands rubber-side-down is survivable.

Attitude is *kinematic rather than dynamic* on purpose: the 2D original also took its chassis
angle straight from the terrain slope, and that is what makes a hill climber feel planted
instead of skittish. It also avoids an inertia tensor and cannot jitter itself unstable.

### Fixed timestep
`Game` accumulates frame time and steps physics in fixed `FIXED_DT = 1/120` increments,
clamped by `MAX_FRAME_TIME`. Non-negotiable: the ported spring constants were tuned against
pygame's fixed 60fps tick, and an explicit-Euler spring fed raw frame deltas under-damps at
30fps and over-stiffens at 144Hz. Presentation (camera, lighting, mesh poses) updates once
per *frame*, since it is not simulation.

### Separation that exists for testability
`VehiclePhysics` holds no Three.js scene objects — no `Mesh`, no renderer, no canvas.
`Vehicle` owns the meshes and copies the pose out each frame. This is what lets the
done-check drive the real physics headlessly under `node --test` instead of asserting on
file existence, and it means the body can be restyled with zero risk to the driving model.

### Camera

One live `PerspectiveCamera`, driven by a rig. `ChaseCamera` is shaped as `activate()` /
`update()` against that shared camera specifically so M5 can add `CockpitCamera` and
`OrbitCinematicCamera` as siblings and have `CameraManager` cycle between them, rather than
requiring this rig to be restructured.

The rig places itself `CHASE_DISTANCE` behind the target **along the target's own heading**, and
aims `CHASE_LOOK_AHEAD` further along it. Heading is read off the target quaternion with
`Euler.setFromQuaternion(q, 'YXZ').y` — the same ordering `VehiclePhysics` composes orientation
with, so `.y` is exactly the heading that went in.

Two deliberate constraints:

- **Yaw only.** Pitch and roll are discarded. The chassis pitches and rolls constantly on rough
  ground; feeding that into the chase view tilts the horizon, which is the nausea the cockpit rig
  will have to damp in M5 and which the chase rig should not have at all. A test asserts the
  camera's right-vector stays horizontal under heavy chassis pitch/roll.
- **Only the *desired* pose snaps to the new heading**; the camera lerps toward it at
  `CHASE_POSITION_HALF_LIFE`. Rotation smoothing is therefore free — the camera swings round
  behind the car rather than teleporting. Position and look-at are damped separately, with the
  aim slightly faster, because damping them at the same rate makes the view swim.

An earlier version used a world-axis-aligned offset (always world −Z). That is why the POV
pointed one fixed direction regardless of steering.

**The camera and the steering sign are coupled**, and the coupling is worth understanding before
touching either. Screen-right is `cross(up, backward)`. With a heading-following rig that is
`(−cos h, 0, sin h)`, while `d(forward)/dh = (cos h, 0, −sin h)` — exactly its negation. So a
right press must **decrease** heading. This holds identically for a world-locked rig, so the sign
is stable across both designs, but it is the opposite of the naive `heading += steer`.

### Visual approach
`MeshStandardMaterial` throughout, ACES filmic tone mapping, sRGB output, PCF soft shadows,
a shadow-casting sun whose orthographic frustum recentres on the vehicle every frame (so
resolution stays sharp over an endless world), hemisphere ambient fill, and fog matched to
the sky colour so new chunks are born inside the fog rather than popping in. Obstacles and
vehicle are procedural geometry — no imported model assets.

### Still to build — contracts already fixed

### Progressive difficulty — terrain, gravity, and fuel

- Difficulty remains a pure function of distance, never elapsed frame time.
- **Distance is radial, not Z-only, since M8 (2026-08-19).** `explorationDistance(x, z) =
  Math.hypot(x - VEHICLE_START_X, z - VEHICLE_START_Z)` in `core/difficulty.ts` is the single
  source every consumer reads — terrain scale, obstacle density (`chunkDifficulty(ix, iz)`, now
  keyed on both chunk indices), fuel pace, and the HUD's odometer. Before M8 these each read a
  Z-only delta independently, so driving -Z or purely laterally never raised difficulty at all —
  the game was only "exploratory" along +Z. A straight +Z drive is unaffected: `VEHICLE_START_X` is
  0, so the radial law reduces to the old Z-only one exactly when `x` stays 0.
- Terrain is byte-identical for the opening 600m *in every direction* (a disc around the start
  line, not a Z band), then its analytic height field scales smoothly to 1.6x at 4.4km of
  exploration. Mesh, normals, suspension, obstacles, and fuel planning all continue to sample the
  same `HeightSampler` surface.
- Obstacles now stream on the same lateral window as terrain (`OBSTACLE_CHUNKS_LATERAL ===
  CHUNKS_LATERAL`, both 2, since M8) — previously narrower, so trees thinned out sideways before
  the ground did.
- Longitudinal gravity is the physical projection `g * grade / sqrt(1 + grade²)`, not the
  small-angle `g * grade` approximation. It opposes climbs, assists descents, and stays within ±g.
- Fuel planning pace rises from 16 to 22m/s and the hardest placement keeps a 10% flat-out reserve.
  `FuelField` itself still marches a single +Z chain (M8 only updated its difficulty *read* to be
  radial) — replacing the chain with an omnidirectional field is `task.md` Slice 2 / M9.

These constraints are decided, so the remaining milestones should not reopen earlier ones. An
agent picking up M4 should treat the following as given rather than as open design space.

**M4 — obstacles + jump**
- Trees are collision-by-XZ-circle against the chassis; touching one is a crash. Placement is
  weighted by terrain steepness (`HeightSampler` slope), porting the 2D game's cost-weighting idea.
- Logs lie across the path. Clearance compares log height against **`CHASSIS_CLEARANCE`**, which
  is already declared in `constants.ts` for exactly this purpose — do not redefine vehicle geometry.
- **Jump is an upward velocity injection into the existing suspension**, not a parallel airborne
  state machine. "Landed" is simply wheel compression crossing zero again. A second state machine
  would fight the spring model and duplicate what `grounded` already knows.
- Obstacles are procedural geometry (cones/cylinders). No imported model assets.

**M5 — camera rigs**
- `CockpitCamera` and `OrbitCinematicCamera` attach as siblings of `ChaseCamera` behind the same
  `activate()`/`update()` shape; `CameraManager` owns cycling and the gsap-eased ~400ms blend.
- **`C` ships as an equal-status cycle key from day one, not as a fallback added later.**
  Shift+Tab is reverse-tab-order navigation and `preventDefault()` is unreliable once focus leaves
  the canvas, so a Shift+Tab-only binding is not dependable across browsers.
- Cockpit must damp roll harder than pitch, or it induces nausea on rough ground.

**M6 — game state, HUD, fuel**
- `VehiclePhysics.flipped` is consumed by a headless, latched `GameState`; fuel-empty and toppled
  runs freeze simulation while presentation continues to render the final scene.
- Rollover uses 80 degrees from world-up for 0.8 continuous seconds. This is a gameplay threshold,
  not a real static-tip claim; real rollover depends on track width, centre-of-gravity height and
  dynamic/tripped contact. The grace window preserves quick airborne recovery.
- Restart is in-place: reset simulation/session state and deterministic pickup planning without
  reconstructing the renderer or shared GPU resources.
- Three game-over causes, ported from the 2D original: flip past threshold, fuel-out, fell off
  world. Fuel-out and flip are complete; fell-off-world remains.
- HUD is a plain DOM overlay (vanilla TS + CSS), matching the original's simple HUD. No framework.

**M7 — polish**
- Optional bloom/vignette via postprocessing that ships inside `three` — no new dependency.
- `lil-gui` / `stats.js` are dev-only and must be gated behind `import.meta.env.DEV` so they
  cannot reach the production bundle.

**Every one of these needs a red-first done-check before implementation**, and a human browser
check after. Assertions must be phrased as player-observable requirements, not as restatements of
the code — see `scars.md` SCAR-6 for why that distinction is not academic.
